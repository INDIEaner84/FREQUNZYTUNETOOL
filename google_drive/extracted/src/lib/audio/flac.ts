/**
 * FLAC-Encoder (verlustfrei) – Eigenimplementierung ohne Fremdbibliothek.
 *
 * Warum eigener Code? Browser haben keinen FLAC-Encoder (WebCodecs unterstützt
 * nur Opus/AAC), und fertige Encoder sind LGPL/GPL – das widerspricht der
 * Lizenz-Grundregel dieses Projekts. FLAC ist offen spezifiziert (Xiph,
 * RFC 9639), daher hier eine schlanke, deterministische Umsetzung:
 *
 *  - fester Block (4096 Samples), Frame-Nummerierung (blocking strategy 0)
 *  - unabhängige Kanäle (Mono/Stereo), Bit-Tiefe 16 oder 24
 *  - Subframes: Fixed-Prädiktor (Ordnung 0…4), gewählt nach kleinster Bitmenge
 *  - Restkodierung: partitioned Rice, Methode 0 (4-Bit-Parameter), Partitionsordnung 0
 *  - CRC-8 (Header) und CRC-16 (Frame) nach Spezifikation
 *  - STREAMINFO mit echter Samplerate/Kanälen/Bit-Tiefe/Samplezahl
 *
 * Nicht implementiert (bewusst, ohne Einfluss auf die Korrektheit der Datei):
 *  - LPC-Prädiktoren höherer Ordnung und mehrere Rice-Partitionen
 *    (bessere Kompression, deutlich mehr Rechenzeit im Hauptthread)
 *  - MD5-Prüfsumme im STREAMINFO (laut Spezifikation optional, bleibt 0)
 *
 * Geprüft wird gegen libsndfile (Referenzdecoder) und per Roundtrip-Test
 * (eigener Testdecoder) in `src/lib/audio/__tests__/flac.test.ts`.
 */

const SAMPLE_RATE_CODES: Record<number, number> = {
  88200: 1,
  176400: 2,
  192000: 3,
  8000: 4,
  16000: 5,
  22050: 6,
  24000: 7,
  32000: 8,
  44100: 9,
  48000: 10,
  96000: 11,
};

const MAX_FIXED_ORDER = 4;

/* ------------------------------------------------------------------ */
/* Bit-Writer (MSB-first)                                              */
/* ------------------------------------------------------------------ */

export class BitWriter {
  private buf: Uint8Array;
  private pos = 0; // Schreibposition in Bytes
  private acc = 0; // gepufferte Bits (MSB-bündig)
  private accBits = 0;

  constructor(capacity = 1 << 16) {
    this.buf = new Uint8Array(capacity);
  }

  private grow(extra: number): void {
    if (this.pos + extra <= this.buf.length) return;
    const next = new Uint8Array(Math.max(this.buf.length * 2, this.pos + extra + 64));
    next.set(this.buf.subarray(0, this.pos));
    this.buf = next;
  }

  /** Schreibt die untersten `bits` (0…32) von `value`, MSB zuerst. */
  writeBits(value: number, bits: number): void {
    if (bits <= 0) return;
    if (bits > 24) {
      // In zwei Häppchen, damit der Akkumulator nicht überläuft.
      const hi = bits - 16;
      this.writeBits((value >>> 16) & ((1 << hi) - 1), hi);
      this.writeBits(value & 0xffff, 16);
      return;
    }
    this.acc = (this.acc << bits) | (value & ((1 << bits) - 1));
    this.accBits += bits;
    this.grow(4);
    while (this.accBits >= 8) {
      this.accBits -= 8;
      this.buf[this.pos++] = (this.acc >>> this.accBits) & 0xff;
    }
    this.acc &= (1 << this.accBits) - 1;
  }

  /**
   * FLAC-Rice-Quotient: `zeros` **Nullen**, abgeschlossen durch eine **1**
   * (RFC 9639 §9.2.7.1 – nicht das übliche Unary mit Einsen).
   */
  writeUnary(zeros: number): void {
    if (zeros >= 8 && this.accBits === 0) {
      // Schneller Pfad: ganze Nullbytes direkt in den Puffer.
      const full = zeros >> 3;
      this.grow(full + 1);
      this.buf.fill(0, this.pos, this.pos + full);
      this.pos += full;
      zeros &= 7;
    }
    while (zeros >= 8) {
      this.writeBits(0, 8);
      zeros -= 8;
    }
    if (zeros > 0) this.writeBits(0, zeros);
    this.writeBits(1, 1);
  }

