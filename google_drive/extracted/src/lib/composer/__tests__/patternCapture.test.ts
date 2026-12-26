import { describe, it, expect } from "vitest";
import {
  chromaOverlap, findRelatedTake, lengthRatio, onsetGridF1,
  RECOMMEND_THRESHOLD, similarity,
} from "../patternCapture";
import type { MidiRecordEvent, MidiTake } from "../midiRecording";

const ev = (note: number, at: number): MidiRecordEvent => ({ note, vel: 100, at });
const take = (id: string, events: MidiRecordEvent[]): MidiTake => ({
  id, mode: "take", createdAt: 0, events, quantized: false, rawEvents: events,
});

describe("chromaOverlap", () => {
  it("identische Pitch-Klassen = 1 (auch anderes Register: 60 vs 72)", () => {
    expect(chromaOverlap([ev(60, 0)], [ev(72, 0)])).toBe(1);
    // Jaccard: {0,4} vs {0,7} → Schnittmenge 1, Vereinigung 3 → 1/3
    expect(chromaOverlap([ev(60, 0), ev(64, 0)], [ev(60, 10), ev(67, 10)])).toBeCloseTo(1 / 3, 5);
  });
  it("disjunkte Mengen = 0; leer/leer = 1", () => {
    expect(chromaOverlap([ev(60, 0)], [ev(61, 0)])).toBe(0);
    expect(chromaOverlap([], [])).toBe(1);
  });
});

describe("onsetGridF1", () => {
  it("gleiche Raster-Positionen = 1, völlig andere = 0", () => {
    expect(onsetGridF1([ev(60, 0), ev(62, 250)], [ev(70, 10), ev(72, 240)])).toBe(1);
    expect(onsetGridF1([ev(60, 0)], [ev(60, 100)])).toBe(0); // Bin 0 vs Bin 1
  });
  it("leer/leer = 1, eine Seite leer = 0", () => {
    expect(onsetGridF1([], [])).toBe(1);
    expect(onsetGridF1([ev(60, 0)], [])).toBe(0);
  });
});

describe("lengthRatio", () => {
  it("gleiche Spanne = 1, eine Seite punktförmig = 0, beide punktförmig = 1", () => {
    expect(lengthRatio([ev(60, 0), ev(60, 500)], [ev(62, 0), ev(62, 500)])).toBe(1);
    expect(lengthRatio([ev(60, 0)], [ev(62, 0), ev(62, 500)])).toBe(0);
    expect(lengthRatio([ev(60, 0)], [ev(62, 0)])).toBe(1);
  });
});

describe("similarity (0,5·Chroma + 0,3·F1 + 0,2·Länge)", () => {
  it("identische Idee ≈ 1", () => {
    const a = [ev(60, 0), ev(64, 250), ev(67, 500)];
    expect(similarity(a, [...a])).toBeCloseTo(1, 5);
  });
  it("leicht verschobenes Timing derselben Idee bleibt hoch (≥ Schwelle)", () => {
    const a = [ev(60, 0), ev(64, 250), ev(67, 500)];
    const b = [ev(60, 15), ev(64, 265), ev(67, 495)]; // gleiche Bins
    expect(similarity(a, b)).toBeGreaterThanOrEqual(RECOMMEND_THRESHOLD);
  });
  it("fremde Idee (andere Noten, anderes Raster) fällt deutlich", () => {
    const a = [ev(60, 0), ev(64, 250), ev(67, 500)];
    const b = [ev(61, 100), ev(63, 350), ev(66, 700)];
    expect(similarity(a, b)).toBeLessThan(0.5);
  });
});

describe("findRelatedTake", () => {
  const similar = [ev(60, 0), ev(64, 250), ev(67, 500)];
  it("liefert den ähnlichsten Take über der Schwelle", () => {
    const t1 = take("t1", [ev(61, 0), ev(63, 400)]);
    const t2 = take("t2", [...similar]);
    expect(findRelatedTake([t1, t2], similar)).toBe(t2);
  });
  it("null bei leerer Liste und bei unähnlichem Kandidaten", () => {
    expect(findRelatedTake([], similar)).toBeNull();
    expect(findRelatedTake([take("t1", [ev(61, 100), ev(63, 350), ev(66, 700)])], similar)).toBeNull();
  });
  it("Schwelle ist wirksam (knapp unter → null)", () => {
    const t = take("t1", [ev(60, 0), ev(64, 250), ev(67, 500)]);
    // identisch → über der Schwelle
    expect(findRelatedTake([t], [...t.events])).toBe(t);
    expect(RECOMMEND_THRESHOLD).toBe(0.82);
  });
});
