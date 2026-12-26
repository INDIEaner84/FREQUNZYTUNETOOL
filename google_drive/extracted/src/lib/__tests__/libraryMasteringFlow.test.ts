/**
 * Audit 2026-12-24, Teil A/D – Integrationsnachweis auf Store-Ebene:
 * ein Titel aus der zentralen Musikbibliothek landet mit derselben Asset-ID im
 * Studio/Mastering, ohne erneuten Import, und die Originaldaten bleiben
 * unverändert. Läuft in Node mit minimalen Browser-Stubs.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key(i: number) { return Array.from(this.map.keys())[i] ?? null; }
  get length() { return this.map.size; }
}

type StoreModule = typeof import("../store");
let store: StoreModule;

beforeAll(async () => {
  vi.stubGlobal("localStorage", new MemoryStorage());
  vi.stubGlobal("navigator", { userAgent: "vitest", hardwareConcurrency: 4 });
  store = await import("../store");
});

const waitFor = async (predicate: () => boolean, timeoutMs = 30000): Promise<void> => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timeout beim Warten auf Zustand");
    await new Promise((r) => setTimeout(r, 20));
  }
};

describe("Bibliothek → Mastering ohne Re-Import", () => {
  it("übernimmt den Titel mit gemeinsamer Asset-ID in das Studio", async () => {
    store.loadDemoTrack();
    await waitFor(() => store.getState().track?.analysis !== null && store.getState().track?.analysis !== undefined);
    expect(store.getState().track?.sourceKind).toBe("demo");

    store.addCurrentTrackToPlaylist();
    const playlist = store.getState().playlist;
    expect(playlist.length).toBeGreaterThan(0);
    const asset = playlist[0];
    const originalChannels = asset.channels.map((c) => new Float32Array(c));
    const playedLufs = asset.integratedLufs;

    store.loadLibraryTrackIntoStudio(asset.id);
    const track = store.getState().track!;

    expect(track.assetId).toBe(asset.id);
    expect(track.sourceKind).toBe("library");
    expect(track.sourceLabel).toBe("Musikbibliothek");
    // Analyse kam aus dem Cache – kein zweiter Analyse-Lauf nötig.
    expect(track.analysis?.integratedLufs).toBeCloseTo(playedLufs, 5);
    expect(store.getState().analyzing).toBe(false);
    // Kopie, keine Referenz: Original in der Bibliothek bleibt bitgleich.
    expect(track.channels[0]).not.toBe(asset.channels[0]);
    for (let ch = 0; ch < asset.channels.length; ch++) {
      expect(Array.from(asset.channels[ch])).toEqual(Array.from(originalChannels[ch]));
    }
    // Verarbeitungskopie ist inhaltlich identisch zum Bibliothekstitel.
    for (let ch = 0; ch < asset.channels.length; ch++) {
      let maxDiff = 0;
      for (let i = 0; i < asset.channels[ch].length; i++) {
        maxDiff = Math.max(maxDiff, Math.abs(track.channels[ch][i] - asset.channels[ch][i]));
      }
      expect(maxDiff).toBe(0);
    }
  });

  it("startet mit signalneutralen Standardwerten (keine automatische Verstärkung)", () => {
    const s = store.getState();
    expect(s.settings.autoNormalize).toBe(false);
    expect(s.settings.exportNormalize).toBe(false);
    expect(s.profile).toBe("neutral");
    expect(s.chain.inputGainDb).toBe(0);
    expect(s.chain.outputGainDb).toBe(0);
  });

  it("setzt Mastering-Einstellungen auf definierte Defaults zurück", () => {
    store.patchChain({ inputGainDb: 4, outputGainDb: -3 }, true);
    expect(store.getState().profile).toBe("custom");
    store.resetMasteringDefaults(false);
    const s = store.getState();
    expect(s.chain.inputGainDb).toBe(0);
    expect(s.chain.outputGainDb).toBe(0);
    expect(s.chain.comp.on).toBe(false);
    expect(s.chain.limiter.on).toBe(false);
    expect(s.profile).toBe("neutral");
    expect(s.settings.autoNormalize).toBe(false);
  });
});
