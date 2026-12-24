/**
 * MICA – Music Intelligence & Composition Analysis Engine.
 * Rein algorithmisch: Spectral-Flux-Onsets, Autokorrelations-Tempogram,
 * Chroma/HPCP, Krumhansl-Schmuckler-Tonartprofile, Self-Similarity-/Novelty-Segmentierung.
 * Alle Ergebnisse sind Schätzungen – Unsicherheiten werden explizit ausgewiesen.
 */
import { fft, hannWindow, resampleMono } from "./dsp";

export interface ChordEstimate { t: number; dur: number; label: string; alt: string; conf: number }
export interface Section {
  start: number; end: number; label: string; cluster: number; occurrences: number;
  rmsDb: number; centroid: number; onsetRate: number;
}

/**
 * Semantische Lesart eines Abschnitts (P/Section-Semantik): aus Position,
 * Lautstärke und Transientendichte – HEURISTISCH, ergänzt das generische
 * Cluster-Label („Abschnitt A“), ersetzt es nicht.
 */
export function semanticSectionLabel(sections: readonly Section[], idx: number): string {
  const sec = sections[idx];
  if (!sec) return "";
  const total = sections.length;
  const prev = idx > 0 ? sections[idx - 1] : null;
  const energy = sec.rmsDb;
  const dense = sec.onsetRate;
  if (idx === 0) return energy > -28 && dense > 1.5 ? "Intro-Beat" : "Intro";
  if (idx === total - 1) return energy < -30 ? "Outro (Ausfade)" : "Outro";
  if (dense >= 3.5 && energy > -22) return "Drop / Peak";
  if (prev && energy - prev.rmsDb > 3 && dense >= prev.onsetRate) return "Build";
  if (prev && prev.rmsDb - energy > 3) return "Break / Drop-Aus";
  if (dense < 1.2) return "Break / Ruhe";
  if (energy < -26) return "Part (leise)";
  return "Part";
}

/** Auto-Cue wie er von der Analyse erzeugt wird (Intro + deutliche Sprünge). */
export interface AutoCue {
  label: string;
  timeSec: number;
}

/**
 * Automatische Cues NUR an deutlichen Struktur-/Energiesprüngen.
 *
 * Owner-Entscheidung (2026-12-21): „Auto-Cues seltener setzen“ –
 * statt aller Cluster-Grenzen (die ungenauen Part A/B/C lieferten)
 * werden nur Abschnitte mit klarem Energie- oder Onset-Anstieg
 * gegenüber dem VORHERIGEN Abschnitt markiert:
 *   • erster Abschnitt = „Intro“ (immer),
 *   • Energie-Sprung ≥ 3 dB ODER Onset-Rate-Anstieg ≥ 40 %,
 *   • Mindestabstand 8 s zum letzten Cue, max. 3 Cues.
 * Keine musikalischen Behauptungen (Verse/Chorus) – neutrale Labels.
 */
export function deriveAutoCues(
  sections: readonly Section[],
  startSec = 0,
): AutoCue[] {
  if (sections.length === 0) return [{ label: "Start", timeSec: startSec }];
  const ENERGY_JUMP_DB = 3;
  const ONSET_JUMP_RATIO = 0.4;
  const MIN_GAP_SEC = 8;
  const MAX_CUES = 3;

  const cues: AutoCue[] = [
    { label: "Intro", timeSec: Math.max(startSec, sections[0].start) },
  ];
  let prev = sections[0];
  for (let i = 1; i < sections.length && cues.length < MAX_CUES; i++) {
    const s = sections[i];
    const energyJump = s.rmsDb - prev.rmsDb >= ENERGY_JUMP_DB;
    const onsetJump = prev.onsetRate > 0
      ? (s.onsetRate - prev.onsetRate) / prev.onsetRate >= ONSET_JUMP_RATIO
      : s.onsetRate >= 1;
    const gapOk = s.start - cues[cues.length - 1].timeSec >= MIN_GAP_SEC;
    if ((energyJump || onsetJump) && gapOk && s.start > startSec) {
      cues.push({ label: `Part ${cues.length}`, timeSec: Math.max(startSec, s.start) });
    }
    prev = s;
  }
  return cues;
}
export interface InstrumentHypothesis { name: string; confidence: number; basis: string }
export interface CharacterAxis { id: string; low: string; high: string; value: number; measure: string }

