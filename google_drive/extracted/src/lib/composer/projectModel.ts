/**
 * MUSCAL Composer – Paket A2: Musical Project Model.
 *
 * Datenmodell aus docs/COMPOSER_ARCHITEKTUR.md §5:
 *   Loop ≠ Take ≠ Pattern ≠ PatternVersion ≠ Arrangement
 *
 * Leitregeln (Owner-Vorgaben):
 *   1. Versionen werden NUR angefügt – die bisherige Version darf nie
 *      unbemerkt überschrieben oder gelöscht werden (Undo nur schiebt
 *      den Zeiger, löscht nichts).
 *   2. Unveränderliche Updates (immutable), wie die Learning-Engine –
 *      kein versteckter Zustand, jeder Schritt testbar.
 *   3. Ein Take ist ein roher Aufnahmeversuch (MidiTake aus A1) –
 *      hier nur verwaltet, nicht neu definiert (kein zweites Modell).
 *
 * Persistenz: eigener „composer"-Store in der BESTEHENDEN IndexedDB
 * (storage.ts, DB_VERSION 4) – kein zweites Speicher-System.
 */

import type { MidiRecordEvent, MidiTake } from "@/lib/composer/midiRecording";

export type PatternKind = "drum" | "harmony" | "melody" | "bass" | "other";

export interface PatternVersion {
  id: string;
  createdAt: number;
  events: MidiRecordEvent[];
  meta: { quantized: boolean; bars: number };
}

export interface Pattern {
  id: string;
  kind: PatternKind;
  name: string;
  createdAt: number;
  /** Versionen nur anhängen – niemals bestehende ersetzen. */
  versions: PatternVersion[];
  /** Zeiger auf die aktuell sichtbare Version (0-basiert). */
  currentVersion: number;
  /** Verwandte Patterns (z. B. zugehörige Melodie zur Akkordfolge). */
  links: string[];
}

export interface ProjectMeta {
  tempo: number;
  timeSigNum: number;
  timeSigDen: number;
  keyPc?: number;
  keyMode?: "Dur" | "Moll";
}

/** Ein Slot im Arrangement: welche Pattern-Version in welcher Spur. */
export interface ArrangementSlot {
  trackKind: PatternKind;
  patternId: string;
  versionIdx: number;
}

export interface ArrangementSection {
  id: string;
  name: string;
  bars: number;
  slots: ArrangementSlot[];
}

export interface ComposerProject {
  id: string;
  name: string;
  meta: ProjectMeta;
  createdAt: number;
  updatedAt: number;
  patterns: Pattern[];
  takes: MidiTake[];
  /** Songstruktur (Intro/Strophe/…) – D2, wächst mit dem Song Builder. */
  sections: ArrangementSection[];
}

let seq = 0;
const uid = (p: string): string => `${p}_${Date.now().toString(36)}_${(seq++).toString(36)}`;

/** Neues leeres Projekt (4/4, 100 BPM als neutrale Startwerte). */
export function createProject(
  name: string,
  meta: Partial<ProjectMeta> = {},
  now = Date.now(),
): ComposerProject {
  return {
    id: uid("proj"),
    name: name.trim() || "Neues Projekt",
    meta: { tempo: 100, timeSigNum: 4, timeSigDen: 4, ...meta },
    createdAt: now,
    updatedAt: now,
    patterns: [],
    takes: [],
    sections: [],
  };
}

/** Neues Pattern ohne Version (die erste Version kommt mit appendVersion). */
export function createPattern(
  kind: PatternKind,
  name: string,
  now = Date.now(),
): Pattern {
  return { id: uid("pat"), kind, name, createdAt: now, versions: [], currentVersion: -1, links: [] };
}

/**
 * Hängt EINE neue Version an (immutable) und setzt den Zeiger darauf.
 * Bestehende Versionen bleiben unverändert lesbar.
 */
export function appendPatternVersion(
  p: ComposerProject,
  patternId: string,
  events: readonly MidiRecordEvent[],
  meta: { quantized: boolean; bars: number },
  now = Date.now(),
): ComposerProject {
  const idx = p.patterns.findIndex((x) => x.id === patternId);
  if (idx < 0) return p;
  const pat = p.patterns[idx];
  const version: PatternVersion = {
    id: uid("ver"),
    createdAt: now,
    events: events.map((e) => ({ ...e })),
    meta: { ...meta },
  };
  const patterns = [...p.patterns];
  patterns[idx] = {
    ...pat,
    versions: [...pat.versions, version],
    currentVersion: pat.versions.length, // zeigt auf die neue Version
  };
  return { ...p, patterns, updatedAt: now };
}

/**
 * Undo auf Versionsebene: Zeiger eine Version zurück.
 * Die „entfernte" Version bleibt erhalten (nichts wird gelöscht).
 * Liefert p unverändert, wenn keine frühere Version existiert.
 */
export function undoPatternVersion(
  p: ComposerProject,
  patternId: string,
  now = Date.now(),
): ComposerProject {
  const idx = p.patterns.findIndex((x) => x.id === patternId);
  if (idx < 0) return p;
  const pat = p.patterns[idx];
  if (pat.currentVersion <= 0) return p;
  const patterns = [...p.patterns];
  patterns[idx] = { ...pat, currentVersion: pat.currentVersion - 1 };
  return { ...p, patterns, updatedAt: now };
}

/** Redo: Zeiger eine Version vor (begrenzt auf die letzte angefügte). */
export function redoPatternVersion(
  p: ComposerProject,
  patternId: string,
  now = Date.now(),
): ComposerProject {
  const idx = p.patterns.findIndex((x) => x.id === patternId);
  if (idx < 0) return p;
  const pat = p.patterns[idx];
  if (pat.currentVersion >= pat.versions.length - 1) return p;
  const patterns = [...p.patterns];
  patterns[idx] = { ...pat, currentVersion: pat.currentVersion + 1 };
  return { ...p, patterns, updatedAt: now };
}

