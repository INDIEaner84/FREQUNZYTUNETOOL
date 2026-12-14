/**
 * Hochpräzise Frequenz-/Grundton-Analyse (Kammerton A4) und mathematisch exaktes
 * Umstimmen / Pitch-Shifting (z. B. 440 Hz → 432 Hz, frei einstellbar auf 0,01 Hz).
 *
 * Zwei echte, deterministische Verfahren (keine KI):
 *  1. Vari-Speed via 64-Tap-Blackman-Harris-Windowed-Sinc-Resampling:
 *     100 % phasenrein, keine Transienten-Verschmierung, mathematisch exaktes Verhältnis.
 *  2. Tempo-Lock via WSOLA (Waveform Similarity Overlap-Add) + Windowed-Sinc:
 *     erhält exakte BPM und Trackdauer, ändert ausschließlich die Tonhöhe.
 */
import { fft, hannWindow } from "./dsp";

export interface PartialPeak {
  hz: number;
  note: string;
  centsFrom440: number;
  relDb: number;
}

export interface TuningAlternate {
  /** Kammerton, der dasselbe Tonhöhen-Raster erklärt (z. B. Barock 415,30 Hz) */
  a4Hz: number;
  /** Cent-Abweichung relativ zu diesem Kammerton */
  cents: number;
  /** Abstand zum erkannten Kammerton in Halbtönen (±1 = Halbton, ±12 = Oktave) */
  semitones: number;
}

export interface TuningAnalysis {
  detectedA4Hz: number;
  offsetFrom440Cents: number;
  confidence: number;           // 0..1 Schärfe des Histogramm-Peaks
  fundamentalHz: number;
  fundamentalNote: string;
  topPartials: PartialPeak[];
  centHistogram: Float32Array;  // 200 Bins: [-50 .. +50) Cent (0,5-ct-Schritte) relativ zu detectedA4Hz
  peakCount: number;
  /**
   * Gleichwertige Kammerton-Interpretationen (Halbton-/Oktav-Ambiguität).
   * Die Analyse arbeitet über Tonhöhenklassen und kann daher nicht zwischen z. B.
   * A4 = 440 Hz und A4 = 415,30 Hz (Barock, exakt ein Halbton tiefer) unterscheiden.
   * Ist der Peak unscharf oder verrauscht, bleibt die Liste leer.
   */
  alternates: TuningAlternate[];
  /** true, wenn der Peak sehr scharf ist und daher nur das Raster, nicht der absolute Kammerton bestimmt ist */
  semitoneAmbiguous: boolean;
}

export interface TuningPreset {
  id: string;
  label: string;
  a4Hz: number;
  note: string;
  /** Kurzbeschreibung/Herkunft des Kammertons (Anzeige im Tooltip) */
  desc: string;
}

/**
 * Benannte Kammerton-Presets (A4). Abstand ≥ 0,3 Hz zwischen allen Einträgen, damit
 * `nearestGridPreset()` jeden Wert eindeutig zuordnen kann.
 * Hinweis: Ein separates 444-Hz-Preset fehlt bewusst – es läge nur 0,006 Hz neben dem
 * C5=528-Hz-Preset (A4 = 443,994 Hz = +15,65 ct; 444 Hz = +15,67 ct, praktisch identisch).
 */
