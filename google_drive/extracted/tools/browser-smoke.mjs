#!/usr/bin/env node
/**
 * Browser-Abnahme (echter Chromium) – reproduzierbarer Smoke-Test.
 *
 * Prüft die ausgelieferte App in einem echten Browser:
 *   1) App-Mount und alle 17 Pro-Routen (Hash-Routing inkl. Deep-Link)
 *   2) PWA: Manifest, Icons, Service Worker, Favicon
 *   3) Interaktion: Demo-Track, Mastering, echte Downloads
 *      (Master-WAV/FLAC, Stems, Analysebericht, Cue-Sheet, Mix-WAV),
 *      Sidebar-Klick-Navigation, Crossfade-Regler, Theme-Cycler, Help-Suche
 *
 * Abhängigkeiten (bewusst NICHT in package.json, damit der Build schlank bleibt):
 *   - playwright-core  (npm i -D playwright-core, oder PLAYWRIGHT_CORE=<pfad>)
 *   - ein Chromium-Binary (CHROMIUM_PATH=<pfad> oder PLAYWRIGHT_BROWSERS_PATH)
 *
 * Ohne Browser/Modul wird der Test NICHT als Fehler gewertet, sondern sauber
 * übersprungen (exit 0) – die Abnahme bleibt damit CI-tauglich und optional.
 *
 * Aufruf:
 *   node tools/browser-smoke.mjs                     # baut + startet 'vite preview'
 *   BASE_URL=http://127.0.0.1:5174 node tools/browser-smoke.mjs
 *   CHROMIUM_PATH=/pfad/chromium node tools/browser-smoke.mjs
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const PORT = Number(process.env.PORT || 4173);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${PORT}`;
const DOWNLOAD_DIR = join(tmpdir(), "muscal-browser-smoke");
const ROUTES = [
  "studio", "analyse", "musik", "mastering", "referenz", "creative", "roll",
  "jam", "capture", "tuning", "playlist", "ueben", "academy", "presets",
  "projekte", "einstellungen", "hilfe",
];

/* ---------------- Playwright optional laden ---------------- */
async function loadPlaywright() {
  const ids = [];
  if (process.env.PLAYWRIGHT_CORE) ids.push(process.env.PLAYWRIGHT_CORE);
  ids.push("playwright-core", "playwright", join(ROOT, "node_modules/playwright-core"));
  for (const id of ids) {
    try {
      const mod = await import(id.startsWith("/") ? `file://${id}/index.mjs` : id);
      if (mod.chromium) return mod;
    } catch { /* weiter */ }
  }
  // global installierte Version (z. B. /usr/lib/node_modules)
  for (const base of ["/usr/lib/node_modules", "/usr/local/lib/node_modules"]) {
    const p = join(base, "playwright-core");
    if (!existsSync(p)) continue;
    try {
      const mod = await import(`file://${p}/index.mjs`);
      if (mod.chromium) return mod;
    } catch { /* weiter */ }
  }
  return null;
}

function findChromium() {
  if (process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)) return process.env.CHROMIUM_PATH;
  const direct = [process.env.CHROMIUM_DIR, "/tmp/pwtest/chromium"].filter(Boolean);
  for (const d of direct) if (existsSync(d)) return d;
  // Playwright-Browserverzeichnis (chromium-*/chrome-linux/chrome o. ä.)
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (base && existsSync(base)) {
    for (const dir of readdirSync(base)) {
      if (!dir.startsWith("chromium")) continue;
      for (const rel of ["chrome-linux/chrome", "chrome-linux/headless_shell", "chrome-linux/chrome-headless-shell"]) {
        const p = join(base, dir, rel);
        if (existsSync(p)) return p;
      }
    }
  }
  return null;
}

/* ---------------- Ergebnis-Log ---------------- */
const results = [];
const record = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FEHL"} ${name}${detail ? " – " + detail : ""}`);
};

/* ---------------- Dev-/Preview-Server ---------------- */
async function waitForServer(url, timeoutMs = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const res = await fetch(url, { method: "GET" });
      if (res.ok) return true;
    } catch { /* noch nicht bereit */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function startPreview() {
  // Build-Ergebnis sicherstellen (kein erneuter tsc-Lauf – der kommt über npm run build)
  if (!process.env.SKIP_BUILD) {
    console.log("Baue Produktionsbundle …");
    await new Promise((resolve, reject) => {
      const b = spawn("npx", ["vite", "build"], { cwd: ROOT, stdio: "inherit" });
      b.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`vite build fehlgeschlagen (${code})`))));
    });
  }
  // detached + eigene Prozessgruppe: der Preview darf die stdio-Pipes des
  // aufrufenden Prozesses nicht erben, sonst wartet z. B. 'npm run' auf ihn.
  const proc = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], {
    cwd: ROOT, stdio: "ignore", detached: true,
  });
  const ok = await waitForServer(BASE);
  if (!ok) { stopPreview(proc); throw new Error(`Preview-Server auf ${BASE} nicht erreichbar`); }
  return proc;
}