  alignToByte(): void {
    if (this.accBits > 0) this.writeBits(0, 8 - this.accBits);
  }

  get byteLength(): number {
    return this.pos;
  }

  writeBytes(bytes: Uint8Array): void {
    this.alignToByte();
    this.grow(bytes.length);
    this.buf.set(bytes, this.pos);
    this.pos += bytes.length;
  }

  toUint8Array(): Uint8Array {
    this.alignToByte();
    return this.buf.slice(0, this.pos);
  }
}

/* ------------------------------------------------------------------ */
/* CRC                                                                 */
/* ------------------------------------------------------------------ */

const CRC8_TABLE = (() => {
  const t = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let b = 0; b < 8; b++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    t[i] = crc;
  }
  return t;
})();

function crc8(bytes: Uint8Array, from = 0, to = bytes.length): number {
  let crc = 0;
  for (let i = from; i < to; i++) crc = CRC8_TABLE[(crc ^ bytes[i]) & 0xff];
  return crc;
}

const CRC16_TABLE = (() => {
  const t = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x8005) & 0xffff : (crc << 1) & 0xffff;
    t[i] = crc;
  }
  return t;
})();

export function flacCrc16(bytes: Uint8Array, from = 0, to = bytes.length): number {
  let crc = 0;
  for (let i = from; i < to; i++) crc = ((crc << 8) & 0xffff) ^ CRC16_TABLE[((crc >> 8) ^ bytes[i]) & 0xff];
  return crc;
}

export { crc8 as flacCrc8 };

/* ------------------------------------------------------------------ */
/* Hilfsfunktionen                                                     */
/* ------------------------------------------------------------------ */

/** UTF-8-artige Kodierung der Frame-Nummer (FLAC-Spezifikation). */
function utf8CodedNumber(n: number): Uint8Array {
  if (n < 0x80) return Uint8Array.of(n);
  if (n < 0x800) return Uint8Array.of(0xc0 | (n >> 6), 0x80 | (n & 0x3f));
  if (n < 0x10000) return Uint8Array.of(0xe0 | (n >> 12), 0x80 | ((n >> 6) & 0x3f), 0x80 | (n & 0x3f));
  if (n < 0x200000)
    return Uint8Array.of(
      0xf0 | (n >> 18),
      0x80 | ((n >> 12) & 0x3f),
      0x80 | ((n >> 6) & 0x3f),
      0x80 | (n & 0x3f),
    );
  return Uint8Array.of(
    0xf8 | (n >> 24),
    0x80 | ((n >> 18) & 0x3f),
    0x80 | ((n >> 12) & 0x3f),
    0x80 | ((n >> 6) & 0x3f),
    0x80 | (n & 0x3f),
  );
}

function quantize(channel: Float32Array, bitDepth: number): Int32Array {
  const peak = Math.pow(2, bitDepth - 1);
  const out = new Int32Array(channel.length);
  for (let i = 0; i < channel.length; i++) {
    const v = channel[i];
    const clamped = v > 1 ? 1 : v < -1 ? -1 : v;
    // Symmetrisch auf [-peak, peak-1] runden (kein Clipping-Überlauf).
    const q = Math.round(clamped * peak);
    out[i] = q > peak - 1 ? peak - 1 : q < -peak ? -peak : q;
  }
  return out;
}

/** Fixed-Prädiktor-Residuen für Ordnung `order` (0…4). */
function fixedResiduals(x: Int32Array, order: number): Int32Array {
  const n = x.length;
  const out = new Int32Array(n - order);
  for (let i = order; i < n; i++) {
    switch (order) {
      case 0:
        out[i] = x[i];
        break;
      case 1:
        out[i - 1] = x[i] - x[i - 1];
        break;
      case 2:
        out[i - 2] = x[i] - 2 * x[i - 1] + x[i - 2];
        break;
      case 3:
        out[i - 3] = x[i] - 3 * x[i - 1] + 3 * x[i - 2] - x[i - 3];
        break;
      default:
        out[i - 4] = x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4];
        break;
    }
  }
  return out;
}

