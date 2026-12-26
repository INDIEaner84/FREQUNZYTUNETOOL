/**
 * Phase 3 DJ-Pult – Waveform-View, Snap-to-Beat, Abschnitts-Konfidenz.
 */
import { describe, it, expect } from "vitest";
import {
  sectionConfidence, snapToBeat, viewSeekSec, waveformView,
} from "../deckFeatures";

describe("waveformView (Zoom 1×–16×, playhead-zentriert)", () => {
  it("zoom 1 = ganze Wellenform", () => {
    const v = waveformView(200, 50, 1);
    expect(v).toEqual({ startSec: 0, endSec: 200, zoom: 1 });
  });

  it("zoom 4 = 50-s-Fenster, zentriert und am Rand geclamped", () => {
    const mid = waveformView(200, 100, 4);
    expect(mid.startSec).toBeCloseTo(75, 5);
    expect(mid.endSec).toBeCloseTo(125, 5);
    const nearStart = waveformView(200, 5, 4); // Fenster würde vor 0 ragen
    expect(nearStart.startSec).toBe(0);
    expect(nearStart.endSec).toBe(50);
    const nearEnd = waveformView(200, 198, 4);
    expect(nearEnd.endSec).toBe(200);
  });

  it("Zoom wird auf 1–16 gerundet; ungültige Dauer → 0-Fenster", () => {
    expect(waveformView(200, 10, 99).zoom).toBe(16);
    expect(waveformView(200, 10, 0).zoom).toBe(1);
    expect(waveformView(0, 0, 4)).toEqual({ startSec: 0, endSec: 0, zoom: 1 });
  });

  it("viewSeekSec mappt Fraktionen präzise (0, 0.5, 1)", () => {
    const v = waveformView(200, 100, 4); // 75..125
    expect(viewSeekSec(v, 0)).toBeCloseTo(75, 5);
    expect(viewSeekSec(v, 0.5)).toBeCloseTo(100, 5);
    expect(viewSeekSec(v, 1)).toBeCloseTo(125, 5);
    expect(viewSeekSec(v, -3)).toBeCloseTo(75, 5); // geclamped
    expect(viewSeekSec(v, 9)).toBeCloseTo(125, 5);
  });
});

describe("snapToBeat (beatgenaues Seeking)", () => {
  it("rundet auf den nächsten Schlag bei gegebenem BPM", () => {
    const beat = 60 / 124; // ≈ 0.48387 s
    expect(snapToBeat(0.5, 124)).toBeCloseTo(beat, 5);
    expect(snapToBeat(0.2, 124)).toBeCloseTo(0, 5);
    expect(snapToBeat(beat * 2 + 0.1, 124)).toBeCloseTo(beat * 2, 5);
  });

  it("Grid-Offset verschiebt das Raster; ungültiger BPM → unverändert", () => {
    expect(snapToBeat(0.3, 120, 0.1)).toBeCloseTo(0.1, 5); // rel 0.2/0.5=0.4 → round 0 → 0.1 + 0
    expect(snapToBeat(0.4, 120, 0.1)).toBeCloseTo(0.6, 5); // rel 0.3/0.5=0.6 → round 1 → 0.1+0.5
    expect(snapToBeat(12.34, 0)).toBe(12.34);
    expect(snapToBeat(12.34, Number.NaN)).toBe(12.34);
  });
});

describe("sectionConfidence (Heuristik, kein ML)", () => {
  const seg = (rmsDb: number, onsetRate: number) => ({ rmsDb, onsetRate });

  it("erstes Segment ohne Vergleich = Basis 0.55", () => {
    expect(sectionConfidence(seg(-20, 1), null)).toBe(0.55);
  });

  it("große Energie- und Onset-Sprünge heben die Konfidenz, kein Sprung = Basis", () => {
    const base = sectionConfidence(seg(-20, 2), seg(-20, 2));
    const jump = sectionConfidence(seg(-14, 5), seg(-20, 2));
    expect(base).toBeCloseTo(0.55, 5);
    expect(jump).toBeGreaterThan(base);
    expect(jump).toBeLessThanOrEqual(1);
  });

  it("clamped auf 0..1 (auch bei absurd großen Sprüngen)", () => {
    expect(sectionConfidence(seg(50, 999), seg(-80, 0.001))).toBe(1);
    // negative Differenzen dürfen nicht unter 0 fallen
    expect(sectionConfidence(seg(-80, 0), seg(-20, 5))).toBeGreaterThanOrEqual(0);
  });
});

describe("Konsolidierung D: parseCamelotCode (Übergangsobjekte)", () => {
  it("parst gültige Codes und verneint ungültige", async () => {
    const { parseCamelotCode } = await import("../djmix");
    expect(parseCamelotCode("12A")).toEqual({ num: 12, letter: "A", code: "12A" });
    expect(parseCamelotCode(" 8b ")).toEqual({ num: 8, letter: "B", code: "8B" });
    expect(parseCamelotCode("0A")).toBeNull();
    expect(parseCamelotCode("13B")).toBeNull();
    expect(parseCamelotCode("C")).toBeNull();
    expect(parseCamelotCode("")).toBeNull();
  });

  it("camelotDistance auf Distanz aus Code-Kette", async () => {
    const { parseCamelotCode, camelotDistance } = await import("../djmix");
    const a = parseCamelotCode("8A")!;
    const b = parseCamelotCode("9A")!;
    expect(camelotDistance(a, a)).toBe(0);
    expect(camelotDistance(a, b)).toBeGreaterThanOrEqual(0);
  });
});