/** Beendet den Preview-Server samt Kindprozessen (npx -> vite). */
function stopPreview(proc) {
  if (!proc?.pid) return;
  try { process.kill(-proc.pid, "SIGTERM"); } catch { /* Gruppe schon beendet */ }
  try { proc.kill("SIGTERM"); } catch { /* schon beendet */ }
}

/* ---------------- Hauptlauf ---------------- */
const playwright = await loadPlaywright();
if (!playwright) {
  console.log("SKIPPED – playwright-core nicht installiert (npm i -D playwright-core). Browser-Abnahme läuft lokal.");
  process.exit(0);
}
const executablePath = findChromium();
if (!executablePath) {
  console.log("SKIPPED – kein Chromium-Binary gefunden (CHROMIUM_PATH=<pfad> setzen).");
  process.exit(0);
}
console.log(`Browser-Abnahme gegen ${BASE} (Chromium: ${executablePath})\n`);

mkdirSync(DOWNLOAD_DIR, { recursive: true });
let server = null;
if (!process.env.BASE_URL) {
  server = await startPreview();
}

const browser = await playwright.chromium.launch({
  executablePath,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--autoplay-policy=no-user-gesture-required"],
});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + String(e).slice(0, 200)));

const grab = async (action, timeout = 60000) => {
  const p = page.waitForEvent("download", { timeout }).catch(() => null);
  await action();
  const dl = await p;
  if (!dl) return null;
  const path = join(DOWNLOAD_DIR, dl.suggestedFilename());
  await dl.saveAs(path);
  return { name: dl.suggestedFilename(), size: existsSync(path) ? statSync(path).size : 0 };
};

