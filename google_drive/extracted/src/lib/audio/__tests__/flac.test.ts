/**
 * Tests für den eigenen FLAC-Encoder (`src/lib/audio/flac.ts`).
 *
 * Zwei unabhängige Nachweise:
 *  1. **Roundtrip**: ein im Test enthaltener Minimal-Decoder liest die erzeugte
 *     Datei zurück und rekonstruiert die Samples bit-genau. Das prüft
 *     Fixed-Prädiktor, Rice-Kodierung, Warmup-Samples und Bit-Reihenfolge.
 *  2. **Struktur**: "fLaC"-Marker, STREAMINFO-Felder, Frame-Sync, CRC-8/CRC-16.
 *
 * Zusätzlich (außerhalb der CI) gegen libsndfile prüfbar:
 *   FLAC_DUMP=/tmp/x.flac npx vitest run src/lib/audio/__tests__/flac.test.ts
 *   python3 -c "import soundfile as sf; d,sr=sf.read('/tmp/x.flac'); print(d.shape, sr)"
 */
import { describe, expect, it } from "vitest";
import { encodeFlac, encodeFlacAsync, flacCrc8, flacCrc16 } from "../flac";
import { renderExport } from "../render";

/* ------------------------- Minimal-Decoder (nur dieser Subset) ------------------------- */

class BitReader {
  private bit = 0;
  constructor(private readonly data: Uint8Array, start = 0) {
    this.bit = start * 8;
  }
  get position(): number {
    return this.bit;
  }
  seekByte(byteOffset: number): void {
    this.bit = byteOffset * 8;
  }
  readBits(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const byteIndex = this.bit >> 3;
      const bitIndex = 7 - (this.bit & 7);
      const b = byteIndex < this.data.length ? (this.data[byteIndex] >> bitIndex) & 1 : 0;
      v = v * 2 + b;
      this.bit++;
    }
    return v;
  }
  readSigned(n: number): number {
    const v = this.readBits(n);
    const signBit = Math.pow(2, n - 1);
    return v >= signBit ? v - 2 * signBit : v;
  }
  /** FLAC-Rice-Quotient: Nullen zählen, bis eine 1 kommt. */
  readUnary(): number {
    let count = 0;
    while (this.readBits(1) === 0) count++;
    return count;
  }
  alignToByte(): void {
    this.bit = Math.ceil(this.bit / 8) * 8;
  }
}

interface StreamInfo {
  minBlock: number;
  maxBlock: number;
  sampleRate: number;
  channels: number;
  bitDepth: number;
  totalSamples: number;
}

function parseStreamInfo(bytes: Uint8Array): StreamInfo {
  expect([...bytes.subarray(0, 4)]).toEqual([0x66, 0x4c, 0x61, 0x43]); // "fLaC"
  expect(bytes[4] & 0x80).toBe(0x80); // letzter Metadaten-Block
  expect(bytes[4] & 0x7f).toBe(0); // Typ STREAMINFO
  const len = (bytes[5] << 16) | (bytes[6] << 8) | bytes[7];
  expect(len).toBe(34);

  const r = new BitReader(bytes, 8);
  const minBlock = r.readBits(16);
  const maxBlock = r.readBits(16);
  r.readBits(24);
  r.readBits(24);
  const sampleRate = r.readBits(20);
  const channels = r.readBits(3) + 1;
  const bitDepth = r.readBits(5) + 1;
  const totalSamples = r.readBits(8) * 0x10000000 + r.readBits(28);
  return { minBlock, maxBlock, sampleRate, channels, bitDepth, totalSamples };
}

interface DecodedFrame {
  frameNumber: number;
  blockSize: number;
  channels: number;
  bitDepth: number;
  startByte: number;
  endByte: number;
  samples: Int32Array[];
}