export const TUNING_PRESETS: TuningPreset[] = [
  { id: "432", label: "432 Hz (Natur / Verdi)", a4Hz: 432.0, note: "−31,77 ct vs. 440 Hz", desc: "Naturton / Verdi-Stimmung, heute weit verbreitet" },
  { id: "440", label: "440 Hz (ISO 16 Standard)", a4Hz: 440.0, note: "0,00 ct Referenz", desc: "Internationaler Standard (ISO 16) seit 1955" },
  { id: "528", label: "443,99 Hz (C5 = 528 Hz)", a4Hz: 443.994, note: "+15,65 ct (528-Hz-C)", desc: "Solfeggio: C5 = 528 Hz (A4 ≈ 443,994 Hz)" },
  { id: "442", label: "442 Hz (Orchester)", a4Hz: 442.0, note: "+7,85 ct", desc: "Moderner Orchester-Kammerton (Berlin, Wien)" },
  { id: "415", label: "415,30 Hz (Barock)", a4Hz: 415.305, note: "−100,00 ct (−1 Halbton)", desc: "Historischer Barock-Kammerton, ca. einen Halbton tiefer" },
  { id: "429", label: "429,62 Hz (Schumann-Bezug)", a4Hz: 429.62, note: "−41,33 ct", desc: "Schumann-Resonanz-bezogener Kammerton" },
  { id: "421.6", label: "421,60 Hz (Klassik / Mozart)", a4Hz: 421.6, note: "−73,76 ct", desc: "Annäherung an die Mozart-/Klassik-Stimmung" },
  { id: "430.54", label: "430,54 Hz (Scientific)", a4Hz: 430.54, note: "−37,66 ct", desc: "C4 = 256 Hz · physikalischer Ton (Scientific Pitch)" },
  { id: "435", label: "435 Hz (Diapason normal)", a4Hz: 435.0, note: "−19,78 ct", desc: "Pariser Norm von 1859 (Diapason normal)" },
];

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function hzToMidi(hz: number, a4Hz = 440): number {
  return 69 + 12 * Math.log2(Math.max(hz, 1e-6) / a4Hz);
}

export function midiToHz(midi: number, a4Hz = 440): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

export function hzToNoteName(hz: number, a4Hz = 440): { note: string; midi: number; cents: number } {
  const exact = hzToMidi(hz, a4Hz);
  const nearest = Math.round(exact);
  const cents = (exact - nearest) * 100;
  const pc = ((nearest % 12) + 12) % 12;
  const oct = Math.floor(nearest / 12) - 1;
  return { note: `${NOTE_NAMES[pc]}${oct}`, midi: nearest, cents };
}

export function centsFromRatio(ratio: number): number {
  return 1200 * Math.log2(Math.max(ratio, 1e-6));
}

export function ratioFromCents(cents: number): number {
  return Math.pow(2, cents / 1200);
}

/* ---------------- Hochpräzise Kammerton- & Grundton-Analyse ---------------- */