/** Aktuelle Version eines Patterns (oder null, wenn keine existiert). */
export function currentVersion(p: ComposerProject, patternId: string): PatternVersion | null {
  const pat = p.patterns.find((x) => x.id === patternId);
  if (!pat || pat.currentVersion < 0 || pat.currentVersion >= pat.versions.length) return null;
  return pat.versions[pat.currentVersion];
}

/**
 * P5.4: Take → Pattern (Aufnahme→Pattern). Hängt das Take als NEUES Pattern
 * mit ERSTER Version an – das Take selbst bleibt unverändert (nichts gelöscht).
 * Bars-Schätzung aus den Events (Take speichert kein Loop-Timing, ehrlich gerundet).
 */
export function takeToPattern(
  p: ComposerProject,
  takeId: string,
  name: string,
  kind: PatternKind = "melody",
  now = Date.now(),
): ComposerProject {
  const take = p.takes.find((t) => t.id === takeId);
  if (!take || take.events.length === 0) return p;
  const tempo = p.meta.tempo > 0 ? p.meta.tempo : 100;
  const timeSigNum = p.meta.timeSigNum > 0 ? p.meta.timeSigNum : 4;
  const beatMs = 60000 / tempo;
  const maxAt = take.events.reduce((m, e) => Math.max(m, e.at), 0);
  const bars = Math.max(1, Math.round(maxAt / (beatMs * 4 * timeSigNum)) || 1);
  const pattern = createPattern(kind, name, now);
  const withPattern = addPattern(p, pattern, now);
  return appendPatternVersion(withPattern, pattern.id, take.events, { quantized: take.quantized, bars }, now);
}

/** Take ans Projekt anhängen (immutable). */
export function addTake(p: ComposerProject, take: MidiTake, now = Date.now()): ComposerProject {
  return { ...p, takes: [...p.takes, take], updatedAt: now };
}

/** Pattern ins Projekt aufnehmen (immutable). */
export function addPattern(p: ComposerProject, pattern: Pattern, now = Date.now()): ComposerProject {
  return { ...p, patterns: [...p.patterns, pattern], updatedAt: now };
}

/** Abschnitt (z. B. Intro/Strophe) anhängen (immutable). */
export function addSection(
  p: ComposerProject,
  name: string,
  bars: number,
  now = Date.now(),
): ComposerProject {
  const section: ArrangementSection = {
    id: uid("sec"),
    name: name.trim() || `Abschnitt ${p.sections.length + 1}`,
    bars: Math.max(1, Math.round(bars)),
    slots: [],
  };
  return { ...p, sections: [...p.sections, section], updatedAt: now };
}

/** Abschnitt umbenennen (immutable; leer → automatischer Name). */
/** Pattern umbenennen (leer/Whitespace → bestehender Name bleibt). */
export function renamePattern(
  p: ComposerProject,
  patternId: string,
  name: string,
  now = Date.now(),
): ComposerProject {
  const trimmed = name.trim();
  if (!trimmed) return p;
  const patterns = p.patterns.map((x) =>
    x.id === patternId ? { ...x, name: trimmed } : x,
  );
  if (patterns.every((x, i) => x === p.patterns[i])) return p;
  return { ...p, patterns, updatedAt: now };
}

/** Abschnitt löschen (inkl. seiner Slots; Patterns bleiben erhalten). */
export function deleteSection(
  p: ComposerProject,
  sectionId: string,
  now = Date.now(),
): ComposerProject {
  if (!p.sections.some((s) => s.id === sectionId)) return p;
  return {
    ...p,
    sections: p.sections.filter((s) => s.id !== sectionId),
    updatedAt: now,
  };
}

/** Pattern löschen + alle Slot-Referenzen darauf aus allen Sections. */
export function deletePattern(
  p: ComposerProject,
  patternId: string,
  now = Date.now(),
): ComposerProject {
  if (!p.patterns.some((x) => x.id === patternId)) return p;
  return {
    ...p,
    patterns: p.patterns.filter((x) => x.id !== patternId),
    sections: p.sections.map((s) => ({
      ...s,
      slots: s.slots.filter((sl) => sl.patternId !== patternId),
    })),
    updatedAt: now,
  };
}

export function renameSection(
  p: ComposerProject,
  sectionId: string,
  name: string,
  now = Date.now(),
): ComposerProject {
  const idx = p.sections.findIndex((s) => s.id === sectionId);
  if (idx < 0) return p;
  const sections = [...p.sections];
  sections[idx] = { ...sections[idx], name: name.trim() || `Abschnitt ${idx + 1}` };
  return { ...p, sections, updatedAt: now };
}

/**
 * Pattern-Version in einen Abschnitt platzieren (immutable).
 * Ein Pattern kann pro Abschnitt nur einmal liegen (Slot mit
 * gleicher patternId wird ersetzt) – mehrere Patterns derselben
 * Art bleiben nebeneinander möglich.
 */
export function assignPatternToSection(
  p: ComposerProject,
  sectionId: string,
  slot: ArrangementSlot,
  now = Date.now(),
): ComposerProject {
  const idx = p.sections.findIndex((s) => s.id === sectionId);
  if (idx < 0) return p;
  const sec = p.sections[idx];
  const rest = sec.slots.filter((x) => x.patternId !== slot.patternId);
  const sections = [...p.sections];
  sections[idx] = { ...sec, slots: [...rest, slot] };
  return { ...p, sections, updatedAt: now };
}
