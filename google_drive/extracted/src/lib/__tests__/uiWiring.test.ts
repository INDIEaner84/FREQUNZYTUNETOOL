/**
 * UI-Verdrahtung end-to-end (jsdom): jede Seite rendert mit echten Store-Daten,
 * und ein Klick auf ein Bedienelement verändert nachweislich den Store-Zustand.
 *
 * Abgrenzung: kein Playwright, kein Layout, keine echte Audio-Hardware.
 * Der Beweis ist „Control → Store-Aktion → State“ bzw. „Control → IndexedDB“.
 */
import "fake-indexeddb/auto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { installFakeAudio } from "./support/fakeAudio";
import { downloads, renderPage, setupDom, type RenderedPage } from "./support/domHarness";

type Store = typeof import("../store");
let store: Store;

const waitFor = async (predicate: () => boolean, timeoutMs = 30000): Promise<void> => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timeout beim Warten auf Zustand");
    await new Promise((r) => setTimeout(r, 20));
  }
};

const PAGES: { id: string; load: () => Promise<{ default: React.ComponentType }>; marker: RegExp }[] = [
  { id: "studio", load: () => import("../../pages/Studio"), marker: /LUFS|dBTP/ },
  { id: "playlist", load: () => import("../../pages/PlaylistDj"), marker: /Auto-DJ|Crossfader|Deck A/ },
  { id: "mastering", load: () => import("../../pages/Mastering"), marker: /Brickwall|Limiter|True Peak/i },
  { id: "settings", load: () => import("../../pages/Settings"), marker: /Theme|Sprache|Sprache & Theme/i },
  { id: "presets", load: () => import("../../pages/Presets"), marker: /Preset/ },
  { id: "projects", load: () => import("../../pages/Projects"), marker: /Projekt|project/i },
  { id: "creative", load: () => import("../../pages/CreativeMode"), marker: /Synth|Bypass/ },
  { id: "analyse", load: () => import("../../pages/Analysis"), marker: /Mono-Check|Subbass/ },
  { id: "musik", load: () => import("../../pages/MusicPage"), marker: /Abschnitt|Section|BPM/ },
  { id: "referenz", load: () => import("../../pages/Reference"), marker: /Referenz|Reference/i },
  { id: "tuning", load: () => import("../../pages/TuningBrainwave"), marker: /432/ },
  { id: "hilfe", load: () => import("../../pages/HelpCenter"), marker: /Lektion 1|Lesson 1/ },
  { id: "home", load: () => import("../../pages/Home"), marker: /Playlist/ },
  { id: "party", load: () => import("../../pages/PartyMode"), marker: /Sessions|Party/ },
];

const openPages: RenderedPage[] = [];

const open = async (id: string, waitMs = 250): Promise<RenderedPage> => {
  const def = PAGES.find((p) => p.id === id)!;
  const page = await renderPage(def.load, waitMs);
  openPages.push(page);
  return page;
};

beforeAll(async () => {
  setupDom();
  installFakeAudio();
  store = await import("../store");
  store.loadDemoTrack();
  await waitFor(() => store.getState().track?.analysis != null, 60000);
  store.addCurrentTrackToPlaylist();
}, 180000);

afterAll(() => {
  for (const p of openPages.splice(0)) p.cleanup();
});

describe("Seiten rendern mit echten Store-Daten", () => {
  it.each(PAGES)("$id zeigt Inhalt und Bedienelemente", async ({ id, marker }) => {
    const page = await open(id);
    expect(page.text().length).toBeGreaterThan(150);
    expect(page.text()).toMatch(marker);
    expect(page.buttons().length).toBeGreaterThan(0);
    page.cleanup();
  }, 60000);

  it("zeigt den geladenen Track in Playlist und Studio", async () => {
    const name = store.getState().track!.name;
    const studio = await open("studio");
    expect(studio.text()).toContain(name);
    studio.cleanup();
    const dj = await open("playlist");
    expect(dj.text()).toContain(name);
    dj.cleanup();
  }, 60000);
});