export function analyzeTuning(channels: Float32Array[], sampleRate: number): TuningAnalysis {
  const n = channels[0].length;
  const chCount = channels.length;
  // Große FFT für feine Frequenzauflösung (≤ 2,7 Hz/Bin @ 44,1 kHz, + parabol. Interp.)
  const nfft = n >= 16384 ? 16384 : n >= 8192 ? 8192 : 4096;
  const win = hannWindow(nfft);
  const maxFrames = 48;
  const step = Math.max(nfft >> 1, Math.floor((n - nfft) / maxFrames));
  const re = new Float32Array(nfft);
  const im = new Float32Array(nfft);
  const avgMag = new Float64Array(nfft / 2 + 1);

  const histBins = 200; // [-50 .. +50) Cent → 0,5 Cent je Bin
  let frames = 0;
  let peakCount = 0;

  /** Tonale Peaks eines Frames: exakte Frequenz, Prominenz und Gewicht. */
  interface PeakHit { hz: number; weight: number; prominence: number }
  const hits: PeakHit[] = [];

  const minBin = Math.max(2, Math.floor((65 * nfft) / sampleRate));
  const maxBin = Math.min(nfft / 2 - 2, Math.ceil((3600 * nfft) / sampleRate));

  for (let off = 0; off + nfft <= n && frames < maxFrames; off += Math.max(1, step)) {
    re.fill(0); im.fill(0);
    for (let ch = 0; ch < chCount; ch++) {
      const x = channels[ch];
      for (let i = 0; i < nfft; i++) re[i] += (x[off + i] * win[i]) / chCount;
    }
    fft(re, im);

    const mag = new Float32Array(nfft / 2 + 1);
    let maxM = 0;
    for (let b = 0; b <= nfft / 2; b++) {
      const m = Math.sqrt(re[b] * re[b] + im[b] * im[b]);
      mag[b] = m;
      avgMag[b] += m;
      if (b >= minBin && b <= maxBin && m > maxM) maxM = m;
    }
    frames++;
    if (maxM < 1e-6) continue;

    // Lokale tonale Peaks mit parabolischer Log-Magnituden-Interpolation suchen
    const floor = maxM * 0.04;
    for (let b = minBin; b <= maxBin; b++) {
      const m0 = mag[b];
      if (m0 < floor) continue;
      const ml = mag[b - 1], mr = mag[b + 1];
      if (m0 <= ml || m0 < mr) continue;
      // Lokale Prominenz gegen ±5 Bins prüfen (filtert Rauschen aus)
      const bgN = (mag[Math.max(1, b - 5)] + mag[Math.min(nfft / 2, b + 5)]) * 0.5;
      if (m0 < bgN * 1.8) continue;

      // Parabolische Interpolation im Log-Raum (sehr genau für Hann-Fenster)
      const lL = Math.log(Math.max(ml, 1e-12));
      const l0 = Math.log(Math.max(m0, 1e-12));
      const lR = Math.log(Math.max(mr, 1e-12));
      const denom = lL - 2 * l0 + lR;
      const delta = Math.abs(denom) > 1e-12 ? 0.5 * (lL - lR) / denom : 0;
      const exactBin = b + Math.max(-0.5, Math.min(0.5, delta));
      const hz = (exactBin * sampleRate) / nfft;

      const weight = (m0 / maxM) * Math.min(4, m0 / Math.max(bgN, 1e-9));
      hits.push({ hz, weight, prominence: m0 / Math.max(bgN, 1e-9) });
      peakCount++;
    }
  }

  // Dominanter Grundton-Detektor: Hilfsfunktion für beliebigen Kammerton (inkl. Oktav-/Halbton-Auflösung)
  const topPartials = buildPartials(avgMag, minBin, maxBin, sampleRate, nfft, 440);
  const lowCandidates = topPartials.filter((p) => p.hz <= 600 && p.relDb > -10).sort((a, b) => a.hz - b.hz);
  const lowFundamental = lowCandidates[0] ?? topPartials[0];
  const fundamentalHz = lowFundamental?.hz ?? 0;

  // --- Referenz-Kammerton + Ambiguitätsprüfung (Oktave ±1200 ct / Halbton ±100 ct / Quinte ±700 ct) ---
  const scoreRef = (a4Ref: number) => {
    const h = new Float64Array(histBins);
    for (const hit of hits) {
      const midiExact = hzToMidi(hit.hz, a4Ref);
      let c = (midiExact - Math.round(midiExact)) * 100;
      if (c >= 50) c -= 100;
      if (c < -50) c += 100;
      const idx = Math.floor(((c + 50) / 100) * histBins) % histBins;
      h[(idx + histBins) % histBins] += hit.weight;
    }
    // zirkuläre Gauß-Glättung
    const sm = new Float32Array(histBins);
    const sigma = 2.0;
    let tot = 0;
    for (let i = 0; i < histBins; i++) {
      let s = 0;
      for (let k = -6; k <= 6; k++) {
        const w = Math.exp(-(k * k) / (2 * sigma * sigma));
        s += h[(i + k + histBins) % histBins] * w;
      }
      sm[i] = s;
      tot += s;
    }
    let bi = 100, bv = 0;
    for (let i = 0; i < histBins; i++) if (sm[i] > bv) { bv = sm[i]; bi = i; }
    const pv = sm[(bi - 1 + histBins) % histBins], nv = sm[(bi + 1) % histBins];
    const d2 = pv - 2 * bv + nv;
    const sub = Math.abs(d2) > 1e-12 ? 0.5 * (pv - nv) / d2 : 0;
    let refined = bi + Math.max(-0.5, Math.min(0.5, sub));
    if (refined < 0) refined += histBins;
    if (refined >= histBins) refined -= histBins;
    const c0 = ((refined + 0.5) / histBins) * 100 - 50;
    let near = 0;
    for (let k = -6; k <= 6; k++) near += sm[(bi + k + histBins) % histBins];
    let totalH = tot;
    const peakiness = totalH > 1e-9 ? near / totalH : 0;
    return { a4: a4Ref * Math.pow(2, c0 / 1200), cents: c0, hist: sm, total: totalH, peakiness, near, bestIdx: bi, bestVal: bv };
  };

  const base = scoreRef(440);
  const smooth = base.hist;
  const totalH = base.total;
  const offsetCents = totalH > 1e-9 ? base.cents : 0;
  const detectedA4Hz = base.a4;
  const basePeakFrac = totalH > 1e-9 ? base.peakiness : 0;

  // Halbton-/Oktav-Ambiguität: Jeder Kammerton cand = detectedA4 · 2^(k/12) beschreibt
  // dasselbe Tonhöhen-Raster. Er ist eine gleichwertige Interpretation, wenn sein
  // Histogramm genauso scharf und exakt im Raster (|cents| klein) liegt.
  const alternates: TuningAlternate[] = [];
  if (basePeakFrac > 0.35) {
    for (const k of [-12, -2, -1, 1, 2, 12]) {
      const cand = detectedA4Hz * Math.pow(2, k / 12);
      if (cand < 380 || cand > 480) continue;
      const r = scoreRef(cand);
      if (Math.abs(r.cents) > 4) continue;
      if (r.total <= 1e-9 || r.peakiness < basePeakFrac * 0.9) continue;
      alternates.push({ a4Hz: r.a4, cents: r.cents, semitones: k });
    }
    alternates.sort((a, b) => Math.abs(a.a4Hz - 440) - Math.abs(b.a4Hz - 440));
  }
  const semitoneAmbiguous = alternates.some((a) => Math.abs(a.semitones) === 1);

  // Konfidenz: Verhältnis Peak-Energie im ±3-Cent-Fenster zur Gesamtenergie
  let nearPeak = 0;
  for (let k = -6; k <= 6; k++) nearPeak += smooth[(base.bestIdx + k + histBins) % histBins];
  const confidence = totalH > 1e-9 && peakCount >= 3
    ? Math.min(1, Math.max(0, (nearPeak / totalH - 0.13) * 2.2))
    : 0;

  const fundamentalNote = lowFundamental ? hzToNoteName(lowFundamental.hz, detectedA4Hz).note : "–";

  return {
    detectedA4Hz,
    offsetFrom440Cents: offsetCents,
    confidence,
    fundamentalHz,
    fundamentalNote,
    topPartials: buildPartials(avgMag, minBin, maxBin, sampleRate, nfft, detectedA4Hz).slice(0, 8),
    centHistogram: smooth,
    peakCount,
    alternates,
    semitoneAmbiguous,
  };
}

