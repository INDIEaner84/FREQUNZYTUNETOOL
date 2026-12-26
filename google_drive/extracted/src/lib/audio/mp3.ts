/**
 * Optionaler MP3-Export über LAME (LGPL-2.1) – bewusst **nicht** Teil des Bundles.
 *
 * Warum so? Kein Browser kann MP3 kodieren (`AudioEncoder.isConfigSupported` →
 * `false`), es ginge nur über LAME. LAME ist LGPL, dieses Projekt wird aber ohne
 * Copyleft-Bindung ausgeliefert. Deshalb:
 *
 *  - Das Repo enthält **keinen** LAME-Code.
 *  - Wer MP3 braucht, legt die Datei einmalig lokal ab:
 *        node tools/fetch-lame.mjs
 *    → `public/vendor/lame.min.js` (in `.gitignore`)
 *  - Die App lädt sie zur Laufzeit dynamisch nach (`import(…)`), prüft vorher
 *    per HEAD-Request, ob sie vorhanden ist, und blendet den MP3-Eintrag sonst
 *    gar nicht erst ein.
 *
 * Da der Encoder als eigene, austauschbare Datei vorliegt, ist die
 * LGPL-Anforderung „Bibliothek ersetzbar“ erfüllt.
 */

/** Von LAME/MPEG-1/2/2.5 unterstützte Sampleraten. */
const MP3_SAMPLE_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

/** Pfad relativ zum App-Root (funktioniert auch bei Deployment in einem Unterpfad). */
const VENDOR_FILE = "vendor/lame.min.js";

/**
 * absolute URL der Encoder-Datei. Im Browser gegen `document.baseURI` aufgelöst
 * (nicht gegen dieses Modul!), in Node/Tests gegen das Arbeitsverzeichnis.
 */
function vendorUrl(): string {
  if (typeof document !== "undefined" && document.baseURI) {
    return new URL(VENDOR_FILE, document.baseURI).href;
  }
  return new URL(`public/${VENDOR_FILE}`, `file://${process.cwd().replace(/\\/g, "/")}/`).href;
}

export const MP3_VENDOR_URL = VENDOR_FILE;

/** Ab dieser Bitrate ist der hörbare Unterschied zu verlustfrei vernachlässigbar. */
export const MP3_DEFAULT_BITRATE = 320;

export type Mp3Availability =
  | { available: true; url: string }
  | { available: false; reason: string };

interface LameEncoder {
  encodeBuffer(left: Int16Array, right?: Int16Array): Uint8Array;
  flush(): Uint8Array;
}

interface LameModule {
  Mp3Encoder?: new (channels: number, sampleRate: number, kbps: number) => LameEncoder;
  default?: { Mp3Encoder?: new (channels: number, sampleRate: number, kbps: number) => LameEncoder };
}

let cached: { url: string; ctor: new (channels: number, sampleRate: number, kbps: number) => LameEncoder } | null =
  null;

/**
 * Prüft, ob der optionale Encoder lokal vorliegt. Es wird nur ein HEAD-Request
 * auf die Datei gemacht – kein Netzwerk zu Dritten.
 */
export async function detectMp3Encoder(url: string = vendorUrl()): Promise<Mp3Availability> {
  if (cached) return { available: true, url: cached.url };
  if (typeof fetch !== "function") return { available: false, reason: "fetch nicht verfügbar" };
  try {
    const res = await fetch(url, { method: "HEAD", cache: "no-store" });
    if (!res.ok) {
      return {
        available: false,
        reason: `MP3-Encoder nicht installiert (${VENDOR_FILE} fehlt) – node tools/fetch-lame.mjs`,
      };
    }
    return { available: true, url: MP3_VENDOR_URL };
  } catch {
    return {
      available: false,
      reason: `MP3-Encoder nicht erreichbar (${VENDOR_FILE}) – node tools/fetch-lame.mjs`,
    };
  }
}

