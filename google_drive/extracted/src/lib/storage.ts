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
  /** Asset-ID des Bibliothekstitels – verbindet Projekt und Bibliothek. */
  assetId?: string | null;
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
    /* „Alle lokalen Daten" heißt wirklich alle Stores – jams fehlte vorher. */
    await tx("jams", "readwrite", (s) => void s.clear());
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

import { sanitizeChain } from "./audio/gainStaging";
import type { ChainSettings } from "./audio/rules";

const LS_PRESETS = "indieaner.presets.v1";
const LS_SETTINGS = "indieaner.settings.v1";

export interface AppSettings {
  targetLufs: number;
  ceilingDb: number;
  maxEqDb: number;
  maxGainDb: number;
  defaultSampleRate: "original" | 44100 | 48000 | 96000;
  defaultBitDepth: 16 | 24 | 32;
  /** Auto-Normalisierung im Mastering (zweiter Renderdurchlauf). Standard: aus. */
  autoNormalize: boolean;
  /** Loudness-Angleichung beim Export. Standard: aus (kein unbeabsichtigter Gain). */
  exportNormalize?: boolean;
  /**
   * Erlaubt der Regel-Engine, den Pegel automatisch anzuheben (Regel GAIN-01).
   * Standard: aus. Unabhängig von der Normalisierung im Rendering.
   */
  autoGain?: boolean;
  saveAudioWithProject: boolean;
  /* Einzige Theme-Quelle: ThemeId aus @/ui/theme (kein zweites Inventar). */
  theme: ThemeId;
  helpLevel: "beginner" | "advanced" | "engineering";
  motionMode: "auto" | "full" | "reduced";
  /** Geräte-ID des Kopfhörer-/Cue-Ausgangs (leer = kein Cue-Weg). */
  cueOutputId?: string;
  /** Cue-Lautstärke im Kopfhörer (0..1). */
  cueLevel?: number;
  /** Split-Cue: Master links / Cue rechts auf einem Stereo-Ausgang. */
  splitCue?: boolean;
  /* ---- Mastering-Zustand (überlebt Neustart, Teil C) ---- */
  /** Zuletzt aktive Mastering-Kette (vollständig, inkl. Rack-Reihenfolge). */
  masterChain?: ChainSettings;
  masterProfile?: string;
  masterIntensity?: number;
  masterPlatformId?: string;
  masterTuningMode?: string;
  masterTargetHz?: number;
  masterPitchMode?: string;
  masterTrimSilence?: boolean;
}

/** Gültige Profil-IDs für die Wiederherstellung. */
const MASTER_PROFILES = new Set(["neutral", "warm", "powerful", "club", "cinematic", "hypnotic", "custom"]);
const TUNING_MODES = new Set(["original", "432", "440", "528", "custom"]);
const PITCH_MODES = new Set(["varispeed", "resample"]);

export const DEFAULT_SETTINGS: AppSettings = {
  targetLufs: -14,
  ceilingDb: -1.0,
  maxEqDb: 3.0,
  maxGainDb: 6.0,
  defaultSampleRate: "original",
  defaultBitDepth: 24,
  autoNormalize: false,
  exportNormalize: false,
  autoGain: false,
  saveAudioWithProject: true,
  theme: "retro-lcd",
  helpLevel: "beginner",
  motionMode: "auto",
  cueOutputId: "",
  cueLevel: 0.8,
  splitCue: false,
};

const SAMPLE_RATES = new Set<unknown>(["original", 44100, 48000, 96000]);
const BIT_DEPTHS = new Set<unknown>([16, 24, 32]);
const HELP_LEVELS = new Set<unknown>(["beginner", "advanced", "engineering"]);
const MOTION_MODES = new Set<unknown>(["auto", "full", "reduced"]);

