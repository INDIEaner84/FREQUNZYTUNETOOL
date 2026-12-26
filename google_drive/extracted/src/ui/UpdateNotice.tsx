/**
 * Hinweis auf eine bereitstehende neue App-Version.
 *
 * Der Service Worker meldet per `muscal:update-ready`, dass eine neue
 * App-Shell installiert ist. Ohne diesen Hinweis würden Nutzer im alten
 * Cache festhängen (Cache-First-Strategie). Der Klick aktiviert die neue
 * Version und lädt die Seite genau einmal neu.
 */
import { useEffect, useState } from "react";
import { tr } from "@/i18n";

const UPDATE_EVENT = "muscal:update-ready";

export function UpdateNotice() {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onReady = () => setReady(true);
    window.addEventListener(UPDATE_EVENT, onReady);
    return () => window.removeEventListener(UPDATE_EVENT, onReady);
  }, []);

  if (!ready) return null;

  const apply = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const waiting = reg?.waiting;
      if (waiting) {
        const once = () => window.location.reload();
        navigator.serviceWorker.addEventListener("controllerchange", once, { once: true });
        waiting.postMessage({ type: "SKIP_WAITING" });
        // Fallback, falls kein controllerchange kommt.
        window.setTimeout(once, 2500);
      } else {
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 bottom-[74px] z-[70] flex items-center gap-3 rounded-lg border border-teal/55 bg-panel/96 px-3.5 py-2 text-[11.5px] text-ink shadow-[0_10px_30px_-12px_rgba(0,0,0,0.8)] backdrop-blur"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-teal animate-pulse" aria-hidden="true" />
      <span>{tr("Neue Version verfügbar.")}</span>
      <button
        type="button"
        onClick={() => void apply()}
        disabled={busy}
        className="rounded border border-teal/60 bg-teal/12 px-2 py-0.5 font-semibold text-teal hover:bg-teal/20 disabled:opacity-60"
      >
        {busy ? "Aktualisiere …" : "Neu laden"}
      </button>
      <button
        type="button"
        onClick={() => setReady(false)}
        aria-label={tr("Hinweis schließen")}
        className="text-dim hover:text-ink"
      >
        ✕
      </button>
    </div>
  );
}
