/**
 * MUSCAL Composer – Paket C1: Harmonic Progression Engine.
 *
 * Owner-Vorgaben (Composer-Doku §6.4):
 *   • Echtzeit-Chorderkennung aus der aktiven Notenmenge
 *     (Interval-Set-Matching, Umkehrungen über die Bassnote) –
 *     reine Tabellen- + Mengenlogik, KI-frei, deterministisch.
 *   • Vorschläge NICHT nur aus der Tonarttabelle: Verlauf +
 *     Stimmführung fließen ein; ungewöhnliche Folgen sind IMMER
 *     wählbar (Musiktheorie = Navigation, keine Zugangskontrolle).
 *   • Hörbarkeit über den bestehenden CreativeSynth (eine Quelle).
 */

import type { MidiRecordEvent } from "./midiRecording";

export const NOTE_NAMES = [
  "C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B",
] as const;

export interface ChordTemplate {
  quality: string;
  suffix: string;
  /** Intervalle in Halbtönen ab dem Grundton (0 immer enthalten). */
  intervals: readonly number[];
}

/**
 * Templates – von vielen Noten zu wenigen geprüft, damit z. B.
 * C-E-G-B als maj7 und C-E-G als Dur erkannt wird (kleinstes
 * passendes Template gewinnt).
 */
export const CHORD_TEMPLATES: readonly ChordTemplate[] = [
  { quality: "m7♭5", suffix: "m7♭5", intervals: [0, 3, 6, 10] },
  { quality: "dim7", suffix: "°7", intervals: [0, 3, 6, 9] },
  { quality: "maj7", suffix: "maj7", intervals: [0, 4, 7, 11] },
  { quality: "m7", suffix: "m7", intervals: [0, 3, 7, 10] },
  { quality: "7", suffix: "7", intervals: [0, 4, 7, 10] },
  { quality: "6", suffix: "6", intervals: [0, 4, 7, 9] },
  { quality: "m6", suffix: "m6", intervals: [0, 3, 7, 9] },
  { quality: "sus4", suffix: "sus4", intervals: [0, 5, 7] },
  { quality: "dim", suffix: "°", intervals: [0, 3, 6] },
  { quality: "aug", suffix: "+", intervals: [0, 4, 8] },
  { quality: "Dur", suffix: "", intervals: [0, 4, 7] },
  { quality: "Moll", suffix: "m", intervals: [0, 3, 7] },
];

export interface ChordRecognition {
  rootPc: number;
  quality: string;
  /** tiefste aktive Note (mod 12) – bestimmt die Umkehrung. */
  bassPc: number;
  /** 0 = Grundstellung, 1 = erste Umkehrung, … */
  inversion: number;
  label: string; // z. B. "C", "Am", "G7", "C/E"
  midis: number[]; // Reproduktion für Hörbarkeit (Oktave 3–4)
}

const pcsOf = (notes: readonly number[]): number[] =>
  [...new Set(notes.map((n) => ((n % 12) + 12) % 12))].sort((a, b) => a - b);

/**
 * Erkennt den Akkord aus aktiv gehaltenen MIDI-Noten (mind. 3).
 * Regeln: für jeden möglichen Grundton wird das KLEINSTE Template
 * gesucht, das die Pitch-Klassen enthält (wenigste Zusatztöne) –
 * dann Umkehrung über die tiefste aktive Note.
 */
export function recognizeChord(activeNotes: readonly number[]): ChordRecognition | null {
  if (activeNotes.length < 3) return null;
  const pcs = pcsOf(activeNotes);
  const bassPc = ((Math.min(...activeNotes) % 12) + 12) % 12;

  let best: { root: number; tpl: ChordTemplate; extra: number } | null = null;
  for (const root of pcs) {
    const ivs = pcs.map((p) => (p - root + 12) % 12);
    for (const tpl of CHORD_TEMPLATES) {
      if (!ivs.every((i) => tpl.intervals.includes(i))) continue;
      const extra = tpl.intervals.length - ivs.length;
      if (!best || extra < best.extra) best = { root, tpl, extra };
    }
  }
  if (!best) return null;

  const { root, tpl } = best;
  const bassIdx = tpl.intervals.indexOf(((bassPc - root + 12) % 12));
  const inversion = bassIdx > 0 ? bassIdx : 0;
  const suffix = tpl.suffix;
  const label = inversion > 0
    ? `${NOTE_NAMES[root]}${suffix}/${NOTE_NAMES[bassPc]}`
    : `${NOTE_NAMES[root]}${suffix}`;

  // Reproduktion: Grundstellung in Oktave 4 (C4 = 60)
  const base = 60 + root;
  const midis = tpl.intervals.map((i) => base + i);

  return { rootPc: root, quality: tpl.quality, bassPc, inversion, label, midis };
}