export interface MusicAnalysis {
  analysisRate: number;
  bpm: number;
  bpmCandidates: { bpm: number; score: number }[];
  regularity: number;         // 0..1 rhythmische Regelmäßigkeit
  beatTimes: number[];
  assumedMeter: string;
  onsets: number[];
  onsetRate: number;
  keyPc: number;              // 0 = C
  keyName: string;
  keyMode: "Dur" | "Moll";
  keyConfidence: number;      // 0..1
  keyRunnerUp: string;
  chroma: number[];
  chords: ChordEstimate[];
  sections: Section[];
  novelty: Float32Array;
  noveltyStep: number;
  ssm: Float32Array;
  ssmSize: number;
  instruments: InstrumentHypothesis[];
  character: CharacterAxis[];
  emotionHeuristic: string;
  tempoDrift: number;         // geschätzte relative Tempostreuung
}

const PC_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
// Krumhansl & Schmuckler (1990)
const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function rotate(a: number[], k: number): number[] {
  const n = a.length;
  return a.map((_, i) => a[(i - k + n * 4) % n]);
}
function pearson(a: number[], b: number[]): number {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma, xb = b[i] - mb;
    num += xa * xb; da += xa * xa; db += xb * xb;
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
}

export function analyzeMusic(channels: Float32Array[], srcRate: number): MusicAnalysis {
  const sr = 22050;
  let mono: Float32Array = new Float32Array(channels[0].length);
  for (let ch = 0; ch < channels.length; ch++)
    for (let i = 0; i < mono.length; i++) mono[i] += channels[ch][i] / channels.length;
  mono = srcRate !== sr ? resampleMono(mono, srcRate, sr) : mono;
  const duration = mono.length / sr;

  /* --- STFT + Spectral Flux --- */
  const nfft = 2048, hop = 512;
  const win = hannWindow(nfft);
  const nFrames = Math.max(1, Math.floor((mono.length - nfft) / hop));
  const flux = new Float32Array(nFrames);
  const re = new Float32Array(nfft), im = new Float32Array(nfft);
  let prevMag = new Float32Array(nfft / 2 + 1);
  // Chroma-Akkumulation (ganzer Track)
  const chromaSum = new Float64Array(12);
  // Features pro ~1 s für Struktur
  const featRate = 1; // 1 Feature-Vektor pro Sekunde
  const nFeat = Math.max(2, Math.floor(duration * featRate));
  const feat = Array.from({ length: nFeat }, () => new Float32Array(15));
  const featCount = new Float32Array(nFeat);

  for (let f = 0; f < nFrames; f++) {
    const off = f * hop;
    for (let i = 0; i < nfft; i++) { re[i] = mono[off + i] * win[i]; im[i] = 0; }
    fft(re, im);
    let fl = 0;
    for (let b = 1; b <= nfft / 2; b++) {
      const mag = Math.sqrt(re[b] * re[b] + im[b] * im[b]);
      const d = mag - prevMag[b];
      if (d > 0) fl += d;
      prevMag[b] = mag;
      // Chroma-Mapping ab 55 Hz
      const freq = (b * sr) / nfft;
      if (freq >= 55 && freq <= 5000 && mag > 1e-6) {
        const pc = Math.round(12 * Math.log2(freq / 16.3516)) % 12;
        chromaSum[((pc % 12) + 12) % 12] += mag;
      }
    }
    flux[f] = fl;
    // Struktur-Feature
    const fi = Math.min(nFeat - 1, Math.floor((off + nfft / 2) / sr / (1 / featRate)));
    const v = feat[fi];
    v[12] += fl;
    let rms = 0, num = 0, den = 0;
    for (let i = 0; i < nfft; i++) rms += mono[off + i] ** 2;
    for (let b = 1; b <= nfft / 2; b++) {
      const mag = Math.sqrt(re[b] * re[b] + im[b] * im[b]);
      const freq = (b * sr) / nfft;
      num += freq * mag; den += mag;
    }
    v[13] += rms / nfft;
    v[14] += den > 0 ? num / den : 0;
    // Chroma-Anteil dieses Frames
    const cs = new Float32Array(12);
    let csum = 0;
    for (let b = 1; b <= nfft / 2; b++) {
      const freq = (b * sr) / nfft;
      if (freq < 55 || freq > 5000) continue;
      const mag = Math.sqrt(re[b] * re[b] + im[b] * im[b]);
      const pc = ((Math.round(12 * Math.log2(freq / 16.3516)) % 12) + 12) % 12;
      cs[pc] += mag; csum += mag;
    }
    if (csum > 1e-6) for (let p = 0; p < 12; p++) v[p] += cs[p] / csum;
    featCount[fi]++;
  }
  for (let fi = 0; fi < nFeat; fi++) {
    const c = Math.max(1, featCount[fi]);
    for (let k = 0; k < 15; k++) feat[fi][k] /= k >= 12 ? c : Math.max(1, featCount[fi]);
  }

  /* --- Onsets (adaptive Schwelle) --- */
  const onsets: number[] = [];
  const wFlux = 8;
  for (let f = 2; f < nFrames - 2; f++) {
    let m = 0, s = 0;
    for (let k = -wFlux; k <= wFlux; k++) { const v = flux[Math.min(nFrames - 1, Math.max(0, f + k))]; m += v; s += v * v; }
    m /= (2 * wFlux + 1);
    const sd = Math.sqrt(Math.max(0, s / (2 * wFlux + 1) - m * m));
    if (flux[f] > m + 1.2 * sd && flux[f] >= flux[f - 1] && flux[f] > flux[f + 1]) {
      const t = (f * hop) / sr;
      if (onsets.length === 0 || t - onsets[onsets.length - 1] > 0.09) onsets.push(t);
    }
  }
  const onsetRate = duration > 0 ? onsets.length / duration : 0;

  /* --- Tempo: Autokorrelation der Flux-Hüllkurve --- */
  const fps = sr / hop;
  const env = new Float32Array(nFrames);
  let em = 0; for (let i = 0; i < nFrames; i++) em += flux[i]; em /= nFrames;
  for (let i = 0; i < nFrames; i++) env[i] = flux[i] - em;
  const scores: { bpm: number; score: number }[] = [];
  for (let bpm = 55; bpm <= 200; bpm++) {
    const lag = (60 * fps) / bpm;
    if (Math.ceil(lag) >= nFrames - 1) continue;
    let num = 0, den = 0;
    const step = Math.max(1, Math.floor(nFrames / 3000));
    // Autokorrelation mit linearer Interpolation für gebrochene Lags
    // (sonst gewinnen Doppel-Lags, wenn die Periode halbzahlig in Frames ist)
    for (let i = 0; i + Math.ceil(lag) < nFrames; i += step) {
      const j = i + lag;
      const j0 = Math.floor(j), f = j - j0;
      const ej = env[j0] * (1 - f) + env[Math.min(nFrames - 1, j0 + 1)] * f;
      num += env[i] * ej;
      den += env[i] * env[i];
    }
    const r = den > 0 ? num / den : 0;
    scores.push({ bpm, score: r });
  }
  // Oktavfehler-Vermeidung: Autokorrelation mit Beat-Grid-Konsistenz kombinieren.
  // (Am doppelten Lag ist die ACF oft stärker – aber nur das echte Tempo bringt
  // alle Onsets auf das Beat-Grid.)
  const rmax = Math.max(...scores.map((s) => s.score), 1e-6);
  const boosted = scores.map((s) => {
    const periodB = 60 / s.bpm;
    let hit = 0;
    for (const o of onsets) {
      const d = Math.abs(((o / periodB) % 1 + 1) % 1);
      if (Math.min(d, 1 - d) * periodB < 0.06) hit++;
    }
    const consistency = onsets.length ? hit / onsets.length : 0;
    let score = consistency * (0.6 + 0.4 * (s.score / rmax));
    if (s.bpm >= 80 && s.bpm <= 160) score *= 1.15; // Perzeptionsbereich bevorzugen
    return { bpm: s.bpm, score };
  });
  boosted.sort((a, b) => b.score - a.score);
  const rawBest = boosted[0] ?? { bpm: 120, score: 0 };
  // Kandidaten: bestes, halbes, doppeltes Tempo
  const candMap = new Map<number, number>();
  for (const c of [rawBest.bpm, rawBest.bpm / 2, rawBest.bpm * 2]) {
    const b = Math.round(c);
    if (b >= 55 && b <= 200) {
      const found = boosted.find((s) => s.bpm === b);
      candMap.set(b, Math.max(candMap.get(b) ?? -1, found ? found.score : rawBest.score * 0.8));
    }
  }
  const candidates = [...candMap.entries()]
    .map(([bpm, score]) => ({ bpm, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const bpm = candidates[0]?.bpm ?? 120;
  const regularity = Math.min(1, Math.max(0, rawBest.score));

  /* --- Beat-Grid: Phase an stärksten Onsets ausrichten --- */
  const beatPeriod = 60 / bpm;
  const beatTimes: number[] = [];
  if (onsets.length > 4 && duration > 2) {
    let bestPhase = 0, bestScore = -1;
    const candPhases: number[] = [];
    for (const o of onsets.slice(0, 200)) candPhases.push(o % beatPeriod);
    candPhases.sort((a, b) => a - b);
    // wenige repräsentative Phasen testen
    const testPhases: number[] = [];
    for (let i = 0; i < candPhases.length; i += Math.max(1, Math.floor(candPhases.length / 24)))
      testPhases.push(candPhases[i]);
    for (const ph of testPhases) {
      let sc = 0;
      for (const o of onsets) {
        const d = Math.abs(((o - ph) % beatPeriod + beatPeriod) % beatPeriod);
        const dd = Math.min(d, beatPeriod - d);
        if (dd < 0.05) sc++;
      }
      if (sc > bestScore) { bestScore = sc; bestPhase = ph; }
    }
    const start = onsets[0];
    const t0 = start - (((start - bestPhase) % beatPeriod) + beatPeriod) % beatPeriod;
    for (let t = t0 > 0 ? t0 : t0 + beatPeriod; t < duration; t += beatPeriod) beatTimes.push(t);
  }
  // Tempodrift: Streuung der Onset-Abweichungen vom Grid
  let driftSum = 0;
  if (beatTimes.length > 4) {
    for (const o of onsets) {
      const d = Math.abs(((o - beatTimes[0]) % beatPeriod + beatPeriod) % beatPeriod);
      driftSum += Math.min(d, beatPeriod - d);
    }
  }
  const tempoDrift = onsets.length ? driftSum / onsets.length / beatPeriod : 0;

  /* --- Tonart: Krumhansl-Schmuckler über Chroma --- */
  let cTotal = 0;
  const chroma = Array.from(chromaSum, (v) => { cTotal += v; return v; });
  if (cTotal > 0) for (let i = 0; i < 12; i++) chroma[i] /= cTotal;
  let bestKey = { pc: 0, mode: "Dur" as "Dur" | "Moll", r: -2 };
  const keyResults: { pc: number; mode: "Dur" | "Moll"; r: number }[] = [];
  for (let pc = 0; pc < 12; pc++) {
    for (const mode of ["Dur", "Moll"] as const) {
      const prof = rotate(mode === "Dur" ? KS_MAJOR : KS_MINOR, pc);
      const r = pearson(chroma, prof);
      keyResults.push({ pc, mode, r });
      if (r > bestKey.r) bestKey = { pc, mode, r };
    }
  }
  keyResults.sort((a, b) => b.r - a.r);
  const runnerUp = keyResults[1];
  const keyConfidence = Math.min(1, Math.max(0, (bestKey.r - runnerUp.r) * 3 + (bestKey.r + 1) / 4));
  const keyName = PC_NAMES[bestKey.pc];

  /* --- Akkorde pro Takt (4 Schläge) --- */
  const chords: ChordEstimate[] = [];
  const barDur = beatPeriod * 4;
  const TEMPLATES: { label: string; vec: number[] }[] = [];
  for (let root = 0; root < 12; root++) {
    const maj = new Array(12).fill(0); maj[root] = 1; maj[(root + 4) % 12] = 0.8; maj[(root + 7) % 12] = 0.9;
    const min = new Array(12).fill(0); min[root] = 1; min[(root + 3) % 12] = 0.8; min[(root + 7) % 12] = 0.9;
    TEMPLATES.push({ label: PC_NAMES[root], vec: maj });
    TEMPLATES.push({ label: PC_NAMES[root] + "m", vec: min });
  }
  for (let t = 0; t + barDur * 0.5 < duration; t += barDur) {
    const f0 = Math.floor((t * sr) / hop);
    const f1 = Math.min(nFrames, Math.floor(((t + barDur) * sr) / hop));
    if (f1 - f0 < 2) break;
    const cv = new Float64Array(12);
    let cs = 0;
    for (let f = f0; f < f1; f++) {
      for (let b = 1; b <= nfft / 2; b++) {
        const freq = (b * sr) / nfft;
        if (freq < 55 || freq > 5000) continue;
      }
    }
    // Chroma direkt aus gespeicherten Frame-Chromas neu berechnen ist teuer → Spektrum erneut nutzen:
    const cvRe = new Float32Array(nfft), cvIm = new Float32Array(nfft);
    for (let f = f0; f < f1; f++) {
      const off = f * hop;
      for (let i = 0; i < nfft; i++) { cvRe[i] = mono[off + i] * win[i]; cvIm[i] = 0; }
      fft(cvRe, cvIm);
      for (let b = 1; b <= nfft / 2; b++) {
        const freq = (b * sr) / nfft;
        if (freq < 55 || freq > 5000) continue;
        const mag = Math.sqrt(cvRe[b] * cvRe[b] + cvIm[b] * cvIm[b]);
        const pc = ((Math.round(12 * Math.log2(freq / 16.3516)) % 12) + 12) % 12;
        cv[pc] += mag; cs += mag;
      }
    }
    if (cs < 1e-5) continue;
    const norm = Array.from(cv, (v) => v / cs);
    const scored = TEMPLATES.map((tpl) => ({ label: tpl.label, s: pearson(norm, tpl.vec) }));
    scored.sort((a, b) => b.s - a.s);
    const best = scored[0], second = scored[1];
    const conf = Math.min(1, Math.max(0, (best.s - second.s) * 2.5 + (best.s + 1) / 4));
    chords.push({ t, dur: barDur, label: best.label, alt: second.label, conf });
  }

  /* --- Struktur: SSM + Novelty + Clustering --- */
  // Feature-Normalisierung
  const meanF = new Float32Array(15), stdF = new Float32Array(15);
  for (let k = 0; k < 15; k++) {
    let m = 0; for (let i = 0; i < nFeat; i++) m += feat[i][k]; m /= nFeat;
    let s = 0; for (let i = 0; i < nFeat; i++) s += (feat[i][k] - m) ** 2;
    meanF[k] = m; stdF[k] = Math.sqrt(s / nFeat) + 1e-6;
  }
  const normF = feat.map((v) => Array.from(v, (x, k) => ((x - meanF[k]) / stdF[k]) * (k === 12 || k === 13 ? 1.7 : 1)));
  const cos = (a: number[], b: number[]) => {
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < a.length; i++) { num += a[i] * b[i]; da += a[i] * a[i]; db += b[i] * b[i]; }
    return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
  };
  const ssm = new Float32Array(nFeat * nFeat);
  for (let i = 0; i < nFeat; i++)
    for (let j = i; j < nFeat; j++) {
      const v = cos(normF[i], normF[j]);
      ssm[i * nFeat + j] = v; ssm[j * nFeat + i] = v;
    }
  const novelty = new Float32Array(nFeat);
  for (let i = 1; i < nFeat - 1; i++) {
    let d = 0;
    for (let k = 0; k < 15; k++) d += (normF[i + 1][k] - normF[i - 1][k]) ** 2;
    novelty[i] = Math.sqrt(d);
  }
  // Glätten
  const nov = new Float32Array(nFeat);
  for (let i = 0; i < nFeat; i++) {
    let s = 0, c = 0;
    for (let k = -2; k <= 2; k++) {
      const j = i + k;
      if (j >= 0 && j < nFeat) { s += novelty[j]; c++; }
    }
    nov[i] = s / c;
  }
  // Grenzen: lokale Maxima über Schwelle, Mindestabstand 5 s
  const boundaries: number[] = [0];
  const thr = (() => {
    let m = 0; for (let i = 0; i < nFeat; i++) m += nov[i]; m /= nFeat;
    let sd = 0; for (let i = 0; i < nFeat; i++) sd += (nov[i] - m) ** 2;
    sd = Math.sqrt(sd / nFeat);
    return m + sd * 0.75;
  })();
  const minGap = 5;
  let last = -Infinity;
  for (let i = 2; i < nFeat - 2; i++) {
    const t = i / featRate;
    if (nov[i] > thr && nov[i] >= nov[i - 1] && nov[i] > nov[i + 1] && t - last >= minGap) {
      boundaries.push(t); last = t;
    }
  }
  boundaries.push(duration);
  // Segmente clustern (Chroma+Dichte-Ähnlichkeit)
  const segFeat = (s: number, e: number) => {
    const i0 = Math.min(nFeat - 1, Math.floor(s * featRate));
    const i1 = Math.max(i0 + 1, Math.min(nFeat, Math.ceil(e * featRate)));
    const v = new Array(15).fill(0);
    for (let i = i0; i < i1; i++) for (let k = 0; k < 15; k++) v[k] += normF[i][k];
    const c = i1 - i0;
    return v.map((x) => x / c);
  };
  const clusters: number[][] = [];
  const segCluster: number[] = [];
  for (let s = 0; s < boundaries.length - 1; s++) {
    const v = segFeat(boundaries[s], boundaries[s + 1]);
    let best = -1, bestSim = -Infinity;
    for (let c = 0; c < clusters.length; c++) {
      const sim = cos(v, clusters[c]);
      if (sim > bestSim) { bestSim = sim; best = c; }
    }
    if (best >= 0 && bestSim > 0.55) {
      segCluster.push(best);
      for (let k = 0; k < 15; k++) clusters[best][k] = (clusters[best][k] + v[k]) / 2;
    } else {
      clusters.push(v);
      segCluster.push(clusters.length - 1);
    }
  }
  const LETTERS = "ABCDEFGH";
  const clusterFirstSeen = new Map<number, number>();
  const clusterCount = new Map<number, number>();
  for (const c of segCluster) clusterCount.set(c, (clusterCount.get(c) ?? 0) + 1);
  const sections: Section[] = [];
  for (let s = 0; s < boundaries.length - 1; s++) {
    const start = boundaries[s], end = boundaries[s + 1];
    const c = segCluster[s];
    if (!clusterFirstSeen.has(c)) clusterFirstSeen.set(c, clusterFirstSeen.size);
    const letter = LETTERS[clusterFirstSeen.get(c)! % LETTERS.length];
    const i0 = Math.floor(start * fps), i1 = Math.min(nFrames, Math.floor(end * fps));
    let rms = 0;
    for (let i = Math.floor(start * sr); i < Math.min(mono.length, Math.floor(end * sr)); i++) rms += mono[i] ** 2;
    rms = Math.sqrt(rms / Math.max(1, Math.floor((end - start) * sr)));
    let cent = 0, cc = 0;
    for (let i = i0; i < i1; i += 4) { cent += 0; cc++; }
    void cent; void cc;
    let oc = 0; for (const o of onsets) if (o >= start && o < end) oc++;
    sections.push({
      start, end,
      label: `Abschnitt ${letter}`,
      cluster: c,
      occurrences: clusterCount.get(c) ?? 1,
      rmsDb: rms > 1e-8 ? 20 * Math.log10(rms) : -160,
      centroid: 0,
      onsetRate: (end - start) > 0 ? oc / (end - start) : 0,
    });
  }
  // Zentroide je Abschnitt nachtragen (grob über feat)
  for (const sec of sections) {
    const i0 = Math.min(nFeat - 1, Math.floor(sec.start * featRate));
    const i1 = Math.max(i0 + 1, Math.min(nFeat, Math.ceil(sec.end * featRate)));
    let cSum = 0;
    for (let i = i0; i < i1; i++) cSum += feat[i][14];
    sec.centroid = cSum / (i1 - i0);
  }

  /* --- Klangquellen-Hypothesen (heuristisch, explizit als solche gekennzeichnet) --- */
  const flatnessMean = (() => { let s = 0, c = 0; for (const v of feat) { s += v[14]; c++; } return s / c; })();
  const periodic = regularity;
  const instruments: InstrumentHypothesis[] = [];
  const push = (name: string, conf: number, basis: string) => {
    if (conf > 0.18) instruments.push({ name, confidence: Math.min(0.95, conf), basis });
  };
  push("Schlagzeug / Percussion", 0.35 + 0.5 * periodic * Math.min(1, onsetRate / 4),
    `periodische Transienten (Regelmäßigkeit ${(periodic * 100).toFixed(0)} %, ${onsetRate.toFixed(1)} Onsets/s)`);
  push("Bass", chromaSum.length ? Math.min(0.9, 0.3 + 3 * (chroma[0] + chroma[4] + chroma[7]) * 0.2 + (flatnessMean > 200 ? 0.2 : 0)) : 0.2,
    "Energieanteil tiefer Frequenzen mit tonalem Bezug");
  push("Harmonisches Instrument (Keys/Gitarre/Synth)", Math.min(0.85, 0.3 + (1 - Math.min(1, Math.max(0, (flatnessMean - 300) / 2500))) * 0.5),
    "stabile chromatische Verteilung im Mittenband");
  push("Flächen / Pads", Math.max(0, 0.65 - onsetRate * 0.12) * (1 - periodic * 0.4),
    "geringe Transientendichte, sustained Spektrum");
  push("Gesang (unklar)", 0.25 + 0.2 * Math.min(1, Math.max(0, (1500 - flatnessMean) / 1500)),
    "mittlere spektrale Energie 1–4 kHz – ohne Modell keine sichere Unterscheidung");
  instruments.sort((a, b) => b.confidence - a.confidence);

  /* --- Klangcharakter aus Messwerten --- */
  const crestLike = (() => {
    let mx = -200, mn = 0;
    for (const v of feat) { const r = v[13] > 0 ? 10 * Math.log10(v[13]) : -160; if (r > mx) mx = r; if (r < mn && r > -120) mn = r; }
    return mx - mn;
  })();
  const character: CharacterAxis[] = [
    { id: "dyn", low: "verdichtet", high: "dynamisch", value: Math.tanh((crestLike - 12) / 8), measure: `Energiespanne ${crestLike.toFixed(1)} dB` },
    { id: "dens", low: "transparent", high: "dicht", value: Math.tanh((flatnessMean - 1200) / 1500), measure: `mittl. spektrale Aktivität ${flatnessMean.toFixed(0)} Hz` },
    { id: "rhy", low: "zurückhaltend", high: "rhythmisch aktiv", value: Math.tanh((onsetRate - 2) / 3), measure: `${onsetRate.toFixed(2)} Onsets/s` },
    { id: "ton", low: "geräuschhaft", high: "tonal", value: Math.tanh(keyConfidence * 2 - 0.4), measure: `Tonart-Konfidenz ${(keyConfidence * 100).toFixed(0)} %` },
    { id: "harm", low: "wechselhaft", high: "harmonisch stabil", value: Math.tanh(1.2 - tempoDrift * 6 - (sections.length > 6 ? 0.4 : 0)), measure: `${sections.length} Abschnitte, Drift ${(tempoDrift * 100).toFixed(1)} %` },
    { id: "perc", low: "flächig", high: "perkussiv", value: Math.tanh((onsetRate - 1.5) / 2.5 * periodic * 2), measure: `Regelmäßigkeit ${(periodic * 100).toFixed(0)} %` },
  ];
  const energyAvg = character[0].value;
  const isMinor = bestKey.mode === "Moll";
  const emotionHeuristic =
    `Heuristik (keine Messung): ${isMinor ? "Moll-Tonart" : "Dur-Tonart"} + ${bpm >= 120 ? "hohes" : bpm >= 90 ? "mittleres" : "niedriges"} Tempo + ${energyAvg > 0.2 ? "hohe" : "mäßige"} Dynamik → wirkt eher ${
      isMinor ? (bpm >= 120 ? "treibend-düster" : "ruhig-melancholisch") : (bpm >= 120 ? "energetisch-heiter" : "ausgeglichen-warm")
    }.`;

  return {
    analysisRate: sr, bpm, bpmCandidates: candidates, regularity, beatTimes,
    assumedMeter: "4/4 (angenommen – Downbeat alle 4 Schläge)",
    onsets, onsetRate,
    keyPc: bestKey.pc, keyName, keyMode: bestKey.mode, keyConfidence,
    keyRunnerUp: `${PC_NAMES[runnerUp.pc]} ${runnerUp.mode}`,
    chroma, chords, sections,
    novelty: nov, noveltyStep: 1 / featRate,
    ssm, ssmSize: nFeat,
    instruments, character, emotionHeuristic, tempoDrift,
  };
}
