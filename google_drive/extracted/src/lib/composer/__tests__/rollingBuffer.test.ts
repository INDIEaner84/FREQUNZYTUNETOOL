import { describe, it, expect } from "vitest";
import { RollingMidiBuffer } from "../rollingBuffer";

describe("RollingMidiBuffer (B1 · Retrospective Capture)", () => {
  it("sammelt immer und begrenzt die Größe über die Kapazität", () => {
    const b = new RollingMidiBuffer({ capacity: 3, windowMs: 60_000 });
    for (let i = 0; i < 5; i++) b.push(60 + i, 100, 1000 + i);
    expect(b.size).toBe(3);
    // die ältesten zwei sind raus
    const kept = b.keepLastMs(60_000, 2000);
    expect(kept.map((e) => e.note)).toEqual([62, 63, 64]);
  });

  it("Fenster (windowMs) verwirft alte Events zeitbasiert", () => {
    const b = new RollingMidiBuffer({ capacity: 100, windowMs: 1000 });
    b.push(60, 90, 0); // fällt bei now=5000 raus
    b.push(61, 90, 4500);
    expect(b.size).toBe(1);
    const kept = b.keepLastMs(1000, 5000);
    expect(kept.map((e) => e.note)).toEqual([61]);
  });

  it("keepLastMs liefert relative at-Werte (erstes Event = 0)", () => {
    const b = new RollingMidiBuffer();
    b.push(60, 100, 10_000);
    b.push(64, 100, 10_125);
    b.push(67, 100, 10_300);
    const kept = b.keepLastMs(2000, 10_400);
    expect(kept.map((e) => e.at)).toEqual([0, 125, 300]);
    expect(kept.map((e) => e.note)).toEqual([60, 64, 67]);
    expect(kept[1].vel).toBe(100);
  });

  it("keepLastMs schneidet am Cutoff ab (nur Fensterinhalt)", () => {
    const b = new RollingMidiBuffer();
    b.push(40, 80, 0); // vor cutoff1000 → raus
    b.push(50, 80, 1200); // innerhalb
    b.push(52, 80, 1800); // innerhalb
    const kept = b.keepLastMs(1000, 2000); // cutoff 1000
    expect(kept.map((e) => e.note)).toEqual([50, 52]);
    expect(kept.map((e) => e.at)).toEqual([0, 600]);
  });

  it("leeres Fenster → [] (Keep ohne Eingabe scheitert ehrlich)", () => {
    const b = new RollingMidiBuffer();
    expect(b.keepLastMs(5000, 10_000)).toEqual([]);
    b.push(60, 100, 0);
    expect(b.keepLastMs(1000, 10_000)).toEqual([]); // Event ist zu alt
  });

  it("clear() leert den Buffer", () => {
    const b = new RollingMidiBuffer();
    b.push(60, 100, 100);
    expect(b.size).toBe(1);
    b.clear();
    expect(b.size).toBe(0);
    expect(b.keepLastMs(1000, 200)).toEqual([]);
  });
});