/** Top-Partialtöne aus dem gemittelten Spektrum, relativ zum übergebenen Kammerton benannt. */
function buildPartials(avgMag: Float64Array, minBin: number, maxBin: number, sampleRate: number, nfft: number, a4Ref: number): PartialPeak[] {
  const partials: PartialPeak[] = [];
  let maxAvg = 0;
  for (let b = minBin; b <= maxBin; b++) if (avgMag[b] > maxAvg) maxAvg = avgMag[b];
  if (maxAvg <= 1e-9) return partials;
  for (let b = minBin; b <= maxBin; b++) {
    const m0 = avgMag[b];
    if (m0 < maxAvg * 0.08) continue;
    if (m0 <= avgMag[b - 1] || m0 < avgMag[b + 1]) continue;
    const lL = Math.log(Math.max(avgMag[b - 1], 1e-12));
    const l0 = Math.log(Math.max(m0, 1e-12));
    const lR = Math.log(Math.max(avgMag[b + 1], 1e-12));
    const den = lL - 2 * l0 + lR;
    const delta = Math.abs(den) > 1e-12 ? 0.5 * (lL - lR) / den : 0;
    const hz = ((b + Math.max(-0.5, Math.min(0.5, delta))) * sampleRate) / nfft;
    const info = hzToNoteName(hz, a4Ref);
    partials.push({ hz, note: info.note, centsFrom440: info.cents, relDb: 20 * Math.log10(m0 / maxAvg) });
  }
  partials.sort((a, b) => b.relDb - a.relDb);
  return partials;
}

/* ---------------- Verfahren 1: Vari-Speed (64-Tap-Windowed-Sinc) ---------------- */

