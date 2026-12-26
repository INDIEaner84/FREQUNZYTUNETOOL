/**
 * Lokale Speicherung: IndexedDB (Projekte + optional Audiodaten),
 * localStorage (Presets, Einstellungen). Keine Cloud, kein Upload.
 */
import { THEMES, type ThemeId } from "@/ui/theme";
import type { ComposerProject } from "@/lib/composer/projectModel";
import type { ControllerMapping } from "@/lib/composer/controllerMapping";
import type { SongObject } from "@/lib/songLibrary";
import type { LearningState } from "@/lib/learning/types";
import type { TransitionRecipe } from "@/lib/audio/djmix";
import { deleteAudioFromOpfs } from "@/lib/opfsAudio";

/** Gültige Theme-IDs (Theme Engine) – für Fallback bei ungültigen Werten. */
const VALID_THEMES = new Set<string>(THEMES.map((t) => t.id));

export interface StoredProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  trackName: string;
  durationSec: number;
  sampleRate: number;
  profile: string;
  intensity: number;
  settingsJson: string;
  analysisJson: string;
  hasAudio: boolean;
  notes?: string;
}

export interface StoredAudio {
  id: string;
  sampleRate: number;
  channels: Float32Array[];
}

export interface StoredSessionTrack {
  id: string;
  name: string;
  sampleRate: number;
  channels: Float32Array[];
  bpm: number;
  keyPc: number;
  keyName: string;
  keyMode: "Dur" | "Moll";
  integratedLufs: number;
  detectedA4Hz: number;
  tuningConfidence: number;
  transitionOut: string;
  transitionSec: number;
  favorite?: boolean;
  audibleStartSec?: number;
  audibleEndSec?: number;
  cuePoints?: { label: string; timeSec: number }[];
}

export interface StoredPartySession {
  id: string;
  name: string;
  savedAt: number;
  trackCount: number;
  totalDurationSec: number;
  activeDeck: "A" | "B";
  activeTrackIndex: number;
  positionSec: number;
  crossfader: number;
  activeSceneId: string;
  sceneBypass: boolean;
  masterFxJson: string;
  liveTuneEnabled: boolean;
  targetA4Hz: number;
  partyLevel: "easy" | "dj" | "creative";
  mixConfigJson: string;
  tracks: StoredSessionTrack[];
}

export interface StoredJam {
  id: string;
  name: string;
  savedAt: number;
  rootPc: number;
  scale: string;
  bpm: number;
  octave: number;
  prog: number[];
  activeChord: number | null;
  cells: Record<string, boolean>;
}

/** P5: einzelner Fortschritts-Eintrag im learning-Store (eine Quelle). */
interface LearningRecord {
  id: "state";
  progress: LearningState["progress"];
}

const DB_NAME = "indieaner-studio";
const DB_VERSION = 8; // … v7 learning (P5); v8 transitions (Konsolidierung)

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("projects")) db.createObjectStore("projects", { keyPath: "id" });
      if (!db.objectStoreNames.contains("audio")) db.createObjectStore("audio", { keyPath: "id" });
      if (!db.objectStoreNames.contains("sessions")) db.createObjectStore("sessions", { keyPath: "id" });
      if (!db.objectStoreNames.contains("jams")) db.createObjectStore("jams", { keyPath: "id" });
      if (!db.objectStoreNames.contains("composer")) db.createObjectStore("composer", { keyPath: "id" });
      if (!db.objectStoreNames.contains("controllerMap")) db.createObjectStore("controllerMap", { keyPath: "id" });
      if (!db.objectStoreNames.contains("songs")) db.createObjectStore("songs", { keyPath: "id" });
      if (!db.objectStoreNames.contains("learning")) db.createObjectStore("learning", { keyPath: "id" });
      if (!db.objectStoreNames.contains("transitions")) db.createObjectStore("transitions", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r ? (r as IDBRequest<T>).result : (undefined as T));
    t.onerror = () => reject(t.error);
  });
}

