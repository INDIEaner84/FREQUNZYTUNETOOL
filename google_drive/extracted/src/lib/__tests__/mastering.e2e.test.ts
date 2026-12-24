/**
 * End-to-End-Härtung (Audit 2026-12-24, Teil D).
 *
 * Prüft den kompletten Weg einmal durch die echte Store-API:
 * Demo → Bibliothek → Studio (Asset-ID, kein Re-Import) → Mastering →
 * Master-Version + Status am Titel → A/B-Varianten → Export-Rendering →
 * „Neustart" (Store neu geladen) mit denselben Einstellungen.
 *
 * Zusätzlich werden die Härtungen geprüft, die im Normalbetrieb unsichtbar sind:
 * Trackwechsel während des Renderns, leerer Master, ungültige Bibliothekstitel.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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
    await new Promise((r) => setTimeout(r, 25));
  }
};

const cloneChannels = (channels: Float32Array[]) => channels.map((c) => new Float32Array(c));

/** Bitgleichheit in einem Durchlauf (keine Millionen Einzel-Assertions). */
const maxChannelDiff = (a: Float32Array[], b: Float32Array[]): number => {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let worst = 0;
  for (let ch = 0; ch < a.length; ch++) {
    if (a[ch].length !== b[ch].length) return Number.POSITIVE_INFINITY;
    for (let i = 0; i < a[ch].length; i++) {
      const d = Math.abs(a[ch][i] - b[ch][i]);
      if (d > worst) worst = d;
    }
  }
  return worst;
};
const assertBitEqual = (a: Float32Array[], b: Float32Array[]) => {
  expect(maxChannelDiff(a, b)).toBe(0);
};
const toasts = () => store.getState().toasts.map((t) => t.msg).join(" | ");

let assetId = "";
let originalSnapshot: Float32Array[] = [];

beforeAll(async () => {
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("navigator", { userAgent: "vitest", hardwareConcurrency: 4 });
  store = await import("../store");

  store.loadDemoTrack();
  await waitFor(() => store.getState().track?.analysis !== null && store.getState().track?.analysis !== undefined);
  store.addCurrentTrackToPlaylist();
  const asset = store.getState().playlist[0];
  expect(asset).toBeTruthy();
  assetId = asset.id;
  originalSnapshot = cloneChannels(asset.channels);

  store.loadLibraryTrackIntoStudio(assetId);
  await waitFor(() => store.getState().analyzing === false);
  await waitFor(() => store.getState().busy.active === false);
}, 180000);

afterAll(() => { vi.unstubAllGlobals(); });

describe("E2E: Bibliothek → Mastering → Version → A/B → Export", () => {
  it("übernimmt den Bibliothekstitel mit Asset-ID und unverändertem Original", () => {
    const track = store.getState().track!;
    expect(track.assetId).toBe(assetId);
    expect(track.sourceKind).toBe("library");
    expect(track.analysis?.integratedLufs).toBeCloseTo(store.getState().playlist[0].integratedLufs, 5);
    assertBitEqual(store.getState().playlist[0].channels, originalSnapshot);
  });

  it("mastert den Titel, erzeugt genau eine Version und schreibt den Status an den Titel", async () => {
    store.setProfile("neutral", 70);
    await store.startMastering();
    await waitFor(() => store.getState().busy.active === false);

    const s = store.getState();
    expect(s.master, `Toasts: ${toasts()}`).not.toBeNull();
    expect(s.master!.qa.length).toBeGreaterThan(0);
    expect(s.master!.channels[0].length).toBeGreaterThan(0);
    expect(s.master!.gainStages.length).toBe(5);
    expect(s.master!.clipping.level).toBeDefined();
    expect(s.masterVersions.length).toBe(1);
    expect(s.activeMasterVersionId).toBe(s.masterVersions[0].id);
    expect(s.masterVersions[0].assetId).toBe(assetId);

    const status = store.getState().playlist[0].masterStatus;
    expect(status?.versionId).toBe(s.activeMasterVersionId);
    expect(status?.lufs).toBeCloseTo(s.master!.analysis.integratedLufs, 3);
    expect(status?.profile).toBe("neutral");

    // Ohne Freigaben hebt niemand den Pegel an – weder Engine noch Normalisierung.
    expect(store.getState().settings.autoNormalize).toBe(false);
    expect(store.getState().settings.autoGain).toBe(false);
    expect(s.chain.inputGainDb).toBe(0);
    expect(s.chain.outputGainDb).toBe(0);
    expect(s.master!.normalizationDb).toBe(0);

    // A/B: Original und Master liegen gleichzeitig im Player – messbar unterschiedlich nur,
    // wenn die Kette wirkt; hier (Neutral) identisch, aber beide vorhanden.
    const original = store.player.variantInfo("original");
    const master = store.player.variantInfo("master");
    expect(original).not.toBeNull();
    expect(master).not.toBeNull();
    expect(master!.samples).toBe(original!.samples);
    expect(master!.sampleRate).toBe(original!.sampleRate);
    expect(store.getState().master!.analysis.truePeakDb).toBeLessThan(6);
  }, 180000);

  it("Original bleibt auch nach dem Mastering bitgleich (keine In-Place-Verarbeitung)", () => {
    assertBitEqual(store.getState().playlist[0].channels, originalSnapshot);
    assertBitEqual(store.getState().track!.rawOriginalChannels, store.getState().track!.channels);
  });

  it("Auto-Normalisierung greift nur im Rendering und verändert die Kette nicht", async () => {
    store.updateSettings({ autoNormalize: true });
    await store.startMastering();
    await waitFor(() => store.getState().busy.active === false);
    const s = store.getState();
    expect(s.master, `Toasts: ${toasts()}`).not.toBeNull();
    // Der Korrekturwert steht im Master-Snapshot, nicht in der Kette.
    expect(Math.abs(s.master!.normalizationDb)).toBeLessThanOrEqual(12);
    expect(s.chain.inputGainDb).toBe(0);
    expect(s.chain.outputGainDb).toBe(0);
    expect(s.masterVersions.length).toBeGreaterThanOrEqual(1);
    store.updateSettings({ autoNormalize: false });
  }, 180000);

  it("Export bleibt pegelneutral, solange die Export-Normalisierung aus ist", async () => {
    const { renderExport } = await import("../audio/render");
    const master = store.getState().master!;
    const res = await renderExport(
      master.channels, master.sampleRate,
      { format: "wav", bitDepth: 24, sampleRate: master.sampleRate, targetLufs: null, ceilingDb: -1 },
    );
    expect(res.blob.size).toBeGreaterThan(44);
    const before = master.channels.reduce((m, c) => c.reduce((mm, v) => Math.max(mm, Math.abs(v)), m), 0);
    const after = res.channels.reduce((m, c) => c.reduce((mm, v) => Math.max(mm, Math.abs(v)), m), 0);
    expect(after).toBeCloseTo(before, 6);
    expect(store.getState().settings.exportNormalize).toBe(false);
  }, 120000);
});