export interface ChordSuggestion {
  rootPc: number;
  quality: string;
  label: string;
  midis: number[];
  /** 0..1 – relative Eignung im aktuellen Kontext (nie ein Ausschluss). */
  score: number;
  /** Hauptgrund für die Sortierung (Anzeige im UI). */
  reason: "Verlauf" | "Stimmführung" | "Funktion" | "Basis";
}

/** Diatonische Akkorde einer Tonart als {rootPc, quality}. */
const diatonic = (keyPc: number, mode: "Dur" | "Moll"): { rootPc: number; quality: string }[] => {
  const major = [0, 2, 4, 5, 7, 9, 11];
  const minor = [0, 2, 3, 5, 7, 8, 10];
  const deg = mode === "Dur" ? major : minor;
  const quals = mode === "Dur"
    ? ["Dur", "Moll", "Moll", "Dur", "Dur", "Moll", "dim"]
    : ["Moll", "dim", "Dur", "Moll", "Moll", "Dur", "Dur"];
  return deg.map((d, i) => ({ rootPc: (keyPc + d) % 12, quality: quals[i] }));
};

/** Gewicht der Funktion (grobe, bewusst unscharfe Navigation). */
const functionWeight = (rootPc: number, keyPc: number | undefined, mode: "Dur" | "Moll"): number => {
  if (keyPc === undefined) return 0.5;
  const deg = ((rootPc - keyPc) % 12 + 12) % 12;
  const majorDeg: Record<number, number> = { 0: 0.9, 5: 0.8, 7: 0.85, 9: 0.7, 2: 0.7, 4: 0.6, 11: 0.55 };
  const minorDeg: Record<number, number> = { 0: 0.9, 3: 0.8, 5: 0.75, 7: 0.8, 9: 0.7, 2: 0.6, 10: 0.55 };
  return (mode === "Dur" ? majorDeg : minorDeg)[deg] ?? 0.5;
};

/** Stimmführung: gemeinsame Pitch-Klassen + sanfter Basswechsel. */
const voiceLeading = (cur: ChordRecognition, cand: { rootPc: number; quality: string }): number => {
  const tpl = CHORD_TEMPLATES.find((t) => t.quality === cand.quality);
  if (!tpl) return 0.3;
  const curSet = new Set(pcsOf(cur.midis.map((m) => m))); // bereits pcs
  const candPcs = tpl.intervals.map((i) => (cand.rootPc + i) % 12);
  let shared = 0;
  for (const p of candPcs) if (curSet.has(p)) shared++;
  const overlap = shared / candPcs.length;
  const bassStep = Math.min(
    12 - Math.abs(cur.rootPc - cand.rootPc),
    Math.abs(cur.rootPc - cand.rootPc),
  ) / 12;
  return 0.65 * overlap + 0.35 * (1 - bassStep);
};

/** Verlaufsbonus: wiederkehrende Muster (z. B. I–vi–IV–V) und Nachbarn. */
const historyBonus = (
  history: readonly ChordRecognition[],
  cand: { rootPc: number; quality: string },
): number => {
  if (history.length === 0) return 0.3;
  const last = history[history.length - 1];
  if (last.rootPc === cand.rootPc && last.quality === cand.quality) return 0.15; // Stagnation
  const prev = history.length >= 2 ? history[history.length - 2] : null;
  // zyklisch: wenn vorletzter == Kandidat → Fortsetzung der Schleife
  if (prev && prev.rootPc === cand.rootPc && prev.quality === cand.quality) return 0.75;
  // Wiederaufnahme eines bekannten Akkords der Session
  const seen = history.filter((h) => h.rootPc === cand.rootPc && h.quality === cand.quality).length;
  return 0.3 + Math.min(0.4, seen * 0.2);
};

