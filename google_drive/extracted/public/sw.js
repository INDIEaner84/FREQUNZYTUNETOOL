/* Indieaner Mastering Studio – Service Worker (Offline-App-Shell).
 *
 * Strategie:
 *  - App-Shell precachen (install), Einzelausfälle blockieren die Installation nicht
 *  - Navigation: network-first mit Cache-Fallback → neue Versionen kommen an,
 *    offline startet trotzdem die zuletzt gespeicherte Shell
 *  - Übrige gleiche-Origin-GETs: stale-while-revalidate
 *  - SKIP_WAITING-Nachricht der UI aktiviert eine installierte neue Version
 *  - activate löscht alle fremden Caches (auch die alte v3) → keine veralteten Assets
 *
 * Cache-Name: v4. Beide Parallelstände hatten unabhängig auf „v3“ erhöht, aber mit
 * unterschiedlicher Shell-Liste und Strategie – gleicher Name bei anderem Inhalt
 * hätte bei Bestandsnutzern die alte Shell stehen lassen.
 *
 * Keine externen Abhängigkeiten, kein CDN, keine Telemetrie.
 */
const CACHE = "indieaner-v4";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      // Einzelausfälle dürfen die Installation nicht blockieren.
      .then((c) => Promise.all(SHELL.map((url) => c.add(url).catch(() => undefined))))
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // externe Assets nie abfangen

  // Navigation: network-first, damit Updates ankommen.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match("./index.html"))
        )
    );
    return;
  }

  // Übrige GETs: stale-while-revalidate.
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
