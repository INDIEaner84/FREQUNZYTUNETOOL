/**
 * Audit 2026-12-24, Teil C/D: Mastering-Einstellungen überleben den Neustart,
 * kaputte Stände werden repariert, ohne Pegel zu erfinden.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "../storage";
import { buildChain } from "../audio/rules";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key(i: number) { return Array.from(this.map.keys())[i] ?? null; }
  get length() { return this.map.size; }
}

beforeEach(() => {
  vi.stubGlobal("localStorage", new MemoryStorage());
});

describe("Einstellungen: Defaults", () => {
  it("normalisiert nicht automatisch und exportiert pegelneutral", () => {
    expect(DEFAULT_SETTINGS.autoNormalize).toBe(false);
    expect(DEFAULT_SETTINGS.exportNormalize).toBe(false);
    const loaded = loadSettings();
    expect(loaded.autoNormalize).toBe(false);
    expect(loaded.exportNormalize).toBe(false);
  });
});

describe("Einstellungen: Persistenz", () => {
  it("stellt Mastering-Kette, Profil, Intensität und Tuning wieder her", () => {
    const chain = buildChain("warm", 55);
    chain.outputGainDb = -2.5;
    saveSettings({
      ...DEFAULT_SETTINGS,
      masterChain: chain,
      masterProfile: "custom",
      masterIntensity: 55,
      masterPlatformId: "club",
      masterTuningMode: "432",
      masterTargetHz: 432,
      masterPitchMode: "resample",
      masterTrimSilence: true,
    });
    const loaded = loadSettings();
    expect(loaded.masterChain?.outputGainDb).toBe(-2.5);
    expect(loaded.masterChain?.comp.ratio).toBeCloseTo(chain.comp.ratio, 5);
    expect(loaded.masterChain?.rackOrder).toHaveLength(5);
    expect(loaded.masterProfile).toBe("custom");
    expect(loaded.masterIntensity).toBe(55);
    expect(loaded.masterPlatformId).toBe("club");
    expect(loaded.masterTuningMode).toBe("432");
    expect(loaded.masterPitchMode).toBe("resample");
    expect(loaded.masterTrimSilence).toBe(true);
  });

  it("repariert unbrauchbare gespeicherte Werte statt zu raten", () => {
    saveSettings({
      ...DEFAULT_SETTINGS,
      // absichtlich kaputt:
      masterChain: { inputGainDb: "laut" } as never,
      masterProfile: "unbekannt",
      masterIntensity: 999,
      masterTuningMode: "xyz",
      masterPitchMode: "??",
    } as never);
    const loaded = loadSettings();
    expect(loaded.masterChain?.inputGainDb).toBe(0);
    expect(loaded.masterChain?.outputGainDb).toBe(0);
    expect(loaded.masterProfile).toBe("neutral");
    expect(loaded.masterIntensity).toBe(100); // auf den gültigen Bereich begrenzt
    expect(loaded.masterTuningMode).toBe("original");
    expect(loaded.masterPitchMode).toBe("varispeed");
  });

  it("liest eine gespeicherte Einstellung 'Normalisierung aus' auch als aus", () => {
    saveSettings({ ...DEFAULT_SETTINGS, autoNormalize: false, exportNormalize: false, autoGain: false });
    const loaded = loadSettings();
    expect(loaded.autoNormalize).toBe(false);
    expect(loaded.exportNormalize).toBe(false);
    expect(loaded.autoGain).toBe(false);
  });

  it("behält eine bewusst eingeschaltete Normalisierung bei (keine stille Umstellung)", () => {
    saveSettings({ ...DEFAULT_SETTINGS, autoNormalize: true, exportNormalize: true });
    const loaded = loadSettings();
    expect(loaded.autoNormalize).toBe(true);
    expect(loaded.exportNormalize).toBe(true);
  });
});
