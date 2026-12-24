import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Fonts lokal (P0.2): kein Dritt-Request, offline ehrlich
import "@fontsource/unbounded/latin-500.css";
import "@fontsource/unbounded/latin-700.css";
import "@fontsource/instrument-sans/latin-400.css";
import "@fontsource/instrument-sans/latin-600.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "./index.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// PWA: Service Worker mit TRANSPARENTER Update-Strategie (V-9/K-1):
// Kein stilles Upgrade – der Nutzer entscheidet, ob jetzt aktualisiert wird.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) {
            showUpdateDialog(sw);
          }
        });
      });
    }).catch(() => {
      /* Offline-Shell optional – App bleibt voll nutzbar */
    });
  });
}

function showUpdateDialog(sw: ServiceWorker): void {
  if (document.getElementById("muscal-update-dialog")) return;
  const bar = document.createElement("div");
  bar.id = "muscal-update-dialog";
  bar.setAttribute("role", "alert");
  bar.style.cssText =
    "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;" +
    "display:flex;gap:8px;align-items:center;background:#12161d;border:1px solid #d4a534;" +
    "color:#e8e6e1;padding:10px 14px;border-radius:8px;font-size:12.5px;max-width:92vw;" +
    "box-shadow:0 6px 24px rgba(0,0,0,.45)";
  const label = document.createElement("span");
  label.textContent = "Update verfügbar. Lokale Daten bleiben erhalten – jetzt aktualisieren?";
  const apply = document.createElement("button");
  apply.textContent = "Aktualisieren";
  apply.style.cssText =
    "background:#d4a534;color:#12161d;border:0;border-radius:5px;padding:5px 10px;font-weight:600;cursor:pointer";
  apply.addEventListener("click", () => {
    sw.postMessage({ type: "SKIP_WAITING" });
    bar.remove();
  });
  const later = document.createElement("button");
  later.textContent = "Später";
  later.style.cssText =
    "background:transparent;color:#8b93a1;border:1px solid #2a3140;border-radius:5px;padding:5px 10px;cursor:pointer";
  later.addEventListener("click", () => bar.remove());
  bar.append(label, apply, later);
  document.body.appendChild(bar);
}

// URL-Router (P2.3): Hash-Routing – Back/Forward/Refresh behalten die Seite.
import { pageFromHash, setPage as setPageId } from "@/lib/store";
const applyHashRoute = (): void => {
  const p = pageFromHash();
  if (p) setPageId(p);
};
window.addEventListener("hashchange", applyHashRoute);
applyHashRoute();

// P7.1: Online/Offline-Transparenz – der Nutzer sieht den Verbindungszustand.
import { toast as appToast } from "@/lib/store";
window.addEventListener("online", () => {
  appToast("Verbindung wiederhergestellt.");
  // P7.1: wartende Sync-Warteschlange leeren (best effort, kein Hintergrundzwang)
  void (async () => {
    try {
      const { flushQueue, queueSize } = await import("@/lib/syncQueue");
      const { idb } = await import("@/lib/storage");
      if (queueSize() > 0) {
        const r = await flushQueue(await idb.listJams());
        if (r.uploaded > 0) appToast(`Sync-Queue: ${r.uploaded} Jam(s) hochgeladen.`);
      }
    } catch { /* still – Queue bleibt für nächsten Versuch */ }
  })();
});
window.addEventListener("offline", () => appToast("Offline – lokale Daten bleiben nutzbar."));
