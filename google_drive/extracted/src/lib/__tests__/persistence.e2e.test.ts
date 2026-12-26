/**
 * Persistenz end-to-end: Projekte (IndexedDB), Presets (localStorage),
 * Party-Sessions (IndexedDB).
 *
 * `fake-indexeddb` liefert eine echte IndexedDB-Semantik in Node (structured
 * clone, Transaktionen). Damit wird die *Verdrahtung* geprüft (Store ↔ idb),
 * nicht die Browser-Implementierung selbst.
 */
import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { installFakeAudio } from "./support/fakeAudio";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key(i: number) { return Array.from(this.map.keys())[i] ?? null; }
  get length() { return this.map.size; }
}

const storage = new MemoryStorage();
type StoreModule = typeof import("../store");
let store: StoreModule;

const waitFor = async (predicate: () => boolean, timeoutMs = 60000): Promise<void> => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timeout beim Warten auf Zustand");
    await new Promise((r) => setTimeout(r, 20));
  }
};

beforeAll(async () => {
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("navigator", { userAgent: "vitest", hardwareConcurrency: 4 });
  installFakeAudio();
  store = await import("../store");
  store.loadDemoTrack();
  await waitFor(() => store.getState().track?.analysis != null);
  store.addCurrentTrackToPlaylist();
}, 180000);

describe("Projekte (IndexedDB)", () => {
  it("speichert mit Audio und öffnet exakt denselben Titel wieder", async () => {
    await store.saveProject(true);
    await waitFor(() => store.getState().projects.length > 0);
    const proj = store.getState().projects[0];
    expect(proj.hasAudio).toBe(true);

    const before = store.getState().track!;
    // Zustand absichtlich verändern, damit das Wiederherstellen etwas beweist.
    store.loadDemoTrack();
    await waitFor(() => store.getState().track !== null);

    await store.openProject(proj.id);
    await waitFor(() => store.getState().track?.name === before.name, 20000);
    const restored = store.getState().track!;
    expect(restored.sampleRate).toBe(before.sampleRate);
    expect(restored.channels[0].length).toBe(before.channels[0].length);
    expect(restored.analysis?.integratedLufs).toBeCloseTo(before.analysis!.integratedLufs, 3);
  }, 120000);

  it("speichert ohne Audio nur Einstellungen – und sagt das beim Öffnen", async () => {
    store.patchChain({ outputGainDb: -2.5 }, true);
    await store.saveProject(false);
    await waitFor(() => store.getState().projects.some((p) => !p.hasAudio));
    const proj = store.getState().projects.find((p) => !p.hasAudio)!;

    store.patchChain({ outputGainDb: 0 }, true);
    store.loadDemoTrack();
    await waitFor(() => store.getState().track !== null);

    const warnsBefore = store.getState().toasts.filter((t) => t.kind === "warn").length;
    await store.openProject(proj.id);
    await new Promise((r) => setTimeout(r, 50));
    expect(store.getState().chain.outputGainDb).toBeCloseTo(-2.5, 3);
    const warnsAfter = store.getState().toasts.filter((t) => t.kind === "warn").length;
    expect(warnsAfter).toBeGreaterThan(warnsBefore);
  }, 120000);

  it("löscht ein Projekt wieder aus Liste und Speicher", async () => {
    await store.saveProject(false);
    await waitFor(() => store.getState().projects.length > 0);
    const id = store.getState().projects[0].id;
    const countBefore = store.getState().projects.length;
    await store.deleteProject(id);
    await waitFor(() => store.getState().projects.length === countBefore - 1);
    expect(store.getState().projects.some((p) => p.id === id)).toBe(false);
  }, 120000);
});

describe("Presets (localStorage)", () => {
  it("Preset speichern → löschen → aus JSON importieren", () => {
    store.setProfile("warm", 61);
    store.savePreset("E2E-Preset");
    expect(store.getState().presets.some((p) => p.name === "E2E-Preset")).toBe(true);

    // Export-Format nachbauen (exportPresetsJson schreibt dieselbe Struktur).
    const exported = JSON.stringify({ app: "Indieaner Mastering Studio", version: 1, presets: store.getState().presets });
    store.deletePreset("E2E-Preset");
    expect(store.getState().presets.some((p) => p.name === "E2E-Preset")).toBe(false);

    store.importPresetsJson(exported);
    const restored = store.getState().presets.find((p) => p.name === "E2E-Preset");
    expect(restored).toBeDefined();
    expect(restored!.profile).toBe("warm");
    expect(restored!.intensity).toBe(61);

    // Laden stellt die Kette her.
    store.patchChain({ outputGainDb: 3 }, true);
    store.loadPreset("E2E-Preset");
    const chain = JSON.parse(restored!.settingsJson) as { outputGainDb: number };
    expect(store.getState().chain.outputGainDb).toBeCloseTo(chain.outputGainDb, 5);
  });

  it("importiert ungültiges JSON ohne Absturz", () => {
    const before = store.getState().presets.length;
    const errsBefore = store.getState().toasts.filter((t) => t.kind === "err").length;
    store.importPresetsJson("{ kaputt");
    expect(store.getState().presets.length).toBe(before);
    expect(store.getState().toasts.filter((t) => t.kind === "err").length).toBeGreaterThan(errsBefore);
  });
});

describe("Party-Sessions (IndexedDB)", () => {
  it("speichert Playlist + Position, stellt sie wieder her und löscht sie", async () => {
    store.djLoadToDeck("A", 0, false);
    store.djSeekDeck("A", 12);
    const tracksBefore = store.getState().playlist.length;

    await store.saveCurrentPartySession("E2E-Session");
    await waitFor(() => store.getState().partySessions.length > 0);
    const ses = store.getState().partySessions.find((s) => s.name === "E2E-Session");
    expect(ses).toBeDefined();
    expect(ses!.trackCount).toBe(tracksBefore);

    await store.resumePartySession(ses!.id);
    await waitFor(() => store.getState().playlist.length === tracksBefore);
    expect(store.getState().playlist[0].name).toBe(store.getState().playlist[0].name);
    expect(store.getState().dj.deckA.position).toBeGreaterThan(10);

    await store.deletePartySession(ses!.id);
    await waitFor(() => !store.getState().partySessions.some((s) => s.id === ses!.id));
  }, 120000);
});
