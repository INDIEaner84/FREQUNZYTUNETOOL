/**
 * Regressionstests für beschädigte lokale Daten.
 *
 * Anlass: handeditierte/alte `localStorage`-Inhalte oder Preset-Dateien
 * durften die App nicht aus dem Tritt bringen. Gefunden und behoben:
 *  - `loadPresets()` übernahm jedes JSON-Objekt → `state.presets` war kein
 *    Array → „Preset speichern“ warf `TypeError: not iterable`
 *  - `loadPreset()` warf bei kaputtem `settingsJson` eine `SyntaxError` im
 *    Klick-Handler und setzte bei `[]` die Mastering-Kette auf ein Array
 *  - `loadSettings()` reichte beliebige Zahlen/Strings an Limiter & Export
 *    weiter (`ceilingDb: 42`, `targetLufs: "laut"`)
 *  - `clearAll()` ließ gespeicherte Jams stehen
 *  - `loadUserMixPrefs()` erzeugte `NaN` und `Object.entries(undefined)`
 */
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

beforeEach(() => {
  storage.clear();
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("navigator", { userAgent: "vitest", hardwareConcurrency: 4 });
});

const PRESETS_KEY = "indieaner.presets.v1";
const SETTINGS_KEY = "indieaner.settings.v1";

describe("loadPresets", () => {
  it("verwirft ein Nicht-Array statt es in den Store zu geben", async () => {
    const { loadPresets } = await import("../storage");
    storage.setItem(PRESETS_KEY, JSON.stringify({ a: 1 }));
    expect(loadPresets()).toEqual([]);
  });

  it("behält nur ladbare Einträge", async () => {
    const { loadPresets, sanitizePresetEntries } = await import("../storage");
    const { NEUTRAL_CHAIN } = await import("../audio/rules");
    const chain = NEUTRAL_CHAIN;
    storage.setItem(PRESETS_KEY, JSON.stringify([
      { name: "Gut", profile: "warm", intensity: 60, settingsJson: JSON.stringify(chain), savedAt: 1 },
      { name: "Kaputt", profile: "warm", intensity: 60, settingsJson: "{oops", savedAt: 2 },
      { name: "Array", profile: "warm", intensity: 60, settingsJson: "[]", savedAt: 3 },
      { profile: "warm", intensity: 60, settingsJson: JSON.stringify(chain), savedAt: 4 },
      { name: "Böse-ID", profile: "hacker", intensity: 999, settingsJson: JSON.stringify(chain), savedAt: 5 },
    ]));
    const list = loadPresets();
    expect(list.map((p) => p.name)).toEqual(["Gut", "Böse-ID"]);
    // Unbekanntes Profil und Intensität werden normalisiert, nicht übernommen.
    expect(list[1].profile).toBe("neutral");
    expect(list[1].intensity).toBe(100);
    expect(sanitizePresetEntries("kein Array")).toEqual([]);
  });
});

describe("loadSettings", () => {
  it("klemmt Zahlen und Aufzählungen auf gültige Bereiche", async () => {
    const { loadSettings, DEFAULT_SETTINGS } = await import("../storage");
    storage.setItem(SETTINGS_KEY, JSON.stringify({
      ceilingDb: 42, targetLufs: "laut", maxEqDb: -3, maxGainDb: 900,
      cueLevel: 5, splitCue: "ja", saveAudioWithProject: "nein",
      defaultSampleRate: 12345, defaultBitDepth: 12,
      helpLevel: "guru", motionMode: "hyper", theme: "nope",
      masterTargetHz: 9999, cueOutputId: 42,
    }));
    const s = loadSettings();
    expect(s.ceilingDb).toBe(0); // geklemmt, nicht 42
    expect(s.targetLufs).toBe(DEFAULT_SETTINGS.targetLufs);
    expect(s.maxEqDb).toBe(0);
    expect(s.maxGainDb).toBe(24);
    expect(s.cueLevel).toBe(1);
    expect(s.splitCue).toBe(false); // nur echte Booleans zählen, "ja" ist kein true
    expect(s.saveAudioWithProject).toBe(true); // nur explizites false schaltet ab
    expect(s.defaultSampleRate).toBe("original");
    expect(s.defaultBitDepth).toBe(24);
    expect(s.helpLevel).toBe("beginner");
    expect(s.motionMode).toBe("auto");
    expect(s.theme).toBe("retro-lcd");
    expect(s.masterTargetHz).toBe(480);
    expect(s.cueOutputId).toBe("");
    for (const v of [s.targetLufs, s.ceilingDb, s.maxEqDb, s.maxGainDb, s.cueLevel, s.masterTargetHz]) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });

  it("liest gültige Werte unverändert", async () => {
    const { loadSettings } = await import("../storage");
    storage.setItem(SETTINGS_KEY, JSON.stringify({
      targetLufs: -9, ceilingDb: -1.5, maxEqDb: 6, maxGainDb: 3,
      cueLevel: 0.4, defaultSampleRate: 48000, defaultBitDepth: 16,
      helpLevel: "engineering", motionMode: "reduced", theme: "noir",
    }));
    const s = loadSettings();
    expect([s.targetLufs, s.ceilingDb, s.maxEqDb, s.maxGainDb, s.cueLevel]).toEqual([-9, -1.5, 6, 3, 0.4]);
    expect(s.defaultSampleRate).toBe(48000);
    expect(s.defaultBitDepth).toBe(16);
    expect(s.helpLevel).toBe("engineering");
    expect(s.motionMode).toBe("reduced");
    expect(s.theme).toBe("noir");
  });
});

