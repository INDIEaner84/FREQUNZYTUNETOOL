/**
 * MUSCAL Composer – §6.5 Musikbibliothek (musikalische Wissensobjekte).
 *
 * Architektur-Vorgaben (docs/COMPOSER_ARCHITEKTUR.md §6.5):
 *  1. KEIN zweites Speicher-System: Einträge kommen ausschließlich aus
 *     dem bestehenden `idb`-Store „composer" (A2) – dieses Modell baut
 *     nur Sichten/Filter darauf.
 *  2. Suche = strukturierte Filter über REAL vorhandene Felder
 *     (Pattern.name/kind, Version.meta.bars, Projekt.meta.tempo/keyPc/
 *     keyMode) + Text. Felder, die nicht gespeichert sind (z. B. BPM
 *     pro Pattern), werden ehrlich über das Projekt-Meta gefiltet –
 *     nicht erfunden.
 *  3. „Ähnliche Grooves" = Wiederverwendung der bestehenden
 *     similarity-Funktion (patternCapture, KI-frei, gewichtet
 *     0,5·Chroma + 0,3·Onset-Grid-F1 + 0,2·Länge). Kein zweites
 *     Ähnlichkeitsmaß.
 *
 * KI-frei, immutable, ohne UI-Abhängigkeit (testbar ohne DOM).
 */

import { similarity } from "@/lib/composer/patternCapture";
import type { ComposerProject, Pattern, PatternKind } from "@/lib/composer/projectModel";
import type { MidiRecordEvent } from "@/lib/composer/midiRecording";

/** Ein Bibliothekseintrag: Pattern + die Metadaten seines Projekts. */
export interface LibraryEntry {
  projectId: string;
  projectName: string;
  /** Projektweites Tempo (PatternVersion speichert kein eigenes). */
  tempo: number;
  keyPc?: number;
  keyMode?: "Dur" | "Moll";
  pattern: Pattern;
}

/** Strukturierter Filter – nur mit angegebenen Feldern eingeschränkt. */
export interface LibraryFilter {
  /** Fallunabhängiger Teilstring im Pattern-Namen. */
  text?: string;
  /** "all" oder leer = kein Einschränkung. */
  kind?: PatternKind | "all";
  /** Taktzahl der AKTUELLEN Version (min/max, inklusiv). */
  barsMin?: number;
  barsMax?: number;
  /** BPM-Bereich über das PROJEKT, in dem das Pattern liegt. */
  bpmMin?: number;
  bpmMax?: number;
  /** Genauer Schlüssel (0 = C); nur Einträge mit keyPc passen. */
  keyPc?: number;
}

/** Projekte → flache Eintragsliste (Reihenfolge: Projekt, dann Pattern). */
export function buildLibrary(projects: readonly ComposerProject[]): LibraryEntry[] {
  return projects.flatMap((p) =>
    p.patterns.map((pat) => ({
      projectId: p.id,
      projectName: p.name,
      tempo: p.meta.tempo,
      keyPc: p.meta.keyPc,
      keyMode: p.meta.keyMode,
      pattern: pat,
    })),
  );
}

/** Taktzahl der aktuellen Version (Fallback: erste Version; sonst 0). */
export function currentBars(e: LibraryEntry): number {
  const v = e.pattern.versions[e.pattern.currentVersion] ?? e.pattern.versions[0];
  return v ? v.meta.bars : 0;
}

/** Events der aktuellen Version (leer, wenn keine). */
export function currentEvents(e: LibraryEntry): readonly MidiRecordEvent[] {
  const v = e.pattern.versions[e.pattern.currentVersion] ?? e.pattern.versions[0];
  return v ? v.events : [];
}

/**
 * Strukturierte Filterung. Nicht gesetzte Filter greifen nie;
 * `keyPc` verlangt, dass das PROJEKT einen Schlüssel gespeichert hat
 * (ehrlich: Patterns tragen keine eigene Tonart).
 */
export function filterPatterns(
  entries: readonly LibraryEntry[],
  f: LibraryFilter,
): LibraryEntry[] {
  const text = f.text?.trim().toLowerCase();
  return entries.filter((e) => {
    if (text && !e.pattern.name.toLowerCase().includes(text)) return false;
    if (f.kind && f.kind !== "all" && e.pattern.kind !== f.kind) return false;
    const bars = currentBars(e);
    if (f.barsMin != null && bars < f.barsMin) return false;
    if (f.barsMax != null && bars > f.barsMax) return false;
    if (f.bpmMin != null && e.tempo < f.bpmMin) return false;
    if (f.bpmMax != null && e.tempo > f.bpmMax) return false;
    if (f.keyPc != null && e.keyPc !== f.keyPc) return false;
    return true;
  });
}

/**
 * Pitch-Klassen-Histogramm (0..1) der Note-Events – KI-frei,
 * nur Nachschlagen/Normalisieren. Leere Events → 12 Nullen.
 */
export function patternChroma(events: readonly MidiRecordEvent[]): number[] {
  const bins = new Array<number>(12).fill(0);
  for (const ev of events) {
    bins[((ev.note % 12) + 12) % 12] += 1;
  }
  const sum = bins.reduce((a, b) => a + b, 0);
  return sum === 0 ? bins : bins.map((b) => b / sum);
}

/**
 * „Ähnliche Grooves finden": wiedergibt alle Einträge mit
 * `similarity ≥ threshold` (patternCapture-Gewichtung), absteigend
 * sortiert; das Ziel selbst wird ausgelassen. Score 0..1.
 */
export function similarPatterns(
  entries: readonly LibraryEntry[],
  target: LibraryEntry,
  threshold = 0.5,
): { entry: LibraryEntry; score: number }[] {
  const targetEvents = currentEvents(target);
  const out: { entry: LibraryEntry; score: number }[] = [];
  for (const e of entries) {
    if (e.pattern.id === target.pattern.id) continue;
    const score = similarity(currentEvents(e), targetEvents);
    if (score >= threshold) out.push({ entry: e, score });
  }
  return out.sort((a, b) => b.score - a.score);
}
