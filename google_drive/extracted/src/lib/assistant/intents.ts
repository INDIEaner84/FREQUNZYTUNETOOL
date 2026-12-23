/**
 * MUSCAL Assistant Intent-Registry (P8.1, KI-frei).
 * Regelmuster erkennen die Absicht des Nutzers am Song-Kontext;
 * `writesData` markiert Aktionen, die NICHT ungefragt ausgeführt
 * werden dürfen (Freigabe-Pflicht, §20/§11).
 */
export type IntentId =
  | "song.analysis"
  | "song.bridge"
  | "song.practice"
  | "song.chords"
  | "song.bassline"
  | "song.nextKey"
  | "song.transition"
  | "sound.explain"
  | "learning.exercise";

export interface IntentDef {
  id: IntentId;
  label: string;
  patterns: RegExp[];
  /** true = braucht Bestätigung, bevor Daten geändert werden. */
  writesData: boolean;
}

export const INTENTS: readonly IntentDef[] = [
  { id: "song.nextKey", label: "Passende Tonart", patterns: [/nächste tonart/i, /tonart passt/i], writesData: false },
  { id: "song.analysis", label: "Song analysieren", patterns: [/analys/i, /wie (laut|schnell)|bpm/, /tonart/i], writesData: false },
  { id: "song.bridge", label: "Bridge/Passage zeigen", patterns: [/bridge/i, /passage (zeigen|finden)/, /abschnitt/i], writesData: false },
  { id: "song.practice", label: "Nachspielen üben", patterns: [/nachspiel|nachzuspiel|üben/i], writesData: false },
  { id: "song.chords", label: "Akkorde erklären", patterns: [/akkord/i, /harmoni/i, /folge/i], writesData: false },
  { id: "song.bassline", label: "Basslinie erstellen", patterns: [/basslinie/i, /bass (erstell|spiel)/], writesData: true },
  { id: "song.transition", label: "Übergang vorschlagen", patterns: [/übergang/i, /transition/i], writesData: false },
  { id: "sound.explain", label: "Synth-Sound erklären", patterns: [/synthesizer/i, /sound.*erklär/i, /klang.*erklär/i], writesData: false },
  { id: "learning.exercise", label: "Übung erstellen", patterns: [/übung/i, /exercise/i], writesData: true },
];

export interface IntentMatch { intent: IntentDef; query: string; }

/** Erste passende Absicht oder null (kein Treffer = keine Aktion). */
export function matchIntent(query: string): IntentMatch | null {
  const q = query.trim();
  if (!q) return null;
  for (const def of INTENTS) {
    if (def.patterns.some((re) => re.test(q))) return { intent: def, query: q };
  }
  return null;
}
