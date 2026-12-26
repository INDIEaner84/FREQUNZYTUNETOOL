/**
 * MUSCAL Music Learning Engine – Tests (reine Logik, keine UI).
 */
import { describe, expect, it } from "vitest";
import {
  adaptiveNextLevel, aggregateScore, applyAttempt, initialProgress,
  midiToHz, scorePitch, scoreSequence, scoreTiming,
} from "@/lib/learning/engine";
import {
  checkParams, scoreReconstruction, spectralDistanceDb, type SynthParams,
} from "@/lib/learning/reconstruction";
import { SCORE_PASS, type LearningState } from "@/lib/learning/types";

describe("Learning Engine – Scoring-Primitiven", () => {
  it("scoreTiming delegiert an die bestehende evaluateRhythmTap-Quelle", () => {
    expect(scoreTiming(10)).toMatchObject({ rating: "Perfekt", points: 100, direction: "exakt" });
    expect(scoreTiming(-50)).toMatchObject({ rating: "Gut", points: 65, direction: "zu früh" });
    expect(scoreTiming(90)).toMatchObject({ rating: "Knapp", points: 30, direction: "zu spät" });
    expect(scoreTiming(400).points).toBe(0);
  });

  it("scorePitch: linear von 100 (exakt) bis 0 (jenseits der Toleranz)", () => {
    expect(scorePitch(440, 440)).toBe(100);
    expect(scorePitch(440, 440 * Math.pow(2, 25 / 1200))).toBe(50); // 25 ct bei 50 ct Toleranz
    expect(scorePitch(440, 440 * Math.pow(2, 60 / 1200))).toBe(0);  // 60 ct > 50 ct
    expect(scorePitch(0, 440)).toBe(0); // ungueltige Eingabe ehrlich 0
    expect(midiToHz(69)).toBeCloseTo(440, 6);
    expect(midiToHz(81)).toBeCloseTo(880, 6);
  });

  it("scoreSequence bewertet Treffer + Längenabweichung", () => {
    expect(scoreSequence([60, 62, 64], [60, 62, 64])).toBe(100);
    expect(scoreSequence([60, 62, 64], [60, 63, 64])).toBe(67); // 2/3 Treffer
    expect(scoreSequence([60, 62, 64], [60, 62])).toBe(67);      // zu kurz bestraft
    expect(scoreSequence([60], [])).toBe(0);
    expect(scoreSequence([], [])).toBe(0);
    expect(scoreSequence([60, 64], [60, 65], 1)).toBe(100);       // Toleranz ±1 Halbton
  });

  it("aggregateScore: Gewichtung, Bestehensgrenze, konkretes Feedback", () => {
    const ok = aggregateScore({ timing: 90, pitch: 85 });
    expect(ok.total).toBe(88);
    expect(ok.passed).toBe(true);
    expect(ok.feedback).toEqual(["Alle Kriterien bestanden."]);

    const weak = aggregateScore({ timing: 40, pitch: 90 }, { timing: 3, pitch: 1 }, { timing: "Timing", pitch: "Tonhöhe" });
    expect(weak.passed).toBe(false);
    expect(weak.feedback.join(" ")).toContain("Timing: 40/100");

    expect(aggregateScore({}).passed).toBe(false);
    expect(SCORE_PASS).toBe(70);
  });

  it("adaptiveNextLevel: Aufstieg ab ø80, Abstieg unter ø50, sonst halten", () => {
    expect(adaptiveNextLevel(3, [90, 95, 85, 100, 80])).toBe(4);
    expect(adaptiveNextLevel(3, [40, 30, 50, 20, 45])).toBe(2);
    expect(adaptiveNextLevel(3, [80, 70, 60, 55, 50])).toBe(3);
    expect(adaptiveNextLevel(1, [10, 10, 10, 10, 10])).toBe(1); // clamp unten
    expect(adaptiveNextLevel(10, [100, 100, 100, 100, 100])).toBe(10); // clamp oben
    expect(adaptiveNextLevel(3, [90, 90])).toBe(3); // Fenster noch nicht voll
  });
});