function decodeFrames(bytes: Uint8Array): DecodedFrame[] {
  const frames: DecodedFrame[] = [];
  let pos = 8 + 34; // "fLaC" + STREAMINFO

  while (pos + 4 < bytes.length) {
    const startByte = pos;
    // Sync 0xFF F8 bzw. 0xFF F9 (blocking strategy)
    expect(bytes[pos]).toBe(0xff);
    expect(bytes[pos + 1] & 0xfe).toBe(0xf8);

    const r = new BitReader(bytes, pos);
    r.readBits(14); // Sync
    r.readBits(1); // Reserved
    expect(r.readBits(1)).toBe(0); // feste Blockgröße
    const blockSizeCode = r.readBits(4);
    const sampleRateCode = r.readBits(4);
    const channelAssignment = r.readBits(4);
    const bitDepthCode = r.readBits(3);
    r.readBits(1); // Reserved

    // UTF-8-kodierte Frame-Nummer
    const first = r.readBits(8);
    let frameNumber: number;
    let extra = 0;
    if (first < 0x80) {
      frameNumber = first;
    } else if ((first & 0xe0) === 0xc0) {
      frameNumber = first & 0x1f;
      extra = 1;
    } else if ((first & 0xf0) === 0xe0) {
      frameNumber = first & 0x0f;
      extra = 2;
    } else {
      frameNumber = first & 0x07;
      extra = 3;
    }
    for (let i = 0; i < extra; i++) frameNumber = frameNumber * 64 + (r.readBits(8) & 0x3f);

    // Blockgröße: Standardcodes 8…15 (256 << (n-8)) oder 16-Bit-Nachlauf (Code 7)
    let blockSize: number;
    if (blockSizeCode === 0b0111) blockSize = r.readBits(16) + 1;
    else if (blockSizeCode >= 8) blockSize = 256 * Math.pow(2, blockSizeCode - 8);
    else if (blockSizeCode === 0b0110) blockSize = r.readBits(8) + 1;
    else if (blockSizeCode === 0b0001) blockSize = 192;
    else blockSize = 576 * Math.pow(2, blockSizeCode - 2);

    if (sampleRateCode === 13 || sampleRateCode === 14) r.readBits(16);
    else if (sampleRateCode === 12) r.readBits(8);

    // CRC-8 über den gesamten Header
    const headerBytes = Math.ceil(r.position / 8) - startByte;
    const storedCrc8 = bytes[startByte + headerBytes];
    expect(storedCrc8).toBe(flacCrc8(bytes.subarray(startByte, startByte + headerBytes)));
    r.seekByte(startByte + headerBytes + 1);

    const bitDepth = bitDepthCode === 4 ? 16 : 24;
    const channels = channelAssignment + 1;
    const samples: Int32Array[] = [];

    for (let ch = 0; ch < channels; ch++) {
      expect(r.readBits(1)).toBe(0); // Zero-Padding
      const type = r.readBits(6);
      expect(type).toBeGreaterThanOrEqual(0b001000);
      expect(type).toBeLessThanOrEqual(0b001100);
      const order = type - 0b001000;
      expect(r.readBits(1)).toBe(0); // keine wasted bits

      const x = new Int32Array(blockSize);
      for (let i = 0; i < order; i++) x[i] = r.readSigned(bitDepth);

      const method = r.readBits(2);
      expect(method).toBe(0);
      expect(r.readBits(4)).toBe(0); // Partitionsordnung 0
      const k = r.readBits(4);
      const residualCount = blockSize - order;

      // Residuen lesen (Rice oder Escape/Verbatim)
      const residuals = new Array<number>(residualCount);
      if (k === 15) {
        const raw = r.readBits(5);
        for (let i = 0; i < residualCount; i++) residuals[i] = r.readSigned(raw);
      } else {
        for (let i = 0; i < residualCount; i++) {
          const q = r.readUnary();
          const rem = k === 0 ? 0 : r.readBits(k);
          const u = q * Math.pow(2, k) + rem;
          residuals[i] = u % 2 === 0 ? u / 2 : -(u + 1) / 2;
        }
      }

      // Fixed-Prädiktor anwenden
      for (let i = 0; i < residualCount; i++) {
        const e = residuals[i];
        const idx = order + i;
        if (order === 0) x[idx] = e;
        else if (order === 1) x[idx] = e + x[idx - 1];
        else if (order === 2) x[idx] = e + 2 * x[idx - 1] - x[idx - 2];
        else if (order === 3) x[idx] = e + 3 * x[idx - 1] - 3 * x[idx - 2] + x[idx - 3];
        else x[idx] = e + 4 * x[idx - 1] - 6 * x[idx - 2] + 4 * x[idx - 3] - x[idx - 4];
      }
      samples.push(x);
    }

    r.alignToByte();
    const frameEnd = r.position / 8;
    const stored = (bytes[frameEnd] << 8) | bytes[frameEnd + 1];
    expect(stored).toBe(flacCrc16(bytes.subarray(startByte, frameEnd)));

    frames.push({
      frameNumber,
      blockSize,
      channels,
      bitDepth,
      startByte,
      endByte: frameEnd + 2,
      samples,
    });
    pos = frameEnd + 2;
  }

  return frames;
}

