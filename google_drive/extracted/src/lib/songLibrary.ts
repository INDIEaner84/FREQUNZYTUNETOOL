/**
 * MUSCAL Music Ecosystem – Phase 1: SongObject (Audio-Track-Bibliothek).
 *
 * Architektur-Audit docs/MUSCAL_ECOSYSTEM_AUDIT.md §3:
 *  - EINE Songdatenbank für Audio-Songs; die Composer-Pattern-Bibliothek
 *    (store „composer") bleibt strikt getrennt – hier nur Verknüpfungen
 *    über `midiRefs`, nie Kopien von Patterns.
 *  - Stabile IDs: SongId/SectionId/CueId unveränderlich; Umbenennen
 *    ändert nur Labels.
 *  - History statt stiller Überschreibungen (§5-Leitregel des Composers
 *    gilt für Songs analog): jede Änderung hängt einen lesbaren
 *    Eintrag an `history`.
 *  - Analyse nur aus der EINEN Pipeline (analyzeMusic); Konfidenz wird
 *    mitgeführt und nie erfunden.
 *  - Datei-Audio selbst wird NICHT kopiert: `source.ref` speichert
 *    Wiedererkennungsdaten (Name+Größe+Zeitstempel); beim erneuten
 *    Import wird der Song wiedererkannt statt doppelt angelegt.
 *
 * Reine, immutable Logik – ohne DOM/Speicher-Abhängigkeit (testbar).
 */

export type SongSourceKind = "file" | "recording" | "jam";

export interface SongSection {
  id: string;
  startSec: number;
  endSec: number;
  label: string;
  /** Nur bei Auto-Erkennung gesetzt (0..1); manuelle Sections ohne. */
  confidence?: number;
  origin: "auto" | "manual";
}

/** P-Konsolidierung: Akkord-Schätzung (B-Klasse) am Song – zeitlich in Sekunden. */
export interface SongChord {
  t: number;
  dur: number;
  label: string;
  /** 0..1 aus der Analyse (ChordEstimate.conf). */
  conf?: number;
}

/** C-Klasse: persönliche Notiz/Annotation (Nutzerobjekt, nie von Analysen überschrieben). */
export interface SongNote {
  id: string;
  at: number;
  text: string;
  /** Optionale Verankerung an einer Songposition. */
  sec?: number;
}

/**
 * Schema-Version der Analyse-Ergebnisse im SongObject – dokumentiert,
 * WELCHE Analyse geschrieben hat (Re-Analyse-Nachweis).
 */
export const ANALYSIS_VERSION = "analyzeMusic-v1";

/* ---------------- Unified Musical Timeline (Vertrag) ---------------- */

/** Marker-Arten der gemeinsamen Song-Timeline. */
export type TimeMarkerKind =
  | "section" | "cue" | "loop" | "transition" | "note" | "midi" | "chord" | "learning";

/**
 * Gemeinsamer Zeitmarker: verweist EINDEUTIG auf einen Song und eine
 * Position (bzw. einen Bereich) – Integrationsvertrag für Bibliothek,
 * DJ, Composer, MIDI, Jam und Academy. Reine Datenklasse (kein Verhalten).
 */
export interface TimeMarker {
  songId: string;
  startSec: number;
  endSec?: number;
  kind: TimeMarkerKind;
  /** auto = Analyse/Import, user = Nutzerobjekt. */
  origin: "auto" | "user";
  label?: string;
  /** Erkennungsmethode (nur bei auto). */
  method?: string;
  /** 0..1 (nur soweit berechnet). */
  confidence?: number;
  /** Schema-Version der zugrunde liegenden Analyse. */
  analysisVersion?: string;
}

/**
 * Baut alle Marker eines Songs als TimeMarker-Liste (eine Quelle:
 * SongObject). Reihenfolge: sections → cues → chords → notes → midiRefs.
 */
