/**
 * MUSCAL Composer – Paket B2: Pattern Capture (Ähnlichkeitserkennung).
 *
 * Owner-Vorgabe (Composer-Doku §6.3): „Eine Wiederholung muss nicht
 * exakt identisch sein, um als musikalisch verwandte Version erkannt
 * zu werden" – und: IMMER speichern, die Erkennung sortiert NUR ein
 * (Vorschlag, kein Pflicht-Auto-Save).
 *
 * Regelbasiert, KI-frei, deterministisch:
 *   similarity = 0.5 · Chroma-Overlap (Pitch-Klassen, mod 12)
 *               + 0.3 · Onset-Grid-F1 (getroffene Raster-Positionen)
 *               + 0.2 · Längen-Ratio (Spanne der Events)
 * Empfehlung ab RECOMMEND_THRESHOLD (0.82).
 */

import type { MidiRecordEvent, MidiTake } from "./midiRecording";

export const RECOMMEND_THRESHOLD = 0.82;

const DEFAULT_GRID_MS = 125; // 1/16 bei 120 BPM

/** Pitch-Klassen-Menge (mod 12). */
const pcs = (evs: readonly MidiRecordEvent[]): Set<number> =>
  new Set(evs.map((e) => ((e.note % 12) + 12) % 12));

/** Jaccard-Ähnlichkeit zweier Pitch-Klassen-Mengen (leer/leer = 1). */
export function chromaOverlap(
  a: readonly MidiRecordEvent[],
  b: readonly MidiRecordEvent[],
): number {
  const A = pcs(a);
  const B = pcs(b);
  if (A.size === 0 && B.size === 0) return 1;
  let inter = 0;
  for (const p of A) if (B.has(p)) inter++;
  return inter / (A.size + B.size - inter);
}

/** F1 über die getroffenen Raster-Positionen (1/16-Bins relativ zum Anfang). */
export function onsetGridF1(
  a: readonly MidiRecordEvent[],
  b: readonly MidiRecordEvent[],
  gridMs = DEFAULT_GRID_MS,
): number {
  const bins = (evs: readonly MidiRecordEvent[]): Set<number> =>
    new Set(evs.map((e) => Math.round(e.at / Math.max(1, gridMs))));
  const A = bins(a);
  const B = bins(b);
  if (A.size === 0 && B.size === 0) return 1;
  if (A.size === 0 || B.size === 0) return 0;
  let hit = 0;
  for (const x of A) if (B.has(x)) hit++;
  const precision = hit / A.size;
  const recall = hit / B.size;
  return precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
}

const span = (evs: readonly MidiRecordEvent[]): number => {
  if (evs.length === 0) return 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of evs) {
    if (e.at < lo) lo = e.at;
    if (e.at > hi) hi = e.at;
  }
  return hi - lo;
};

/** Verhältnis der Event-Spannen (1 = gleich lang, 0 = ein Take punktförmig). */
export function lengthRatio(
  a: readonly MidiRecordEvent[],
  b: readonly MidiRecordEvent[],
): number {
  const s1 = span(a);
  const s2 = span(b);
  const max = Math.max(s1, s2);
  if (max === 0) return 1;
  return Math.min(s1, s2) / max;
}

/** Gewichtete Ähnlichkeit zweier Event-Mengen (0..1). */
export function similarity(
  a: readonly MidiRecordEvent[],
  b: readonly MidiRecordEvent[],
): number {
  return (
    0.5 * chromaOverlap(a, b) +
    0.3 * onsetGridF1(a, b) +
    0.2 * lengthRatio(a, b)
  );
}

/**
 * Sucht den ähnlichsten Take unter `takes` (nur schon gesicherte).
 * Liefert ihn, wenn similarity ≥ threshold – sonst null.
 * Nie mutierend, kein Auto-Save (Owner: IMMER speichern, Erkennung
 * sortiert nur).
 */
export function findRelatedTake(
  takes: readonly MidiTake[],
  candidate: readonly MidiRecordEvent[],
  threshold = RECOMMEND_THRESHOLD,
): MidiTake | null {
  let best: MidiTake | null = null;
  let bestScore = 0;
  for (const t of takes) {
    const s = similarity(t.events, candidate);
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  }
  return best !== null && bestScore >= threshold ? best : null;
}
