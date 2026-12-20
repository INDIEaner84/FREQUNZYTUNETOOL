/**
 * MUSCAL MUSIC LEARNING ENGINE – gemeinsame Vokabular-Schicht
 * --------------------------------------------------------------------------
 * Gemeinsame Typen aller instrumentenspezifischen Lernmodule (Piano,
 * Guitar, Vocal, Drum, Sound Design, Ear Training). Ein Scoring-Format,
 * ein Fortschrittsformat, eine Adaptive-Difficulty-Regel – die einzelnen
 * Engines liefern nur ihre Eingabe-/Bewertungslogik (§5 Architektur).
 *
 * Bewusst reine Typen + Logik OHNE UI und OHNE Persistenz-Anbindung
 * (die kommt später an die bestehende storage-Layer, kein zweites
 * Inventar). Keine Fremd-SDK-Integration, KI-frei.
 */

/** Die sechs Lernbereiche der Academy. */
export type LearningInstrument =
  | "piano"
  | "guitar"
  | "vocal"
  | "drums"
  | "sounddesign"
  | "eartraining";

/** Schwierigkeitsstufe 1..10 (Sound-Design-Spiel nutzt 1..8 davon). */
export type DifficultyLevel = number;

export interface ExerciseMeta {
  id: string;
  instrument: LearningInstrument;
  title: string;
  level: DifficultyLevel;
}

/** Einzelbewertung einer Antwort/Versuchs (0..100, Bestehensgrenze 70). */
export interface ScoreResult {
  /** Gesamtpunktzahl 0..100 (gewichteter Mittelwert der parts). */
  total: number;
  /** Teilwerte nach Kriterium (z. B. { timing: 100, pitch: 46 }). */
  parts: Record<string, number>;
  passed: boolean;
  /** Konkretes, handlungsleitendes Feedback (deutsch, ehrlich). */
  feedback: string[];
}

export interface ProgressRecord {
  exerciseId: string;
  attempts: number;
  bestScore: number;
  lastScore: number;
  /** Aktuell gehaltene Stufe (aus adaptiveNextLevel gewachsen). */
  level: DifficultyLevel;
  /** Aufeinanderfolgende bestandene Versuche (Reset bei Durchfall). */
  streak: number;
  updatedAt: number;
}

export interface LearningState {
  progress: Record<string, ProgressRecord>;
}

export const SCORE_PASS = 70;

/** Klemmt einen Level-Wert in den gültigen Bereich. */
export function clampLevel(level: DifficultyLevel): DifficultyLevel {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(10, Math.round(level)));
}