const SINC_HALF = 32; // 64 Taps gesamt (Blackman-Harris, > 92 dB Sperrdämpfung)
const LUT_PHASES = 1024;
const lutCache = new Map<number, Float32Array>();

function buildSincLut(fcKey: number): Float32Array {
  const cached = lutCache.get(fcKey);
  if (cached) return cached;
  const fc = fcKey / 1000;
  const width = SINC_HALF * 2;
  const lut = new Float32Array((LUT_PHASES + 1) * width);
  // 4-Term Blackman-Harris-Fenster
  const a0 = 0.35875, a1 = 0.48829, a2 = 0.14128, a3 = 0.01168;
  for (let p = 0; p <= LUT_PHASES; p++) {
    const frac = p / LUT_PHASES;
    let sum = 0;
    const base = p * width;
    for (let k = -SINC_HALF + 1; k <= SINC_HALF; k++) {
      const idx = k + SINC_HALF - 1;
      const x = k - frac;
      const sinc = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * fc * x) / (Math.PI * fc * x);
      const u = (x + SINC_HALF) / width; // ∈ [0, 1]
      const win = u < 0 || u > 1
        ? 0
        : a0 - a1 * Math.cos(2 * Math.PI * u) + a2 * Math.cos(4 * Math.PI * u) - a3 * Math.cos(6 * Math.PI * u);
      const h = sinc * win;
      lut[base + idx] = h;
      sum += h;
    }
    if (sum > 1e-9) for (let j = 0; j < width; j++) lut[base + j] /= sum;
  }
  if (lutCache.size > 16) lutCache.clear();
  lutCache.set(fcKey, lut);
  return lut;
}

/**
 * Synchrones Vari-Speed-Resampling mit 64-Tap-Blackman-Harris-Sinc.
 * ratio = f_target / f_source (z. B. 432/440 = 0,98181818…).
 * ratio < 1 → tiefer & minimal länger; ratio > 1 → höher & minimal kürzer.
 */
export function pitchShiftVariSpeedSync(channels: Float32Array[], ratio: number): Float32Array[] {
  const r = Math.min(2.0, Math.max(0.5, ratio));
  if (Math.abs(r - 1) < 1e-6) return channels.map((c) => new Float32Array(c));
  const n = channels[0].length;
  const outLen = Math.max(1, Math.round(n / r));
  const fc = r > 1 ? Math.min(0.96, 0.94 / r) : 1.0;
  const lut = buildSincLut(Math.round(fc * 1000));
  const width = SINC_HALF * 2;

  return channels.map((src) => {
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * r;
      const ipos = Math.floor(pos);
      const frac = pos - ipos;
      const phase = Math.min(LUT_PHASES, Math.round(frac * LUT_PHASES));
      const base = phase * width;
      let acc = 0;
      const startK = ipos - SINC_HALF + 1;
      for (let j = 0; j < width; j++) {
        let sIdx = startK + j;
        if (sIdx < 0) sIdx = 0;
        else if (sIdx >= n) sIdx = n - 1;
        acc += src[sIdx] * lut[base + j];
      }
      out[i] = acc;
    }
    return out;
  });
}

export async function pitchShiftVariSpeed(
  channels: Float32Array[], ratio: number,
  onProgress?: (f: number) => void
): Promise<Float32Array[]> {
  const r = Math.min(2.0, Math.max(0.5, ratio));
  if (Math.abs(r - 1) < 1e-6) return channels.map((c) => new Float32Array(c));
  const n = channels[0].length;
  const outLen = Math.max(1, Math.round(n / r));
  const fc = r > 1 ? Math.min(0.96, 0.94 / r) : 1.0;
  const lut = buildSincLut(Math.round(fc * 1000));
  const width = SINC_HALF * 2;
  const block = 32768;

  const outputs = channels.map(() => new Float32Array(outLen));
  const totalSteps = Math.ceil(outLen / block) * channels.length;
  let done = 0;

  for (let ch = 0; ch < channels.length; ch++) {
    const src = channels[ch], out = outputs[ch];
    for (let s = 0; s < outLen; s += block) {
      const e = Math.min(outLen, s + block);
      for (let i = s; i < e; i++) {
        const pos = i * r;
        const ipos = Math.floor(pos);
        const phase = Math.min(LUT_PHASES, Math.round((pos - ipos) * LUT_PHASES));
        const base = phase * width;
        let acc = 0;
        const startK = ipos - SINC_HALF + 1;
        for (let j = 0; j < width; j++) {
          let sIdx = startK + j;
          if (sIdx < 0) sIdx = 0;
          else if (sIdx >= n) sIdx = n - 1;
          acc += src[sIdx] * lut[base + j];
        }
        out[i] = acc;
      }
      done++;
      onProgress?.(done / totalSteps);
      await new Promise((res) => setTimeout(res, 0));
    }
  }
  return outputs;
}

