/** Tests für die MIDI-CC-Zuordnung: Nachrichten-Parsing, Wertebereiche, Learn-Logik. */
import { describe, expect, it } from "vitest";
import { afterEach, vi } from "vitest";
import {
  bindCc, ccToValue, DEFAULT_CC_MAPPINGS, loadMidiMappings, parseMidiMessage,
  saveMidiMappings, targetForCc, unbindCc,
} from "../midiCc";

afterEach(() => { vi.unstubAllGlobals(); });

describe("MIDI-CC", () => {
  it("erkennt Note-On, Note-Off (auch Note-On mit Velocity 0) und CC", () => {
    expect(parseMidiMessage([0x90, 69, 100])).toEqual({ kind: "noteOn", note: 69, velocity: 100 / 127 });
    expect(parseMidiMessage([0x90, 69, 0])).toEqual({ kind: "noteOff", note: 69 });
    expect(parseMidiMessage([0x80, 69, 64])).toEqual({ kind: "noteOff", note: 69 });
    expect(parseMidiMessage([0xb0, 1, 64])).toEqual({ kind: "cc", cc: 1, value: 64 / 127 });
    expect(parseMidiMessage([0xf8])).toEqual({ kind: "other" });
  });

  it("rechnet Pitch-Bend 14 Bit auf ±2 Halbtöne", () => {
    expect(parseMidiMessage([0xe0, 0, 64]).kind).toBe("pitchBend");
    const mid = parseMidiMessage([0xe0, 0, 64]) as { semitones: number };
    expect(Math.abs(mid.semitones)).toBeLessThan(0.01);
    const max = parseMidiMessage([0xe0, 0x7f, 0x7f]) as { semitones: number };
    expect(max.semitones).toBeCloseTo(2, 2);
    const min = parseMidiMessage([0xe0, 0, 0]) as { semitones: number };
    expect(min.semitones).toBeCloseTo(-2, 2);
  });

  it("bildet CC-Werte auf die Parameterbereiche ab", () => {
    expect(ccToValue(0, "cutoff")).toBe(0);
    expect(ccToValue(127, "cutoff")).toBe(1);
    expect(ccToValue(127, "bpm")).toBe(180);
    expect(ccToValue(0, "bpm")).toBe(60);
    expect(ccToValue(64, "volume")).toBeGreaterThan(0.05);
    expect(ccToValue(999, "cutoff")).toBe(1); // geklemmt
  });

  it("nutzt Standard-Zuordnungen und findet sie wieder", () => {
    expect(targetForCc(DEFAULT_CC_MAPPINGS, 1)).toBe("cutoff");
    expect(targetForCc(DEFAULT_CC_MAPPINGS, 74)).toBe("resonance");
    expect(targetForCc(DEFAULT_CC_MAPPINGS, 42)).toBeNull();
  });

  it("bindet 1:1 – alte CC und altes Ziel werden ersetzt", () => {
    const m = bindCc(DEFAULT_CC_MAPPINGS, 42, "cutoff");
    expect(targetForCc(m, 42)).toBe("cutoff");
    expect(targetForCc(m, 1)).toBeNull();               // alte CC für cutoff gelöst
    expect(bindCc(m, 7, "cutoff").filter((x) => x.target === "cutoff").length).toBe(1);
    expect(unbindCc(m, 42).some((x) => x.cc === 42)).toBe(false);
  });

  it("ignoriert ungültige Learn-Werte", () => {
    const m = bindCc(DEFAULT_CC_MAPPINGS, 999, "volume");
    expect(m).toEqual(DEFAULT_CC_MAPPINGS);
  });

  it("speichert und lädt die Zuordnung (localStorage)", () => {
    // Node-Testumgebung hat kein localStorage → kleine Attrappe genügt hier.
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    });
    saveMidiMappings([{ cc: 11, target: "resonance" }]);
    expect(loadMidiMappings()).toEqual([{ cc: 11, target: "resonance" }]);
    localStorage.setItem("muscal.midiCc", "kaputt");
    expect(loadMidiMappings()).toEqual(DEFAULT_CC_MAPPINGS);
  });
});
