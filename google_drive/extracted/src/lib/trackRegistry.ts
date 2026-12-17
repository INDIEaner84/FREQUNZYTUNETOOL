/**
 * CENTRAL TRACK INTELLIGENCE (Phase 3)
 * --------------------------------------------------------------------------
 * Zentrale Ableitungs-/Klassifikationsschicht über dem BESTEHENDEN
 * Datenmodell – bewusst keine zweite Datenhaltung:
 *
 *  - Messwerte bleiben in PlaylistTrack (djmix) und Analysis (analysis.ts)
 *  - Mastering-Versionen bleiben im Store (MasterVersion / masterVersions)
 *  - Diese Registry klassifiziert Evidenz (measured / estimated /
 *    interpreted), leitet Analyse-Status und Confidence ab und bündelt
 *    Sortier-, Filter- und Kompatibilitätslogik für Player, DJ, Creative,
 *    Mastering und Frequency Lab (gemeinsame Leseschicht).
 *
 * Es werden keine Musikfunktionen oder Player-States verändert.
 */
import { camelotDistance, type PlaylistTrack } from "./audio/djmix";

/* ------------------------------------------------------------------ */
/* Evidenz-Typen: Messung vs. Schätzung vs. Interpretation            */
/* ------------------------------------------------------------------ */

export type EvidenceSource = "measured" | "estimated" | "interpreted";

export interface Evidence<T> {
  value: T;
  source: EvidenceSource;
  /** 0..1 – null, wenn der Quell-Track keine Konvenz liefert (ehrlich statt erfunden). */
  confidence: number | null;
  note?: string;
}

export type AnalysisStatus = "none" | "partial" | "full";
export type MasteringStatus = "none" | "applied";

export interface TrackIntelligence {
  trackId: string;
  identity: {
    name: string;
    durationSec: number;
    artist: string | null;
  };
  analysis: {
    status: AnalysisStatus;
    bpm: Evidence<number> | null;
    key: Evidence<{ code: string; pc: number; mode: string }> | null;
    tuningA4: Evidence<number> | null;
    loudnessLufs: Evidence<number> | null;
    energy: Evidence<number> | null;
    brightness: Evidence<number> | null;
    vocal: Evidence<number> | null;
    mood: Evidence<string> | null;
  };
  mastering: {
    status: MasteringStatus;
    /** Anzahl gespeicherter Master-Versionen für diesen Track (Session des Studios). */
    versionCount: number;
  };
  playback: {
    playCount: number;
    lastPlayedAt: number | null;
  };
}

export interface BuildIntelligenceOptions {
  /** Master-Versionen des aktuell geladenen Studio-Tracks (leer, wenn anderer Track). */
  masterVersionCount?: number;
  /** Key-Konvenz aus der aktiven MusicAnalysis (nur für den geladenen Track verfügbar). */
  keyConfidence?: number | null;
}

/**
 * Leitet die Track-Intelligenz deterministisch aus dem Bestand ab.
 * Quellen werden nach Evidenzklasse getrennt:
 *  - measured:    importseitige DSP-Messung (BPM-Autokorrelation, LUFS,
 *                 True Peak, Centroid, detektierte A4-Hz)
 *  - estimated:   berechnete Indikatoren ohne direkten Messwert (vocalScore)
 *  - interpreted: deterministische Label (mood) – Interpretation, kein Messwert
 */