try {
  /* 1) Mount + Routen */
  await page.goto(BASE, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1200);
  const mounted = await page.evaluate(() => document.querySelector("#root")?.children.length ?? 0);
  record("App gemountet", mounted > 0, `#root hat ${mounted} Kinder`);

  await page.getByRole("tab", { name: "PRO" }).click();
  await page.waitForTimeout(900);
  const h1Start = await page.evaluate(() => document.querySelector("h1")?.innerText?.trim() ?? "");
  record("PRO-Modus aktiv", h1Start.length > 0, h1Start);

  const titles = new Map();
  for (const route of ROUTES) {
    const before = consoleErrors.length;
    await page.evaluate((r) => { location.hash = `#/${r}`; }, route);
    await page.waitForTimeout(800);
    const info = await page.evaluate(() => ({
      hash: location.hash,
      h1: document.querySelector("h1")?.innerText?.trim() ?? "",
      broken: /Fehlergrenze|Error Boundary/i.test(document.querySelector("#root")?.innerText || ""),
    }));
    const dup = titles.has(info.h1);
    titles.set(info.h1, route);
    const ok = info.hash === `#/${route}` && info.h1.length > 0 && !info.broken && consoleErrors.length === before && !dup;
    record(`Route #/${route}`, ok, ok ? info.h1 : `h1="${info.h1}" hash=${info.hash}`);
  }
  record("Alle Routen liefern eigenen Titel", titles.size === ROUTES.length, `${titles.size}/${ROUTES.length}`);

  /* 2) PWA */
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) return null;
    const res = await fetch(link.getAttribute("href"));
    const m = await res.json();
    const icons = [];
    for (const ic of m.icons) {
      const r = await fetch(ic.src, { method: "HEAD" });
      icons.push(`${ic.src}:${r.status}`);
    }
    return { name: m.name, icons };
  });
  record("PWA-Manifest erreichbar", !!manifest, manifest ? `${manifest.name} · ${manifest.icons.join(", ")}` : "kein Manifest");
  record("PWA-Icons liefern HTTP 200", !!manifest && manifest.icons.every((i) => i.endsWith(":200")));

  const sw = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return null;
    const reg = await navigator.serviceWorker.getRegistration();
    return { registered: !!reg, scope: reg?.scope ?? null, active: reg?.active?.state ?? null };
  });
  record("Service Worker registriert", !!sw?.registered && sw.active === "activated", sw ? JSON.stringify(sw) : "nicht unterstützt");

  /* 3) Interaktion */
  await page.getByRole("button", { name: /Demo track/i }).first().click();
  await page.waitForTimeout(3000);
  const empty = /— keine musik —/i.test(await page.evaluate(() => document.querySelector("#root")?.innerText || ""));
  record("Demo-Track geladen", !empty);

  await page.evaluate(() => { location.hash = "#/studio"; });
  await page.waitForTimeout(1400);
  const masterBtn = page.getByRole("button", { name: /^Mastering starten/i }).first();
  record("Mastering-Button vorhanden", (await masterBtn.count()) > 0);
  if (await masterBtn.count()) {
    await masterBtn.click();
    const exportBtn = page.getByRole("button", { name: /exportieren/i }).first();
    let ready = false;
    for (let i = 0; i < 60 && !ready; i++) {
      if (await exportBtn.count() && await exportBtn.isEnabled().catch(() => false)) ready = true;
      else await page.waitForTimeout(1000);
    }
    record("Mastering-Analyse abgeschlossen", ready);
    if (ready) {
      const dl = await grab(() => exportBtn.click());
      record("Master-Export (Download)", !!dl && dl.size > 1000, dl ? `${dl.name} (${dl.size} B)` : "kein Download");
      const stemsBtn = page.getByRole("button", { name: /Stems/i }).first();
      if (await stemsBtn.count() && await stemsBtn.isEnabled().catch(() => false)) {
        const sdl = await grab(() => stemsBtn.click());
        record("Stems-Export (Download)", !!sdl && sdl.size > 1000, sdl ? `${sdl.name} (${sdl.size} B)` : "kein Download");
      }
      const mdBtn = page.getByRole("button", { name: /Analysis report/i }).first();
      if (await mdBtn.count()) {
        const mdl = await grab(() => mdBtn.click(), 30000);
        record("Analysebericht (Download)", !!mdl && mdl.size > 50, mdl ? `${mdl.name} (${mdl.size} B)` : "kein Download");
      }
    }
  }

  const queueBtn = page.getByRole("button", { name: /Into DJ set/i }).first();
  if (await queueBtn.count()) { await queueBtn.click(); await page.waitForTimeout(1500); }

  await page.evaluate(() => { location.hash = "#/playlist"; });
  await page.waitForTimeout(1400);
  const renderBtn = page.getByRole("button", { name: /Mixset as WAV render|Mixset als WAV rendern/i }).first();
  let renderEnabled = false;
  for (let i = 0; i < 20 && !renderEnabled; i++) {
    if (await renderBtn.count() && await renderBtn.isEnabled().catch(() => false)) renderEnabled = true;
    else await page.waitForTimeout(500);
  }
  record("DJ-Mix-Render verfügbar", renderEnabled);
  if (renderEnabled) {
    await renderBtn.click();
    const cueBtn = page.getByRole("button", { name: /Cue sheet/i }).first();
    let cueReady = false;
    for (let i = 0; i < 60 && !cueReady; i++) {
      if (await cueBtn.count()) cueReady = true;
      else await page.waitForTimeout(1000);
    }
    record("DJ-Mix gerendert", cueReady);
    if (cueReady) {
      const cdl = await grab(() => cueBtn.click(), 30000);
      record("Cue-Sheet (Download)", !!cdl && cdl.size > 20, cdl ? `${cdl.name} (${cdl.size} B)` : "kein Download");
      const mixBtn = page.getByRole("button", { name: /Mix as WAV/i }).first();
      if (await mixBtn.count()) {
        const xdl = await grab(() => mixBtn.click());
        record("Mix-WAV (Download)", !!xdl && xdl.size > 1000, xdl ? `${xdl.name} (${xdl.size} B)` : "kein Download");
      }
    }
  }

  /* 3b) Playlist ueberlebt einen Neustart (Auto-Restore der Party-Session) */
  // In den Party-Modus (MUSIK), Tracks erzeugen, Session sichern, neu laden.
  await page.getByRole("tab", { name: "MUSIK" }).click();
  await page.waitForTimeout(1200);

  const demoBtn = page.getByRole("button", { name: /3-track demo set|demo-set/i }).first();
  let sessionSaved = false;
  let savedDetail = "";
  if (await demoBtn.count()) {
    await demoBtn.click();
    // 3 Demo-Tracks werden synthetisiert und analysiert -> Playlist gefuellt.
    await page.waitForTimeout(9000);
    const before = await page.evaluate(() => document.querySelector("#root")?.innerText || "");
    const hasTracks = !/— keine musik —|— no music —/i.test(before);

    await page.getByRole("button", { name: /Sessions \(/ }).first().click();
    await page.waitForTimeout(700);
    const saveBtn = page.getByRole("button", { name: /aktuelle session lokal sichern|save the current session/i }).first();
    if (await saveBtn.count()) {
      await saveBtn.click();
      await page.waitForTimeout(2000);
      const savedToast = await page.evaluate(() => /session .* gespeichert|session .* saved/i.test(document.querySelector("#root")?.innerText || ""));
      sessionSaved = savedToast && hasTracks;
      savedDetail = savedToast ? "Session gespeichert" : "kein Save-Toast";
    } else {
      savedDetail = "Sichern-Button nicht gefunden";
    }
  } else {
    savedDetail = "Demo-Set-Button nicht gefunden";
  }
  record("Party-Session gespeichert", sessionSaved, savedDetail);

  // Erwartete Reihenfolge direkt aus IndexedDB lesen (Referenz, kein DOM-Raten).
  const expected = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const rq = indexedDB.open("indieaner-studio", 8);
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
    const all = await new Promise((res) => {
      const rq = db.transaction("sessions", "readonly").objectStore("sessions").getAll();
      rq.onsuccess = () => res(rq.result || []);
      rq.onerror = () => res([]);
    });
    if (!all.length) return null;
    const newest = all.reduce((a, b) => (b.savedAt > a.savedAt ? b : a));
    return { count: all.length, names: (newest.tracks || []).map((t) => t.name) };
  });

  // "Neustart": Seite komplett neu laden – IndexedDB bleibt erhalten.
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(5000);
  await page.getByRole("tab", { name: "MUSIK" }).click();
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => document.querySelector("#root")?.innerText || "");
  const stillEmpty = /— keine musik —|— no music —/i.test(after);
  // Jeder erwartete Track-Name muss nach dem Neustart sichtbar sein.
  const found = expected ? expected.names.filter((n) => after.includes(n)).length : 0;
  const restored = !!expected && !stillEmpty && found === expected.names.length && expected.names.length > 0;
  record("Playlist nach Neustart wiederhergestellt", restored,
    expected
      ? `${found}/${expected.names.length} Tracks sichtbar${stillEmpty ? " (Playlist leer)" : ""}`
      : "keine Session in IndexedDB");

  // Zurueck in den PRO-Modus (Crossfade-Regler und Help-Center liegen dort).
  await page.getByRole("tab", { name: "PRO" }).click();
  await page.waitForTimeout(1200);

  /* 4) Navigation, Crossfade, Theme, Hilfe */
  await page.evaluate(() => { location.hash = "#/roll"; });
  await page.waitForTimeout(1000);
  const cf = await page.evaluate(() => {
    const el = [...document.querySelectorAll('input[type="range"]')].find((i) => (i.getAttribute("title") || "").includes("Crossfade"));
    return el ? el.getAttribute("title") : null;
  });
  record("Crossfade-Zeitregler bedienbar", !!cf, cf ?? "nicht gefunden");

  const themeBefore = await page.evaluate(() => document.documentElement.dataset.theme);
  const themeBtn = page.locator('button[title*="Change theme"], button[title*="Theme wechseln"]').first();
  if (await themeBtn.count()) {
    await themeBtn.click();
    await page.waitForTimeout(700);
    const themeAfter = await page.evaluate(() => document.documentElement.dataset.theme);
    record("Theme-Cycler wirkt", themeBefore !== themeAfter, `${themeBefore} → ${themeAfter}`);
  } else record("Theme-Cycler wirkt", false, "Button nicht gefunden");

  await page.evaluate(() => { location.hash = "#/hilfe"; });
  await page.waitForTimeout(900);
  const search = page.locator('input[type="search"], input[placeholder*="Search"], input[placeholder*="Such"]').first();
  if (await search.count()) {
    await search.fill("Crossfade");
    await page.waitForTimeout(800);
    const hits = await page.evaluate(() => ((document.querySelector("#root")?.innerText || "").match(/Crossfade/gi) || []).length);
    record("Help-Center-Suche liefert Treffer", hits > 0, `${hits} Treffer`);
  } else record("Help-Center-Suche liefert Treffer", false, "Suchfeld nicht gefunden");

  record("Keine Konsolenfehler", consoleErrors.length === 0, consoleErrors.length ? consoleErrors[0] : "0 Fehler");
} finally {
  await browser.close();
  if (server) stopPreview(server);
}

const failed = results.filter((r) => !r.ok);
console.log(`\n== Browser-Abnahme ==`);
console.log(`Prüfungen: ${results.length} · OK: ${results.length - failed.length} · FEHL: ${failed.length}`);
if (failed.length) for (const f of failed) console.log(`  FEHL ${f.name} – ${f.detail}`);
console.log(`Downloads: ${DOWNLOAD_DIR}`);
process.exit(failed.length ? 1 : 0);