export function toTimeMarkers(song: SongObject): TimeMarker[] {
  const v = song.analysis?.analysisVersion ?? ANALYSIS_VERSION;
  const out: TimeMarker[] = [];
  for (const sec of song.sections) {
    out.push({
      songId: song.id,
      startSec: sec.startSec,
      endSec: sec.endSec,
      kind: "section",
      origin: sec.origin === "auto" ? "auto" : "user",
      label: sec.label,
      ...(sec.origin === "auto"
        ? { method: "novelty/energy (heuristisch)", confidence: sec.confidence, analysisVersion: v }
        : {}),
    });
  }
  for (const c of song.cues) {
    out.push({
      songId: song.id,
      startSec: c.sec,
      kind: "cue",
      origin: c.origin === "auto" ? "auto" : "user",
      label: c.label,
      ...(c.origin === "auto" ? { method: "deriveAutoCues", analysisVersion: v } : {}),
    });
  }
  for (const ch of song.chords ?? []) {
    out.push({
      songId: song.id,
      startSec: ch.t,
      endSec: ch.t + Math.max(0, ch.dur),
      kind: "chord",
      origin: "auto",
      label: ch.label,
      method: "chroma-estimate",
      ...(ch.conf != null ? { confidence: ch.conf } : {}),
      analysisVersion: v,
    });
  }
  for (const n of song.notes ?? []) {
    out.push({
      songId: song.id,
      startSec: n.sec ?? 0,
      ...(n.sec != null ? { endSec: n.sec } : {}),
      kind: "note",
      origin: "user",
      label: n.text,
    });
  }
  for (const ref of song.midiRefs) {
    out.push({
      songId: song.id,
      startSec: ref.offsetSec,
      kind: "midi",
      origin: "user",
      label: ref.patternId,
    });
  }
  return out.sort((a, b) => a.startSec - b.startSec || a.kind.localeCompare(b.kind));
}

export interface SongCue {
  id: string;
  sec: number;
  label: string;
  origin: "auto" | "custom";
}

/** Verknüpfung zur Pattern-Bibliothek (Referenz, keine Kopie). */
export interface SongMidiRef {
  patternId: string;
  versionIdx: number;
  offsetSec: number;
}

export interface SongHistoryEntry {
  at: number;
  /** Menschlich lesbar, z. B. „Abschnitt 'Hook' umbenannt". */
  what: string;
  /** P6: wer hat geändert – „system" = automatische Übernahme, fehlend/„user" = Nutzer. */
  by?: "system" | "user";
}

export interface SongAnalysisRef {
  bpm?: number;
  keyPc?: number;
  keyMode?: "Dur" | "Moll";
  camelot?: string;
  confidence?: number;
  /** Schema-Version der Analyse (default ANALYSIS_VERSION). */
  analysisVersion?: string;
  analyzedAt: number;
}

export interface SongObject {
  id: string;
  source: { kind: SongSourceKind; ref: string };
  meta: {
    title: string;
    artist: string;
    album: string;
    genre: string;
    durationSec: number;
    sampleRate: number;
    /** Geschätzte Taktart aus der Analyse (assumedMeter, ehrlich als Annahme benannt). */
    timeSignature?: string;
    /** Optionale Lizenz-/Rechteinformation zum Song (vom Nutzer gesetzt, nie geraten). */
    license?: string;
  };
  analysis?: SongAnalysisRef;
  sections: SongSection[];
  cues: SongCue[];
  /** B-Klasse: Akkordfolge aus der Analyse (nur wenn geliefert). */
  chords?: SongChord[];
  /** C-Klasse: eigene Notizen/Annotationen. */
  notes?: SongNote[];
  midiRefs: SongMidiRef[];
  /** IDs aus Store jams/composer (eigene Aufnahmen/Jams zum Song). */
  takes: string[];
  learning: {
    exerciseIds: string[];
    lastResult?: { at: number; score: number };
  };
  history: SongHistoryEntry[];
  /**
   * Optionale Tempo-Map (P1.1): absolute Zeitpunkte mit BPM. Existiert keine,
   * gilt konstant analysis.bpm. Quelle immer Nutzer/Analyse-Snapshot, nie geraten.
   */
  tempoMap?: { atSec: number; bpm: number }[];
  /** Song-Snapshots (P1.4): vollständige Arbeitsstände zur Wiederherstellung. */
  versions?: { at: number; by: string; note?: string; song: SongObject }[];
  createdAt: number;
  updatedAt: number;
}