interface ChosenCoding {
  order: number;
  residuals: Int32Array;
  /** Rice-Parameter (0…14) oder `verbatim` = Escape-Kodierung mit 31 Bit. */
  k: number;
  verbatim: boolean;
}

/** Zigzag-Faltung als 32-Bit-Ganzzahl (kein Math.pow in heißen Schleifen). */
const foldInt = (v: number): number => (v >= 0 ? v << 1 : (-v << 1) - 1);

/** Bitbedarf für einen Rice-Parameter (exakt, ganzzahlig). */
function riceBits(folded: Int32Array, k: number): number {
  let bits = folded.length * (1 + k);
  const shift = k;
  for (let i = 0; i < folded.length; i++) bits += folded[i] >>> shift;
  return bits;
}

/** Wählt Ordnung und Kodierung mit der kleinsten Bitmenge. */
function chooseCoding(x: Int32Array): ChosenCoding {
  const maxOrder = Math.min(MAX_FIXED_ORDER, x.length - 1);
  let best: ChosenCoding | null = null;
  let bestBits = Number.POSITIVE_INFINITY;

  for (let order = 0; order <= maxOrder; order++) {
    const residuals = fixedResiduals(x, order);
    if (residuals.length === 0) continue;

    // Faltung einmal berechnen, Summe für die k-Vorhersage mitnehmen.
    const folded = new Int32Array(residuals.length);
    let sum = 0;
    for (let i = 0; i < residuals.length; i++) {
      const u = foldInt(residuals[i]);
      folded[i] = u;
      sum += u;
    }
    const mean = sum / residuals.length;
    const guess = mean <= 0 ? 0 : Math.min(14, Math.max(0, Math.round(Math.log2(mean))));

    let k = 0;
    let riceBest = Number.POSITIVE_INFINITY;
    for (let c = 0; c < 5; c++) {
      const candidate = c === 0 ? guess : c === 1 ? guess - 1 : c === 2 ? guess + 1 : c === 3 ? 0 : 14;
      if (candidate < 0 || candidate > 14) continue;
      const bits = riceBits(folded, candidate);
      if (bits < riceBest) {
        riceBest = bits;
        k = candidate;
      }
    }
    const verbatimBits = residuals.length * 31;

    if (verbatimBits < riceBest && verbatimBits < bestBits) {
      best = { order, residuals, k: 0, verbatim: true };
      bestBits = verbatimBits;
    } else if (riceBest < bestBits) {
      best = { order, residuals, k, verbatim: false };
      bestBits = riceBest;
    }
  }

  if (!best) throw new Error("FLAC: keine gültige Kodierung gefunden.");
  return best;
}

function writeSubframe(bw: BitWriter, x: Int32Array, bitDepth: number): void {
  const { order, residuals, k, verbatim } = chooseCoding(x);

  bw.writeBits(0, 1); // Zero-Padding
  bw.writeBits(0b001000 + order, 6); // Subframe-Typ: Fixed-Prädiktor
  bw.writeBits(0, 1); // keine verschenkten Bits ("wasted bits")

  // Warmup-Samples als vorzeichenbehaftete Werte
  const mask = (1 << bitDepth) - 1;
  for (let i = 0; i < order; i++) bw.writeBits(x[i] & mask, bitDepth);

  // Restkodierung: Methode 0 (4-Bit-Rice-Parameter), Partitionsordnung 0
  bw.writeBits(0b00, 2);
  bw.writeBits(0, 4);

  if (verbatim) {
    // Escape (0b1111) → Restwerte als 31-Bit-Zweierkomplement (max. Breite laut Spec)
    bw.writeBits(0b1111, 4);
    bw.writeBits(31, 5);
    for (let i = 0; i < residuals.length; i++) bw.writeBits(residuals[i] & 0x7fffffff, 31);
    return;
  }

  bw.writeBits(k, 4);
  if (k === 0) {
    for (let i = 0; i < residuals.length; i++) bw.writeUnary(foldInt(residuals[i]));
  } else {
    const maskK = (1 << k) - 1;
    for (let i = 0; i < residuals.length; i++) {
      const u = foldInt(residuals[i]);
      bw.writeUnary(u >>> k);
      bw.writeBits(u & maskK, k);
    }
  }
}