/** Endliche Zahl in [min, max]; alles andere (String, NaN, Infinity) → Fallback/geklemmt. */
function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.round(v)));
}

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
      /* Mastering-Zustand defensiv wiederherstellen – nie Pegel erfinden. */
      if (merged.masterChain) merged.masterChain = sanitizeChain(merged.masterChain);
      else delete merged.masterChain;
      if (!merged.masterProfile || !MASTER_PROFILES.has(merged.masterProfile)) {
        merged.masterProfile = "neutral";
      }
      merged.masterIntensity = clampInt(merged.masterIntensity, 0, 100, 70);
      merged.masterTuningMode = TUNING_MODES.has(String(merged.masterTuningMode))
        ? merged.masterTuningMode
        : "original";
      merged.masterPitchMode = PITCH_MODES.has(String(merged.masterPitchMode))
        ? merged.masterPitchMode
        : "varispeed";
      merged.masterTargetHz = typeof merged.masterTargetHz === "number" && Number.isFinite(merged.masterTargetHz)
        ? merged.masterTargetHz
        : 432;
      merged.autoNormalize = merged.autoNormalize === true;
      merged.exportNormalize = merged.exportNormalize === true;
      merged.autoGain = merged.autoGain === true;
      /* Zahlen und Aufzählungen defensiv begrenzen: gespeicherte Werte landen
       * direkt in Limiter, Normalisierung und Export – `ceilingDb: 42` oder
       * `targetLufs: "laut"` dürfen nicht bis in den DSP durchrutschen. */
      merged.targetLufs = clampNum(merged.targetLufs, -40, -5, DEFAULT_SETTINGS.targetLufs);
      merged.ceilingDb = clampNum(merged.ceilingDb, -6, 0, DEFAULT_SETTINGS.ceilingDb);
      merged.maxEqDb = clampNum(merged.maxEqDb, 0, 12, DEFAULT_SETTINGS.maxEqDb);
      merged.maxGainDb = clampNum(merged.maxGainDb, 0, 24, DEFAULT_SETTINGS.maxGainDb);
      merged.masterTargetHz = clampNum(merged.masterTargetHz, 380, 480, 432);
      merged.cueLevel = clampNum(merged.cueLevel, 0, 1, DEFAULT_SETTINGS.cueLevel ?? 0.8);
      merged.cueOutputId = typeof merged.cueOutputId === "string" ? merged.cueOutputId : "";
      merged.splitCue = merged.splitCue === true;
      merged.saveAudioWithProject = merged.saveAudioWithProject !== false;
      merged.defaultSampleRate = SAMPLE_RATES.has(merged.defaultSampleRate) ? merged.defaultSampleRate : "original";
      merged.defaultBitDepth = BIT_DEPTHS.has(merged.defaultBitDepth) ? merged.defaultBitDepth : 24;
      merged.helpLevel = HELP_LEVELS.has(merged.helpLevel) ? merged.helpLevel : "beginner";
      merged.motionMode = MOTION_MODES.has(merged.motionMode) ? merged.motionMode : "auto";
      return merged;
    }
  } catch { /* korrumpiert → Defaults */ }
  return { ...DEFAULT_SETTINGS };
}
export function saveSettings(s: AppSettings): void {
  try { localStorage.setItem(LS_SETTINGS, JSON.stringify(s)); } catch { /* Speicher voll */ }
}

export interface PresetEntry { name: string; profile: string; intensity: number; settingsJson: string; savedAt: number }

/** Gültige Profil-IDs (Mastering). */
export function isProfileId(v: unknown): boolean {
  return typeof v === "string" && MASTER_PROFILES.has(v);
}

/**
 * Preset-Kette aus JSON – `null`, wenn der Eintrag nicht ladbar ist.
 *
 * Warum nicht einfach `JSON.parse`: eine per Hand editierte oder aus einer
 * älteren Version stammende Datei kann syntaktisch kaputt sein oder eine
 * falsche Struktur haben. `loadPreset` lieff danach in eine Ausnahme mitten im
 * Klick-Handler bzw. setzte die Kette auf `[]` – beides ist jetzt ausgeschlossen.
 */
export function parsePresetSettings(settingsJson: unknown): ChainSettings | null {
  if (typeof settingsJson !== "string") return null;
  try {
    const v = JSON.parse(settingsJson) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const c = v as Partial<ChainSettings>;
    if (!c.comp || !c.limiter || !Array.isArray(c.bands)) return null;
    return sanitizeChain(v);
  } catch {
    return null;
  }
}

/** Nur ladbare Presets behalten (defekte Einträge werden verworfen). */
export function sanitizePresetEntries(raw: unknown): PresetEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: PresetEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const p = item as Partial<PresetEntry>;
    if (typeof p.name !== "string" || p.name.trim() === "") continue;
    const chain = parsePresetSettings(p.settingsJson);
    if (!chain) continue;
    out.push({
      name: p.name,
      profile: isProfileId(p.profile) ? (p.profile as string) : "neutral",
      intensity: typeof p.intensity === "number" && Number.isFinite(p.intensity)
        ? Math.min(100, Math.max(0, Math.round(p.intensity)))
        : 70,
      settingsJson: p.settingsJson as string,
      savedAt: typeof p.savedAt === "number" && Number.isFinite(p.savedAt) ? p.savedAt : Date.now(),
    });
  }
  return out;
}

export function loadPresets(): PresetEntry[] {
  try {
    const raw = localStorage.getItem(LS_PRESETS);
    /* Vorher wurde jedes JSON-Objekt ungeprüft übernommen: `{"a":1}` machte
     * `state.presets` zu einem Objekt und „Preset speichern“ warf danach
     * `TypeError: state.presets is not iterable`. */
    if (raw) return sanitizePresetEntries(JSON.parse(raw) as unknown);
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
