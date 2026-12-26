/**
 * Playlist-Auto-Tuning (z. B. komplett auf 432 Hz), Camelot Harmonic Mixing
 * & 8 deterministische DJ-Übergangstechniken (ohne KI).
 *
 * Konzeptionelle Open-Source-Referenzen (kein übernommener GPL-Quellcode):
 *  - Mixxx (GPL-2.0): Equal-Power-Crossfader, 3-Band-EQ-Kill/Bass-Swap,
 *    Camelot/Quintenzirkel-Sortierung, EBU-R128-Pegelangleich.
 *  - SoundTouch / Rubber Band: Pitch-/Tempo-Anpassung (hier eigenständig als
 *    64-Tap-Sinc Vari-Speed & WSOLA in tuning.ts umgesetzt).
 */
import { calcBiquad, dbToLin, makeBiquadStates, makeLcg, makeLimiterState, processBiquad, processLimiter, sanitize } from "./dsp";
import { detectSilenceBounds, trimSilenceChannels } from "./platforms";
import { applyPrecisionTuning, type PitchMode } from "./tuning";
import { resampleAudio } from "./render";

export type TransitionType =
  | "equal_power"
  | "bass_swap"
  | "filter_sweep"
  | "beatmatch_ramp"
  | "echo_out"
  | "vinyl_brake"
  | "hard_cut"
  | "noise_riser";

export interface TransitionInfo {
  id: TransitionType;
  label: string;
  short: string;
  bestFor: string;
}

export const TRANSITION_TYPES: TransitionInfo[] = [
  { id: "equal_power", label: "Equal-Power Crossfade", short: "Konstante Leistung (Cos/Sin)", bestFor: "universell, fließend" },
  { id: "bass_swap", label: "3-Band Bass-Swap", short: "Club-EQ-Tausch bei 220 Hz", bestFor: "ähnliches BPM, tanzbar" },
  { id: "filter_sweep", label: "Filter-Sweep (LP → HP)", short: "Tiefpass schließt A, Hochpass öffnet B", bestFor: "Genre- & Stimmungswechsel" },
  { id: "beatmatch_ramp", label: "Beatmatch Tempo-Rampe", short: "BPM-Sync + Phasen-Alignment", bestFor: "ΔBPM ≤ 14, Club-Sets" },
  { id: "echo_out", label: "Echo-Out (Delay)", short: "Tempo-synchrones Hochpass-Echo", bestFor: "große BPM-Sprünge" },
  { id: "vinyl_brake", label: "Vinyl-Brake + Drop", short: "Plattenspieler-Stopp → Drop B", bestFor: "starke Stilwechsel" },
  { id: "hard_cut", label: "Hard Cut / Phrase-Drop", short: "Taktgenauer harter Schnitt (15 ms)", bestFor: "kontrastreiche Drops" },
  { id: "noise_riser", label: "Noise-Riser-Übergang", short: "Steigendes Bandpass-Rauschen", bestFor: "elektronische Spannung" },
];

/**
 * Persistentes Übergangsobjekt (P-Konsolidierung, Phase 4): ein
 * nachvollziehbarer Übergang von Song A (Ausgangsabschnitt) zu Song B
 * mit Fakten (Positionen, BPM, Tonart) – KEINE „Gut“-Bewertung:
 * Vorschläge/Notizen sind Meinung, Fakten sind Zahlen.
 */
export interface TransitionRecipe {
  id: string;
  createdAt: number;
  fromTrackName: string;
  toTrackName: string;
  fromSongId?: string;
  toSongId?: string;
  /** Ausgangs-/Zielposition in Sekunden (jeweils im Track). */
  fromSec: number;
  toSec: number;
  bpmFrom: number;
  bpmTo: number;
  /** Camelot-Codes (z. B. „12A“) sofern bekannt. */
  keyFrom?: string;
  keyTo?: string;
  /** camelotDistance: 0 = identisch; null = unbekannt. */
  keyDistance?: number;
  type: TransitionType;
  durSec: number;
}

