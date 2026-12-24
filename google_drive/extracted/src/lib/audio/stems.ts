/**
 * Stem-Trennung ohne KI: Bänder + Phantommitte.
 *
 * Was hier *tatsächlich* passiert (und was nicht):
 *  - Drei Frequenzbänder über Linkwitz-Riley-Filter 4. Ordnung (zwei kaskadierte
 *    Butterworth-Biquads, Q = 0,7071), Standard-Crossover 180 Hz / 4 kHz.
 *  - Zusätzlich Center/Side-Zerlegung (M/S): die Phantommitte (Stimme, Bassdrum,
 *    Snare) und die Seiten (Gitarren, Flächen, Rauminformation).
 *  - Es findet **keine** neuronale Quellentrennung statt. Zwei Instrumente im
 *    selben Band bleiben zusammen – das ist Physik, keine Schwäche der Umsetzung.
 *    Deshalb heißt die Funktion „Band-/Center-Stems" und nicht „Vocal Remover".
 */

export type StemId = "bass" | "mid" | "high" | "center" | "side";

export interface StemDef {
  id: StemId;
  label: string;
  description: string;
}

export const STEM_DEFS: StemDef[] = [
  { id: "bass", label: "Bass", description: "Tiefband bis 180 Hz – Kick, Bassline, Sub" },
  { id: "mid", label: "Mitten", description: "180 Hz – 4 kHz – Stimme, Snare, Harmonik" },
  { id: "high", label: "Höhen", description: "ab 4 kHz – Hi-Hats, Becken, Luft" },
  { id: "center", label: "Center (Mitte)", description: "Phantommitte (L+R)/2 – Stimme, Kick, Snare" },
  { id: "side", label: "Seiten (L−R)", description: "Differenzsignal – Gitarren, Flächen, Raum" },
];

export interface StemOptions {
  /** Crossover-Frequenzen in Hz (Tiefband/Mitten, Mitten/Höhen). */
  crossovers?: [number, number];
}

/** Butterworth-Biquad (RBJ) – Koeffizienten für Tief-/Hochpass. */
function biquadCoeffs(kind: "lowpass" | "highpass", freq: number, sampleRate: number, q = Math.SQRT1_2) {
  const w0 = (2 * Math.PI * Math.min(freq, sampleRate * 0.49)) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = kind === "lowpass" ? (1 - cos) / 2 : (1 + cos) / 2;
  const b1 = kind === "lowpass" ? 1 - cos : -(1 + cos);
  const b2 = b0;
  const a0 = 1 + alpha;
  return {
    b0: b0 / a0, b1: b1 / a0, b2: b2 / a0,
    a1: (-2 * cos) / a0, a2: (1 - alpha) / a0,
  };
}

/** Wendet einen Biquad (Direct Form I) auf ein Signal an – rückgabefest, ohne Allokation im Loop. */
function applyBiquad(
  input: Float32Array,
  kind: "lowpass" | "highpass",
  freq: number,
  sampleRate: number,
): Float32Array {
  const { b0, b1, b2, a1, a2 } = biquadCoeffs(kind, freq, sampleRate);
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y0;
    x2 = x1; x1 = x0;
    y2 = y1; y1 = y0;
  }
  return out;
}

/** Linkwitz-Riley 4. Ordnung = zwei kaskadierte Butterworth-Filter. */
function lr4(input: Float32Array, kind: "lowpass" | "highpass", freq: number, sampleRate: number): Float32Array {
  return applyBiquad(applyBiquad(input, kind, freq, sampleRate), kind, freq, sampleRate);
}

function addInto(target: Float32Array, src: Float32Array): void {
  for (let i = 0; i < target.length; i++) target[i] += src[i];
}

function scale(src: Float32Array, gain: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = src[i] * gain;
  return out;
}

/**
 * Zerlegt Stereo-/Mono-Kanäle in Band- und Center/Side-Stems.
 * Mono-Material hat keinen Seitenanteil (das Ergebnis ist dann ehrlich leer).
 */
export function splitStems(channels: Float32Array[], sampleRate: number, opts: StemOptions = {}): Record<StemId, Float32Array[]> {
  const [c1, c2] = opts.crossovers ?? [180, 4000];
  const src = channels.length > 0 ? channels : [new Float32Array(0)];
  const left = src[0];
  const right = src.length > 1 ? src[1] : src[0];
  const len = left.length;

  const perChannel = (ch: Float32Array) => {
    const low = lr4(ch, "lowpass", c1, sampleRate);
    const rest = lr4(ch, "highpass", c1, sampleRate);
    const mid = lr4(rest, "lowpass", c2, sampleRate);
    const high = lr4(rest, "highpass", c2, sampleRate);
    return { low, mid, high };
  };

  const l = perChannel(left);
  const r = perChannel(right);
  const stereo = src.length > 1;

  const bass = stereo ? [l.low, r.low] : [l.low];
  const mid = stereo ? [l.mid, r.mid] : [l.mid];
  const high = stereo ? [l.high, r.high] : [l.high];

  const centerCh = new Float32Array(len);
  const sideL = new Float32Array(len);
  const sideR = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const m = (left[i] + right[i]) * 0.5;
    const s = (left[i] - right[i]) * 0.5;
    centerCh[i] = m;
    sideL[i] = s;
    sideR[i] = -s;
  }

  return {
    bass,
    mid,
    high,
    // Center liegt als Phantommitte in beiden Kanälen an (mono-kompatibel).
    center: stereo ? [centerCh, centerCh] : [left],
    // Seiten: L−R auf links, invertiert auf rechts → bei Mono-Summierung auslöschfrei.
    side: stereo ? [sideL, sideR] : [new Float32Array(len)],
  };
}

/** RMS eines Stem-Sets (für Pegel-Anzeige/Diagnose). */
export function stemRms(stem: Float32Array[]): number {
  let sum = 0, n = 0;
  for (const ch of stem) {
    for (let i = 0; i < ch.length; i++) { sum += ch[i] * ch[i]; n++; }
  }
  return n > 0 ? Math.sqrt(sum / n) : 0;
}

export { addInto, scale };
