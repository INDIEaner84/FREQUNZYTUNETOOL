/**
 * Lokale Speicherung: IndexedDB (Projekte + optional Audiodaten),
 * localStorage (Presets, Einstellungen). Keine Cloud, kein Upload.
 */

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
  /** Altes Format: volle Float32-Kanäle (bleibt lesbar für bestehende Projekte) */
  channels?: Float32Array[];
  /** Kompaktes Format: interleaved 16-bit-PCM (halber Speicherbedarf, 96 dB SNR) */
  pcm?: Int16Array;
  channelCount?: number;
  length?: number;
  /** Anzeige-/Kompatibilitäts-Dauer */
  durationSec?: number;
}

/** Reine Helfer für das kompakte Audioformat (ohne Import-Ring zu store.ts). */
export function storedAudioFromChannels(id: string, sampleRate: number, channels: Float32Array[]): StoredAudio {
  const channelCount = channels.length;
  const length = channels[0]?.length ?? 0;
  const pcm = new Int16Array(length * channelCount);
  for (let c = 0; c < channelCount; c++) {
    const x = channels[c];
    for (let i = 0; i < length; i++) {
      const v = Math.max(-1, Math.min(1, x[i]));
      pcm[i * channelCount + c] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
    }
  }
  return { id, sampleRate, pcm, channelCount, length, durationSec: length / sampleRate };
}

export function storedAudioChannels(a: StoredAudio): Float32Array[] {
  if (a.channels && a.channels.length > 0) return a.channels;
  if (a.pcm && a.channelCount && a.length) {
    const out: Float32Array[] = Array.from({ length: a.channelCount }, () => new Float32Array(a.length!));
    for (let i = 0; i < a.length; i++) {
      for (let c = 0; c < a.channelCount; c++) out[c][i] = a.pcm[i * a.channelCount + c] / 32768;
    }
    return out;
  }
  return [];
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

const DB_NAME = "indieaner-studio";
const DB_VERSION = 2;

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
  },
  putAudio: (a: StoredAudio) => tx("audio", "readwrite", (s) => void s.put(a)),
  getAudio: (id: string) => tx<StoredAudio>("audio", "readonly", (s) => s.get(id) as IDBRequest<StoredAudio>),
  putSession: (ses: StoredPartySession) => tx("sessions", "readwrite", (s) => void s.put(ses)),
  getSession: (id: string) => tx<StoredPartySession>("sessions", "readonly", (s) => s.get(id) as IDBRequest<StoredPartySession>),
  listSessions: () => tx<StoredPartySession[]>("sessions", "readonly", (s) => s.getAll() as IDBRequest<StoredPartySession[]>),
  deleteSession: (id: string) => tx("sessions", "readwrite", (s) => void s.delete(id)),
  clearAll: async () => {
    await tx("projects", "readwrite", (s) => void s.clear());
    await tx("audio", "readwrite", (s) => void s.clear());
    await tx("sessions", "readwrite", (s) => void s.clear());
  },
};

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
  /** Visuelles Theme (lib/themes.ts) – "studio" ist der Standard-Look */
  theme: string;
  /** Zuletzt eingegebene eigene Ziel-Frequenzen (Hz), neueste zuerst, max. 12 */
  customHzList: number[];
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
  theme: "studio",
  customHzList: [],
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    if (raw) {
      const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } as AppSettings;
      // Defensiv: gespeicherte Hz-Liste könnte korrupt / zu lang sein
      merged.customHzList = Array.isArray(merged.customHzList)
        ? merged.customHzList.filter((v) => typeof v === "number" && Number.isFinite(v)).slice(0, 12)
        : [];
      return merged;
    }
  } catch { /* korrumpiert → Defaults */ }
  return { ...DEFAULT_SETTINGS, customHzList: [] };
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