/* ---------------- Verfahren 2: Tempo-Lock (WSOLA + Windowed-Sinc) ---------------- */

/**
 * WSOLA-Zeitdehnung um Faktor `stretch` (> 1 = länger, < 1 = kürzer).
 * Stereo-gekoppelte Korrelationssuche bewahrt das Stereobild (kein L/R-Auseinanderlaufen).
 */
export function wsolaTimeStretchSync(channels: Float32Array[], sampleRate: number, stretch: number): Float32Array[] {
  const s = Math.min(2.0, Math.max(0.5, stretch));
  const n = channels[0].length;
  if (Math.abs(s - 1) < 1e-5) return channels.map((c) => new Float32Array(c));

  const winLen = Math.max(512, Math.round(sampleRate * 0.036) & ~1); // ~36 ms gerade
  const synthHop = winLen >> 1;                                      // 50 % Overlap → konstante Hann-Summe = 1
  const analHop = synthHop / s;
  const searchMax = Math.round(sampleRate * 0.01);                   // ±10 ms Suchradius
  const outLen = Math.max(winLen, Math.round(n * s));
  const win = hannWindow(winLen);

  // Mono-Referenz für Korrelationssuche (L/R bleiben 100 % phasenstarr gekoppelt)
  const mono = new Float32Array(n);
  for (let ch = 0; ch < channels.length; ch++)
    for (let i = 0; i < n; i++) mono[i] += channels[ch][i] / channels.length;

  const outs = channels.map(() => new Float32Array(outLen + winLen));
  const norm = new Float32Array(outLen + winLen);

  // Erster Frame direkt kopieren
  for (let ch = 0; ch < channels.length; ch++) {
    const src = channels[ch], dst = outs[ch];
    for (let i = 0; i < winLen && i < n; i++) dst[i] += src[i] * win[i];
  }
  for (let i = 0; i < winLen; i++) norm[i] += win[i];

  let prevAnalPos = 0;
  for (let outPos = synthHop, stepIdx = 1; outPos < outLen; outPos += synthHop, stepIdx++) {
    const nominal = Math.round(stepIdx * analHop);
    // Natürliche Fortsetzung des vorherigen Frames als Vergleichs-Template
    const natural = prevAnalPos + synthHop;

    let bestOff = 0;
    let bestCorr = -Infinity;
    const minOff = Math.max(-searchMax, -nominal);
    const maxOff = Math.min(searchMax, n - winLen - nominal - 1);

    if (natural + synthHop < n && minOff <= maxOff) {
      // Grobe Suche in 2er-Schritten + Feinjustierung ±1
      const stride = 2;
      for (let off = minOff; off <= maxOff; off += stride) {
        let dot = 0, ea = 0, eb = 0;
        const cand = nominal + off;
        for (let i = 0; i < synthHop; i += 2) {
          const a = mono[natural + i];
          const b = mono[cand + i];
          dot += a * b; ea += a * a; eb += b * b;
        }
        const corr = ea > 1e-12 && eb > 1e-12 ? dot / Math.sqrt(ea * eb) : 0;
        if (corr > bestCorr) { bestCorr = corr; bestOff = off; }
      }
    }

    const analPos = Math.max(0, Math.min(n - winLen, nominal + bestOff));
    for (let ch = 0; ch < channels.length; ch++) {
      const src = channels[ch], dst = outs[ch];
      for (let i = 0; i < winLen && analPos + i < n; i++) {
        dst[outPos + i] += src[analPos + i] * win[i];
      }
    }
    for (let i = 0; i < winLen; i++) norm[outPos + i] += win[i];
    prevAnalPos = analPos;
  }

  return outs.map((dst) => {
    const trimmed = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      trimmed[i] = norm[i] > 1e-5 ? dst[i] / norm[i] : 0;
    }
    return trimmed;
  });
}

