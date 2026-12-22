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
  };
  analysis?: SongAnalysisRef;
  sections: SongSection[];
  cues: SongCue[];
  midiRefs: SongMidiRef[];
  /** IDs aus Store jams/composer (eigene Aufnahmen/Jams zum Song). */
  takes: string[];
  learning: {
    exerciseIds: string[];
    lastResult?: { at: number; score: number };
  };
  history: SongHistoryEntry[];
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
    analysis: { ...a, analyzedAt: now },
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
  if (new Set(s.sections.map((x) => x.id)).size !== s.sections.length) problems.push("doppelte SectionId");
  if (new Set(s.cues.map((x) => x.id)).size !== s.cues.length) problems.push("doppelte CueId");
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