export const idb = {
  putProject: (p: StoredProject) => tx("projects", "readwrite", (s) => void s.put(p)),
  getProject: (id: string) => tx<StoredProject>("projects", "readonly", (s) => s.get(id) as IDBRequest<StoredProject>),
  listProjects: () => tx<StoredProject[]>("projects", "readonly", (s) => s.getAll() as IDBRequest<StoredProject[]>),
  deleteProject: async (id: string) => {
    await tx("projects", "readwrite", (s) => void s.delete(id));
    try { await tx("audio", "readwrite", (s) => void s.delete(id)); } catch { /* kein Audio gespeichert */ }
    try { await deleteAudioFromOpfs(id); } catch { /* OPFS nicht verfügbar – still */ }
  },
  putAudio: (a: StoredAudio) => tx("audio", "readwrite", (s) => void s.put(a)),
  getAudio: (id: string) => tx<StoredAudio>("audio", "readonly", (s) => s.get(id) as IDBRequest<StoredAudio>),
  putSession: (ses: StoredPartySession) => tx("sessions", "readwrite", (s) => void s.put(ses)),
  getSession: (id: string) => tx<StoredPartySession>("sessions", "readonly", (s) => s.get(id) as IDBRequest<StoredPartySession>),
  listSessions: () => tx<StoredPartySession[]>("sessions", "readonly", (s) => s.getAll() as IDBRequest<StoredPartySession[]>),
  deleteSession: (id: string) => tx("sessions", "readwrite", (s) => void s.delete(id)),
  putComposer: (p: ComposerProject) => tx("composer", "readwrite", (s) => void s.put(p)),
  getComposer: (id: string) => tx<ComposerProject>("composer", "readonly", (s) => s.get(id) as IDBRequest<ComposerProject>),
  listComposer: () => tx<ComposerProject[]>("composer", "readonly", (s) => s.getAll() as IDBRequest<ComposerProject[]>),
  deleteComposer: (id: string) => tx("composer", "readwrite", (s) => void s.delete(id)),
  putControllerMap: (m: ControllerMapping) => tx("controllerMap", "readwrite", (s) => void s.put(m)),
  getControllerMap: (id: string) => tx<ControllerMapping>("controllerMap", "readonly", (s) => s.get(id) as IDBRequest<ControllerMapping>),
  putSong: (song: SongObject) => tx("songs", "readwrite", (s) => void s.put(song)),
  putLearning: (rec: LearningRecord) => tx("learning", "readwrite", (s) => void s.put(rec)),
  putTransition: (rec: TransitionRecipe) => tx("transitions", "readwrite", (s) => void s.put(rec)),
  listTransitions: () => tx<TransitionRecipe[]>("transitions", "readonly", (s) => s.getAll() as IDBRequest<TransitionRecipe[]>),
  deleteTransition: (id: string) => tx("transitions", "readwrite", (s) => void s.delete(id)),
  getLearning: () => tx<LearningRecord | undefined>("learning", "readonly", (s) => s.get("state") as IDBRequest<LearningRecord | undefined>),
  getSong: (id: string) => tx<SongObject>("songs", "readonly", (s) => s.get(id) as IDBRequest<SongObject>),
  listSongs: () => tx<SongObject[]>("songs", "readonly", (s) => s.getAll() as IDBRequest<SongObject[]>),
  deleteSong: (id: string) => tx("songs", "readwrite", (s) => void s.delete(id)),
  putJam: (j: StoredJam) => tx("jams", "readwrite", (s) => void s.put(j)),
  getJam: (id: string) => tx<StoredJam>("jams", "readonly", (s) => s.get(id) as IDBRequest<StoredJam>),
  listJams: () => tx<StoredJam[]>("jams", "readonly", (s) => s.getAll() as IDBRequest<StoredJam[]>),
  deleteJam: (id: string) => tx("jams", "readwrite", (s) => void s.delete(id)),
  clearAll: async () => {
    await tx("projects", "readwrite", (s) => void s.clear());
    await tx("audio", "readwrite", (s) => void s.clear());
    await tx("sessions", "readwrite", (s) => void s.clear());
    try { await tx("composer", "readwrite", (s) => void s.clear()); } catch { /* Store ggf. nicht angelegt */ }
    try { await tx("controllerMap", "readwrite", (s) => void s.clear()); } catch { /* Store ggf. nicht angelegt */ }
    try { await tx("songs", "readwrite", (s) => void s.clear()); } catch { /* Store ggf. nicht angelegt */ }
  },
};