let seq = 0;
const uid = (p: string): string => `${p}_${Date.now().toString(36)}_${(seq++).toString(36)}`;

/**
 * Wiedererkennungs-Ref eines importierten Datei-Tracks:
 * Name + Größe + letzte Änderung (stabil über Sessions, keine Audio-Kopie).
 */
export function fileSourceRef(name: string, size: number, lastModified: number): string {
  return `file:${name}:${size}:${lastModified}`;
}

/** Stabile SongId aus der Quell-Ref (gleiche Datei → gleiche ID). */
export function songIdFor(sourceRef: string): string {
  let h = 5381;
  for (let i = 0; i < sourceRef.length; i++) {
    h = ((h << 5) + h + sourceRef.charCodeAt(i)) >>> 0;
  }
  return `song_${h.toString(36)}`;
}

export interface CreateSongInput {
  source: { kind: SongSourceKind; ref: string };
  title: string;
  artist?: string;
  album?: string;
  genre?: string;
  durationSec?: number;
  sampleRate?: number;
  now?: number;
}

export function createSongObject(input: CreateSongInput): SongObject {
  const now = input.now ?? Date.now();
  return {
    id: songIdFor(input.source.ref),
    source: input.source,
    meta: {
      title: input.title,
      artist: input.artist ?? "",
      album: input.album ?? "",
      genre: input.genre ?? "",
      durationSec: input.durationSec ?? 0,
      sampleRate: input.sampleRate ?? 0,
    },
    sections: [],
    cues: [],
    midiRefs: [],
    takes: [],
    learning: { exerciseIds: [] },
    history: [{ at: now, what: "Song angelegt" }],
    createdAt: now,
    updatedAt: now,
  };
}

/** Metadaten aktualisieren (nur geänderte Felder, History bei Titelwechsel). */
export function updateSongMeta(
  s: SongObject,
  patch: Partial<SongObject["meta"]>,
  now = Date.now(),
): SongObject {
  const meta = { ...s.meta, ...patch };
  const changes: string[] = [];
  if (patch.title !== undefined && patch.title !== s.meta.title) {
    changes.push(`Titel → „${patch.title}“`);
  }
  if (patch.artist !== undefined && patch.artist !== s.meta.artist) {
    changes.push(`Interpret → „${patch.artist}“`);
  }
  const history = changes.length
    ? [...s.history, { at: now, what: changes.join(", ") }]
    : s.history;
  return { ...s, meta, history, updatedAt: now };
}

/**
 * Analyse-Ergebnis aus der EINEN Pipeline übernehmen – inklusive
 * Konfidenz; niemals Konfidenz erfinden (nur mitgeben, was kam).
 */
export function setSongAnalysis(
  s: SongObject,
  a: Omit<SongAnalysisRef, "analyzedAt">,
  now = Date.now(),
): SongObject {
  return {
    ...s,
    analysis: { analysisVersion: ANALYSIS_VERSION, ...a, analyzedAt: now },
    history: [...s.history, { at: now, what: `Analyse gespeichert (${a.bpm ?? "?"} BPM, K${a.confidence != null ? Math.round(a.confidence * 100) + " %" : "?"})` }],
    updatedAt: now,
  };
}

/* ---------------- Abschnitte (stabile IDs, History) ---------------- */