/** Lädt LAME einmalig dynamisch (bewusst kein statischer Import → kein LGPL-Code im Bundle). */
async function loadEncoder(): Promise<new (channels: number, sampleRate: number, kbps: number) => LameEncoder> {
  if (cached) return cached.ctor;
  const url = vendorUrl();
  const mod = (await import(/* @vite-ignore */ url)) as LameModule;
  const ctor = mod.Mp3Encoder ?? mod.default?.Mp3Encoder;
  if (!ctor) throw new Error("MP3-Encoder geladen, aber keine Mp3Encoder-Klasse gefunden.");
  cached = { url: MP3_VENDOR_URL, ctor };
  return ctor;
}

/** Nächstgelegene von MP3 unterstützte Samplerate (MP3 kennt kein 96 kHz). */
export function resolveMp3SampleRate(sampleRate: number): number {
  if (MP3_SAMPLE_RATES.includes(sampleRate)) return sampleRate;
  let best = MP3_SAMPLE_RATES[0];
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const rate of MP3_SAMPLE_RATES) {
    const delta = Math.abs(Math.log2(rate / sampleRate));
    if (delta < bestDelta) {
      bestDelta = delta;
      best = rate;
    }
  }
  return best;
}

/** Float32 (−1…+1) → Int16 mit Clipping; identische Rundung wie WAV/FLAC. */
export function toInt16(channel: Float32Array): Int16Array {
  const out = new Int16Array(channel.length);
  for (let i = 0; i < channel.length; i++) {
    const v = channel[i] > 1 ? 1 : channel[i] < -1 ? -1 : channel[i];
    const q = Math.round(v * 32767);
    out[i] = q > 32767 ? 32767 : q < -32768 ? -32768 : q;
  }
  return out;
}

export interface Mp3Options {
  /** 32…320 kbit/s, Standard 320. */
  bitrateKbps?: number;
}

/**
 * Kodiert Float32-Kanäle als MP3. Mono (1 Kanal) und Stereo (2 Kanäle) werden
 * unterstützt; mehr Kanäle müssen vorher heruntergemischt werden.
 * Arbeitet blockweise mit `await`, damit die Oberfläche bedienbar bleibt.
 */
export async function encodeMp3Async(
  channels: Float32Array[],
  sampleRate: number,
  options: Mp3Options = {},
  onProgress?: (fraction: number) => void,
): Promise<Uint8Array> {
  if (channels.length < 1 || channels.length > 2) {
    throw new Error("MP3-Export unterstützt 1 (Mono) oder 2 (Stereo) Kanäle.");
  }
  const bitrate = options.bitrateKbps ?? MP3_DEFAULT_BITRATE;
  if (!MP3_SAMPLE_RATES.includes(sampleRate)) {
    throw new Error(
      `MP3 unterstützt ${sampleRate} Hz nicht – vorher auf ${resolveMp3SampleRate(sampleRate)} Hz resampeln.`,
    );
  }

  const Encoder = await loadEncoder();
  const encoder = new Encoder(channels.length, sampleRate, bitrate);

  const left = toInt16(channels[0]);
  const right = channels.length === 2 ? toInt16(channels[1]) : undefined;
  const blockSize = 1152; // ein MP3-Frame
  const total = left.length;
  const chunks: Uint8Array[] = [];

  for (let offset = 0; offset < total; offset += blockSize) {
    const l = left.subarray(offset, Math.min(offset + blockSize, total));
    const r = right?.subarray(offset, Math.min(offset + blockSize, total));
    const out = r ? encoder.encodeBuffer(l, r) : encoder.encodeBuffer(l);
    if (out.length > 0) chunks.push(out);
    // Alle 64 Frames (~1,7 s Audio) an den Browser abgeben.
    if (offset % (blockSize * 64) === 0) {
      onProgress?.(offset / total);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  const tail = encoder.flush();
  if (tail.length > 0) chunks.push(tail);
  onProgress?.(1);

  const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
  const bytes = new Uint8Array(totalLength);
  let pos = 0;
  for (const c of chunks) {
    bytes.set(c, pos);
    pos += c.length;
  }
  return bytes;
}

/** Nur zur Prüfung/Fortschritt: grobe Bitrate aus Dateigröße und Dauer. */
export function estimateBitrateKbps(bytes: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.round(((bytes * 8) / seconds) / 1000);
}
