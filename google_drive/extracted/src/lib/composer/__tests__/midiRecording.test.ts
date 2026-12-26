import { describe, it, expect } from "vitest";
import {
  loopLengthMs,
  wrapToLoop,
  quantizeEvents,
  applyRecordMode,
  createTake,
  type MidiRecordEvent,
} from "../midiRecording";

const ev = (note: number, at: number, vel = 100): MidiRecordEvent => ({ note, vel, at });

describe("loopLengthMs", () => {
  it("4/4 ·100 BPM · 4 Takte = 9.600 ms", () => {
    expect(loopLengthMs({ bpm: 100, bars: 4 })).toBe(9600);
  });
  it("3/4 · 120 BPM · 2 Takte = 3.000 ms", () => {
    expect(loopLengthMs({ bpm: 120, bars: 2, timeSigNum: 3 })).toBe(3000);
  });
  it("6/8 · 90 BPM · 1 Takt = 2.666,66… ms (Zähler ×4/Nenner)", () => {
    const v = loopLengthMs({ bpm: 90, bars: 1, timeSigNum: 6, timeSigDen: 8 });
    expect(v).toBeCloseTo((6 * 4) / 8 * (60000 / 90), 5);
  });
});

describe("wrapToLoop", () => {
  it("wendet Modulo an und hält negative Zeiten im Loop", () => {
    expect(wrapToLoop(1000, 4000)).toBe(1000);
    expect(wrapToLoop(5000, 4000)).toBe(1000);
    expect(wrapToLoop(-500, 4000)).toBe(3500);
    expect(wrapToLoop(123, 0)).toBe(0);
  });
});

describe("quantizeEvents (P1)", () => {
  const bpm = 120; // Beat = 500 ms, 1/16 = 125 ms
  it("strength=0 → Events unverändert", () => {
    const input = [ev(60, 100), ev(62, 300)];
    const out = quantizeEvents(input, { bpm, strength: 0 });
    expect(out.map((e) => e.at)).toEqual([100, 300]);
    // Input unverändert (reine Funktion)
    expect(input[0].at).toBe(100);
  });
  it("strength=1 → exakt auf dem 1/16-Raster", () => {
    const out = quantizeEvents([ev(60, 110), ev(62, 310)], { bpm, strength: 1 });
    expect(out[0].at).toBe(125); // round(110/125)=1 → 125
    expect(out[1].at).toBe(250); // round(310/125)=2 → 250
  });
  it("strength=0.5 → halber Weg zum Raster", () => {
    const out = quantizeEvents([ev(60, 110)], { bpm, strength: 0.5 });
    expect(out[0].at).toBe(110 + (125 - 110) * 0.5); // 117.5
  });
  it("grid=0.5 (Achtel) verschiebt das Raster", () => {
    const out = quantizeEvents([ev(60, 200)], { bpm, grid: 0.5, strength: 1 });
    expect(out[0].at).toBe(250); // round(200/250)=1 → 250
  });
  it("swing verschiebt ungerade Raster-Positionen (Backbeats)", () => {
    const out = quantizeEvents([ev(60, 125)], { bpm, strength: 1, swing: 0.5 });
    expect(out[0].at).toBe(125 + 0.5 * 125); // Position1 (ungerade)
    const onEven = quantizeEvents([ev(60, 250)], { bpm, strength: 1, swing: 0.5 });
    expect(onEven[0].at).toBe(250); // Position2 (gerade) bleibt
  });
  it("sortiert nach at und wirft bei ungültigem bpm", () => {
    const out = quantizeEvents([ev(60, 500), ev(62, 100)], { bpm, strength: 1 });
    expect(out.map((e) => e.note)).toEqual([62, 60]);
    expect(() => quantizeEvents([], { bpm: 0 })).toThrow();
  });
});

describe("applyRecordMode", () => {
  const base = [ev(60, 0), ev(62, 500)];
  const inc = [ev(64, 250), ev(65, 4500)]; // 4500 > loop 4000 → Wrap
  it("replace → nur der neue Durchlauf (gewrappt)", () => {
    const out = applyRecordMode(base, inc, "replace", 4000);
    expect(out).toHaveLength(2);
    expect(out.find((e) => e.note === 65)?.at).toBe(500); // 4500 % 4000
    expect(out.some((e) => e.note === 60)).toBe(false);
  });
  it("overdub → Basis + neue Events, sortiert nach (at, note), Basis unverändert", () => {
    const out = applyRecordMode(base, inc, "overdub", 4000);
    expect(out.map((e) => e.note)).toEqual([60, 64, 62, 65]); // 0, 250, 500, 500
    expect(out.map((e) => e.at)).toEqual([0, 250, 500, 500]);
    expect(base).toHaveLength(2); // nie mutiert
  });
  it("take → incoming separat (gewrappt), Basis bleibt beim Aufrufer erhalten", () => {
    const out = applyRecordMode(base, inc, "take", 4000);
    expect(out).toHaveLength(2);
    expect(out[1].at).toBe(500);
  });
});

describe("createTake", () => {
  it("sichert Roh-Events und quantisiert getrennt (nichts verloren)", () => {
    const t = createTake([ev(60, 110)], "take", 4000, { bpm: 120, strength: 1 });
    expect(t.quantized).toBe(true);
    expect(t.rawEvents[0].at).toBe(110);
    expect(t.events[0].at).toBe(125);
    expect(t.id).toMatch(/^take-/);
    expect(t.mode).toBe("take");
  });
  it("ohne Quantize bleiben die Originalzeiten", () => {
    const t = createTake([ev(60, 110)], "overdub", 4000);
    expect(t.quantized).toBe(false);
    expect(t.events[0].at).toBe(110);
    expect(t.rawEvents).toEqual(t.events);
  });
  it("wrapt überlaufende Zeiten in den Loop", () => {
    const t = createTake([ev(60, 4500)], "replace", 4000);
    expect(t.events[0].at).toBe(500);
  });
});