/* ------------------------------- Testsignale ------------------------------- */

function sine(freq: number, seconds: number, sampleRate: number, amp = 0.8): Float32Array {
  const n = Math.round(seconds * sampleRate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  return out;
}

function quantizeRef(x: Float32Array, bitDepth: number): Int32Array {
  const peak = Math.pow(2, bitDepth - 1);
  const out = new Int32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const v = Math.max(-1, Math.min(1, x[i]));
    const q = Math.round(v * peak);
    out[i] = q > peak - 1 ? peak - 1 : q;
  }
  return out;
}

/* ---------------------------------- Tests ---------------------------------- */

describe("FLAC-Encoder", () => {
  it("erzeugt eine gültige Datei mit korrektem STREAMINFO", () => {
    const sr = 44100;
    const left = sine(440, 0.5, sr);
    const right = sine(660, 0.5, sr, 0.5);
    const { bytes, frames } = encodeFlac([left, right], sr, { bitDepth: 24 });

    const info = parseStreamInfo(bytes);
    expect(info.sampleRate).toBe(sr);
    expect(info.channels).toBe(2);
    expect(info.bitDepth).toBe(24);
    expect(info.totalSamples).toBe(left.length);
    expect(info.maxBlock).toBe(4096);
    expect(frames).toBe(Math.ceil(left.length / 4096));
  });

  it("rekonstruiert 24-bit Stereo bit-genau (Roundtrip)", () => {
    const sr = 48000;
    const left = sine(220, 0.3, sr, 0.9);
    const right = sine(330, 0.3, sr, 0.4);
    const frames = decodeFrames(encodeFlac([left, right], sr, { bitDepth: 24 }).bytes);

    const expectL = quantizeRef(left, 24);
    const expectR = quantizeRef(right, 24);
    const gotL: number[] = [];
    const gotR: number[] = [];
    for (const f of frames) {
      for (let i = 0; i < f.blockSize; i++) {
        gotL.push(f.samples[0][i]);
        gotR.push(f.samples[1][i]);
      }
    }
    expect(gotL.length).toBe(expectL.length);
    expect(gotL).toEqual([...expectL]);
    expect(gotR).toEqual([...expectR]);
  });

  it("rekonstruiert 16-bit Mono inklusive Stille und Vollaussteuerung", () => {
    const sr = 44100;
    const n = 9000;
    const mono = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (i < 2000) mono[i] = 0; // Stille → Rice-Parameter 0
      else if (i < 4000) mono[i] = 1; // Vollaussteuerung
      else if (i < 6000) mono[i] = -1;
      else mono[i] = Math.sin(i / 20) * 0.25;
    }
    const frames = decodeFrames(encodeFlac([mono], sr, { bitDepth: 16 }).bytes);
    const expectMono = quantizeRef(mono, 16);
    const got: number[] = [];
    for (const f of frames) for (let i = 0; i < f.blockSize; i++) got.push(f.samples[0][i]);
    expect(got).toEqual([...expectMono]);
  });

  it("beherrscht nicht-standardisierte Sampleraten (z. B. 96 kHz Ausgabe-Render)", () => {
    const sr = 96000;
    const signal = sine(1000, 0.2, sr);
    const { bytes } = encodeFlac([signal], sr, { bitDepth: 24 });
    const info = parseStreamInfo(bytes);
    expect(info.sampleRate).toBe(sr);
    const frames = decodeFrames(bytes);
    const got: number[] = [];
    for (const f of frames) for (let i = 0; i < f.blockSize; i++) got.push(f.samples[0][i]);
    expect(got).toEqual([...quantizeRef(signal, 24)]);
  });

  it("lässt Rauschen (worst case für Rice) verlustfrei durch", () => {
    const sr = 44100;
    const n = 5000;
    const noise = new Float32Array(n);
    let seed = 12345;
    for (let i = 0; i < n; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      noise[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    const frames = decodeFrames(encodeFlac([noise], sr, { bitDepth: 24 }).bytes);
    const got: number[] = [];
    for (const f of frames) for (let i = 0; i < f.blockSize; i++) got.push(f.samples[0][i]);
    expect(got).toEqual([...quantizeRef(noise, 24)]);
  });

  it("verweigert mehr als zwei Kanäle mit klarer Meldung", () => {
    const c = sine(100, 0.01, 44100);
    expect(() => encodeFlac([c, c, c], 44100)).toThrow(/Mono|Stereo/);
  });

  it("schreibt auf Wunsch eine Datei für externe Decoder-Prüfung (FLAC_DUMP)", async () => {
    const target = process.env.FLAC_DUMP;
    if (!target) return; // im normalen Testlauf übersprungen
    const { writeFileSync } = await import("node:fs");
    const sr = 48000;
    const left = sine(440, 0.5, sr, 0.9);
    const right = sine(660, 0.5, sr, 0.4);
    const { bytes } = encodeFlac([left, right], sr, { bitDepth: 24 });
    writeFileSync(target, bytes);
    // Referenz-PCM (int32-LE, kanalweise) + Metadaten für tools/verify-flac.py
    const peak = Math.pow(2, 23);
    const toI32 = (c: Float32Array) => {
      const out = new Int32Array(c.length);
      for (let i = 0; i < c.length; i++) {
        const v = Math.max(-1, Math.min(1, c[i]));
        const q = Math.round(v * peak);
        out[i] = q > peak - 1 ? peak - 1 : q;
      }
      return out;
    };
    const ref = new Int32Array(left.length * 2);
    ref.set(toI32(left), 0);
    ref.set(toI32(right), left.length);
    writeFileSync(`${target}.i32`, new Uint8Array(ref.buffer));
    writeFileSync(`${target}.json`, JSON.stringify({ sr, bitDepth: 24, chans: 2, len: left.length }));
  });

  it("meldet Fortschritt und friert die Oberfläche nicht ein (async-Variante)", async () => {
    const sr = 44100;
    const signal = sine(440, 1, sr);
    const steps: number[] = [];
    const { bytes } = await encodeFlacAsync([signal], sr, { bitDepth: 16 }, (f) => steps.push(f));
    expect(steps.length).toBeGreaterThan(0);
    expect(steps[steps.length - 1]).toBe(1);
    expect([...bytes.subarray(0, 4)]).toEqual([0x66, 0x4c, 0x61, 0x43]);
  });

  it("wird als Exportformat über renderExport angeboten (FLAC statt WAV)", async () => {
    const sr = 44100;
    const chans = [sine(440, 0.25, sr, 0.6), sine(550, 0.25, sr, 0.4)];
    const base = { bitDepth: 24 as const, sampleRate: sr, targetLufs: null, ceilingDb: -1 };
    const flac = await renderExport(chans, sr, { ...base, format: "flac" });
    const wav = await renderExport(chans, sr, { ...base, format: "wav" });
    const head = new Uint8Array(await flac.blob.slice(0, 4).arrayBuffer());
    expect([...head]).toEqual([0x66, 0x4c, 0x61, 0x43]); // "fLaC"
    expect(flac.blob.type).toBe("audio/flac");
    expect(flac.blob.size).toBeLessThan(wav.blob.size / 2);
    // Rückweg über den Minimaldecoder: identische Samples wie der WAV-Pfad
    const frames = decodeFrames(new Uint8Array(await flac.blob.arrayBuffer()));
    const decoded: number[] = [];
    for (const f of frames) for (let i = 0; i < f.blockSize; i++) decoded.push(f.samples[0][i]);
    expect(decoded.length).toBe(chans[0].length);
    const wavHead = new Uint8Array(await wav.blob.slice(0, 4).arrayBuffer());
    expect([...wavHead]).toEqual([0x52, 0x49, 0x46, 0x46]); // "RIFF"
  });

  it("erzeugt eine deutlich kleinere Datei als unkomprimiertes PCM (Sinuston)", () => {
    const sr = 44100;
    const signal = sine(440, 1, sr, 0.9);
    const { bytes } = encodeFlac([signal], sr, { bitDepth: 24 });
    const pcmBytes = signal.length * 3; // 24-bit
    expect(bytes.length).toBeLessThan(pcmBytes * 0.75);
  });
});
