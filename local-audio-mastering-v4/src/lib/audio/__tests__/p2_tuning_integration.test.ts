/**
 * Tests für die aus dem FREQUNZY-Tool übernommenen Funktionen (P2):
 *  - Solfeggio-Presets (Note = Hz) inkl. A4-Äquivalenz & Pitch-Faktor
 *  - "Nächstes Raster"-Zuordnung (nearestGridPreset)
 *  - Eigene-Hz-Historie (Dedupe, Limit 12, Sanitizing, Persistenz in AppSettings)
 *  - Store-Integration: Solfeggio-Ziel, freier Kammerton, Loop & Hörcheck-Rate
 */
import { describe, expect, it } from "vitest";
import {
  a4ForNoteFrequency, addCustomHz, computePitchRatio, MAX_CUSTOM_HZ_COUNT, nearestGridPreset,
  noteFreqAtA4, removeCustomHz, sanitizeCustomHzList, SOLFEGGIO_PRESETS, TUNING_PRESETS,
} from "../tuning";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "../../storage";
import {
  applyCustomTargetHz, effectiveTargetA4, getState, setMasterTuning, setPlaybackRate,
  setSolfeggioTarget, setTuningTargetA4, toggleLoop,
} from "../../store";

function mockLocalStorage(): void {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(), length: 0, key: () => null,
  } as Storage;
}