export function addSongSection(
  s: SongObject,
  sec: { startSec: number; endSec: number; label?: string; confidence?: number; origin: "auto" | "manual" },
  now = Date.now(),
): SongObject {
  const section: SongSection = {
    id: uid("sec"),
    startSec: Math.max(0, sec.startSec),
    endSec: Math.max(sec.startSec, sec.endSec),
    label: sec.label?.trim() || `Abschnitt ${s.sections.length + 1}`,
    ...(sec.origin === "auto" && sec.confidence != null ? { confidence: sec.confidence } : {}),
    origin: sec.origin,
  };
  const sections = [...s.sections, section].sort((a, b) => a.startSec - b.startSec);
  return {
    ...s,
    sections,
    history: [...s.history, {
      at: now,
      what: sec.origin === "auto"
        ? `Abschnitt „${section.label}“ erkannt (${Math.round((sec.confidence ?? 0) * 100)} %)`
        : `Abschnitt „${section.label}“ angelegt`,
    }],
    updatedAt: now,
  };
}

export function renameSongSection(
  s: SongObject,
  sectionId: string,
  label: string,
  now = Date.now(),
): SongObject {
  const trimmed = label.trim();
  const sections = s.sections.map((x) =>
    x.id === sectionId && trimmed ? { ...x, label: trimmed } : x,
  );
  if (sections.every((x, i) => x === s.sections[i])) return s;
  const old = s.sections.find((x) => x.id === sectionId)?.label ?? "";
  return {
    ...s,
    sections,
    history: [...s.history, { at: now, what: `Abschnitt umbenannt: „${old}“ → „${trimmed}“` }],
    updatedAt: now,
  };
}

/** Abschnitt verschieben/trimmen (manuelle Korrektur, Audit §5). */
export function updateSongSection(
  s: SongObject,
  sectionId: string,
  patch: { startSec?: number; endSec?: number; label?: string; confidence?: number },
  now = Date.now(),
): SongObject {
  let touched = false;
  const sections = s.sections.map((x): SongSection => {
    if (x.id !== sectionId) return x;
    const next: SongSection = { ...x };
    if (patch.startSec != null && patch.startSec >= 0) next.startSec = patch.startSec;
    if (patch.endSec != null && patch.endSec >= next.startSec) next.endSec = patch.endSec;
    if (patch.label != null && patch.label.trim()) next.label = patch.label.trim();
    if (patch.confidence != null) next.confidence = patch.confidence;
    if (JSON.stringify(next) !== JSON.stringify(x)) touched = true;
    return next;
  });
  if (!touched) return s;
  return {
    ...s,
    sections,
    history: [...s.history, { at: now, what: `Abschnitt „${s.sections.find((x) => x.id === sectionId)?.label ?? sectionId}“ korrigiert` }],
    updatedAt: now,
  };
}

export function removeSongSection(
  s: SongObject,
  sectionId: string,
  now = Date.now(),
): SongObject {
  const target = s.sections.find((x) => x.id === sectionId);
  if (!target) return s;
  return {
    ...s,
    sections: s.sections.filter((x) => x.id !== sectionId),
    history: [...s.history, { at: now, what: `Abschnitt „${target.label}“ entfernt` }],
    updatedAt: now,
  };
}

/* ---------------- Cues ---------------- */

export function addSongCue(
  s: SongObject,
  cue: { sec: number; label?: string; origin: "auto" | "custom" },
  now = Date.now(),
): SongObject {
  const c: SongCue = {
    id: uid("cue"),
    sec: Math.max(0, cue.sec),
    label: cue.label?.trim() || `Cue ${s.cues.length + 1}`,
    origin: cue.origin,
  };
  return {
    ...s,
    cues: [...s.cues, c].sort((a, b) => a.sec - b.sec),
    history: [...s.history, { at: now, what: `Cue „${c.label}“ (${c.origin}) gesetzt` }],
    updatedAt: now,
  };
}

export function removeSongCue(s: SongObject, cueId: string, now = Date.now()): SongObject {
  const target = s.cues.find((x) => x.id === cueId);
  if (!target) return s;
  return {
    ...s,
    cues: s.cues.filter((x) => x.id !== cueId),
    history: [...s.history, { at: now, what: `Cue „${target.label}“ entfernt` }],
    updatedAt: now,
  };
}