describe("idb.clearAll", () => {
  it("löscht auch Jams (vorher blieben sie stehen)", async () => {
    const { idb } = await import("../storage");
    await idb.putJam({
      id: "jam_1", name: "Test-Jam", savedAt: 1, rootPc: 0, scale: "major",
      bpm: 120, octave: 4, prog: [0, 1], activeChord: null, cells: {},
    });
    expect((await idb.listJams()).length).toBe(1);
    await idb.clearAll();
    expect((await idb.listJams()).length).toBe(0);
  });
});

describe("UserMixPrefs", () => {
  it("fällt bei kaputtem Inhalt auf Defaults zurück und rechnet endlich", async () => {
    const { loadUserMixPrefs, recordUserMixPref, topUserTransition } = await import("../audio/intelligence");
    storage.setItem("muscal.mixprefs.v1", JSON.stringify({}));
    const prefs = loadUserMixPrefs();
    expect(prefs).toEqual({ counts: {}, avgSec: 8, totalEdits: 0 });
    expect(topUserTransition(prefs)).toBeNull();

    const next = recordUserMixPref("bass_swap", 6);
    expect(Number.isFinite(next.avgSec)).toBe(true);
    expect(next.totalEdits).toBe(1);
    expect(next.counts.bass_swap).toBe(1);
  });
});

describe("parsePresetSettings", () => {
  it("akzeptiert nur eine vollständige Kette und normalisiert sie", async () => {
    const { parsePresetSettings } = await import("../storage");
    const { NEUTRAL_CHAIN } = await import("../audio/rules");
    const chain = NEUTRAL_CHAIN;
    const ok = parsePresetSettings(JSON.stringify({ ...chain, outputGainDb: 999 }));
    expect(ok).not.toBeNull();
    expect(ok!.bands.length).toBe(3);
    expect(Number.isFinite(ok!.outputGainDb)).toBe(true);
    expect(Math.abs(ok!.outputGainDb)).toBeLessThanOrEqual(24);

    expect(parsePresetSettings("{oops")).toBeNull();
    expect(parsePresetSettings("[]")).toBeNull();
    expect(parsePresetSettings("null")).toBeNull();
    expect(parsePresetSettings(JSON.stringify({ outputGainDb: 3 }))).toBeNull(); // comp/limiter/bands fehlen
    expect(parsePresetSettings(42)).toBeNull();
  });
});

describe("Store mit beschädigten Daten", () => {
  it("Preset speichern funktioniert trotz Nicht-Array im Speicher", async () => {
    storage.setItem(PRESETS_KEY, JSON.stringify({ a: 1 }));
    vi.resetModules();
    const store = await import("../store");
    expect(store.getState().presets).toEqual([]);
    expect(() => store.savePreset("Nach-Reparatur")).not.toThrow();
    expect(store.getState().presets.map((p) => p.name)).toEqual(["Nach-Reparatur"]);
  });

  it("loadPreset ist bei fehlendem/kaputtem Ziel ein No-op", async () => {
    vi.resetModules();
    const store = await import("../store");
    store.importPresetsJson(JSON.stringify({
      presets: [{ name: "kaputt", profile: "warm", intensity: 50, settingsJson: "{oops", savedAt: 1 }],
    }));
    const before = store.getState().chain;
    expect(() => store.loadPreset("kaputt")).not.toThrow();
    expect(store.getState().chain).toBe(before);
  });

  it("Import überspringt beschädigte Einträge statt sie anzunehmen", async () => {
    vi.resetModules();
    const store = await import("../store");
    const { NEUTRAL_CHAIN } = await import("../audio/rules");
    const chain = NEUTRAL_CHAIN;
    store.importPresetsJson(JSON.stringify({
      presets: [
        { name: "OK", profile: "neutral", intensity: 70, settingsJson: JSON.stringify(chain), savedAt: 1 },
        { name: "Defekt", profile: "neutral", intensity: 70, settingsJson: "{oops", savedAt: 2 },
      ],
    }));
    expect(store.getState().presets.map((p) => p.name)).toEqual(["OK"]);
    expect(store.getState().toasts.some((t) => /übersprungen/.test(t.msg))).toBe(true);
    expect(() => store.loadPreset("Defekt")).not.toThrow();
  });

  it("openProject mit kaputter Kette liefert eine gültige Kette", async () => {
    vi.resetModules();
    const store = await import("../store");
    const { idb } = await import("../storage");
    await idb.putProject({
      id: "p_kaputt", name: "Kaputt", createdAt: 1, updatedAt: 1, trackName: "x",
      durationSec: 0, sampleRate: 44100, profile: "hacker", intensity: 999,
      settingsJson: "[]", analysisJson: "{}", hasAudio: false, assetId: null,
    });
    await store.openProject("p_kaputt");
    const chain = store.getState().chain;
    expect(Array.isArray(chain.bands)).toBe(true);
    expect(chain.bands.length).toBe(3);
    expect(Number.isFinite(chain.outputGainDb)).toBe(true);
    /* Unbekanntes Profil wurde früher ungeprüft übernommen; `buildChain()`
     * stürzte danach mit `PROFILES[profile] === undefined` ab. */
    expect(store.getState().profile).toBe("neutral");
    expect(store.getState().intensity).toBe(100);
    expect(() => store.setProfile("neutral", 70)).not.toThrow();
  });
});
