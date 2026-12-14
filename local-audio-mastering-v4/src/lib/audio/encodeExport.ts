/**
 * Komprimierter Export: FLAC (verlustfrei), OGG Vorbis und MP3 – vollständig lokal,
 * WASM-basiert, ohne Cloud und ohne KI.
 *
 * Verwendete Bibliotheken (alle mit permissiver Lizenz, Details in THIRD_PARTY_LICENSES.md):
 *  - @audio/encode-flac  MIT + BSD-3-Clause (libFLAC via libflac.js, WASM inline)
 *  - @audio/encode-ogg   MIT + BSD-3-Clause (libvorbis via wasm-media-encoders)
 *  - @audio/encode-mp3   MIT + LGPL-2.0-or-later (LAME) + Apache-2.0 (@swc/helpers)
 *    → MP3 wird als separates Modul dynamisch geladen; die LGPL-Komponente bleibt
 *      unverändert als eigenständige WASM-Datei austauschbar (siehe THIRD_PARTY_LICENSES.md).
 *
 * Alle drei Encoder laufen in Node und im Browser identisch (WASM), daher offline testbar.
 */
import { resampleHighQuality } from "./dsp";

export type ExportFormat = "wav" | "flac" | "ogg" | "mp3";

export interface EncodeExportOptions {
  /** FLAC: 16 oder 24 Bit (Standard 24). */
  bitDepth?: 16 | 24;
  /** OGG Vorbis: VBR-Qualität −1..10 (Standard 6 ≈ 192 kbps). */
  oggQuality?: number;
  /** MP3: CBR-Bitrate in kbps (Standard 320). */
  mp3Bitrate?: number;
}

export interface EncodedExport {
  blob: Blob;
  format: "flac" | "ogg" | "mp3";
  mime: string;
  ext: string;
  bytes: number;
  /** Hinweis für die Oberfläche (z. B. wenn MP3 auf 48 kHz limitiert wurde). */
  note?: string;
}

/** Blockgröße beim Füttern der Encoder (Frames). Hält den Speicherbedarf klein. */
const CHUNK = 32768;

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

function normalizeChannels(channels: Float32Array[]): Float32Array[] {
  if (channels.length === 0) throw new Error("Keine Audiokanäle vorhanden.");
  if (channels.length > 2) return channels.slice(0, 2);
  return channels;
}

/**
 * Kodiert die übergebenen Float32-Kanäle (mono/stereo, bereits gemastert & resampelt)
 * in das gewünschte komprimierte Format.
 */
export async function encodeCompressed(
  channels: Float32Array[],
  sampleRate: number,
  format: "flac" | "ogg" | "mp3",
  opts: EncodeExportOptions = {},
): Promise<EncodedExport> {
  const chans = normalizeChannels(channels);
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error("Ungültige Sample-Rate.");
  const frames = chans[0].length;
  if (frames === 0) throw new Error("Leeres Audiomaterial.");

  if (format === "flac") {
    const bitDepth = opts.bitDepth === 16 ? 16 : 24;
    const { default: flac } = await import("@audio/encode-flac");
    const enc = await flac({ sampleRate, channels: chans.length as 1 | 2, bitDepth, compression: 5, frames });
    const parts: Uint8Array[] = [];
    let head: Uint8Array | null | undefined = null;
    try {
      for (let s = 0; s < frames; s += CHUNK) {
        const end = Math.min(frames, s + CHUNK);
        parts.push(enc.encode(chans.map((c) => c.subarray(s, end))));
      }
      parts.push(enc.flush());
      // head() liefert die finalen ersten 42 Bytes (STREAMINFO mit Gesamtlänge/MD5) –
      // sie werden ÜBER den Anfang geschrieben (nicht vorangestellt!), siehe README.
      // Wichtig: VOR free() abrufen.
      head = enc.head?.();
    } finally {
      enc.free();
    }
    const bytes = concatBytes(parts);
    if (head) bytes.set(head.subarray(0, Math.min(head.length, bytes.length)), 0);
    return {
      blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: "audio/flac" }),
      format: "flac", mime: "audio/flac", ext: "flac", bytes: bytes.length,
    };
  }

  if (format === "ogg") {
    const quality = Math.max(-1, Math.min(10, opts.oggQuality ?? 6));
    const { default: ogg } = await import("@audio/encode-ogg");
    const enc = await ogg({ sampleRate, channels: chans.length as 1 | 2, quality });
    const parts: Uint8Array[] = [];
    try {
      for (let s = 0; s < frames; s += CHUNK) {
        const end = Math.min(frames, s + CHUNK);
        parts.push(enc.encode(chans.map((c) => c.subarray(s, end))));
      }
      parts.push(enc.flush());
    } finally {
      enc.free();
    }
    const bytes = concatBytes(parts);
    return {
      blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: "audio/ogg" }),
      format: "ogg", mime: "audio/ogg", ext: "ogg", bytes: bytes.length,
    };
  }

  // MP3 (LAME): unterstützt 8–48 kHz Ausgabe; höhere Raten werden sauber auf 48 kHz resampelt.
  const { default: mp3 } = await import("@audio/encode-mp3");
  let work = chans;
  let sr = sampleRate;
  let note: string | undefined;
  if (sr > 48000) {
    work = chans.map((c) => resampleHighQuality(c, sr, 48000));
    sr = 48000;
    note = "MP3 ist auf 48 kHz limitiert – für diese Datei wurde auf 48 kHz resampelt.";
  }
  const bitrate = [64, 80, 96, 112, 128, 160, 192, 224, 256, 320].includes(opts.mp3Bitrate ?? 320)
    ? (opts.mp3Bitrate ?? 320)
    : 320;
  const enc = await mp3({ sampleRate: sr, channels: work.length as 1 | 2, bitrate, frames: work[0].length });
  const parts: Uint8Array[] = [];
  try {
    for (let s = 0; s < work[0].length; s += CHUNK) {
      const end = Math.min(work[0].length, s + CHUNK);
      parts.push(enc.encode(work.map((c) => c.subarray(s, end))));
    }
    parts.push(enc.flush());
    // head() liefert den finalen Info-/Xing-Rahmen (exakte Frame-/Byte-Zahlen, Gapless-Trim)
    // und wird ÜBER den Anfang geschrieben (nicht vorangestellt!).
    const head = enc.head?.();
    const bytes = concatBytes(parts);
    if (head) bytes.set(head.subarray(0, Math.min(head.length, bytes.length)), 0);
    return {
      blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: "audio/mpeg" }),
      format: "mp3", mime: "audio/mpeg", ext: "mp3", bytes: bytes.length, note,
    };
  } finally {
    enc.free();
  }
}

export const COMPRESSED_FORMATS: { id: "flac" | "ogg" | "mp3"; label: string; hint: string }[] = [
  { id: "flac", label: "FLAC", hint: "Verlustfrei komprimiert (16/24 Bit, ca. 50–60 % der WAV-Größe)" },
  { id: "ogg", label: "OGG Vorbis", hint: "Verlustbehaftet, VBR-Qualität 6 (≈ 192 kbps)" },
  { id: "mp3", label: "MP3", hint: "Verlustbehaftet, 320 kbps CBR (max. 48 kHz)" },
];
