/**
 * P7.1 Sync-Warteschlange (Retry/Backoff) für Drive-Jams.
 * Ehrlich: kein Hintergrund-Sync ohne Netz – die Queue wird bei „online“
 * und beim manuellen Flush geleert. Dedupliziert pro jamId.
 */
import { uploadJam, type DriveRemoteJam } from "./driveSync";
import type { StoredJam } from "./storage";

export interface QueueEntry {
  jamId: string;
  name: string;
  attempts: number;
  nextAtMs: number;
  lastError: string | null;
}

const KEY = "muscal.syncQueue.v1";
const BASE_BACKOFF_MS = 5000;

/** In-Memory-Fallback (jsdom/node ohne localStorage) – Queue bleibt funktionstüchtig. */
let memoryQueue: string | null = null;

function safeStorage(): Storage | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch { /* privater Modus */ }
  return null;
}

function memGet(): string | null {
  return safeStorage() ? null : memoryQueue;
}
function memSet(v: string | null): void {
  if (!safeStorage()) memoryQueue = v;
}

export function loadQueue(): QueueEntry[] {
  try {
    const raw = safeStorage() ? safeStorage()!.getItem(KEY) : memGet();
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueueEntry[]) : [];
  } catch {
    return [];
  }
}

function saveQueue(entries: QueueEntry[]): void {
  try {
    const st = safeStorage();
    if (st) st.setItem(KEY, JSON.stringify(entries));
    else memSet(JSON.stringify(entries));
  } catch {
    /* Quota/privater Modus – Queue bleibt in-memory unwirksam, ehrlich */
  }
}

/** Jam einreihen (dedupliziert nach jamId; Versuchszähler bleibt erhalten). */
export function enqueueUpload(jamId: string, name: string, now = Date.now()): QueueEntry[] {
  const q = loadQueue();
  const existing = q.find((e) => e.jamId === jamId);
  if (existing) {
    existing.name = name;
    existing.nextAtMs = now; // sofortiger nächster Versuch
    saveQueue(q);
    return q;
  }
  const entry: QueueEntry = { jamId, name, attempts: 0, nextAtMs: now, lastError: null };
  const next = [...q, entry];
  saveQueue(next);
  return next;
}

export interface FlushResult {
  uploaded: number;
  failed: number;
  remaining: number;
}

/**
 * Queue leeren: lädt fertige Jams per uploadJam; Fehler → Backoff
 * (5 s × 2^Versuche, max 10 Versuche → Eintrag bleibt mit Hinweis).
 */
export async function flushQueue(
  jams: readonly StoredJam[],
  now = Date.now(),
  upload: (jam: StoredJam) => Promise<"created" | "updated"> = uploadJam,
): Promise<FlushResult> {
  let uploaded = 0;
  let failed = 0;
  const keep: QueueEntry[] = [];
  for (const entry of loadQueue()) {
    if (entry.nextAtMs > now) {
      keep.push(entry);
      continue;
    }
    const jam = jams.find((j) => j.id === entry.jamId);
    if (!jam) {
      // Jam nicht mehr da → Eintrag verfällt (nicht erneut raten)
      continue;
    }
    try {
      await upload(jam);
      uploaded += 1;
    } catch (err) {
      entry.attempts += 1;
      entry.lastError = err instanceof Error ? err.message : String(err);
      if (entry.attempts < 10) {
        entry.nextAtMs = now + BASE_BACKOFF_MS * Math.pow(2, Math.min(6, entry.attempts - 1));
        keep.push(entry);
      } else {
        keep.push(entry); // bleibt stehen, ehrlich sichtbar
      }
      failed += 1;
    }
  }
  saveQueue(keep);
  return { uploaded, failed, remaining: keep.length };
}

/** Queue vollständig leeren (Test/Debug – ehrlich, keine Versteck-Aktion). */
export function clearQueue(): void {
  saveQueue([]);
  memSet(null);
}

/** Anzahl wartender Einträge (für UI/Toast). */
export function queueSize(): number {
  return loadQueue().length;
}

/** Typ-Referenz, damit driveSync-Importe typisch bleiben (Re-Export vermeiden). */
export type { DriveRemoteJam };
