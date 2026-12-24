/**
 * MIDI-CC-Steuerung (Web MIDI) für den Kreativ-Synthesizer.
 *
 * Bewusst schmal und ehrlich: es werden nur Parameter gesteuert, die es wirklich
 * gibt (Lautstärke, Filter-Cutoff, Resonanz, Pitch-Bend). Ein „Learn"-Modus
 * ordnet eine beliebige CC-Nummer einem Ziel zu; die Zuordnung wird lokal
 * gespeichert. NRPN, RPN, 14-Bit-CC-Paare und MPE werden *nicht* unterstützt.
 */

export type MidiCcTargetId = "volume" | "cutoff" | "resonance" | "bpm";

export interface MidiCcTarget {
  id: MidiCcTargetId;
  /** Anzeigename (deutsch, i18n über tr()). */
  label: string;
  min: number;
  max: number;
}

export const MIDI_CC_TARGETS: MidiCcTarget[] = [
  { id: "volume", label: "Synth-Lautstärke", min: 0.05, max: 0.6 },
  { id: "cutoff", label: "Filter-Cutoff", min: 0, max: 1 },
  { id: "resonance", label: "Filter-Resonanz", min: 0, max: 1 },
  { id: "bpm", label: "Tempo (BPM)", min: 60, max: 180 },
];

export interface MidiCcMapping {
  cc: number;
  target: MidiCcTargetId;
}

/** Sinnvolle Vorgaben: Mod-Wheel → Cutoff, CC 7 → Lautstärke, CC 74 → Resonanz. */
export const DEFAULT_CC_MAPPINGS: MidiCcMapping[] = [
  { cc: 7, target: "volume" },
  { cc: 1, target: "cutoff" },
  { cc: 74, target: "resonance" },
];

export type MidiEvent =
  | { kind: "noteOn"; note: number; velocity: number }
  | { kind: "noteOff"; note: number }
  | { kind: "cc"; cc: number; value: number }
  | { kind: "pitchBend"; semitones: number }
  | { kind: "other" };

/**
 * Interpretiert eine 3-Byte-MIDI-Nachricht. Pitch-Bend ist 14 Bit
 * (LSB/MSB) und wird auf ±2 Halbtöne abgebildet.
 */
export function parseMidiMessage(data: ArrayLike<number>): MidiEvent {
  if (!data || data.length < 2) return { kind: "other" };
  const status = data[0];
  const cmd = status & 0xf0;
  const d1 = data[1] ?? 0;
  const d2 = data[2] ?? 0;
  if (cmd === 0x90 && d2 > 0) return { kind: "noteOn", note: d1, velocity: d2 / 127 };
  if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) return { kind: "noteOff", note: d1 };
  if (cmd === 0xb0) return { kind: "cc", cc: d1, value: d2 / 127 };
  if (cmd === 0xe0) {
    const raw = (d2 << 7) | d1;              // 0 .. 16383
    return { kind: "pitchBend", semitones: ((raw - 8192) / 8192) * 2 };
  }
  return { kind: "other" };
}

/** Rechnet einen CC-Wert (0..127) auf den Wertebereich eines Ziels um. */
export function ccToValue(ccValue: number, target: MidiCcTargetId): number {
  const t = MIDI_CC_TARGETS.find((x) => x.id === target);
  if (!t) return 0;
  const n = Math.min(127, Math.max(0, ccValue)) / 127;
  const v = t.min + n * (t.max - t.min);
  return Math.round(v * 1000) / 1000;
}

/** Sucht die Zuordnung für eine CC-Nummer. */
export function targetForCc(mappings: MidiCcMapping[], cc: number): MidiCcTargetId | null {
  return mappings.find((m) => m.cc === cc)?.target ?? null;
}

/**
 * Ordnet eine CC-Nummer einem Ziel zu – 1:1 in beide Richtungen:
 * eine CC hat genau ein Ziel, ein Ziel genau eine CC.
 */
export function bindCc(mappings: MidiCcMapping[], cc: number, target: MidiCcTargetId): MidiCcMapping[] {
  if (!Number.isFinite(cc) || cc < 0 || cc > 127) return mappings;
  const cleaned = mappings.filter((m) => m.cc !== cc && m.target !== target);
  return [...cleaned, { cc, target }].sort((a, b) => a.cc - b.cc);
}

export function unbindCc(mappings: MidiCcMapping[], cc: number): MidiCcMapping[] {
  return mappings.filter((m) => m.cc !== cc);
}

const LS_KEY = "muscal.midiCc";

export function loadMidiMappings(): MidiCcMapping[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(LS_KEY);
    if (!raw) return [...DEFAULT_CC_MAPPINGS];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_CC_MAPPINGS];
    const valid = parsed.filter((m): m is MidiCcMapping => {
      if (!m || typeof m !== "object") return false;
      const o = m as { cc?: unknown; target?: unknown };
      return typeof o.cc === "number" && o.cc >= 0 && o.cc <= 127
        && MIDI_CC_TARGETS.some((t) => t.id === o.target);
    });
    return valid.length > 0 ? valid : [...DEFAULT_CC_MAPPINGS];
  } catch {
    return [...DEFAULT_CC_MAPPINGS];
  }
}

export function saveMidiMappings(mappings: MidiCcMapping[]): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(LS_KEY, JSON.stringify(mappings));
  } catch { /* Speicher voll/privat → Zuordnung bleibt nur in der Sitzung */ }
}
