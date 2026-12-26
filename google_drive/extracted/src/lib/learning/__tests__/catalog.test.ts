// MUSCAL Academy P5 – Katalog + ScoreResult-Helper (rein).
import { describe, expect, it } from "vitest";
import {
  ACADEMY_EXERCISES, exerciseById, pitchScoreResult, sequenceScoreResult,
} from "../catalog";
import { SCORE_PASS } from "../types";

describe("ACADEMY_EXERCISES (Katalog)", () => {
  it("IDs eindeutig, Titel/HowTo nicht leer, Instrumente gültig", () => {
    const ids = ACADEMY_EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const instruments = new Set(["piano", "guitar", "vocal", "drums", "sounddesign", "eartraining"]);
    for (const ex of ACADEMY_EXERCISES) {
      expect(ex.title.length).toBeGreaterThan(0);
      expect(ex.howTo.length).toBeGreaterThan(10);
      expect(instruments.has(ex.instrument)).toBe(true);
      expect(ex.level).toBeGreaterThanOrEqual(1);
      expect(["spielbar", "kern-da"]).toContain(ex.status);
    }
  });

  it("Kern-Übungen sind mit der bestehenden Engine verknüpft", () => {
    // Spielbare Übungen müssen auf scoreTiming/scorePitch/scoreSequence laufen
    const playable = ACADEMY_EXERCISES.filter((e) => e.status === "spielbar").map((e) => e.id);
    expect(playable).toEqual(expect.arrayContaining(["timing_beat", "pitch_match", "seq_memory"]));
    // Sound-Design ehrlich als „Kern da“ markiert (UI folgt separat)
    expect(exerciseById("sounddesign_recon")?.status).toBe("kern-da");
    expect(exerciseById("gibt-es-nicht")).toBeUndefined();
  });
});

describe("pitchScoreResult", () => {
  it("perfekte Übereinstimmung = bestanden, große Abweichung = 0", () => {
    const perfect = pitchScoreResult(440, 440);
    expect(perfect.total).toBe(100);
    expect(perfect.passed).toBe(true);

    const off = pitchScoreResult(440, 466.16); // +100 Cent
    expect(off.total).toBe(0);
    expect(off.passed).toBe(false);
    expect(off.feedback[0]).toContain("Cent daneben");
  });

  it("knapper Treffer nennt die Cent-Abweichung", () => {
    const r = pitchScoreResult(440, 442); // ~8 Cent → ~84 Punkte
    expect(r.total).toBeGreaterThan(SCORE_PASS);
    expect(r.passed).toBe(true);
    expect(r.feedback[0]).toMatch(/Cent daneben/);
    // ~20 Cent: innerhalb Toleranz, aber unter der Bestehensgrenze
    const close = pitchScoreResult(440, 445);
    expect(close.total).toBeGreaterThan(0);
    expect(close.passed).toBe(false);
  });
});

describe("sequenceScoreResult", () => {
  it("Längen-Abweichung wird ehrlich benannt", () => {
    const r = sequenceScoreResult(80, 5, 4);
    expect(r.passed).toBe(true);
    expect(r.feedback.join(" ")).toContain("4 statt 5");
  });

  it("voller Treffer ohne Längenfehler", () => {
    const r = sequenceScoreResult(100, 4, 4);
    expect(r.total).toBe(100);
    expect(r.feedback).toEqual(["Folge vollständig getroffen."]);
  });
});
