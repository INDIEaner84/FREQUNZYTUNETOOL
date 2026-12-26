/**
 * P2.6-Ergänzung: WakeLock-Haltung während aktiver Wiedergabe
 * (Screen bleibt an – Gate über navigator.wakeLock, ehrlich ohne Schein-Erfolg).
 */
let sentinel: { release: () => Promise<void> } | null = null;
let wanted = false;

export function wakeLockSupported(): boolean {
  return typeof navigator !== "undefined" && "wakeLock" in navigator;
}

/** Haltung anfragen (nur bei Nutzer-/Play-Aktionen aufgerufen). Idempotent. */
export async function acquireWakeLock(): Promise<boolean> {
  wanted = true;
  if (sentinel) return true;
  if (!wakeLockSupported()) return false;
  try {
    const nav = navigator as Navigator & {
      wakeLock: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    sentinel = await nav.wakeLock.request("screen");
    return true;
  } catch {
    sentinel = null;
    return false; // verweigert/unsupported – ehrlich false
  }
}

/** Haltung freigeben (Pause/Stop/Tab-Wechsel). Idempotent. */
export function releaseWakeLock(): void {
  wanted = false;
  const s = sentinel;
  sentinel = null;
  if (s) void s.release().catch(() => undefined);
}

/** Intern: nach visibilitychange erneut anfragen, solange wanted (Browser-API-Muster). */
export async function reacquireIfWanted(): Promise<void> {
  if (wanted && !sentinel) await acquireWakeLock();
}
