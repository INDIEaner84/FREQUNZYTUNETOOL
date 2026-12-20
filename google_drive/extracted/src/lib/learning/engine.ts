/**
 * MUSCAL MUSIC LEARNING ENGINE – Bewertung, Adaptive Difficulty, Fortschritt
 * --------------------------------------------------------------------------
 * Gemeinsame Scoring-Primitiven aller Instrument-Engines:
 *  - Timing: bindet die BESTEHENDE Quelle evaluateRhythmTap (creative.ts)
 *    an – keine zweite Timing-Tabelle (eine Quelle).
 *  - Pitch/Sequenz: eigene DSP-Näherung (Cent-Abweichung, indexweise
 *    Sequenztreffer) – regelbasiert, KI-frei.
 *  - Adaptive Difficulty: gleitende Erfolgsquote der letzten Versuche.
 *  - Fortschritt: reine State-Transitions (Persistenz später an storage).
 */
import { evaluateRhythmTap } from "@/lib/audio/creative";
import {
  SCORE_PASS, clampLevel,
  type DifficultyLevel, type LearningState, type ProgressRecord, type ScoreResult,
} from "./types";

/* ---------------- Timing (delegiert an die bestehende Quelle) -------------- */

export interface TimingResult {
  rating: ReturnType<typeof evaluateRhythmTap>["rating"];
  points: number;      // 0..100
  direction: ReturnType<typeof evaluateRhythmTap>["direction"];
}

/** Bewertet einen Tap-Offset in ms gegen die etablierten Fenster (30/65/115). */
export function scoreTiming(offsetMs: number): TimingResult {
  const r = evaluateRhythmTap(offsetMs);
  return { rating: r.rating, points: r.points, direction: r.direction };
}

/* ---------------- Pitch (Cent-Abweichung, 1200·log2) ---------------------- */

/**
 * Bewertet die Tonhöhe: 100 bei perfekter Übereinstimmung, linear fallend
 * bis 0 bei toleranceCents (Standard 50 ct = halbe Note). Erwartet und
 * tatsächliche Frequenz in Hz (oder MIDI-Note über midiToHz).
 */
export function scorePitch(expectedHz: number, actualHz: number, toleranceCents = 50): number {
  if (!(expectedHz > 0) || !(actualHz > 0)) return 0;
  const cents = Math.abs(1200 * Math.log2(actualHz / expectedHz));
  if (cents >= toleranceCents) return 0;
  return Math.round(100 * (1 - cents / toleranceCents));
}

/** MIDI-Note (60 = C4) → Hz über die A4-Referenz (440 Hz). */
export function midiToHz(midi: number, a4Hz = 440): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

/* ---------------- Sequenz (indexweise Trefferquote) ----------------------- */

/**
 * Bewertet eine abgespielte gegen eine erwartete Note-Folge (MIDI-Noten).
 * Pro Position: identisch (±toleranceSemitones) = Treffer; die Länge
 * wird mit bestraft (längere/kürzere Antwort senkt den Höchstwert).
 */
export function scoreSequence(
  expected: number[],
  actual: number[],
  toleranceSemitones = 0,
): number {
  if (expected.length === 0) return 0;
  const n = Math.max(expected.length, actual.length);
  let hits = 0;
  for (let i = 0; i < expected.length; i++) {
    const a = actual[i];
    if (a == null) continue;
    if (Math.abs(a - expected[i]) <= toleranceSemitones) hits++;
  }
  return Math.round((hits / n) * 100);
}

/* ---------------- Aggregation zu ScoreResult ------------------------------ */

/**
 * Aggregiert Teilwerte (0..100) zum ScoreResult; Gewichte fehlen = gleich.
 * Feedback nennt nur konkrete Schwächen (keine leeren Glückwünsche).
 */
export function aggregateScore(
  parts: Record<string, number>,
  weights?: Record<string, number>,
  labels?: Record<string, string>,
): ScoreResult {
  const keys = Object.keys(parts);
  if (keys.length === 0) {
    return { total: 0, parts: {}, passed: false, feedback: ["Keine Kriterien bewertet."] };
  }
  let wSum = 0;
  let acc = 0;
  for (const k of keys) {
    const w = weights?.[k] ?? 1;
    const v = Math.max(0, Math.min(100, parts[k] ?? 0));
    wSum += w;
    acc += v * w;
  }
  const total = wSum > 0 ? Math.round(acc / wSum) : 0;
  const passed = total >= SCORE_PASS;
  const feedback: string[] = [];
  for (const k of keys) {
    const v = parts[k] ?? 0;
    if (v < SCORE_PASS) {
      const label = labels?.[k] ?? k;
      feedback.push(`${label}: ${Math.round(v)}/100 – noch unter der Bestehensgrenze.`);
    }
  }
  if (feedback.length === 0) feedback.push("Alle Kriterien bestanden.");
  return { total, parts, passed, feedback };
}

/* ---------------- Adaptive Difficulty ------------------------------------- */

/**
 * Bestimmt die nächste Stufe aus den letzten Versuchen:
 *  - ø ≥ upAt (Standard 80) über window Versuche → +1 Stufe,
 *  - ø < downAt (Standard 50) → −1 Stufe,
 *  - sonst Bestand halten. Immer geklemmt auf 1..10.
 */
export function adaptiveNextLevel(
  current: DifficultyLevel,
  recentScores: number[],
  opts: { window?: number; upAt?: number; downAt?: number } = {},
): DifficultyLevel {
  const { window = 5, upAt = 80, downAt = 50 } = opts;
  const base = clampLevel(current);
  if (recentScores.length < window) return base;
  const slice = recentScores.slice(-window);
  const avg = slice.reduce((s, x) => s + x, 0) / slice.length;
  if (avg >= upAt) return clampLevel(base + 1);
  if (avg < downAt) return clampLevel(base - 1);
  return base;
}

/* ---------------- Fortschritt (reine State-Transition) -------------------- */

/** Legt einen frischen Fortschritts-Eintrag an (Startstufe 1). */
export function initialProgress(exerciseId: string, level: DifficultyLevel = 1, at = Date.now()): ProgressRecord {
  return { exerciseId, attempts: 0, bestScore: 0, lastScore: 0, level: clampLevel(level), streak: 0, updatedAt: at };
}

/**
 * Wendet einen Versuch auf den Zustand an: zählt mit, pflegt Bestwert,
 * Streak (Reset bei Durchfall) und wächst über adaptiveNextLevel.
 * Gibt EINEN frischen Zustand zurück (unveränderlich, testbar).
 */
export function applyAttempt(
  state: LearningState,
  meta: { id: string; level: DifficultyLevel },
  score: number,
  recentScores: number[] = [],
  at = Date.now(),
): LearningState {
  const prev = state.progress[meta.id] ?? initialProgress(meta.id, meta.level, at);
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const passed = s >= SCORE_PASS;
  const next: ProgressRecord = {
    ...prev,
    attempts: prev.attempts + 1,
    bestScore: Math.max(prev.bestScore, s),
    lastScore: s,
    level: adaptiveNextLevel(prev.level, [...recentScores, s]),
    streak: passed ? prev.streak + 1 : 0,
    updatedAt: at,
  };
  return { progress: { ...state.progress, [meta.id]: next } };
}