/**
 * Tempo-erhaltendes Pitch-Shifting: streckt um Faktor `ratio` via WSOLA
 * und resampelt dann mit 64-Tap-Sinc um `ratio` zurück auf Originallänge.
 */
export function pitchShiftTempoLockSync(channels: Float32Array[], sampleRate: number, ratio: number): Float32Array[] {
  const r = Math.min(2.0, Math.max(0.5, ratio));
  if (Math.abs(r - 1) < 1e-5) return channels.map((c) => new Float32Array(c));
  const origLen = channels[0].length;
  const stretched = wsolaTimeStretchSync(channels, sampleRate, r);
  const shifted = pitchShiftVariSpeedSync(stretched, r);
  // Exakt auf Originallänge zuschneiden/auffüllen
  return shifted.map((c) => {
    if (c.length === origLen) return c;
    const out = new Float32Array(origLen);
    out.set(c.subarray(0, Math.min(origLen, c.length)));
    return out;
  });
}

export async function pitchShiftTempoLock(
  channels: Float32Array[], sampleRate: number, ratio: number,
  onProgress?: (f: number) => void
): Promise<Float32Array[]> {
  onProgress?.(0.15);
  await new Promise((r) => setTimeout(r, 0));
  const stretched = wsolaTimeStretchSync(channels, sampleRate, ratio);
  onProgress?.(0.5);
  const shifted = await pitchShiftVariSpeed(stretched, ratio, (f) => onProgress?.(0.5 + f * 0.5));
  const origLen = channels[0].length;
  return shifted.map((c) => {
    if (c.length === origLen) return c;
    const out = new Float32Array(origLen);
    out.set(c.subarray(0, Math.min(origLen, c.length)));
    return out;
  });
}

export type PitchMode = "varispeed" | "tempolock";

export async function applyPrecisionTuning(
  channels: Float32Array[], sampleRate: number, ratio: number, mode: PitchMode,
  onProgress?: (f: number) => void
): Promise<Float32Array[]> {
  return mode === "varispeed"
    ? pitchShiftVariSpeed(channels, ratio, onProgress)
    : pitchShiftTempoLock(channels, sampleRate, ratio, onProgress);
}

/* ---------------- Solfeggio- & Noten-basierte Zielstimmung ---------------- */

export interface SolfeggioPreset {
  hz: number;
  name: string;
  desc: string;
  /** Note, die exakt auf `hz` gestimmt wird (z. B. C5 = 528 Hz) */
  note: string;
}

/**
 * Solfeggio-Frequenzen 174–963 Hz. Anders als die Kammerton-Presets wird hier eine
 * konkrete Note auf die Zielfrequenz gebracht (z. B. C5 → 528 Hz), nicht A4.
 */
export const SOLFEGGIO_PRESETS: SolfeggioPreset[] = [
  { hz: 174, name: "174 Hz", desc: "Fundament · Erdung", note: "F3" },
  { hz: 285, name: "285 Hz", desc: "Gewebe · Regeneration", note: "C#4" },
  { hz: 396, name: "396 Hz", desc: "Befreiung von Angst", note: "G4" },
  { hz: 417, name: "417 Hz", desc: "Veränderung · Lösung", note: "G#4" },
  { hz: 528, name: "528 Hz", desc: "Transformation · „Miracle“", note: "C5" },
  { hz: 639, name: "639 Hz", desc: "Verbindung · Herz", note: "D#5" },
  { hz: 741, name: "741 Hz", desc: "Ausdruck · Reinigung", note: "F#5" },
  { hz: 852, name: "852 Hz", desc: "Intuition · Klarheit", note: "G#5" },
  { hz: 963, name: "963 Hz", desc: "Krone · Bewusstsein", note: "B5" },
];

const SEMITONE_BY_NOTE: Record<string, number> = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6,
  G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
};