export function buildTrackIntelligence(
  track: PlaylistTrack,
  opts: BuildIntelligenceOptions = {},
): TrackIntelligence {
  const hasBpm = Number.isFinite(track.bpm) && track.bpm > 0;
  const hasKey = Boolean(track.keyName) && Number.isFinite(track.keyPc);
  const hasChar = track.energy !== undefined || track.brightness !== undefined;

  const status: AnalysisStatus =
    hasBpm && hasKey && hasChar ? "full" : hasBpm || hasKey ? "partial" : "none";

  return {
    trackId: track.id,
    identity: {
      name: track.name,
      durationSec: track.duration,
      artist: track.artist ?? null,
    },
    analysis: {
      status,
      bpm: hasBpm
        ? { value: track.bpm, source: "measured", confidence: 0.95, note: "Import-Analyse (Autokorrelation)" }
        : null,
      key: hasKey
        ? {
            value: { code: track.camelot.code, pc: track.keyPc, mode: track.keyMode },
            source: "measured",
            confidence: opts.keyConfidence ?? null,
            note: opts.keyConfidence != null ? "Krumhansl/Schmuck-Heuristik (MusicAnalysis)" : undefined,
          }
        : null,
      tuningA4: Number.isFinite(track.detectedA4Hz) && track.detectedA4Hz > 0
        ? { value: track.detectedA4Hz, source: "measured", confidence: track.tuningConfidence ?? null, note: "Autokorrelation der Obertonlage" }
        : null,
      loudnessLufs: Number.isFinite(track.integratedLufs)
        ? { value: track.integratedLufs, source: "measured", confidence: 1, note: "EBU R128 (Import)" }
        : null,
      energy: track.energy !== undefined
        ? { value: track.energy, source: "measured", confidence: 0.85, note: "LUFS + Onsets + Crest" }
        : null,
      brightness: track.brightness !== undefined
        ? { value: track.brightness, source: "measured", confidence: 0.9, note: "Spektraler Centroid" }
        : null,
      vocal: track.vocalScore !== undefined
        ? { value: track.vocalScore, source: "estimated", confidence: 0.6, note: "Mitten-/Präsenz-Indikator" }
        : null,
      mood: track.mood
        ? { value: track.mood, source: "interpreted", confidence: 0.5, note: "Deterministisches Klangcharakter-Label (keine Messung)" }
        : null,
    },
    mastering: {
      status: (opts.masterVersionCount ?? 0) > 0 ? "applied" : "none",
      versionCount: opts.masterVersionCount ?? 0,
    },
    playback: {
      playCount: track.playCount ?? 0,
      lastPlayedAt: track.lastPlayedAt ?? null,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Harmonische Kompatibilität (einzige Formel-Quelle)                  */
/* ------------------------------------------------------------------ */

export interface Compatibility {
  fit: number; // 0..100
  why: string;
}

/**
 * Zentrale Kompatibilitätsbewertung zweier Tracks (Camelot-Abstand +
 * BPM-Differenz). Sowohl „Queue to Tracks" (buildUpNext) als auch die
 * intelligente Playlist nutzen ausschließlich diese Funktion.
 */
export function compatibilityFit(cur: PlaylistTrack, t: PlaylistTrack): Compatibility {
  const cd = camelotDistance(cur.camelot, t.camelot);
  const bd = Math.abs(cur.bpm - t.bpm);
  const fit = Math.max(0, Math.round(100 - cd * 16 - Math.min(40, bd * 2.5)));
  const why =
    cd <= 1
      ? `Harmonisch kompatibel (${cur.camelot.code} → ${t.camelot.code}), Δ ${bd.toFixed(0)} BPM`
      : bd <= 6
        ? `Tempo-nahe (Δ ${bd.toFixed(0)} BPM), Tonart ${t.camelot.code}`
        : `Neue Energie (${Math.round((t.energy ?? 0.5) * 100)} %), ${t.camelot.code}`;
  return { fit, why };
}

/* ------------------------------------------------------------------ */
/* Intelligente Sortierung & Filter (pure Funktionen)                  */
/* ------------------------------------------------------------------ */

export type PlaylistSortMode =
  | "manual"
  | "bpm-asc"
  | "bpm-desc"
  | "energy-desc"
  | "loudness-asc"
  | "compat"
  | "name";

export const PLAYLIST_SORT_LABELS: Record<PlaylistSortMode, string> = {
  manual: "Reihenfolge",
  "bpm-asc": "BPM ↑",
  "bpm-desc": "BPM ↓",
  "energy-desc": "Energie ↓",
  "loudness-asc": "Lautheit ↑",
  compat: "Kompatibilität",
  name: "Name A–Z",
};

export function playlistSort(
  tracks: PlaylistTrack[],
  mode: PlaylistSortMode,
  currentId: string | null,
): PlaylistTrack[] {
  if (mode === "manual") return tracks;
  const cur = currentId ? tracks.find((t) => t.id === currentId) ?? null : null;
  const out = [...tracks];
  switch (mode) {
    case "bpm-asc":
      return out.sort((a, b) => a.bpm - b.bpm);
    case "bpm-desc":
      return out.sort((a, b) => b.bpm - a.bpm);
    case "energy-desc":
      return out.sort((a, b) => (b.energy ?? 0) - (a.energy ?? 0));
    case "loudness-asc":
      return out.sort((a, b) => a.integratedLufs - b.integratedLufs);
    case "name":
      return out.sort((a, b) => a.name.localeCompare(b.name, "de"));
    case "compat":
      if (!cur) return out;
      return out.sort((a, b) => {
        if (a.id === cur.id) return -1;
        if (b.id === cur.id) return 1;
        return compatibilityFit(cur, b).fit - compatibilityFit(cur, a).fit;
      });
  }
}

export interface PlaylistFilter {
  query?: string;
  favoritesOnly?: boolean;
  /** trackIds, für die Master-Versionen existieren. */
  masteredIds?: ReadonlySet<string>;
  masteredOnly?: boolean;
}

export function playlistFilter(tracks: PlaylistTrack[], f: PlaylistFilter): PlaylistTrack[] {
  const q = (f.query ?? "").trim().toLowerCase();
  return tracks.filter((t) => {
    if (f.favoritesOnly && !t.favorite) return false;
    if (f.masteredOnly && !f.masteredIds?.has(t.id)) return false;
    if (!q) return true;
    return `${t.name} ${t.artist ?? ""} ${t.genre ?? ""} ${t.keyName} ${t.keyMode} ${t.camelot.code} ${t.bpm} ${t.mood ?? ""} ${(t.tags ?? []).join(" ")}`
      .toLowerCase()
      .includes(q);
  });
}