/** Camelot-Code („12A“) → CamelotKey; ungültig → null. */
export function parseCamelotCode(code: string): CamelotKey | null {
  const m = /^(\d{1,2})([AB])$/.exec(code.trim().toUpperCase());
  if (!m) return null;
  const num = Number(m[1]);
  if (num < 1 || num > 12) return null;
  return { num, letter: m[2] as "A" | "B", code: `${num}${m[2]}` };
}

/* ---------------- Camelot Wheel (Harmonic Mixing) ---------------- */

// Mapping Pitch-Class (0=C..11=B) → Camelot-Zahl
const CAMELOT_MAJOR = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1]; // C=8B, G=9B, D=10B ...
const CAMELOT_MINOR = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10]; // Am=8A, Em=9A, Dm=7A ...

export interface CamelotKey { num: number; letter: "A" | "B"; code: string }

export function toCamelot(keyPc: number, mode: "Dur" | "Moll"): CamelotKey {
  const pc = ((keyPc % 12) + 12) % 12;
  const num = mode === "Dur" ? CAMELOT_MAJOR[pc] : CAMELOT_MINOR[pc];
  const letter = mode === "Dur" ? "B" : "A";
  return { num, letter, code: `${num}${letter}` };
}

/** Harmonische Distanz auf dem Camelot-Rad: 0 = identisch, 1 = perfekt kompatibel (±1 oder A↔B). */
export function camelotDistance(a: CamelotKey, b: CamelotKey): number {
  const diff = Math.min(Math.abs(a.num - b.num), 12 - Math.abs(a.num - b.num));
  if (diff === 0 && a.letter === b.letter) return 0;
  if (diff === 0 && a.letter !== b.letter) return 1;
  if (diff === 1 && a.letter === b.letter) return 1;
  return diff + (a.letter === b.letter ? 0 : 1);
}

/* ---------------- Playlist-Datenmodell ---------------- */

export interface PlaylistTrack {
  id: string;
  name: string;
  channels: Float32Array[];
  sampleRate: number;
  duration: number;
  bpm: number;
  keyPc: number;
  keyName: string;
  keyMode: "Dur" | "Moll";
  camelot: CamelotKey;
  integratedLufs: number;
  detectedA4Hz: number;
  tuningConfidence: number;
  /** Übergang von diesem Track zum nächsten Track. */
  transitionOut: TransitionType;
  transitionSec: number;
  favorite?: boolean;
  rating?: number;             // 0..5 Sterne
  tags?: string[];             // z. B. ["Warm-up", "Peak-Time", "Hypnotic"]
  artist?: string;
  album?: string;
  genre?: string;
  year?: string;
  energy?: number;             // 0..1 messbare Energie (LUFS, Onsets, Crest)
  brightness?: number;         // 0..1 spektrale Helligkeit (Centroid)
  vocalScore?: number;         // 0..1 Mitten-/Präsenz-Indikator (keine KI)
  mood?: string;               // deterministisches Klangcharakter-Label
  playCount?: number;
  lastPlayedAt?: number;
  /** Normierte 7-Band-Spektralenergie (0..1) für Cover-Art & Visuals – aus echter Analyse. */
  spectrumBands?: number[];
  /** Cover aus dem ID3-Tag (Blob-URL, nur zur Laufzeit – wird nicht persistiert). */
  coverUrl?: string;
  /** Stabile SongId (Store „songs“) – Phase 1 Ecosystem-Bibliothek. */
  songId?: string;
  /** P3: automatisch erkannte Abschnitte (heuristische Konfidenz, kein ML). */
  structure?: { startSec: number; endSec: number; label: string; confidence: number }[];
  /** Konsolidierung: Akkordfolge der Analyse (B-Klasse, wird ins SongObject übernommen). */
  chords?: { t: number; dur: number; label: string; conf?: number }[];
  /** Geschätzte Taktart (analyzeMusic.assumedMeter). */
  timeSignature?: string;
  audibleStartSec?: number;
  audibleEndSec?: number;
  cuePoints?: { label: string; timeSec: number }[];
  /**
   * Masteringstatus des Titels. Wird beim Mastern aus dem Studio am Asset
   * festgehalten, damit Analysewerte und Master-Status am Titel sichtbar sind.
   */
  masterStatus?: {
    at: number;
    lufs: number;
    truePeakDb: number;
    versionId: string;
    profile: string;
    qaStatus: "PASS" | "WARNUNG" | "FAIL";
  };
  /** Kennzeichnet den Titel als Original-Asset (unveränderlich) vs. Bearbeitung. */
  assetOrigin?: "original" | "master";
}

