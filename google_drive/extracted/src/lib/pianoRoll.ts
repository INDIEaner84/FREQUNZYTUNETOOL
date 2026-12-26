/**
 * Piano-Roll-Logik (P5.1) – reine Funktionen, keine eigene Engine.
 * Wiedergabe läuft über den bestehenden creativeSynth; Persistenz über den
 * bestehenden composer-IDB-Store (storage.idb.putComposer).
 *
 * OWNER-VERTRAG aus projectModel.ts: Versionen werden NUR angefügt –
 * jede Änderung hängt eine NEUE PatternVersion an und verschiebt nur den
 * Zeiger (currentVersion). Nichts wird überschrieben.
 */
import type { ComposerProject, Pattern } from "./composer/projectModel";
import type { MidiRecordEvent } from "./composer/midiRecording";

/** 16tel-Schritte im gesamten Loop: bars × Taktzähler × 4. */
export function rollSteps(bars: number, timeSigNum: number): number {
  return Math.max(1, Math.round(bars) * Math.max(1, timeSigNum) * 4);
}

/** ms für einen 16tel-Schritt (aus Projektempo). */
export function stepMs(tempo: number): number {
  const bpm = tempo > 0 ? tempo : 100;
  return 60000 / bpm / 4;
}

/** Loop-Länge in ms (bars × Takt × Schläge). */
export function loopMsOf(bars: number, tempo: number, timeSigNum: number): number {
  return rollSteps(bars, timeSigNum) * stepMs(tempo);
}

/** Event auf das 16tel-Grid snappen. */
export function snapEvent(at: number, tempo: number): number {
  const s = stepMs(tempo);
  return Math.max(0, Math.round(at / s) * s);
}

/** Schritt (0-basiert) → ms. */
export function stepAtMs(step: number, tempo: number): number {
  return Math.max(0, Math.round(step * stepMs(tempo)));
}

/** Aktuelles Pattern + seinerzeitige Version holen (nie null-unsicher raten). */
export function activeVersion(p: Pattern): Pattern["versions"][number] | null {
  return p.versions[p.currentVersion] ?? p.versions[0] ?? null;
}

/** Pitch-Bereich des Rasters aus den Events (min. 1 Oktave, gerundet). */
export function pitchRange(events: readonly MidiRecordEvent[]): { low: number; high: number } {
  if (events.length === 0) return { low: 48, high: 72 };
  const pitches = events.map((e) => e.note);
  let low = Math.min(...pitches) - 2;
  let high = Math.max(...pitches) + 2;
  low = Math.max(0, low);
  high = Math.min(127, high);
  if (high - low < 12) high = Math.min(127, low + 12);
  return { low, high };
}

/** Gibt es schon eine Note in diesem Pitch/Schritt? */
export function noteAt(events: readonly MidiRecordEvent[], note: number, step: number, tempo: number): MidiRecordEvent | null {
  const target = stepAtMs(step, tempo);
  return events.find((e) => e.note === note && e.at === target) ?? null;
}

/**
 * Toggle am Raster: vorhandene Note entfernen, sonst setzen.
 * Liefert EINEN frischen Projekt-Zustand (immutable) mit NEUER
 * PatternVersion (Owner-Vertrag: Versionen nur anhängen).
 */
export function toggleNoteAt(
  project: ComposerProject,
  patternId: string,
  note: number,
  step: number,
  now = Date.now(),
): ComposerProject {
  const pi = project.patterns.findIndex((p) => p.id === patternId);
  if (pi < 0) return project;
  const pattern = project.patterns[pi]!;
  const ver = activeVersion(pattern);
  if (!ver) return project;
  const tempo = project.meta.tempo;
  const target = stepAtMs(step, tempo);

  const exists = ver.events.some((e) => e.note === note && e.at === target);
  const nextEvents: MidiRecordEvent[] = exists
    ? ver.events.filter((e) => !(e.note === note && e.at === target))
    : [...ver.events, { note, vel: 100, at: target }].sort((a, b) => a.at - b.at || a.note - b.note);

  const newVersion = {
    id: `pv_roll_${now.toString(36)}`,
    createdAt: now,
    events: nextEvents,
    meta: { ...ver.meta },
  };
  const nextPattern: Pattern = {
    ...pattern,
    versions: [...pattern.versions, newVersion],
    currentVersion: pattern.versions.length, // Zeiger auf die neue Version
  };
  const patterns = [...project.patterns];
  patterns[pi] = nextPattern;
  return { ...project, patterns, updatedAt: now };
}

/** Aktuelle Version auf eine frühere schieben (Undo-Prinzip: nur Zeiger). */
export function stepVersionPointer(project: ComposerProject, patternId: string, delta: number, now = Date.now()): ComposerProject {
  const pi = project.patterns.findIndex((p) => p.id === patternId);
  if (pi < 0) return project;
  const pattern = project.patterns[pi]!;
  const next = Math.max(0, Math.min(pattern.versions.length - 1, pattern.currentVersion + delta));
  if (next === pattern.currentVersion) return project;
  const patterns = [...project.patterns];
  patterns[pi] = { ...pattern, currentVersion: next };
  return { ...project, patterns, updatedAt: now };
}

/** Sortierte Playback-Reihenfolge (Loop) für einen Spieler. */
export function playbackQueue(events: readonly MidiRecordEvent[]): MidiRecordEvent[] {
  return [...events].sort((a, b) => a.at - b.at || a.note - b.note);
}
