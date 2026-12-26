/**
 * MUSCAL ACADEMY – Übungskatalog (Ecosystem P5)
 * ------------------------------------------------
 * Konkrete Übungen auf der BESTEHENDE Learning-Engine
 * (learning/engine.ts: scoreTiming/scorePitch/scoreSequence/applyAttempt)
 * und dem bestehenden Sound (creative.ts: creativeSynth/metronome).
 * KI-frei, keine neuen Audio-Engines, keine Fremd-Abhängigkeiten.
 *
 * Status ehrlich:
 *  - „spielbar": Kern + UI in dieser Auslieferung vorhanden.
 *  - „kern-da": Bewertungskern fertig (reconstruction.ts), Spiel-UI fehlt.
 */
import type { ExerciseMeta, ScoreResult } from "./types";
import { SCORE_PASS } from "./types";
import { scorePitch } from "./engine";

export type ExerciseStatus = "spielbar" | "kern-da";

export interface AcademyExercise extends ExerciseMeta {
  status: ExerciseStatus;
  /** Kurze, ehrliche Spielbeschreibung (deutsch). */
  howTo: string;
}

export const ACADEMY_EXERCISES: readonly AcademyExercise[] = [
  {
    id: "timing_beat",
    instrument: "drums",
    title: "Beat-Timing",
    level: 1,
    status: "spielbar",
    howTo: "Metronom läuft – tippe genau auf den Klick (Leertaste oder Button). Bewertet über scoreTiming (30/65/115-ms-Fenster).",
  },
  {
    id: "pitch_match",
    instrument: "eartraining",
    title: "Tonhöhe treffen",
    level: 2,
    status: "spielbar",
    howTo: "Höre die Zielnote und spiele sie auf dem Mini-Piano nach. Bewertet über scorePitch (±50 Cent Toleranz).",
  },
  {
    id: "seq_memory",
    instrument: "piano",
    title: "Sequenz merken",
    level: 3,
    status: "spielbar",
    howTo: "Merke dir die gezeigte Tastenfolge und spiele sie nach. Bewertet über scoreSequence (indexweise Trefferquote).",
  },
  {
    id: "wrong_note",
    instrument: "eartraining",
    title: "Falscher Ton",
    level: 3,
    status: "spielbar",
    howTo: "Eine Tonfolge aus der Tonart wird gezeigt – einer der Töne gehört NICHT dazu. Klicke den Fremdklang. Bewertet über Treffer (100/0), Feedback nennt die Tonart.",
  },
  {
    id: "instrument_detect",
    instrument: "sounddesign",
    title: "Klangquelle lesen",
    level: 4,
    status: "spielbar",
    howTo: "Echte Messwerte (Onsets/s, Schwerpunkt, Flatness) eines Studio-Tracks + Hypothesen-Heuristik – wähle die dominierende Klangquelle. Ohne trainiertes Modell; Antwort = beste Hypothese inkl. Basis-Text.",
  },
  {
    id: "sounddesign_recon",
    instrument: "sounddesign",
    title: "Klang nachbauen",
    level: 5,
    status: "kern-da",
    howTo: "Bewertungskern ist fertig (learning/reconstruction.ts: spektral + parameter). Das vollständige Spiel folgt separat.",
  },
];

export function exerciseById(id: string): AcademyExercise | undefined {
  return ACADEMY_EXERCISES.find((e) => e.id === id);
}

/** Baut ein ScoreResult aus einem Pitch-Score (0..100) inkl. Cents-Abweichung. */
export function pitchScoreResult(expectedHz: number, actualHz: number): ScoreResult {
  const total = scorePitch(expectedHz, actualHz, 50);
  const cents = expectedHz > 0 && actualHz > 0
    ? Math.round(1200 * Math.log2(actualHz / expectedHz))
    : 0;
  const passed = total >= SCORE_PASS;
  const feedback: string[] = [];
  if (passed) feedback.push(`Treffer: ${Math.abs(cents)} Cent daneben.`);
  else if (total === 0) feedback.push(`${Math.abs(cents)} Cent daneben – außerhalb der ±50-Cent-Toleranz.`);
  else feedback.push(`Knapp: ${Math.abs(cents)} Cent daneben – näher an die Zielnote.`);
  return { total, parts: { pitch: total }, passed, feedback };
}

/** Baut ein ScoreResult aus einem Sequenz-Score (0..100) mit Ehrlichkeits-Feedback. */
export function sequenceScoreResult(total: number, expectedLen: number, actualLen: number): ScoreResult {
  const s = Math.max(0, Math.min(100, Math.round(total)));
  const passed = s >= SCORE_PASS;
  const feedback: string[] = [];
  if (actualLen !== expectedLen) {
    feedback.push(`${actualLen} statt ${expectedLen} Noten gespielt – Länge zählt mit.`);
  }
  if (passed && feedback.length === 0) feedback.push("Folge vollständig getroffen.");
  else if (!passed) feedback.push("Positionen fehlen oder weichen ab – nochmal ansehen.");
  return { total: s, parts: { sequence: s }, passed, feedback };
}
