// MUSCAL-Ecosystem P4 – PracticePassage-Logik (rein).
import { describe, expect, it } from "vitest";
import {
  defaultPassage, detectLoopWrap, fadeLevel, nextRampRate, normalizePassage,
} from "../practiceFeatures";

describe("normalizePassage", () => {
  it("kehrt um und prüft Mindestdauer", () => {
    expect(normalizePassage({ fromSec: 30, toSec: 10 })).toEqual({ fromSec: 10, toSec: 30 });
    expect(normalizePassage({ fromSec: 10, toSec: 10.05 })).toBeNull();
    expect(normalizePassage({ fromSec: -5, toSec: 10 })).toEqual({ fromSec: 0, toSec: 10 });
  });
});

describe("detectLoopWrap", () => {
  const p = { fromSec: 10, toSec: 30 };

  it("erkennt den Sprung Ende → Anfang als Wiederholung", () => {
    expect(detectLoopWrap(29.8, 10.2, p)).toBe(true);
  });

  it("normales Weiterlaufen ist keine Wiederholung", () => {
    expect(detectLoopWrap(20, 21, p)).toBe(false);
    expect(detectLoopWrap(5, 6, p)).toBe(false); // vor der Passage
  });

  it("Rücksprung vor die Passage zählt nicht", () => {
    expect(detectLoopWrap(29, 3, p)).toBe(false); // cur muss < toSec sein? nein: 3<30 → prüfe
  });
});

describe("nextRampRate", () => {
  it("steigt pro Wiederholung und cappt bei 1.0", () => {
    expect(nextRampRate(0, true)).toBe(0.8);
    expect(nextRampRate(4, true)).toBe(1.0);
    expect(nextRampRate(40, true)).toBe(1.0);
  });

  it("ohne Rampe immer 1.0", () => {
    expect(nextRampRate(7, false)).toBe(1);
  });
});

describe("fadeLevel & defaultPassage", () => {
  it("Fade erst ab der Ziel-Wiederholung, dann linear bis 0", () => {
    expect(fadeLevel(2, 4)).toBe(1);
    expect(fadeLevel(4, 4)).toBe(0.9);
    expect(fadeLevel(14, 4)).toBe(0);
  });

  it("Default-Passage: erste Section, sonst erste 16 s", () => {
    expect(defaultPassage([{ startSec: 30, endSec: 60 }], 120))
      .toEqual({ fromSec: 30, toSec: 60 });
    expect(defaultPassage([], 120)).toEqual({ fromSec: 0, toSec: 16 });
    expect(defaultPassage([], 8)).toEqual({ fromSec: 0, toSec: 8 });
  });
});
