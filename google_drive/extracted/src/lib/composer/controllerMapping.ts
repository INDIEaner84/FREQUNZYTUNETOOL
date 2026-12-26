/**
 * MUSCAL Composer / MMIL – §13.4 Generisches Controller-Mapping.
 *
 * Architektur-Vorgabe (docs/COMPOSER_ARCHITEKTUR.md §13.4):
 *   „Welche CCs für Transport? Muss generisch konfigurierbar sein
 *    (KEIN hartcodiertes Hersteller-Mapping)."
 *
 *  1. Das Mapping ist reine Daten + pure Logik: Aktion ↔ (Kanal, CC).
 *     Kein Geräte-Hersteller wird codiert – die Defaults sind neutrale
 *     Vorschläge, frei änderbar (UI speichert über idb, Store
 *     „controllerMap" in der BESTEHENDEN IndexedDB).
 *  2. Nur globale Aktionen, die es wirklich gibt (Keep, Retro-Keep,
 *     Metronom, Stop-All, Aufnahme-Stopp). Loop-Slots bleiben
 *     Maus-/Touch-Sache – keine erfundenen Schnittstellen.
 *  3. CC-Logik nur bei ansteigendem Wert (≥ 64) – Loslassen (0)
 *     löst nie aus (Toggle-Konvention, kein Dauerfeuer).
 *
 * KI-frei, immutable, ohne UI-Abhängigkeit (testbar ohne DOM).
 */

/** Globale Transport-/Composer-Aktionen, die ein Controller belegen kann. */
export type TransportAction =
  | "keep"          // Keep Take (aktuellen Durchlauf sichern)
  | "retroKeep"     // Retro-Keep (letzte 5 s)
  | "metronome"     // Metronom an/aus
  | "stopAll"       // alle Loop-Slots stoppen
  | "stopRecord";   // laufende Aufnahme beenden

/** Reihenfolge = Anzeigereihenfolge im Panel. */
export const TRANSPORT_ACTIONS: readonly TransportAction[] = [
  "keep",
  "retroKeep",
  "metronome",
  "stopAll",
  "stopRecord",
];

/** Deutsche Labels für UI/Toasts (ehrlich, ohne Herstellerbezug). */
export const TRANSPORT_LABELS: Record<TransportAction, string> = {
  keep: "Keep Take",
  retroKeep: "Retro-Keep (5 s)",
  metronome: "Metronom an/aus",
  stopAll: "Alle Loop-Slots stoppen",
  stopRecord: "Aufnahme beenden",
};

export interface ControllerBinding {
  action: TransportAction;
  /** MIDI-CC 0–127; undefined = aktuell nicht gebunden. */
  cc?: number;
  /** MIDI-Kanal 0–15; undefined = alle Kanäle. */
  channel?: number;
}

export interface ControllerMapping {
  id: string;
  name: string;
  bindings: ControllerBinding[];
  updatedAt: number;
}

/**
 * Neutrale Vorschläge (CC 40–44) – KEIN Mackie-/Ableton-/Hersteller-
 * Standard, nur ein belegter Startpunkt zum Frei-Umbinden in der UI.
 */
export function defaultMapping(now = Date.now()): ControllerMapping {
  return {
    id: "default",
    name: "Generisch (Vorschlag)",
    bindings: [
      { action: "keep", cc: 40 },
      { action: "retroKeep", cc: 41 },
      { action: "metronome", cc: 42 },
      { action: "stopAll", cc: 43 },
      { action: "stopRecord", cc: 44 },
    ],
    updatedAt: now,
  };
}

/** Mindest-Value für „Taste gedrückt" (MIDI-Toggle-Konvention). */
export const MIN_TRIGGER_VALUE = 64;

/**
 * Löst eine eingehende CC-Meldung in eine Aktion auf – oder null.
 *  - value < minTrigger (Default 64) → null (Loslassen/Gestrippelt raus).
 *  - binding.channel gesetzt → nur dieser Kanal; sonst alle.
 *  - unbekannte CC-Nummer → null (nie eine Aktion erfinden).
 */
export function resolveControlChange(
  m: ControllerMapping,
  channel: number,
  cc: number,
  value: number,
  minTrigger = MIN_TRIGGER_VALUE,
): TransportAction | null {
  if (value < minTrigger) return null;
  for (const b of m.bindings) {
    if (b.cc === cc && (b.channel == null || b.channel === channel)) {
      return b.action;
    }
  }
  return null;
}

/** Aktuelles Binding einer Aktion (undefined = ungebunden). */
export function bindingFor(
  m: ControllerMapping,
  action: TransportAction,
): ControllerBinding | undefined {
  return m.bindings.find((b) => b.action === action);
}

/**
 * Setzt/löscht das CC einer Aktion (immutable). `cc = null` löst das
 * Binding (Aktion bleibt in der Liste, nur ohne CC). Doppelte CC-Belegung
 * wird vermieden: das andere Binding mit gleichem CC verliert seinen CC.
 */
export function setBinding(
  m: ControllerMapping,
  action: TransportAction,
  cc: number | null,
  channel?: number,
  now = Date.now(),
): ControllerMapping {
  const clamped = cc == null ? null : Math.max(0, Math.min(127, Math.round(cc)));
  const bindings = m.bindings.map((b): ControllerBinding => {
    if (b.action === action) {
      if (clamped == null) {
        const { cc: _drop, ...rest } = b;
        return rest;
      }
      return channel == null
        ? { ...b, cc: clamped }
        : { ...b, cc: clamped, channel: Math.max(0, Math.min(15, Math.round(channel))) };
    }
    // Ein anderes Binding darf dasselbe CC nicht doppelt tragen.
    if (clamped != null && b.cc === clamped) {
      const { cc: _drop, ...rest } = b;
      return rest;
    }
    return b;
  });
  return { ...m, bindings, updatedAt: now };
}