/* ---------------- Notizen (C-Klasse: Nutzerobjekte) ---------------- */

/** Eigene Notiz/Annotation anlegen (optional an einer Position verankert). */
export function addSongNote(
  s: SongObject,
  text: string,
  sec?: number,
  now = Date.now(),
): SongObject {
  const t = text.trim();
  if (!t) return s;
  const note: SongNote = {
    id: uid("note"),
    at: now,
    text: t,
    ...(sec != null && Number.isFinite(sec) ? { sec } : {}),
  };
  return {
    ...s,
    notes: [...(s.notes ?? []), note],
    history: [...s.history, { at: now, what: `Notiz hinzugefügt${note.sec != null ? ` @ ${Math.round(note.sec)} s` : ""}` }],
    updatedAt: now,
  };
}

/** Notiz entfernen. */
export function removeSongNote(s: SongObject, noteId: string, now = Date.now()): SongObject {
  const notes = (s.notes ?? []).filter((n) => n.id !== noteId);
  if (notes.length === (s.notes ?? []).length) return s;
  return {
    ...s,
    notes,
    history: [...s.history, { at: now, what: "Notiz entfernt" }],
    updatedAt: now,
  };
}

/* ---------------- Verknüpfungen & Lernen ---------------- */

export function linkMidiRef(
  s: SongObject,
  ref: SongMidiRef,
  now = Date.now(),
): SongObject {
  const exists = s.midiRefs.some(
    (r) => r.patternId === ref.patternId && r.versionIdx === ref.versionIdx && r.offsetSec === ref.offsetSec,
  );
  if (exists) return s;
  return {
    ...s,
    midiRefs: [...s.midiRefs, ref],
    history: [...s.history, { at: now, what: `MIDI verknüpft (Pattern ${ref.patternId} v${ref.versionIdx + 1})` }],
    updatedAt: now,
  };
}

export function recordSongLearning(
  s: SongObject,
  exerciseId: string,
  score: number,
  now = Date.now(),
): SongObject {
  const exerciseIds = s.learning.exerciseIds.includes(exerciseId)
    ? s.learning.exerciseIds
    : [...s.learning.exerciseIds, exerciseId];
  return {
    ...s,
    learning: { exerciseIds, lastResult: { at: now, score } },
    history: [...s.history, { at: now, what: `Übung „${exerciseId}“: ${Math.round(score * 100)} %` }],
    updatedAt: now,
  };
}

/** Nur äußere Konsistenz prüfen (Reihenfolge, Integritäts-IDs). */
export function validateSong(s: SongObject): string[] {
  const problems: string[] = [];
  if (!s.id) problems.push("leere SongId");
  for (const sec of s.sections) {
    if (sec.endSec < sec.startSec) problems.push(`Abschnitt ${sec.id}: end < start`);
    if (sec.origin === "auto" && (sec.confidence == null || sec.confidence < 0 || sec.confidence > 1)) {
      problems.push(`Abschnitt ${sec.id}: Auto ohne gültige Konfidenz`);
    }
  }
  for (const c of s.cues) if (c.sec < 0) problems.push(`Cue ${c.id}: negative Zeit`);
  for (const c of s.chords ?? []) {
    if (!(c.dur >= 0) || !Number.isFinite(c.t)) problems.push(`Akkord „${c.label}“: ungültige Zeit/Dauer`);
    if (c.conf != null && (c.conf < 0 || c.conf > 1)) problems.push(`Akkord „${c.label}“: Konfidenz außerhalb 0..1`);
  }
  for (const n of s.notes ?? []) {
    if (!n.text.trim()) problems.push(`Notiz ${n.id}: leerer Text`);
    if (n.sec != null && n.sec < 0) problems.push(`Notiz ${n.id}: negative Zeit`);
  }
  if (new Set(s.sections.map((x) => x.id)).size !== s.sections.length) problems.push("doppelte SectionId");
  if (new Set(s.cues.map((x) => x.id)).size !== s.cues.length) problems.push("doppelte CueId");
  if (new Set((s.notes ?? []).map((x) => x.id)).size !== (s.notes ?? []).length) problems.push("doppelte NoteId");
  return problems;
}