/**
 * Speicher-Persistenz anfragen (P0.1): schützt IDB vor Browser-Eviction.
 * Rückgabe: "persisted" | "prompt" | "denied" | "unsupported" (ehrlich).
 */
export async function storagePersist(): Promise<"persisted" | "prompt" | "denied" | "unsupported"> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persist()) return "persisted";
      return "prompt";
    }
  } catch { /* nicht unterstützt */ }
  return "unsupported";
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    if (navigator.storage?.estimate) {
      const e = await navigator.storage.estimate();
      return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
    }
  } catch { /* nicht unterstützt */ }
  return null;
}

/* ---------------- localStorage: Presets & Einstellungen ---------------- */

const LS_PRESETS = "indieaner.presets.v1";
const LS_SETTINGS = "indieaner.settings.v1";

export interface AppSettings {
  targetLufs: number;
  ceilingDb: number;
  maxEqDb: number;
  maxGainDb: number;
  defaultSampleRate: "original" | 44100 | 48000 | 96000;
  defaultBitDepth: 16 | 24 | 32;
  autoNormalize: boolean;
  saveAudioWithProject: boolean;
  /* Einzige Theme-Quelle: ThemeId aus @/ui/theme (kein zweites Inventar). */
  theme: ThemeId;
  helpLevel: "beginner" | "advanced" | "engineering";
  motionMode: "auto" | "full" | "reduced";
}

export const DEFAULT_SETTINGS: AppSettings = {
  targetLufs: -14,
  ceilingDb: -1.0,
  maxEqDb: 3.0,
  maxGainDb: 6.0,
  defaultSampleRate: "original",
  defaultBitDepth: 24,
  autoNormalize: true,
  saveAudioWithProject: true,
  theme: "retro-lcd",
  helpLevel: "beginner",
  motionMode: "auto",
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed.theme === "club") parsed.theme = "midnight";
      const merged = { ...DEFAULT_SETTINGS, ...(parsed as Partial<AppSettings>) };
      /* Fallback bei ungültiger Theme-Einstellung (gelöschte/unsichtbare ID) */
      if (typeof merged.theme !== "string" || !VALID_THEMES.has(merged.theme)) {
        merged.theme = DEFAULT_SETTINGS.theme;
      }
      return merged;
    }
  } catch { /* korrumpiert → Defaults */ }
  return { ...DEFAULT_SETTINGS };
}
export function saveSettings(s: AppSettings): void {
  try { localStorage.setItem(LS_SETTINGS, JSON.stringify(s)); } catch { /* Speicher voll */ }
}

export interface PresetEntry { name: string; profile: string; intensity: number; settingsJson: string; savedAt: number }

export function loadPresets(): PresetEntry[] {
  try {
    const raw = localStorage.getItem(LS_PRESETS);
    if (raw) return JSON.parse(raw);
  } catch { /* korrumpiert */ }
  return [];
}
export function savePresets(p: PresetEntry[]): void {
  try { localStorage.setItem(LS_PRESETS, JSON.stringify(p)); } catch { /* Speicher voll */ }
}

export const fmtBytes = (b: number): string => {
  if (b >= 1e9) return `${(b / 1e9).toFixed(2)} GB`;
  if (b >= 1e6) return `${(b / 1e6).toFixed(1)} MB`;
  if (b >= 1e3) return `${(b / 1e3).toFixed(0)} kB`;
  return `${b} B`;
};