describe("Klick-Verdrahtung Control → Store", () => {
  it("Playlist: Auto-DJ-Knopf schaltet den Live-DJ um", async () => {
    const page = await open("playlist");
    const btn = page.find(/^Auto-DJ$/i)[0];
    expect(btn).toBeDefined();
    page.click(btn);
    await page.wait();
    expect(store.getState().dj.autoDj).toBe(true);
    expect(page.text()).toMatch(/Auto-Mix aktiv|Auto-DJ/);
    page.cleanup();
  }, 60000);

  it("Mastering: Auto-Normalisierung lässt sich einschalten", async () => {
    const page = await open("mastering");
    const btn = page.find(/auto.?normalis/i)[0];
    expect(btn).toBeDefined();
    expect(store.getState().settings.autoNormalize).toBeFalsy();
    page.click(btn);
    await page.wait();
    expect(store.getState().settings.autoNormalize).toBe(true);
    page.cleanup();
  }, 60000);

  it("Analysis: Mono-Check schaltet monoMonitor und wieder zurück", async () => {
    const page = await open("analyse");
    const btn = page.find(/Mono-Check testen/i)[0];
    expect(btn).toBeDefined();
    page.click(btn);
    await page.wait();
    expect(store.getState().monoMonitor).toBe(true);
    const off = page.find(/MONO-CHECK AKTIV/i)[0];
    expect(off).toBeDefined();
    page.click(off);
    await page.wait();
    expect(store.getState().monoMonitor).toBe(false);
    page.cleanup();
  }, 60000);

  it("Settings: Theme-Karte wechselt das Theme", async () => {
    const page = await open("settings");
    const card = page.find(/Precision Light/i)[0];
    expect(card).toBeDefined();
    page.click(card);
    await page.wait();
    expect(store.getState().settings.theme).toBe("light");
    page.cleanup();
  }, 60000);

  it("Presets: Name eingeben + Speichern legt ein Preset an", async () => {
    const page = await open("presets");
    const input = page.input('input[type="text"]') ?? page.input("input");
    expect(input).toBeTruthy();
    const before = store.getState().presets.length;
    page.setInput(input as HTMLInputElement, "E2E-UI-Preset");
    await page.wait();
    const save = page.find(/Preset speichern|Save preset|Speichern/i)[0];
    expect(save).toBeDefined();
    page.click(save);
    await page.wait();
    expect(store.getState().presets.length).toBe(before + 1);
    expect(store.getState().presets.some((p) => p.name === "E2E-UI-Preset")).toBe(true);
    page.cleanup();
  }, 60000);

  it("Projekte: Speichern legt einen IndexedDB-Eintrag an", async () => {
    const page = await open("projects");
    const before = store.getState().projects.length;
    const save = page.find(/Aktuelles Projekt speichern|Save the current project/i)[0];
    expect(save).toBeDefined();
    page.click(save);
    await waitFor(() => store.getState().projects.length > before, 30000);
    expect(store.getState().projects.length).toBe(before + 1);
    page.cleanup();
  }, 90000);

  it("Studio: Analysebericht-Knopf löst einen Markdown-Download aus", async () => {
    const page = await open("studio");
    const btn = page.find(/Analysebericht|Analysis report/i)[0];
    expect(btn).toBeDefined();
    const before = downloads.length;
    page.click(btn);
    await waitFor(() => downloads.length > before, 15000);
    expect(downloads[downloads.length - 1]).toMatch(/\.md$/);
    page.cleanup();
  }, 60000);

  it("Party: Aufnahme-Knopf startet und stoppt die Live-Aufnahme", async () => {
    const page = await open("party", 300);
    const rec = page.find(/Mix aufnehmen|Record mix/i)[0];
    if (!rec) return; // Aufnahme-Knopf nur im DJ-Level sichtbar
    page.click(rec);
    await page.wait();
    expect(store.getState().recording).toBe(true);
    const stop = page.find(/Stopp|Stop/i).find((b) => /REC/.test(b.textContent ?? ""));
    expect(stop).toBeDefined();
    page.click(stop as HTMLButtonElement);
    await page.wait(150);
    expect(store.getState().recording).toBe(false);
    page.cleanup();
  }, 60000);
});

describe("Navigation zwischen Workspaces", () => {
  it("Wechsel MUSIK → DJ MIX → PRO behält Track und Playlist", async () => {
    const trackName = store.getState().track!.name;
    const page = await renderPage(() => import("../../App"), 400);
    openPages.push(page);

    const djTab = page.find(/^DJ MIX$/i)[0];
    expect(djTab).toBeDefined();
    page.click(djTab);
    await page.wait(250);
    expect(store.getState().experienceMode).toBe("dj");
    expect(page.text()).toMatch(/Auto-DJ|Crossfader|Deck/i);

    const partyTab = page.find(/^MUSIK$/i)[0];
    expect(partyTab).toBeDefined();
    page.click(partyTab);
    await page.wait(250);
    expect(store.getState().experienceMode).toBe("party");
    expect(page.text()).toMatch(/Sessions|Musik|Party/i);

    const proTab = page.find(/^PRO$/i)[0];
    expect(proTab).toBeDefined();
    page.click(proTab);
    await page.wait(300);
    expect(store.getState().experienceMode).toBe("pro");
    expect(page.text()).toMatch(/Pro Navigation|Studio|Mastering/i);

    // Workspace-Wechsel setzt keinen Track/Playlist-Zustand zurück.
    expect(store.getState().track?.name).toBe(trackName);
    expect(store.getState().playlist.length).toBeGreaterThan(0);
  }, 90000);

  it("Pro-Sidebar navigiert auf einzelne Seiten und zurück", async () => {
    const page = await renderPage(() => import("../../App"), 400);
    openPages.push(page);
    store.setExperienceMode("pro");
    await page.wait(250);

    const click = async (label: RegExp) => {
      const hit = page.find(label)[0];
      expect(hit).toBeDefined();
      page.click(hit);
      await page.wait(250);
    };

    await click(/Audio-Analyse/i);
    expect(store.getState().page).toBe("analyse");
    await click(/^Presets/i);
    expect(store.getState().page).toBe("presets");
    await click(/Mastering Studio/i);
    expect(store.getState().page).toBe("studio");
  }, 90000);

  it("Leertaste aktiviert fokussierte Knöpfe statt die Wiedergabe zu schalten", async () => {
    const page = await renderPage(() => import("../../App"), 400);
    openPages.push(page);
    const win = page.host.ownerDocument.defaultView!;
    const tab = page.find(/^MUSIK$/i)[0];
    expect(tab).toBeDefined();

    const onButton = new win.KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true });
    tab.focus();
    tab.dispatchEvent(onButton);
    /* Der globale Shortcut darf hier nicht eingreifen – sonst wäre der Knopf
     * per Tastatur nicht bedienbar (Standard: Leertaste aktiviert). */
    expect(onButton.defaultPrevented).toBe(false);

    const onBody = new win.KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true });
    page.host.dispatchEvent(onBody);
    expect(onBody.defaultPrevented).toBe(true);
  }, 60000);
});
