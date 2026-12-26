/**
 * WAV-Codec: nativer Parser (PCM 16/24/32-bit, IEEE-Float 32/64) und Encoder
 * (16/24-bit PCM mit TPDF-Dither, 32-bit Float). Kein Upload – alles lokal.
 */

import { hashSeed, mulberry32 } from "./dsp";

/** Fester Basis-Seed: gleiche Einstellungen ergeben immer dasselbe Dither-Rauschen. */
export const DITHER_SEED = 0x4d555343; // "MUSC"

/** Dither-RNG aus stabilen Parametern (Format, Bittiefe, Rate, Ziel, Ceiling …). */
export function ditherRngFor(params: Array<string | number | boolean | null | undefined>): () => number {
  return mulberry32(hashSeed(params));
}

export interface DecodedWav {
  channels: Float32Array[];
  sampleRate: number;
  bitDepth: number;
  container: "WAV";
}

export function parseWav(buf: ArrayBuffer): DecodedWav {
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x52494646) throw new Error("Keine RIFF-Datei");
  if (dv.getUint32(8, false) !== 0x57415645) throw new Error("Keine WAVE-Datei");
  let off = 12;
  let fmt: { channels: number; sampleRate: number; bitDepth: number; format: number } | null = null;
  let dataOff = -1, dataLen = 0;
  while (off + 8 <= dv.byteLength) {
    const id = dv.getUint32(off, false);
    const size = dv.getUint32(off + 4, true);
    if (id === 0x666d7420) { // "fmt "
      const format = dv.getUint16(off + 8, true);
      const channels = dv.getUint16(off + 10, true);
      const sampleRate = dv.getUint32(off + 12, true);
      let bitDepth = dv.getUint16(off + 22, true);
      let f = format;
      if (format === 0xfffe && off + 8 + 24 + 16 <= dv.byteLength) {
        f = dv.getUint16(off + 8 + 24, true); // Subformat bei WAVE_FORMAT_EXTENSIBLE
        bitDepth = dv.getUint16(off + 22, true);
      }
      fmt = { channels, sampleRate, bitDepth, format: f };
    } else if (id === 0x64617461) { // "data"
      dataOff = off + 8; dataLen = size;
    }
    off += 8 + size + (size % 2);
  }
  if (!fmt || dataOff < 0) throw new Error("WAV-Struktur unvollständig (fmt/data fehlt)");
  const { channels, sampleRate, bitDepth, format } = fmt;
  const bytesPerSample = bitDepth / 8;
  const frameCount = Math.floor(dataLen / (bytesPerSample * channels));
  const out: Float32Array[] = Array.from({ length: channels }, () => new Float32Array(frameCount));
  let p = dataOff;
  for (let i = 0; i < frameCount; i++) {
    for (let ch = 0; ch < channels; ch++) {
      let v = 0;
      if (format === 3 || format === 0xfffe) {
        if (bitDepth === 32) v = dv.getFloat32(p, true);
        else if (bitDepth === 64) v = dv.getFloat64(p, true);
      } else if (format === 1) {
        if (bitDepth === 16) v = dv.getInt16(p, true) / 32768;
        else if (bitDepth === 24) {
          let s = dv.getUint8(p) | (dv.getUint8(p + 1) << 8) | (dv.getUint8(p + 2) << 16);
          if (s & 0x800000) s |= ~0xffffff;
          v = s / 8388608;
        } else if (bitDepth === 32) v = dv.getInt32(p, true) / 2147483648;
        else if (bitDepth === 8) v = (dv.getUint8(p) - 128) / 128;
      }
      out[ch][i] = v;
      p += bytesPerSample;
    }
  }
  return { channels: out, sampleRate, bitDepth, container: "WAV" };
}

/** TPDF-Dither: Dreiecksverteilung ±1 LSB, nur bei echter Bit-Tiefenreduktion. */
export function applyDither(x: Float32Array, lsb: number, rng: () => number): void {
  for (let i = 0; i < x.length; i++) x[i] += (rng() + rng() - 1) * lsb;
}

/**
 * Encoder. Der Dither-RNG ist per Default deterministisch (aus den Parametern),
 * nicht Math.random() – dadurch sind wiederholte Exporte bitgleich.
 */
export function encodeWav(
  channels: Float32Array[], sampleRate: number, bitDepth: 16 | 24 | 32, dither: boolean,
  rng: () => number = ditherRngFor([DITHER_SEED, sampleRate, bitDepth, channels.length]),
): Blob {
  const n = channels[0].length;
  const chCount = channels.length;
  const bytesPerSample = bitDepth === 32 ? 4 : bitDepth / 8;
  const dataSize = n * chCount * bytesPerSample;
  const buf = new ArrayBuffer(44 + dataSize);
  const dv = new DataView(buf);
  const ws = (o: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, "RIFF"); dv.setUint32(4, 36 + dataSize, true); ws(8, "WAVE");
  ws(12, "fmt "); dv.setUint32(16, 16, true);
  dv.setUint16(20, bitDepth === 32 ? 3 : 1, true);
  dv.setUint16(22, chCount, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * chCount * bytesPerSample, true);
  dv.setUint16(32, chCount * bytesPerSample, true);
  dv.setUint16(34, bitDepth, true);
  ws(36, "data"); dv.setUint32(40, dataSize, true);
  const lsb16 = 1 / 32768, lsb24 = 1 / 8388608;
  let p = 44;
  for (let i = 0; i < n; i++) {
    for (let ch = 0; ch < chCount; ch++) {
      let v = channels[ch][i];
      if (!Number.isFinite(v)) v = 0;
      if (bitDepth === 16) {
        let s = v;
        if (dither) s += (rng() + rng() - 1) * lsb16;
        dv.setInt16(p, Math.max(-32768, Math.min(32767, Math.round(s * 32768))), true);
      } else if (bitDepth === 24) {
        let s = v;
        if (dither) s += (rng() + rng() - 1) * lsb24;
        let q = Math.max(-8388608, Math.min(8388607, Math.round(s * 8388608)));
        if (q < 0) q += 0x1000000;
        dv.setUint8(p, q & 0xff); dv.setUint8(p + 1, (q >> 8) & 0xff); dv.setUint8(p + 2, (q >> 16) & 0xff);
      } else {
        dv.setFloat32(p, Math.max(-1, Math.min(1, v)), true);
      }
      p += bytesPerSample;
    }
  }
  return new Blob([buf], { type: "audio/wav" });
}