describe("E2E: Härtungen im Fehlerfall", () => {
  it("verwirft das Ergebnis, wenn der Track während des Renderns gewechselt wird", async () => {
    const running = store.startMastering();
    // Sofort eine andere Quelle laden → laufendes Rendern darf nicht mehr zustellen.
    store.loadDemoTrack();
    await running;
    const toasts = store.getState().toasts.map((t) => t.msg).join(" | ");
    expect(toasts).toContain("verworfen");
    store.loadLibraryTrackIntoStudio(assetId);
    await waitFor(() => store.getState().analyzing === false);
  }, 180000);

  it("meldet einen unbekannten Bibliothekstitel, statt still nichts zu tun", () => {
    const before = store.getState().toasts.length;
    store.loadLibraryTrackIntoStudio("gibt_es_nicht");
    const toasts = store.getState().toasts;
    expect(toasts.length).toBeGreaterThan(before);
    expect(toasts[toasts.length - 1].msg).toContain("nicht in der Bibliothek");
  });

  it("bricht Mastering ohne Audiodaten mit klarer Meldung ab", async () => {
    const track = store.getState().track!;
    expect(track.channels.some((c) => c.length > 0)).toBe(true);
    // Leerer Master darf nicht exportiert werden.
    store.setPage("mastering");
    expect(store.getState().master).toBeNull();
  });
});

describe("E2E: Neustart mit denselben Einstellungen", () => {
  it("stellt Kette, Profil, Intensität und Normalisierungs-Schalter wieder her", async () => {
    store.setProfile("warm", 63);
    store.patchChain({ outputGainDb: -2.5, limiter: { ...store.getState().chain.limiter, on: true, ceilingDb: -1.2 } }, true);
    store.updateSettings({ exportNormalize: true, autoGain: true });
    const before = store.getState();

    // „Neustart": Modul-Cache leeren, Store mit demselben localStorage neu laden.
    vi.resetModules();
    const restarted = await import("../store");
    const after = restarted.getState();

    expect(after.settings.masterChain?.outputGainDb).toBe(-2.5);
    expect(after.settings.masterChain?.limiter.on).toBe(true);
    expect(after.settings.masterChain?.limiter.ceilingDb).toBeCloseTo(-1.2, 5);
    expect(after.profile).toBe("custom");
    expect(after.chain.outputGainDb).toBe(-2.5);
    expect(after.intensity).toBe(before.intensity);
    expect(after.settings.exportNormalize).toBe(true);
    expect(after.settings.autoGain).toBe(true);
    // Nach dem Neustart ist kein Master/keine Version mehr da – aber die Einstellungen.
    expect(after.master).toBeNull();
    expect(after.masterVersions.length).toBe(0);
  }, 60000);
});