/**
 * Brücke Playlist-Track → SongObject (pure Logik, testbar).
 * Übernimmt NUR schon berechnete Analyse-Ergebnisse (eine Pipeline) —
 * berechnet selbst nichts neu. `trackId` wird als Erkennungshilfe
 * mitgeschrieben (die Playlist-Track-ID selbst ist sessionlokal).
 */
export interface TrackLikeForSong {
  id: string;
  name: string;
  artist?: string;
  album?: string;
  genre?: string;
  duration: number;
  sampleRate: number;
  bpm: number;
  keyPc: number;
  keyMode: "Dur" | "Moll";
  camelot: { code: string };
  tuningConfidence?: number;
  cuePoints?: { label: string; timeSec: number }[];
  /** P3: Auto-Abschnitte mit heuristischer Konfidenz (0..1). */
  structure?: { startSec: number; endSec: number; label: string; confidence: number }[];
  /** Konsolidierung: Akkordfolge aus der Analyse (B-Klasse). */
  chords?: SongChord[];
  /** Geschätzte Taktart (music.assumedMeter). */
  timeSignature?: string;
}

/**
 * BPM an einer absoluten Sekundenposition (P1.1).
 * Konstantes BPM als Fallback; erste tempoMap-Einträge mit atSec<=sec gewinnen.
 */
export function bpmAt(song: SongObject, sec: number): number {
  const base = song.analysis?.bpm ?? 0;
  const map = song.tempoMap;
  if (!map || map.length === 0) return base;
  let bpm = base;
  for (const p of map) {
    if (p.atSec <= sec) bpm = p.bpm || bpm;
    else break;
  }
  return bpm || base;
}

/** Beat-Position (0-basiert, ab Songbeginn) an absoluter Zeit (P1.1). */
export function beatAt(song: SongObject, sec: number): number {
  const map = song.tempoMap;
  if (!map || map.length === 0) {
    const bpm = song.analysis?.bpm ?? 0;
    return bpm > 0 ? (sec * bpm) / 60 : 0;
  }
  let beats = 0;
  let prevSec = 0;
  let prevBpm = map[0]?.bpm || song.analysis?.bpm || 0;
  for (const p of map) {
    if (p.atSec >= sec) break;
    beats += ((p.atSec - prevSec) * prevBpm) / 60;
    prevSec = p.atSec;
    prevBpm = p.bpm || prevBpm;
  }
  beats += ((sec - prevSec) * prevBpm) / 60;
  return beats;
}

/** Vollständigen Song-Snapshot erzeugen (P1.4). */
export function snapshotSong(song: SongObject, by: string, note?: string, now = Date.now()): SongObject {
  const snap = { at: now, by, note, song: JSON.parse(JSON.stringify(song)) as SongObject };
  return { ...song, versions: [...(song.versions ?? []), snap], updatedAt: now };
}

/** Einen Snapshot wiederherstellen (liefert den Snapshot-Song inkl. versions-Liste). */
export function restoreSongSnapshot(song: SongObject, index: number): SongObject | null {
  const list = song.versions ?? [];
  const snap = list[index];
  if (!snap) return null;
  const restored = JSON.parse(JSON.stringify(snap.song)) as SongObject;
  return { ...restored, versions: list, updatedAt: Date.now() };
}