export interface PlaylistMixConfig {
  autoTuneEnabled: boolean;
  targetA4Hz: number;
  pitchMode: PitchMode;
  normalizeLufs: boolean;
  targetLufs: number;
  ceilingDb: number;
  defaultTransitionSec: number;
  enabledRandomPool: TransitionType[];
  bpmAwareRandom: boolean;
  trimSilence?: boolean;
}

export const DEFAULT_MIX_CONFIG: PlaylistMixConfig = {
  autoTuneEnabled: true,
  targetA4Hz: 432.0,
  pitchMode: "varispeed",
  normalizeLufs: true,
  targetLufs: -14.0,
  ceilingDb: -1.0,
  defaultTransitionSec: 8,
  enabledRandomPool: ["equal_power", "bass_swap", "filter_sweep", "beatmatch_ramp", "echo_out", "vinyl_brake", "noise_riser"],
  bpmAwareRandom: true,
  trimSilence: true,
};

/** Sortiert eine Playlist nach Harmonic Mixing (Camelot + sanfte BPM-Führung). */
export function sortPlaylistHarmonic(tracks: PlaylistTrack[]): PlaylistTrack[] {
  if (tracks.length <= 2) return [...tracks];
  const remaining = [...tracks];
  // Start beim langsamsten Track für natürlichen Energie-Aufbau
  remaining.sort((a, b) => a.bpm - b.bpm);
  const ordered: PlaylistTrack[] = [remaining.shift()!];
  while (remaining.length > 0) {
    const cur = ordered[ordered.length - 1];
    let bestIdx = 0, bestScore = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const cDist = camelotDistance(cur.camelot, cand.camelot);
      const bpmDiff = Math.abs(cur.bpm - cand.bpm);
      const score = cDist * 14 + bpmDiff * 0.7;
      if (score < bestScore) { bestScore = score; bestIdx = i; }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered;
}

/**
 * Regelgestützte Zufallsauswahl der Übergänge zwischen aufeinanderfolgenden Tracks.
 * Berücksichtigt den aktiven Pool und optional BPM-Differenz sowie Camelot-Kompatibilität.
 */
export function pickRandomTransitions(
  tracks: PlaylistTrack[],
  pool: TransitionType[],
  bpmAware: boolean,
  seed?: number
): TransitionType[] {
  const activePool: TransitionType[] = pool.length > 0 ? pool : ["equal_power"];
  const rng = seed !== undefined ? makeLcg(seed) : Math.random;
  const result: TransitionType[] = [];

  for (let i = 0; i < tracks.length; i++) {
    if (i === tracks.length - 1) {
      result.push(tracks[i].transitionOut);
      continue;
    }
    const a = tracks[i], b = tracks[i + 1];
    const bpmDiff = Math.abs(a.bpm - b.bpm);
    const harmonicOk = camelotDistance(a.camelot, b.camelot) <= 1;

    const weights = activePool.map((type) => {
      if (!bpmAware) return 1;
      if (bpmDiff <= 10) {
        if (type === "beatmatch_ramp") return harmonicOk ? 3.2 : 2.2;
        if (type === "bass_swap") return harmonicOk ? 3.0 : 2.0;
        if (type === "equal_power") return 1.8;
        if (type === "filter_sweep" || type === "noise_riser") return 1.4;
        if (type === "echo_out") return 0.9;
        return 0.6;
      } else {
        // Großer BPM-Sprung: Tempo-unabhängige Übergänge bevorzugen
        if (type === "echo_out" || type === "vinyl_brake" || type === "filter_sweep") return 3.0;
        if (type === "noise_riser" || type === "hard_cut") return 2.2;
        if (type === "equal_power") return 1.2;
        return 0.35; // beatmatch_ramp bei >10 BPM Sprung selten
      }
    });

    // Vermeiden, zweimal direkt hintereinander denselben Übergang zu wählen (falls Pool > 1)
    const prev = i > 0 ? result[i - 1] : null;
    const adjusted = weights.map((w, idx) => (activePool.length > 1 && activePool[idx] === prev ? w * 0.25 : w));
    const sum = adjusted.reduce((acc, v) => acc + v, 0);
    let r = rng() * sum;
    let picked = activePool[0];
    for (let k = 0; k < activePool.length; k++) {
      r -= adjusted[k];
      if (r <= 0) { picked = activePool[k]; break; }
    }
    result.push(picked);
  }
  return result;
}

/* ---------------- Einzelne DSP-Übergangs-Renderer ---------------- */

export function ensureStereo(ch: Float32Array[]): [Float32Array, Float32Array] {
  return ch.length >= 2 ? [ch[0], ch[1]] : [ch[0], new Float32Array(ch[0])];
}

/** Rendert die Überlappungszone [L, R] zwischen Tail von Track A und Head von Track B. */
export function renderTransitionSegment(
  tailA: [Float32Array, Float32Array],
  headB: [Float32Array, Float32Array],
  type: TransitionType,
  sampleRate: number,
  bpmA: number,
  bpmB: number
): [Float32Array, Float32Array] {
  const len = Math.min(tailA[0].length, headB[0].length);
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);
  if (len <= 0) return [outL, outR];

  if (type === "hard_cut") {
    const mid = len >> 1;
    const xf = Math.min(Math.round(sampleRate * 0.015), mid);
    for (let i = 0; i < len; i++) {
      if (i < mid - xf) {
        outL[i] = tailA[0][i]; outR[i] = tailA[1][i];
      } else if (i < mid + xf) {
        const u = (i - (mid - xf)) / (2 * xf);
        const gA = Math.cos(u * Math.PI * 0.5), gB = Math.sin(u * Math.PI * 0.5);
        outL[i] = tailA[0][i] * gA + headB[0][i] * gB;
        outR[i] = tailA[1][i] * gA + headB[1][i] * gB;
      } else {
        outL[i] = headB[0][i]; outR[i] = headB[1][i];
      }
    }
    return [outL, outR];
  }

  if (type === "equal_power") {
    for (let i = 0; i < len; i++) {
      const u = i / Math.max(1, len - 1);
      const gA = Math.cos(u * Math.PI * 0.5);
      const gB = Math.sin(u * Math.PI * 0.5);
      outL[i] = tailA[0][i] * gA + headB[0][i] * gB;
      outR[i] = tailA[1][i] * gA + headB[1][i] * gB;
    }
    return [outL, outR];
  }

  if (type === "bass_swap") {
    // 220-Hz-Split: Low = LP(x), High = x - Low (phasenkohärente Summe = Original)
    const lp = calcBiquad("lowpass", 220, 0, 0.7071, sampleRate);
    const lowAL = new Float32Array(tailA[0].subarray(0, len));
    const lowAR = new Float32Array(tailA[1].subarray(0, len));
    const lowBL = new Float32Array(headB[0].subarray(0, len));
    const lowBR = new Float32Array(headB[1].subarray(0, len));
    const stA = makeBiquadStates(2), stB = makeBiquadStates(2);
    processBiquad(lp, stA[0], lowAL); processBiquad(lp, stA[1], lowAR);
    processBiquad(lp, stB[0], lowBL); processBiquad(lp, stB[1], lowBR);

    for (let i = 0; i < len; i++) {
      const u = i / Math.max(1, len - 1);
      // Mitten/Höhen blenden sanft über die gesamte Dauer
      const gMidA = Math.cos(u * Math.PI * 0.5);
      const gMidB = Math.sin(u * Math.PI * 0.5);
      // Bass tauscht zügig um den Mittelpunkt (u ∈ [0.42 .. 0.58])
      const s = Math.min(1, Math.max(0, (u - 0.42) / 0.16));
      const gLowA = Math.cos(s * Math.PI * 0.5);
      const gLowB = Math.sin(s * Math.PI * 0.5);

      const hiAL = tailA[0][i] - lowAL[i], hiAR = tailA[1][i] - lowAR[i];
      const hiBL = headB[0][i] - lowBL[i], hiBR = headB[1][i] - lowBR[i];

      outL[i] = lowAL[i] * gLowA + hiAL * gMidA + lowBL[i] * gLowB + hiBL * gMidB;
      outR[i] = lowAR[i] * gLowA + hiAR * gMidA + lowBR[i] * gLowB + hiBR * gMidB;
    }
    return [outL, outR];
  }

  if (type === "filter_sweep") {
    // Track A: dynamischer Lowpass 18 kHz → 260 Hz; Track B: dynamischer Highpass 2600 Hz → 20 Hz
    const stA = makeBiquadStates(2), stB = makeBiquadStates(2);
    const chunk = 128;
    const fA = [new Float32Array(len), new Float32Array(len)];
    const fB = [new Float32Array(len), new Float32Array(len)];
    fA[0].set(tailA[0].subarray(0, len)); fA[1].set(tailA[1].subarray(0, len));
    fB[0].set(headB[0].subarray(0, len)); fB[1].set(headB[1].subarray(0, len));

    for (let s = 0; s < len; s += chunk) {
      const e = Math.min(len, s + chunk);
      const u = s / Math.max(1, len - 1);
      const fcA = 18000 * Math.pow(260 / 18000, u);
      const fcB = 2600 * Math.pow(20 / 2600, u);
      const cA = calcBiquad("lowpass", fcA, 0, 1.15, sampleRate);
      const cB = calcBiquad("highpass", fcB, 0, 1.15, sampleRate);
      processBiquad(cA, stA[0], fA[0].subarray(s, e));
      processBiquad(cA, stA[1], fA[1].subarray(s, e));
      processBiquad(cB, stB[0], fB[0].subarray(s, e));
      processBiquad(cB, stB[1], fB[1].subarray(s, e));
    }
    for (let i = 0; i < len; i++) {
      const u = i / Math.max(1, len - 1);
      const gA = Math.cos(u * Math.PI * 0.5);
      const gB = Math.sin(u * Math.PI * 0.5);
      outL[i] = fA[0][i] * gA + fB[0][i] * gB;
      outR[i] = fA[1][i] * gA + fB[1][i] * gB;
    }
    return [outL, outR];
  }

  if (type === "beatmatch_ramp") {
    // Tempo-Rampe: Track A nähert sich linear BPM B an (begrenzt auf ±15 %),
    // kombiniert mit Bass-Swap für saubere Club-Übergänge
    const targetRate = bpmA > 30 && bpmB > 30 ? Math.min(1.15, Math.max(0.85, bpmB / bpmA)) : 1;
    const warpedAL = new Float32Array(len);
    const warpedAR = new Float32Array(len);
    let pos = 0;
    for (let i = 0; i < len; i++) {
      const u = i / Math.max(1, len - 1);
      const rate = 1 + (targetRate - 1) * u;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      if (idx + 1 < len) {
        warpedAL[i] = tailA[0][idx] * (1 - frac) + tailA[0][idx + 1] * frac;
        warpedAR[i] = tailA[1][idx] * (1 - frac) + tailA[1][idx + 1] * frac;
      }
      pos += rate;
    }
    return renderTransitionSegment([warpedAL, warpedAR], headB, "bass_swap", sampleRate, bpmA, bpmB);
  }

  if (type === "echo_out") {
    // Tempo-synchrones ¾-Beat-Delay mit Hochpass-Feedback auf Track A
    const beatSec = bpmA > 30 ? 60 / bpmA : 0.5;
    const delaySamples = Math.max(64, Math.min(Math.round(sampleRate * 1.5), Math.round(beatSec * 0.75 * sampleRate)));
    const dL = new Float32Array(delaySamples);
    const dR = new Float32Array(delaySamples);
    let wp = 0;
    const hpC = calcBiquad("highpass", 420, 0, 0.7071, sampleRate);
    const hpSt = makeBiquadStates(2);
    const fb = 0.62;
    const one = new Float32Array(1);

    for (let i = 0; i < len; i++) {
      const u = i / Math.max(1, len - 1);
      // Trockensignal A blendet in der ersten Hälfte aus, Echo trägt bis zum Ende
      const dryA = Math.max(0, Math.cos(Math.min(1, u * 1.8) * Math.PI * 0.5));
      const inL = tailA[0][i] * dryA;
      const inR = tailA[1][i] * dryA;
      const tapL = dL[wp], tapR = dR[wp];
      one[0] = tapL; processBiquad(hpC, hpSt[0], one); const fL = one[0];
      one[0] = tapR; processBiquad(hpC, hpSt[1], one); const fR = one[0];
      dL[wp] = inL + fL * fb;
      dR[wp] = inR + fR * fb;
      wp = (wp + 1) % delaySamples;

      // Track B blendet ab 35 % ein
      const uB = Math.max(0, Math.min(1, (u - 0.3) / 0.55));
      const gB = Math.sin(uB * Math.PI * 0.5);
      const echoFade = 1 - Math.pow(u, 3);
      outL[i] = (inL + tapL * 0.75 * echoFade) + headB[0][i] * gB;
      outR[i] = (inR + tapR * 0.75 * echoFade) + headB[1][i] * gB;
    }
    return [outL, outR];
  }

  if (type === "vinyl_brake") {
    // Exponentielles Abbremsen von Track A über 60 % des Fensters, dann harter Drop von Track B
    const brakeEnd = Math.floor(len * 0.58);
    let pos = 0;
    for (let i = 0; i < len; i++) {
      let aL = 0, aR = 0;
      if (i < brakeEnd) {
        const u = i / Math.max(1, brakeEnd - 1);
        const speed = Math.pow(Math.max(0, 1 - u), 1.85);
        const idx = Math.floor(pos);
        const frac = pos - idx;
        if (idx + 1 < len) {
          const env = u > 0.85 ? (1 - u) / 0.15 : 1;
          aL = (tailA[0][idx] * (1 - frac) + tailA[0][idx + 1] * frac) * env;
          aR = (tailA[1][idx] * (1 - frac) + tailA[1][idx + 1] * frac) * env;
        }
        pos += speed;
      }
      const dropStart = Math.max(0, brakeEnd - Math.round(sampleRate * 0.04));
      let bL = 0, bR = 0;
      if (i >= dropStart) {
        const bi = i - dropStart;
        const fade = Math.min(1, bi / Math.max(1, Math.round(sampleRate * 0.02)));
        bL = headB[0][bi] * fade;
        bR = headB[1][bi] * fade;
      }
      outL[i] = aL + bL;
      outR[i] = aR + bR;
    }
    return [outL, outR];
  }

  // noise_riser: Equal-Power + aufsteigender Bandpass-Rosa-Rausch-Riser
  const rng = makeLcg(99173);
  const riser = new Float32Array(len);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = rng() * 2 - 1;
    b0 = 0.997 * b0 + w * 0.04;
    b1 = 0.985 * b1 + w * 0.09;
    b2 = 0.950 * b2 + w * 0.14;
    riser[i] = (b0 + b1 + b2 + w * 0.15) * 0.45;
  }
  const stR = makeBiquadStates(1)[0];
  const chunk = 128;
  for (let s = 0; s < len; s += chunk) {
    const e = Math.min(len, s + chunk);
    const u = s / Math.max(1, len - 1);
    const fc = 280 * Math.pow(6500 / 280, Math.min(1, u * 1.15));
    const lp = calcBiquad("lowpass", fc, 0, 2.2, sampleRate);
    processBiquad(lp, stR, riser.subarray(s, e));
  }
  for (let i = 0; i < len; i++) {
    const u = i / Math.max(1, len - 1);
    const gA = Math.cos(u * Math.PI * 0.5);
    const gB = Math.sin(u * Math.PI * 0.5);
    // Riser baut bis u = 0,58 auf und klingt danach sanft ab
    const rEnv = u < 0.58 ? Math.pow(Math.max(0, u / 0.58), 1.8) : Math.pow(Math.max(0, 1 - (u - 0.58) / 0.42), 2.2);
    const rSig = riser[i] * rEnv * 0.35;
    outL[i] = tailA[0][i] * gA + headB[0][i] * gB + rSig;
    outR[i] = tailA[1][i] * gA + headB[1][i] * gB - rSig * 0.85;
  }
  return [outL, outR];
}

