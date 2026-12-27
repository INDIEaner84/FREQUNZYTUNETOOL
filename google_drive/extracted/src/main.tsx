/**
 * App-Einstieg.
 *
 * - ErrorBoundary umschließt die App: ein Renderfehler zeigt eine lesbare
 *   Meldung statt einer weißen Seite.
 * - Service Worker: Offline-App-Shell inkl. Update-Meldung. Neue Versionen
 *   werden erkannt und dem Nutzer aktiv angeboten (kein Festhängen im alten
 *   Cache). Registrierung schlägt still fehl – die App bleibt nutzbar.
 * - Hash-Routing: Back/Forward/Refresh behalten die Seite.
 * - Online/Offline: sichtbarer Zustand, wartende Sync-Queue wird bei Rückkehr
 *   der Verbindung geleert (best effort, kein Hintergrundzwang).
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { pageFromHash, restoreLastPartySession, setPage as setPageId, toast as appToast } from "@/lib/store";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

const UPDATE_EVENT = "muscal:update-ready";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .then((reg) => {
        // Bereits wartende Version (z. B. zweiter Tab) sofort anbieten.
        if (reg.waiting && navigator.serviceWorker.controller) announceUpdate();
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) announceUpdate();
          });
        });
      })
      .catch(() => {
        /* Offline-Shell optional – App bleibt voll nutzbar */
      });
  });
}

/** Meldet eine bereitstehende neue App-Version als DOM-Event (die UI zeigt daraus einen Toast). */
function announceUpdate(): void {
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
}

export { UPDATE_EVENT };

/* Auto-Restore: die zuletzt gespeicherte Party-Session wiederherstellen, damit
 * Playlist-Reihenfolge und Position einen Neustart überleben. Ohne gespeicherte
 * Session passiert nichts; Fehler bleiben still – die App startet normal. */
void restoreLastPartySession().catch(() => { /* IndexedDB optional – still */ });

/* URL-Router: Hash-Routing – Back/Forward/Refresh behalten die Seite. */
const applyHashRoute = (): void => {
  const p = pageFromHash();
  if (p) setPageId(p);
};
window.addEventListener("hashchange", applyHashRoute);
applyHashRoute();

/* Online/Offline-Transparenz: der Nutzer sieht den Verbindungszustand. */
window.addEventListener("online", () => {
  appToast("Verbindung wiederhergestellt.");
  void (async () => {
    try {
      const { flushQueue, queueSize } = await import("@/lib/syncQueue");
      const { idb } = await import("@/lib/storage");
      if (queueSize() > 0) {
        const r = await flushQueue(await idb.listJams());
        if (r.uploaded > 0) appToast(`Sync-Queue: ${r.uploaded} Jam(s) hochgeladen.`);
      }
    } catch { /* still – Queue bleibt für den nächsten Versuch */ }
  })();
});
window.addEventListener("offline", () => appToast("Offline – lokale Daten bleiben nutzbar."));