export function buildSongFromTrack(
  track: TrackLikeForSong,
  sourceRef: string,
  now = Date.now(),
): SongObject {
  const song = createSongObject({
    source: { kind: "file", ref: sourceRef },
    title: track.name,
    artist: track.artist ?? "",
    album: track.album ?? "",
    genre: track.genre ?? "",
    durationSec: track.duration,
    sampleRate: track.sampleRate,
    now,
  });
  let out: SongObject = {
    ...song,
    analysis: {
      bpm: track.bpm,
      keyPc: track.keyPc,
      keyMode: track.keyMode,
      camelot: track.camelot.code,
      confidence: track.tuningConfidence,
      analyzedAt: now,
    },
    history: [{ at: now, what: "Song aus Import angelegt (Analyse übernommen)", by: "system" }],
  };
  if (track.timeSignature) {
    out = { ...out, meta: { ...out.meta, timeSignature: track.timeSignature } };
  }
  for (const cp of track.cuePoints ?? []) {
    out = {
      ...out,
      cues: [...out.cues, {
        id: uid("cue"),
        sec: Math.max(0, cp.timeSec),
        label: cp.label || `Cue ${out.cues.length + 1}`,
        origin: "auto",
      }],
    };
  }
  for (const st of track.structure ?? []) {
    out = addSongSection(out, {
      startSec: st.startSec,
      endSec: st.endSec,
      label: st.label,
      confidence: st.confidence,
      origin: "auto",
    }, now);
  }
  if (track.chords && track.chords.length > 0) {
    out = { ...out, chords: track.chords.map((c) => ({ ...c })) };
  }
  return out;
}

/* ================= P2 · Kontextuelle Navigation ================= */

export type SongContextTab =
  | "uebersicht" | "analyse" | "midi" | "ueben" | "jam" | "composer" | "dj" | "lernen";

export interface SongContextTabDef {
  id: SongContextTab;
  label: string;
  /** Ziel-Seite im bestehenden Nav-System (keine zweite Route). */
  page?: string;
  /** Ehrlicher Hinweis, wenn der Bereich in einer späteren Phase kommt. */
  plannedFor?: string;
}

/** Alle acht Kontext-Tabs in Anzeige-Reihenfolge (Audit §4). */
export const SONG_CONTEXT_TABS: readonly SongContextTabDef[] = [
  { id: "uebersicht", label: "Übersicht" },
  { id: "analyse", label: "Analyse", page: "analyse" },
  { id: "midi", label: "Noten & MIDI", page: "creative" },
  { id: "ueben", label: "Nachspielen", page: "ueben" },
  { id: "jam", label: "Jam", page: "jam" },
  { id: "composer", label: "Composer", page: "creative" },
  { id: "dj", label: "DJ-Mix", page: "playlist" },
  { id: "lernen", label: "Lernen", page: "academy" },
];

export interface SongContext {
  songId: string | null;
  tab: SongContextTab;
}

/**
 * Tab pro Song merken (zuletzt gewählter Kontext wird wiederhergestellt).
 * Immutable; unbekannte Tabs werden auf „uebersicht“ zurückgesetzt.
 */
export function rememberSongTab(
  map: Readonly<Record<string, SongContextTab>>,
  songId: string,
  tab: SongContextTab,
): Record<string, SongContextTab> {
  const known = SONG_CONTEXT_TABS.some((t) => t.id === tab);
  const safe = known ? tab : "uebersicht";
  if (map[songId] === safe) return map as Record<string, SongContextTab>;
  return { ...map, [songId]: safe };
}

/** Gemerkter Tab für einen Song (Fallback „uebersicht“). */
export function tabForSong(
  map: Readonly<Record<string, SongContextTab>>,
  songId: string | null | undefined,
): SongContextTab {
  if (!songId) return "uebersicht";
  const t = map[songId];
  return t && SONG_CONTEXT_TABS.some((x) => x.id === t) ? t : "uebersicht";
}

/** Tab-Definition nachschlagen (für UI-Ziele/Hinweise). */
export function tabDef(tab: SongContextTab): SongContextTabDef {
  return SONG_CONTEXT_TABS.find((t) => t.id === tab) ?? SONG_CONTEXT_TABS[0];
}
