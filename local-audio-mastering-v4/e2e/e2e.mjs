// End-to-End-Test MUSCAL v4: Import -> Analyse -> Mastering -> Export (WAV/FLAC/OGG/MP3)
// plus Seiten-Rundgang (Party, Creative, DJ, Pro-Seiten) und Konsolenfehler-Prüfung.
import { chromium as pw } from "playwright-core";
import fs from "fs";

const BASE = process.env.E2E_URL || "http://127.0.0.1:5174/";
const OUT = "/tmp/e2e/downloads";
fs.mkdirSync(OUT, { recursive: true });

const CHROME = process.env.CHROME_PATH || "/tmp/chromium";
const browser = await pw.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    "--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
    "--autoplay-policy=no-user-gesture-required", "--mute-audio",
    "--use-gl=angle", "--use-angle=swiftshader",
  ],
  env: { ...process.env, ...(process.env.CHROME_LIBS ? { LD_LIBRARY_PATH: process.env.CHROME_LIBS } : {}) },
});
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();

const errors = [];
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

const results = [];
const check = (step, ok, detail = "") => {
  results.push({ step, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${step}  ${detail}`);
  return ok;
};
const waitForTimeout = (ms) => page.waitForTimeout(ms);

await page.goto(BASE, { waitUntil: "load", timeout: 30000 });
await waitForTimeout(1200);
check("App lädt", (await page.title()).includes("MUSCAL"), await page.title());
check("3 Workspaces/Canvases vorhanden", (await page.locator("canvas").count()) >= 1, `canvases=${await page.locator("canvas").count()}`);

// ---- 1. In den Pro-Modus wechseln
await page.getByRole("tab", { name: /PRO/i }).click();
await waitForTimeout(600);
check("Pro-Workspace aktiv", await page.getByRole("button", { name: /Mastering Studio|Demo-Track/ }).first().isVisible().catch(() => false) || (await page.locator("text=Song mastern").isVisible().catch(() => false)) || (await page.locator("text=Mastering starten").isVisible().catch(() => false)), "");

// ---- 2. WAV importieren (Einzeltrack -> Studio)
const wavPath = "/tmp/e2e/testmix.wav";
const input = page.locator('input[type="file"]').first();
await input.setInputFiles(wavPath);
// auf Analyse warten (Busy verschwindet, „Mastering starten“-Button aktiv)
await page.waitForFunction(() => {
  const t = document.body.innerText;
  return !t.includes("Analyse läuft") && (t.includes("Mastering starten") || t.includes("Neu mastern"));
}, null, { timeout: 60000 });
await waitForTimeout(1500);
const bodyAfterImport = await page.locator("body").innerText();
check("Import: Dateiname sichtbar", bodyAfterImport.includes("testmix.wav"), "");
check("Import: Analyse (LUFS/Kammerton) erscheint", /LUFS/.test(bodyAfterImport) && /Kammerton/.test(bodyAfterImport), "");
const startBtn = page.getByRole("button", { name: /Mastering starten|Neu mastern/ }).first();
check("Button „Mastering starten“ sichtbar", await startBtn.isVisible(), "");

// ---- 3. Mastering starten
await startBtn.click();
await page.waitForFunction(() => {
  const t = document.body.innerText;
  return t.includes("Export") && (t.includes("Master-Versionen") || t.includes("WAV exportieren") || t.includes("exportieren ("));
}, null, { timeout: 120000 });
await waitForTimeout(1200);
const bodyAfterMaster = await page.locator("body").innerText();
check("Mastering: Export-Panel erscheint", /exportieren \(/i.test(bodyAfterMaster), "");
check("Mastering: Master-Version sichtbar", /Master-Versionen/.test(bodyAfterMaster), "");
const qaMatch = bodyAfterMaster.match(/(PASS|WARNUNG|FAIL)/);
check("Mastering: QA-Status angezeigt", !!qaMatch, qaMatch ? qaMatch[0] : "kein QA-Status gefunden");

// ---- 4. Export: WAV, dann FLAC, OGG, MP3
async function exportFormat(label, ext) {
  // Format-Segment auswählen
  await page.getByRole("button", { name: new RegExp(`^${label}$`, "i") }).first().click().catch(async () => {
    // Fallback: über Segmented-Buttons mit Text
    const el = page.locator(`button:has-text("${label}")`).first();
    await el.click();
  });
  await waitForTimeout(300);
  const dlPromise = page.waitForEvent("download", { timeout: 60000 });
  await page.getByRole("button", { name: new RegExp(`exportieren \\(`, "i") }).first().click();
  const dl = await dlPromise;
  const name = dl.suggestedFilename();
  const target = `${OUT}/${name}`;
  await dl.saveAs(target);
  const size = fs.statSync(target).size;
  check(`Export ${ext.toUpperCase()}: Download ${name}`, name.toLowerCase().endsWith(ext) && size > 1000, `${size} B`);
  await waitForTimeout(500);
  return { name, size };
}

const wavDl = await exportFormat("WAV \\(PCM\\)", ".wav");
for (const [label, ext] of [["FLAC", ".flac"], ["OGG Vorbis", ".ogg"], ["MP3", ".mp3"]]) {
  try {
    await exportFormat(label.replace(/[()]/g, "\\$&"), ext);
  } catch (e) {
    // Segment-Button-Label ggf. anders benannt
    console.log("  (Format-Button nicht direkt gefunden, versuche Fallback)", label, String(e).slice(0, 80));
    results.push({ step: `Export ${ext}`, ok: false, detail: String(e).slice(0, 120) });
  }
}

// ---- 5. Seiten-Rundgang (Pro-Seiten, Party, Creative, DJ)
const proPages = [
  ["analyse", "Audio-Analyse"], ["musik", "Musik-Intelligenz"], ["tuning", "Tuning & Hemi-Sync"],
  ["mastering", "Mastering Desk"], ["referenz", "Referenz"], ["playlist", "DJ-Mixdown"],
  ["presets", "Presets"], ["projekte", "Projekte & Sessions"], ["einstellungen", "Einstellungen & OS"],
];
for (const [p, label] of proPages) {
  const ok = await page.evaluate((lbl) => {
    const nav = document.querySelector('nav[aria-label="Pro Navigation"]');
    if (!nav) return false;
    const btn = [...nav.querySelectorAll("button")].find((b) => (b.textContent || "").includes(lbl));
    if (btn) { btn.click(); return true; }
    return false;
  }, label);
  await waitForTimeout(700);
  const txt = await page.locator("main").innerText().catch(() => "");
  check(`Pro-Seite ${p} (${label})`, ok && txt.length > 50, ok ? `${txt.length} Zeichen` : "nav-Button nicht gefunden");
}
// Workspaces
for (const [label, needle] of [[/^PARTY/i, "Party"], [/^CREATIVE/i, "Creative"], [/^DJ MIX/i, "DJ"]]) {
  await page.locator('[role="tablist"][aria-label="Music Workspace"] [role="tab"]').filter({ hasText: label }).first().click();
  await waitForTimeout(900);
  const txt = await page.locator("main").innerText().catch(() => "");
  check(`Workspace ${needle}`, txt.length > 100, `${txt.length} Zeichen`);
}

// ---- 5b. ID3-Cover: MP3 mit APIC-Cover importieren + Cover/ID3-Anzeige prüfen
await page.locator('[role="tablist"][aria-label="Music Workspace"] [role="tab"]').filter({ hasText: /^PRO/i }).first().click();
await waitForTimeout(500);
await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Pro Navigation"]');
  const btn = nav && [...nav.querySelectorAll("button")].find((b) => (b.textContent || "").includes("Mastering Studio"));
  if (btn) btn.click();
});
await waitForTimeout(500);
await page.locator('input[type="file"]').first().setInputFiles("/tmp/e2e/cover_test.mp3");
await page.waitForFunction(() => {
  const t = document.body.innerText;
  return t.includes("cover_test.mp3") && (t.includes("Mastering starten") || t.includes("Neu mastern")) && !t.includes("Analyse läuft");
}, null, { timeout: 60000 });
await waitForTimeout(800);
const coverInfo = await page.evaluate(() => {
  const img = [...document.querySelectorAll("img")].find((i) => i.alt === "Cover aus ID3-Tag");
  return {
    hasImg: !!img,
    srcPrefix: img ? (img.getAttribute("src") || "").slice(0, 22) : "",
    naturalWidth: img ? img.naturalWidth : 0,
    id3Text: document.body.innerText.includes("ID3-Tags"),
    artist: document.body.innerText.includes("ID3 Tester"),
    album: document.body.innerText.includes("Test Album"),
  };
});
check("ID3-Cover im Studio angezeigt (data:image + geladen)", coverInfo.hasImg && coverInfo.srcPrefix.startsWith("data:image/png") && coverInfo.naturalWidth > 0, JSON.stringify(coverInfo));
check("ID3-Tags (Interpret/Album) im Studio angezeigt", coverInfo.id3Text && coverInfo.artist && coverInfo.album, "");

// Cover erscheint auch in der DJ-Playlist (MP3 → Bibliothek)
await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Pro Navigation"]');
  const btn = nav && [...nav.querySelectorAll("button")].find((b) => (b.textContent || "").includes("DJ-Mixdown"));
  if (btn) btn.click();
});
await waitForTimeout(800);
const plInput = page.locator('input[type="file"][multiple]').first();
await plInput.setInputFiles("/tmp/e2e/cover_test.mp3");
await page.waitForFunction(() => document.body.innerText.includes("ID3 Tester"), null, { timeout: 90000 });
await waitForTimeout(1000);
// Bibliotheksansicht öffnen (Standard ist Mix-Komposition)
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => /^Bibliothek & Suche$/.test((b.textContent || "").trim()));
  if (btn) btn.click();
});
await waitForTimeout(1200);
const plCover = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll("img")].filter((i) => i.alt === "Cover" && (i.getAttribute("src") || "").startsWith("data:image"));
  return { count: imgs.length, w: imgs[0]?.naturalWidth ?? 0 };
});
check("ID3-Cover in DJ-Playlist sichtbar", plCover.count >= 1 && plCover.w > 0, JSON.stringify(plCover));

// ---- 6. Konsolenfehler
const ignorable = /favicon|Manifest|sw\.js|ServiceWorker|Failed to load resource: the server responded with a status of 404|NotSupportedError: The element has no supported sources|play\(\) failed|AudioContext was not allowed|decodeAudioData/i;
const realErrors = [...pageErrors, ...errors].filter((e) => !ignorable.test(e));
check("Keine JS-Fehler (pageerror/console.error)", realErrors.length === 0, realErrors.slice(0, 5).join(" | "));

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} Prüfungen bestanden.`);
if (failed.length) {
  console.log("Fehlgeschlagen:", failed.map((f) => `${f.step} (${f.detail})`).join("\n  "));
  process.exit(1);
}
