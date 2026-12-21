import { describe, it, expect } from "vitest";
import { deriveAutoCues, type Section } from "../music";

const sec = (start: number, rmsDb: number, onsetRate = 1): Section => ({
  start, end: start + 16, label: `Abschnitt`, cluster: 0, occurrences: 1,
  rmsDb, centroid: 0, onsetRate,
});

describe("deriveAutoCues (Owner: Auto-Cues seltener – nur deutliche Sprünge)", () => {
  it("leere Sections → einziger Start-Cue", () => {
    expect(deriveAutoCues([], 1.5)).toEqual([{ label: "Start", timeSec: 1.5 }]);
  });

  it("nur flache Energie → nur der Intro-Cue", () => {
    const cues = deriveAutoCues([sec(0, -14), sec(16, -13.5), sec(32, -14.2), sec(48, -13.8)]);
    expect(cues).toHaveLength(1);
    expect(cues[0].label).toBe("Intro");
  });

  it("Energiesprung ≥3 dB → Cue am Abschnittsanfang (gekippt: +2,5 dB reicht nicht)", () => {
    const cues = deriveAutoCues([sec(0, -16), sec(16, -11.5), sec(48, -14)]);
    expect(cues.map((c) => c.label)).toEqual(["Intro", "Part 1"]);
    expect(cues[1].timeSec).toBe(16);

    const flat = deriveAutoCues([sec(0, -16), sec(16, -13.5), sec(48, -14)]);
    expect(flat).toHaveLength(1);
  });

  it("Onset-Rate-Sprung ≥40 % allein reicht auch", () => {
    const cues = deriveAutoCues([sec(0, -14, 0.5), sec(32, -14, 1.3)]);
    expect(cues.map((c) => c.label)).toEqual(["Intro", "Part 1"]);
  });

  it("Mindestabstand 8 s: zu dichter Sprung wird übersprungen, späterer nachgeholt", () => {
    const cues = deriveAutoCues([
      sec(0, -16), sec(10, -10), // Sprung bei 10 s → ok (≥8 s nach Intro)
      sec(12, -4), // nur 2 s nach Part 1 → übersprungen
      sec(24, 2), // 14 s nach Part 1 → geholt
    ]);
    expect(cues.map((c) => c.timeSec)).toEqual([0, 10, 24]);
    expect(cues.map((c) => c.label)).toEqual(["Intro", "Part 1", "Part 2"]);
  });

  it("maximal 3 Cues trotz vieler Sprünge", () => {
    const cues = deriveAutoCues([
      sec(0, -20), sec(16, -14), sec(32, -8),
      sec(48, -2), sec(64, 4), sec(80, 10),
    ]);
    expect(cues).toHaveLength(3);
    expect(cues.map((c) => c.label)).toEqual(["Intro", "Part 1", "Part 2"]);
  });

  it("startSec (Stille-Schwelle) wird als Untergrenze respektiert", () => {
    const cues = deriveAutoCues([sec(0, -16), sec(2, -10)], 5);
    expect(cues[0].timeSec).toBe(5);
    expect(cues).toHaveLength(1); // Part bei 2 s < startSec → verworfen
  });
});