/**
 * Kontextuelle Folgeakkord-Vorschläge (top 6, sortiert).
 * Quellen: diatonische Kandidaten (+ Tritonus-Tausch als seltene
 * Option), gewichtet aus Funktion, Stimmführung und Verlauf.
 * NIE wird ein Kandidat ausgeschlossen – nur sortiert.
 */
export function suggestNextChords(
  current: ChordRecognition | null,
  history: readonly ChordRecognition[],
  keyPc?: number,
  mode: "Dur" | "Moll" = "Dur",
): ChordSuggestion[] {
  const pool: { rootPc: number; quality: string }[] = [];
  if (keyPc !== undefined) {
    pool.push(...diatonic(keyPc, mode));
    // Tritonus-Substitution (seltene, bewusst zugängliche Option)
    pool.push({ rootPc: (keyPc + 6) % 12, quality: "7" });
  } else if (current) {
    // Ohne Tonart: diatonische Nachbarn des aktuellen Grundtons (Dur-Hypothese)
    pool.push(...diatonic(current.rootPc, "Dur"));
    pool.push(...diatonic(current.rootPc, "Moll").slice(0, 4));
  } else {
    return [];
  }

  const scored = pool.map((c) => {
    const f = current ? functionWeight(c.rootPc, keyPc, mode) : 0.5;
    const v = current ? voiceLeading(current, c) : 0.5;
    const h = historyBonus(history, c);
    const score = 0.4 * f + 0.35 * v + 0.25 * h;
    const tpl = CHORD_TEMPLATES.find((t) => t.quality === c.quality);
    const label = `${NOTE_NAMES[c.rootPc]}${tpl?.suffix ?? ""}`;
    const reason: ChordSuggestion["reason"] =
      h >= 0.6 ? "Verlauf" : v >= 0.55 ? "Stimmführung" : f >= 0.75 ? "Funktion" : "Basis";
    const base = 60 + c.rootPc;
    const midis = (tpl?.intervals ?? [0, 4, 7]).map((i) => base + i);
    return { rootPc: c.rootPc, quality: c.quality, label, midis, score, reason };
  });

  // Deduplizieren (gleicher Akkord aus Tonart + Pool doppelt)
  const seen = new Set<string>();
  const dedup = scored.filter((s) => {
    const k = `${s.rootPc}:${s.quality}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  dedup.sort((a, b) => b.score - a.score);
  // Kein Kürzen: ALLE Kandidaten bleiben sichtbar (Owner: ungewöhnliche
  // Folgen nie ausschließen – sortieren ist Navigation, kein Ausschluss).
  return dedup;
}

/** Hörbarer Vorschlag: Noten als Akkord anspielen (übergeben an Caller). */
export function suggestionMidis(s: ChordSuggestion): number[] {
  return s.midis;
}

/** Hilfs-Export für Tests/UI: Event-Menge → Pitch-Klassen (mod 12). */
export function pitchClasses(events: readonly MidiRecordEvent[]): number[] {
  return pcsOf(events.map((e) => e.note));
}

/**
 * D1 · Harmonische Passung einer Melodie zu den gespielten Akkorden:
 * Anteil der Melodienoten, deren Pitch-Klasse in mindestens einem der
 * Akkorde vorkommt (0..1). OHNE Zeitbezug – die Verlaufsliste trägt
 * keine Zeitstempel; ehrlich als „Passung zu den gespielten Akkorden“
 * benannt, nicht als Takt-genau-Analyse. Keine Chords → 0.
 */
export function harmonicFit(
  melody: readonly MidiRecordEvent[],
  chords: readonly ChordRecognition[],
): number {
  if (melody.length === 0 || chords.length === 0) return 0;
  const chordPcs = new Set<number>();
  for (const c of chords) {
    for (const m of c.midis) chordPcs.add(((m % 12) + 12) % 12);
  }
  let hit = 0;
  for (const e of melody) {
    if (chordPcs.has(((e.note % 12) + 12) % 12)) hit++;
  }
  return hit / melody.length;
}