describe("Learning Engine – Fortschritt", () => {
  it("applyAttempt: Bestwert, Streak, Level-Wachstum, unveränderlicher State", () => {
    const meta = { id: "piano-intervals-1", level: 3 };
    let state: LearningState = { progress: {} };
    state = applyAttempt(state, meta, 85, [], 1000);
    let rec = state.progress[meta.id];
    expect(rec).toMatchObject({ attempts: 1, bestScore: 85, streak: 1, level: 3 });

    // zweiter Versuch schlechter: Bestwert bleibt, Streak fällt
    state = applyAttempt(state, meta, 40, [85], 2000);
    rec = state.progress[meta.id];
    expect(rec.attempts).toBe(2);
    expect(rec.bestScore).toBe(85);
    expect(rec.lastScore).toBe(40);
    expect(rec.streak).toBe(0);

    // Level-Aufstieg erst wenn das Fenster (5 Versuche) voll ist
    let s2: LearningState = { progress: { ex: initialProgress("ex", 2) } };
    for (let i = 0; i < 4; i++) s2 = applyAttempt(s2, { id: "ex", level: 2 }, 90, []);
    expect(s2.progress.ex.level).toBe(2); // Fenster unvollständig → halten
    s2 = applyAttempt(s2, { id: "ex", level: 2 }, 90, [90, 90, 90, 90]);
    expect(s2.progress.ex.level).toBe(3); // ø90 über 5 → +1 Stufe
    expect(s2.progress.ex.attempts).toBe(5);
  });
});

describe("Sound-Design-Rekonstruktion (Syntorial-Kern)", () => {
  const target: SynthParams = {
    oscType: "saw", frequencyHz: 440, detuneCents: 7, cutoffHz: 1200,
    resonance: 0.6, attackMs: 10, decayMs: 200, sustain: 0.7, releaseMs: 300,
    lfoRateHz: 5, lfoDepth: 0.3,
  };

  it("spectralDistanceDb: identische Spektren = 0 dB, Verschiebung messbar", () => {
    const ref = [0, -6, -12, -18];
    expect(spectralDistanceDb(ref, ref)).toBe(0);
    expect(spectralDistanceDb(ref, [0, -6, -12, -30])).toBeCloseTo(3, 5);
    expect(spectralDistanceDb([], [])).toBe(100); // keine Daten = keine Übereinstimmung
  });

  it("checkParams erkennt pro Regler Soll/Ist (Wunsch: welche stimmen)", () => {
    const perfect = checkParams(target, { ...target });
    expect(perfect.every((c) => c.ok)).toBe(true);
    expect(perfect.find((c) => c.key === "cutoffHz")?.score).toBe(100);

    const off = checkParams(target, { ...target, cutoffHz: 600, oscType: "square" });
    const cutoff = off.find((c) => c.key === "cutoffHz")!;
    expect(cutoff.ok).toBe(false);
    expect(cutoff.target).toBe(1200);
    expect(cutoff.actual).toBe(600);
    expect(cutoff.score).toBeLessThan(100);
    expect(off.find((c) => c.key === "oscType")?.ok).toBe(false);
    // unveränderte Parameter bleiben grün
    expect(off.find((c) => c.key === "attackMs")?.ok).toBe(true);
  });

  it("scoreReconstruction kombiniert Spektral (40) + Parameter (60) mit Messwert", () => {
    const ref = [0, -6, -12];
    const near = scoreReconstruction(ref, [0, -6.5, -12], target, { ...target });
    expect(near.parts.parameters).toBe(100);
    expect(near.parts.spectral).toBeGreaterThan(95);
    expect(near.meanAbsDiffDb).toBeCloseTo(0.17, 1);

    const far = scoreReconstruction(ref, [-30, -30, -30], target, { ...target, cutoffHz: 100, oscType: "square" });
    expect(far.parts.spectral).toBeLessThan(30);
    expect(far.parts.parameters).toBeLessThan(100);
    expect(far.checks).toHaveLength(11);
  });
});