/* ------------------------------------------------------------------ */
/* STREAMINFO                                                          */
/* ------------------------------------------------------------------ */

function writeStreamInfo(
  bw: BitWriter,
  opts: {
    sampleRate: number;
    channels: number;
    bitDepth: number;
    totalSamples: number;
    minBlockSize: number;
    maxBlockSize: number;
  },
): void {
  bw.writeBits(1, 1); // letzter Metadaten-Block
  bw.writeBits(0, 7); // Typ 0 = STREAMINFO
  bw.writeBits(34, 24); // Länge

  // Wichtig für strenge Decoder (libFLAC/lib sndfile): min/max müssen die
  // tatsächlich vorkommenden Blockgrößen abdecken – der letzte Frame ist
  // häufig kleiner als die Blockgröße.
  bw.writeBits(opts.minBlockSize, 16);
  bw.writeBits(opts.maxBlockSize, 16);
  bw.writeBits(0, 24); // minimale Frame-Größe (unbekannt)
  bw.writeBits(0, 24); // maximale Frame-Größe (unbekannt)
  bw.writeBits(opts.sampleRate, 20);
  bw.writeBits(opts.channels - 1, 3);
  bw.writeBits(opts.bitDepth - 1, 5);
  // 36 Bit Gesamtzahl der Samples
  bw.writeBits(Math.floor(opts.totalSamples / 0x10000000), 8);
  bw.writeBits(opts.totalSamples % 0x10000000, 28);
  // MD5 der unkodierten Daten: laut Spezifikation optional, hier nicht berechnet
  for (let i = 0; i < 16; i++) bw.writeBits(0, 8);
}

/* ------------------------------------------------------------------ */
/* Öffentliche API                                                     */
/* ------------------------------------------------------------------ */

export interface FlacEncodeOptions {
  bitDepth?: 16 | 24;
  blockSize?: number;
}

export interface FlacResult {
  bytes: Uint8Array;
  blockSize: number;
  frames: number;
}

/**
 * Kern-Encoder als Generator: gibt nach jedem Frame-Paket den Fortschritt
 * (0…1) zurück, damit die UI zwischen den Blöcken bleiben kann.
 */