/* ---------------- Gesamt-Mixdown-Renderer für die Playlist ---------------- */

export interface MixCue {
  index: number;
  name: string;
  startSec: number;
  tuningRatio: number;
  sourceA4Hz: number;
  targetA4Hz: number;
  transitionOut: TransitionType | null;
}

export interface MixRenderResult {
  channels: [Float32Array, Float32Array];
  sampleRate: number;
  duration: number;
  cues: MixCue[];
}

export async function renderPlaylistMix(
  tracks: PlaylistTrack[],
  config: PlaylistMixConfig,
  onProgress?: (label: string, fraction: number) => void
): Promise<MixRenderResult> {
  if (tracks.length === 0) throw new Error("Playlist ist leer");
  const targetSr = tracks[0].sampleRate;
  const prepared: { L: Float32Array; R: Float32Array; bpm: number; ratio: number; srcA4: number }[] = [];

  for (let i = 0; i < tracks.length; i++) {
    const tr = tracks[i];
    onProgress?.(`Track ${i + 1}/${tracks.length}: Tuning & Pegel …`, (i / (tracks.length + 1)) * 0.7);
    let chans = tr.channels;
    if (tr.sampleRate !== targetSr) {
      chans = await resampleAudio(chans, tr.sampleRate, targetSr);
    }

    // Optional tote Intro-/Outro-Stille entfernen, damit DJ-Übergänge punktgenau sitzen
    if (config.trimSilence) {
      const bounds = detectSilenceBounds(chans, targetSr, -50, 40);
      if (bounds.trimmedStartSec > 0.15 || bounds.trimmedEndSec > 0.15) {
        chans = trimSilenceChannels(chans, bounds, targetSr);
      }
    }

    // Individuelles Auto-Tuning pro Track (gemessener Kammerton → Ziel-Kammerton, z. B. 432 Hz)
    const srcA4 = tr.tuningConfidence >= 0.25 ? tr.detectedA4Hz : 440;
    const ratio = config.autoTuneEnabled ? config.targetA4Hz / srcA4 : 1.0;
    if (config.autoTuneEnabled && Math.abs(ratio - 1) > 0.0002) {
      chans = await applyPrecisionTuning(chans, targetSr, ratio, config.pitchMode);
    }

    const [L0, R0] = ensureStereo(chans);
    const L = new Float32Array(L0);
    const R = new Float32Array(R0);

    // Optionaler EBU-R128-Lautheitsangleich
    if (config.normalizeLufs && Number.isFinite(tr.integratedLufs) && tr.integratedLufs > -55) {
      const gainDb = Math.max(-12, Math.min(12, config.targetLufs - tr.integratedLufs));
      const g = dbToLin(gainDb);
      for (let k = 0; k < L.length; k++) { L[k] *= g; R[k] *= g; }
    }

    prepared.push({
      L, R,
      bpm: config.pitchMode === "varispeed" ? tr.bpm * ratio : tr.bpm,
      ratio,
      srcA4,
    });
    await new Promise((r) => setTimeout(r, 0));
  }

  onProgress?.("DJ-Übergänge werden gerendert …", 0.75);

  // Gesamtlänge berechnen
  const overlaps: number[] = [];
  for (let i = 0; i < prepared.length - 1; i++) {
    const req = Math.round(tracks[i].transitionSec * targetSr);
    const maxOv = Math.floor(Math.min(prepared[i].L.length, prepared[i + 1].L.length) * 0.45);
    overlaps.push(Math.max(128, Math.min(req, maxOv)));
  }
  let totalSamples = prepared.reduce((acc, p) => acc + p.L.length, 0);
  for (const ov of overlaps) totalSamples -= ov;

  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);
  const cues: MixCue[] = [];

  let cursor = 0;
  for (let i = 0; i < prepared.length; i++) {
    const p = prepared[i];
    const prevOv = i > 0 ? overlaps[i - 1] : 0;
    const nextOv = i < prepared.length - 1 ? overlaps[i] : 0;

    cues.push({
      index: i + 1,
      name: tracks[i].name,
      startSec: Math.max(0, (cursor - prevOv) / targetSr),
      tuningRatio: p.ratio,
      sourceA4Hz: p.srcA4,
      targetA4Hz: config.autoTuneEnabled ? config.targetA4Hz : p.srcA4,
      transitionOut: i < prepared.length - 1 ? tracks[i].transitionOut : null,
    });

    // Kernbereich dieses Tracks (ohne prevOv am Anfang, ohne nextOv am Ende)
    const bodyStart = prevOv;
    const bodyEnd = p.L.length - nextOv;
    if (bodyEnd > bodyStart) {
      mixL.set(p.L.subarray(bodyStart, bodyEnd), cursor);
      mixR.set(p.R.subarray(bodyStart, bodyEnd), cursor);
      cursor += bodyEnd - bodyStart;
    }

    // Übergang zum nächsten Track
    if (i < prepared.length - 1) {
      const ov = overlaps[i];
      const next = prepared[i + 1];
      const tailA: [Float32Array, Float32Array] = [
        p.L.subarray(p.L.length - ov),
        p.R.subarray(p.R.length - ov),
      ];
      const headB: [Float32Array, Float32Array] = [
        next.L.subarray(0, ov),
        next.R.subarray(0, ov),
      ];
      const [tL, tR] = renderTransitionSegment(
        tailA, headB, tracks[i].transitionOut, targetSr, p.bpm, next.bpm
      );
      mixL.set(tL, cursor);
      mixR.set(tR, cursor);
      cursor += ov;
    }
  }

  onProgress?.("Brickwall-Schutzlimiter …", 0.92);
  const limState = makeLimiterState(2, Math.ceil(0.005 * targetSr));
  processLimiter([mixL, mixR], { ceilingDb: config.ceilingDb, lookaheadMs: 5, releaseMs: 120, inputGainDb: 0 }, targetSr, limState, null, 512);
  sanitize(mixL); sanitize(mixR);

  return {
    channels: [mixL, mixR],
    sampleRate: targetSr,
    duration: mixL.length / targetSr,
    cues,
  };
}