/** Exakte gleichstufige Frequenz einer benannten Note (z. B. „C5“, „F#4“) bei gegebenem Kammerton A4. */
export function noteFreqAtA4(noteName: string, a4Hz: number): number {
  const match = noteName.trim().match(/^([A-G](?:#|b)?)(-?\d+)$/);
  if (!match) return a4Hz;
  const idx = SEMITONE_BY_NOTE[match[1]];
  if (idx === undefined) return a4Hz;
  const oct = parseInt(match[2], 10);
  const midi = (oct + 1) * 12 + idx;
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

/**
 * Kammerton A4, bei dem die benannte Note exakt `hz` erreicht.
 * Beispiel: C5 = 528 Hz → A4 = 528 / 2^((72−69)/12) = 443,99 Hz.
 */
export function a4ForNoteFrequency(noteName: string, hz: number): number {
  const match = noteName.trim().match(/^([A-G](?:#|b)?)(-?\d+)$/);
  if (!match || !Number.isFinite(hz) || hz <= 0) return 440;
  const idx = SEMITONE_BY_NOTE[match[1]];
  if (idx === undefined) return 440;
  const midi = (parseInt(match[2], 10) + 1) * 12 + idx;
  return hz / Math.pow(2, (midi - 69) / 12);
}

/** Pitch-Faktor, um einen Track auf eine Zielstimmung zu bringen (Kammerton ODER Solfeggio-Note). */
export function computePitchRatio(
  sourceA4Hz: number,
  targetHz: number,
  mode: "concert" | "solfeggio",
  note = "C5",
): number {
  if (!Number.isFinite(sourceA4Hz) || sourceA4Hz <= 0 || !Number.isFinite(targetHz) || targetHz <= 0) return 1;
  return mode === "solfeggio" ? targetHz / noteFreqAtA4(note, sourceA4Hz) : targetHz / sourceA4Hz;
}

export interface NearestGridPreset {
  preset: TuningPreset;
  /** Abstand in Hz (vorzeichenbehaftet: gemessen − Raster) */
  deltaHz: number;
  deltaCents: number;
}

/** Ordnet einen gemessenen Kammerton dem nächstgelegenen benannten Raster-Preset zu (Toleranz in Hz). */
export function nearestGridPreset(hz: number, maxDiffHz = 1.5): NearestGridPreset | null {
  if (!Number.isFinite(hz) || hz <= 0) return null;
  let best: TuningPreset | null = null;
  let bestAbs = Infinity;
  for (const p of TUNING_PRESETS) {
    const d = Math.abs(hz - p.a4Hz);
    if (d < bestAbs) { bestAbs = d; best = p; }
  }
  if (!best || bestAbs > maxDiffHz) return null;
  return {
    preset: best,
    deltaHz: hz - best.a4Hz,
    deltaCents: 1200 * Math.log2(hz / best.a4Hz),
  };
}

/* ---------------- Eigene-Hz-Historie (reine Listen-Operationen) ---------------- */

export const MAX_CUSTOM_HZ_COUNT = 12;
export const MIN_CUSTOM_HZ = 20;
export const MAX_CUSTOM_HZ = 20000;

/** Fügt eine Frequenz vorne ein (dedupliziert auf 0,01 Hz, begrenzt auf 12 Einträge). */
export function addCustomHz(list: number[], hz: number): number[] {
  if (!Number.isFinite(hz) || hz < MIN_CUSTOM_HZ || hz > MAX_CUSTOM_HZ) return list.slice();
  const rounded = Math.round(hz * 100) / 100;
  const rest = list.filter((x) => Math.abs(x - rounded) > 0.01);
  return [rounded, ...rest].slice(0, MAX_CUSTOM_HZ_COUNT);
}

export function removeCustomHz(list: number[], hz: number): number[] {
  return list.filter((x) => Math.abs(x - hz) > 0.01);
}

/** Säubert eine gespeicherte Liste (endliche Werte, gültiger Bereich, dedupliziert, ≤ 12). */
export function sanitizeCustomHzList(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  let out: number[] = [];
  for (const v of raw) {
    if (typeof v === "number") out = addCustomHz(out, v);
  }
  return out;
}