function* flacEncoder(
  channels: Float32Array[],
  sampleRate: number,
  options: FlacEncodeOptions,
): Generator<number, FlacResult, void> {
  const bitDepth = options.bitDepth ?? 24;
  const blockSize = options.blockSize ?? 4096;
  const channelCount = channels.length;
  if (channelCount < 1 || channelCount > 2) {
    throw new Error("FLAC-Export unterstützt 1 (Mono) oder 2 (Stereo) Kanäle.");
  }
  const totalSamples = channels[0]?.length ?? 0;
  if (totalSamples === 0) throw new Error("FLAC-Export ohne Audiodaten.");

  const pcm = channels.map((c) => quantize(c, bitDepth));

  const lastBlock = totalSamples % blockSize;
  const minBlockSize = lastBlock > 0 ? Math.min(blockSize, lastBlock) : blockSize;
  const maxBlockSize = blockSize;

  const bw = new BitWriter(Math.max(1 << 16, Math.ceil(totalSamples / blockSize) * 256));
  bw.writeBytes(Uint8Array.of(0x66, 0x4c, 0x61, 0x43)); // "fLaC"
  writeStreamInfo(bw, {
    sampleRate,
    channels: channelCount,
    bitDepth,
    totalSamples,
    minBlockSize,
    maxBlockSize,
  });

  const totalFrames = Math.ceil(totalSamples / blockSize);
  let frameIndex = 0;
  let offset = 0;
  while (offset < totalSamples) {
    const n = Math.min(blockSize, totalSamples - offset);
    const channelBlocks = pcm.map((c) => c.subarray(offset, offset + n));

    // --- Frame-Header aufbauen (eigener Puffer wegen CRC-8) ---
    const hbw = new BitWriter(32);
    hbw.writeBits(0b11111111111110, 14); // Sync
    hbw.writeBits(0, 1); // Reserved
    hbw.writeBits(0, 1); // Blocking-Strategie: fester Block → Frame-Nummer
    // Standard-Blockgrößen nur bei exakter Übereinstimmung verwenden – sonst
    // 16-Bit-Nachlauf (Code 0b0111). Eine "krumme" Größe wie 2816 darf nicht
    // auf den nächstliegenden Standardcode gerundet werden.
    const stdBlockCode = (() => {
      if (n === 192) return 0b0001;
      for (let code = 0b0010; code <= 0b0101; code++) if (n === 576 * Math.pow(2, code - 2)) return code;
      for (let code = 0b1000; code <= 0b1111; code++) if (n === 256 * Math.pow(2, code - 8)) return code;
      return -1;
    })();
    if (stdBlockCode >= 0) hbw.writeBits(stdBlockCode, 4);
    else hbw.writeBits(0b0111, 4);
    const srCode = SAMPLE_RATE_CODES[sampleRate];
    if (srCode !== undefined) {
      hbw.writeBits(srCode, 4);
    } else if (sampleRate % 10 === 0 && sampleRate / 10 < 0x10000) {
      hbw.writeBits(14, 4); // 16 Bit in Zehntel-Hz
    } else if (sampleRate < 0x10000) {
      hbw.writeBits(13, 4); // 16 Bit in Hz
    } else {
      hbw.writeBits(0, 4); // aus STREAMINFO
    }
    hbw.writeBits(channelCount - 1, 4); // unabhängige Kanäle
    hbw.writeBits(bitDepth === 16 ? 4 : 6, 3); // 16 → 0b100, 24 → 0b110
    hbw.writeBits(0, 1); // Reserved
    hbw.writeBytes(utf8CodedNumber(frameIndex));
    if (stdBlockCode < 0) hbw.writeBits(n - 1, 16); // Blockgröße (Code 0b0111)
    if (srCode === undefined) {
      if (sampleRate % 10 === 0 && sampleRate / 10 < 0x10000) hbw.writeBits(sampleRate / 10, 16);
      else if (sampleRate < 0x10000) hbw.writeBits(sampleRate, 16);
    }
    const headerBytes = hbw.toUint8Array();

    // Frame-Puffer: Header + Subframes + Padding, dann CRC-16
    const fbw = new BitWriter(n * Math.max(1, channelCount) * 4 + 64);
    fbw.writeBytes(headerBytes);
    fbw.writeBytes(Uint8Array.of(crc8(headerBytes)));
    for (const block of channelBlocks) writeSubframe(fbw, block, bitDepth);
    const frameBody = fbw.toUint8Array();
    const crc = flacCrc16(frameBody);
    bw.writeBytes(frameBody);
    bw.writeBytes(Uint8Array.of((crc >> 8) & 0xff, crc & 0xff));

    offset += n;
    frameIndex++;
    if (frameIndex % 4 === 0) yield frameIndex / totalFrames;
  }

  return { bytes: bw.toUint8Array(), blockSize, frames: frameIndex };
}

/**
 * Kodiert Float32-Kanäle (−1…+1) verlustfrei als native FLAC-Datei.
 * Die Quantisierung entspricht der WAV-Ausgabe (identische Rundung).
 */
export function encodeFlac(
  channels: Float32Array[],
  sampleRate: number,
  options: FlacEncodeOptions = {},
): FlacResult {
  const gen = flacEncoder(channels, sampleRate, options);
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

/**
 * Wie `encodeFlac`, gibt aber zwischen den Blöcken an den Browser ab
 * (kein Einfrieren der Oberfläche bei langen Tracks) und meldet Fortschritt.
 */
export async function encodeFlacAsync(
  channels: Float32Array[],
  sampleRate: number,
  options: FlacEncodeOptions = {},
  onProgress?: (fraction: number) => void,
): Promise<FlacResult> {
  const gen = flacEncoder(channels, sampleRate, options);
  let step = gen.next();
  while (!step.done) {
    onProgress?.(step.value);
    await new Promise((resolve) => setTimeout(resolve, 0));
    step = gen.next();
  }
  onProgress?.(1);
  return step.value;
}

/** Bequeme Hülle für den Download. */
export function encodeFlacBlob(
  channels: Float32Array[],
  sampleRate: number,
  options: FlacEncodeOptions = {},
): Blob {
  const { bytes } = encodeFlac(channels, sampleRate, options);
  return new Blob([bytes as unknown as BlobPart], { type: "audio/flac" });
}
