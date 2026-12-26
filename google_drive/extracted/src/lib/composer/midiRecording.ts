/**
 * MUSCAL Composer – Paket A1: MIDI-Recording-Grundlage.
 *
 *   • Loop-Timing (BPM/Taktart/Loop-Länge, Modulo-Wrap)
 *   • Quantisierung (Raster, Strength, Swing) – reine Mathematik
 *   • Aufnahmemodi Replace / Overdub / Take
 *   • Take-Modell (roher Aufnahmeversuch, unveränderte Original-Events)
 *
 * Architektur (docs/COMPOSER_ARCHITEKTUR.md §5, §6.1):
 *   Take ≠ PatternVersion – hier nur das Take-Modell; Versionierung
 *   kommt mit A2 (MusicalProject + IndexedDB).
 *   `at` = Millisekunden seit Loop-Start (0 … loopMs), nie absolut –
 *   damit Loops direkt abspielbar sind (§5-Datenmodell).
 *   Kein zweites Speicher-/Analyse-System, keine UI-Abhängigkeit.
 */

export type RecordMode = "replace" | "overdub" | "take";

export interface MidiRecordEvent {
  note: number; // MIDI-Note 0–127
  vel: number; // Velocity 0–127
  at: number; // ms seit Loop-Start (nach Wrap immer 0 ≤ at < loopMs)
}

export interface LoopTiming {
  bpm: number;
  bars: number; // Anzahl Takte im Loop (z. B. 4)
  timeSigNum?: number; // Zähler (default 4)
  timeSigDen?: number; // Nenner (default 4)
}

export interface QuantizeOptions {
  bpm: number;
  /**
   * Rasterschritt in Viertel-Beats: 0.25 = Sechzehntel (default),
   * 0.5 = Achtel, 1 = Viertel, 0.125 = Zweiunddreißigstel.
   */
  grid?: number;
  /** 0 = Original, 1 = voll aufs Raster (default 1). */
  strength?: number;
  /** 0–0.75: Backbeats verschieben (default 0). */
  swing?: number;
}

const DEFAULT_GRID = 0.25; // Sechzehntel
const MAX_STRENGTH = 1;
const MAX_SWING = 0.75;

/** Loop-Länge in ms: bars × (4/beat-Nenner-Takte) × Beat. */
export function loopLengthMs(t: LoopTiming): number {
  const den = t.timeSigDen ?? 4;
  const beatsPerBar = t.timeSigNum ?? 4;
  const beatMs = 60000 / t.bpm;
  // Takt in Vierteln: (timeSigNum * 4) / den
  const barMs = ((beatsPerBar * 4) / den) * beatMs;
  return t.bars * barMs;
}

/** Legt eine Zeit in den Loop (Modulo) – Overdub über die Grenze hinaus. */
export function wrapToLoop(at: number, loopMs: number): number {
  if (loopMs <= 0) return 0;
  const w = at % loopMs;
  return w < 0 ? w + loopMs : w;
}

const clamp = (v: number, lo: number, hi: number): number =>
  (v < lo ? lo : v > hi ? hi : v);

/**
 * Quantisiert Events (P1-Machbarkeitsnachweis, Composer-Doku §14.1):
 *   q = round(t/step)*step (+Swing auf Backbeats), dann Interpolation
 *   mit strength. strength=0 → identisch, strength=1 → exakt auf Grid.
 * Sortiert das Ergebnis nach `at` und behält die Original-Events unverändert
 * (reine Funktion, Input wird nicht mutiert).
 */
export function quantizeEvents(
  events: readonly MidiRecordEvent[],
  opts: QuantizeOptions,
): MidiRecordEvent[] {
  const { bpm } = opts;
  if (!Number.isFinite(bpm) || bpm <= 0) {
    throw new Error(`quantizeEvents: ungültiges bpm=${bpm}`);
  }
  const grid = opts.grid ?? DEFAULT_GRID;
  const strength = clamp(opts.strength ?? 1, 0, MAX_STRENGTH);
  const swing = clamp(opts.swing ?? 0, 0, MAX_SWING);

  const beatMs = 60000 / bpm;
  const stepMs = beatMs * grid; // Rasterschritt in ms

  const out = events.map((e) => {
    const stepIndex = Math.round(e.at / stepMs);
    let q = stepIndex * stepMs;
    // Swing: ungerade Raster-Positionen (Backbeats) verschieben.
    if (swing > 0 && stepIndex % 2 === 1) {
      q += swing * stepMs;
    }
    const at = e.at + (q - e.at) * strength;
    return { note: e.note, vel: e.vel, at };
  });

  out.sort((a, b) => a.at - b.at || a.note - b.note);
  return out;
}

/**
 * Wendet den Aufnahbemodus an:
 *   replace – der neue Durchlauf ersetzt den bisherigen Inhalt
 *   overdub – neue Events werden ergänzt (gwrappt, nach `at` sortiert)
 *   take    – der neue Durchlauf bleibt separat (hier: incoming unverändert,
 *             Wrap angewandt; die Ablage als eigener Take erfolgt beim Aufrufer)
 * Die Basis (`base`) wird nie mutiert – vorherige Versionen bleiben lesbar
 * (Owner-Vorgabe: nichts wird unbemerkt überschrieben).
 */
export function applyRecordMode(
  base: readonly MidiRecordEvent[],
  incoming: readonly MidiRecordEvent[],
  mode: RecordMode,
  loopMs: number,
): MidiRecordEvent[] {
  const wrap = (evs: readonly MidiRecordEvent[]): MidiRecordEvent[] =>
    evs.map((e) => ({ ...e, at: wrapToLoop(e.at, loopMs) }));

  switch (mode) {
    case "replace":
      return wrap(incoming);
    case "overdub":
      return [...wrap(base), ...wrap(incoming)].sort(
        (a, b) => a.at - b.at || a.note - b.note,
      );
    case "take":
      return wrap(incoming);
  }
}

/** Ein sicherter Aufnahmeversuch (A2 verlängert ihn um Version/Meta). */
export interface MidiTake {
  id: string;
  mode: RecordMode;
  createdAt: number;
  events: MidiRecordEvent[];
  /** Nach Quantisierung erzeugt? (Original bleibt in `rawEvents` erhalten). */
  quantized: boolean;
  rawEvents: MidiRecordEvent[];
}

let takeCounter = 0;

/**
 * Erzeugt einen Take aus einer Aufnahmesession:
 *   1. Original-Events sichern (nie verwerfen),
 *   2. optional quantisieren (Strength/Grid/Swing),
 *   3. in den Loop wrappen.
 */
export function createTake(
  events: readonly MidiRecordEvent[],
  mode: RecordMode,
  loopMs: number,
  quantize?: QuantizeOptions,
): MidiTake {
  const raw = events.map((e) => ({ ...e, at: wrapToLoop(e.at, loopMs) }));
  let final = raw;
  let didQuantize = false;
  if (quantize) {
    final = quantizeEvents(raw, quantize).map((e) => ({
      ...e,
      at: wrapToLoop(e.at, loopMs),
    }));
    didQuantize = true;
  }
  takeCounter += 1;
  return {
    id: `take-${Date.now()}-${takeCounter}`,
    mode,
    createdAt: Date.now(),
    events: final,
    quantized: didQuantize,
    rawEvents: raw,
  };
}