describe("Solfeggio-Presets (Note = Hz)", () => {
  it("enthält die 9 klassischen Frequenzen 174–963 Hz mit Notenbezeichnung", () => {
    expect(SOLFEGGIO_PRESETS.map((p) => p.hz)).toEqual([174, 285, 396, 417, 528, 639, 741, 852, 963]);
    for (const p of SOLFEGGIO_PRESETS) expect(p.note).toMatch(/^[A-G]#?\d$/);
  });

  it("C5 = 528 Hz entspricht A4 = 443,994 Hz (innerhalb 0,01 Hz)", () => {
    expect(Math.abs(a4ForNoteFrequency("C5", 528) - 443.994)).toBeLessThan(0.01);
    expect(Math.abs(noteFreqAtA4("C5", 443.994) - 528)).toBeLessThan(0.01);
  });

  it("Pitch-Faktor bringt die Ziel-Note für jedes Solfeggio-Preset exakt auf ihre Hz-Zahl", () => {
    for (const p of SOLFEGGIO_PRESETS) {
      for (const srcA4 of [415.3, 432, 440, 442]) {
        const ratio = computePitchRatio(srcA4, p.hz, "solfeggio", p.note);
        const after = noteFreqAtA4(p.note, srcA4 * ratio);
        expect(Math.abs(after - p.hz)).toBeLessThan(0.01);
      }
    }
  });

  it("Kammerton-Modus bleibt unverändert: computePitchRatio(440, 432, 'concert') = 432/440", () => {
    expect(computePitchRatio(440, 432, "concert")).toBeCloseTo(432 / 440, 10);
    expect(computePitchRatio(0, 432, "concert")).toBe(1); // ungültige Quelle → neutral
  });
});

describe("Nächstes Raster (nearestGridPreset)", () => {
  it("ordnet gemessene Kammertöne dem nächsten benannten Preset zu", () => {
    const g = nearestGridPreset(431.6);
    expect(g?.preset.id).toBe("432");
    expect(g?.deltaHz).toBeCloseTo(-0.4, 6);
    expect(g?.deltaCents).toBeLessThan(0);
    expect(nearestGridPreset(439.8)?.preset.id).toBe("440");
    expect(nearestGridPreset(415.2)?.preset.id).toBe("415");
  });

  it("liefert null außerhalb der Toleranz und bei ungültigen Werten", () => {
    expect(nearestGridPreset(470)).toBeNull();
    expect(nearestGridPreset(0)).toBeNull();
    expect(nearestGridPreset(NaN)).toBeNull();
    expect(nearestGridPreset(445, 0.5)).toBeNull();
  });

  it("alle Presets sind erreichbar und haben eindeutige IDs", () => {
    const ids = new Set(TUNING_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(TUNING_PRESETS.length);
    for (const p of TUNING_PRESETS) expect(nearestGridPreset(p.a4Hz)?.preset.id).toBe(p.id);
  });
});

describe("Eigene-Hz-Historie", () => {
  it("fügt vorne ein, dedupliziert auf 0,01 Hz und begrenzt auf 12 Einträge", () => {
    let list: number[] = [];
    for (let i = 0; i < 20; i++) list = addCustomHz(list, 430 + i);
    expect(list).toHaveLength(MAX_CUSTOM_HZ_COUNT);
    expect(list[0]).toBe(449);
    expect(list[list.length - 1]).toBe(438);
    list = addCustomHz(list, 449.004);
    expect(list).toHaveLength(12);
    expect(list[0]).toBe(449);
    expect(list.filter((x) => Math.abs(x - 449) < 0.01)).toHaveLength(1);
  });

  it("ignoriert ungültige Werte und entfernt gezielt", () => {
    const base = [436.5, 528];
    expect(addCustomHz(base, NaN)).toEqual(base);
    expect(addCustomHz(base, 0)).toEqual(base);
    expect(addCustomHz(base, 25000)).toEqual(base);
    expect(removeCustomHz(base, 436.5)).toEqual([528]);
    expect(removeCustomHz(base, 999)).toEqual(base);
  });

  it("sanitizeCustomHzList säubert korrupte gespeicherte Daten", () => {
    // 528.001 rundet auf 528 und wird vor dem späteren 528 eingefügt → Dedupe behält den ersten Eintrag
    const clean = sanitizeCustomHzList([436, "x", null, 436, -5, 528, Infinity, 528.001]);
    expect(clean).toEqual([528, 436]);
    expect(sanitizeCustomHzList("nope" as unknown)).toEqual([]);
  });

  it("AppSettings persistiert customHzList (Default leer, defekte Werte werden bereinigt)", () => {
    mockLocalStorage();
    expect(DEFAULT_SETTINGS.customHzList).toEqual([]);
    saveSettings({ ...DEFAULT_SETTINGS, customHzList: [432.5, 436] });
    expect(loadSettings().customHzList).toEqual([432.5, 436]);
    (globalThis as unknown as { localStorage: Storage }).localStorage.setItem(
      "indieaner.settings.v1", JSON.stringify({ ...DEFAULT_SETTINGS, customHzList: "kaputt" }),
    );
    expect(loadSettings().customHzList).toEqual([]);
  });
});

describe("Store-Integration: Solfeggio, freier Kammerton, Loop & Hörcheck-Rate", () => {
  it("setSolfeggioTarget setzt Modus, Note und Hz – effektiver A4 passt zur Note", () => {
    setSolfeggioTarget(528, "C5");
    const s = getState();
    expect(s.masterTuningMode).toBe("solfeggio");
    expect(s.masterSolfeggioHz).toBe(528);
    expect(s.masterSolfeggioNote).toBe("C5");
    expect(Math.abs(effectiveTargetA4() - 443.994)).toBeLessThan(0.01);
    setMasterTuning("432");
    expect(getState().masterTuningMode).toBe("432");
    expect(effectiveTargetA4()).toBe(432);
  });

  it("setTuningTargetA4 erkennt Presets und fällt sonst auf 'custom' zurück", () => {
    setTuningTargetA4(432);
    expect(getState().masterTuningMode).toBe("432");
    setTuningTargetA4(443.994);
    expect(getState().masterTuningMode).toBe("528");
    setTuningTargetA4(436.2);
    expect(getState().masterTuningMode).toBe("custom");
    expect(getState().masterTargetHz).toBe(436.2);
    setTuningTargetA4(1000); // geklemmt auf 480 → custom
    expect(getState().masterTargetHz).toBe(480);
  });

  it("applyCustomTargetHz schreibt in die persistente Hz-Historie (Kammerton und Solfeggio)", () => {
    mockLocalStorage();
    setPlaybackRate(1);
    applyCustomTargetHz(436.2);
    expect(getState().settings.customHzList[0]).toBe(436.2);
    expect(getState().masterTuningMode).toBe("custom");
    applyCustomTargetHz(639);
    expect(getState().masterTuningMode).toBe("solfeggio");
    expect(getState().masterSolfeggioHz).toBe(639);
    expect(getState().settings.customHzList.slice(0, 2)).toEqual([639, 436.2]);
    applyCustomTargetHz(99999); // außerhalb 20–20000 → ignoriert
    expect(getState().settings.customHzList[0]).toBe(639);
  });

  it("Loop und Hörcheck-Rate werden im Store gespiegelt (ohne AudioContext)", () => {
    toggleLoop();
    expect(getState().loop).toBe(true);
    toggleLoop();
    expect(getState().loop).toBe(false);
    setPlaybackRate(432 / 440);
    expect(getState().playbackRate).toBeCloseTo(432 / 440, 6);
    setPlaybackRate(5); // geklemmt auf 2
    expect(getState().playbackRate).toBe(2);
    setPlaybackRate(1);
    expect(getState().playbackRate).toBe(1);
  });
});
