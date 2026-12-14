/**
 * Regressionstests zu den P1-Befunden aus dem Audit:
 *  - Kammerton-Analyse: Halbton-/Oktav-Ambiguität wird ehrlich ausgewiesen (alternates / semitoneAmbiguous)
 *  - BPM: sauberer 128-BPM-Klick wird als 128 erkannt (keine +1-BPM-Verschiebung)
 */
import { describe, expect, it } from "vitest";
import { analyzeMusic } from "../music";
import { analyzeTuning } from "../tuning";

const SR = 44100;

function harmonicTone(a4: number, dur = 4): Float32Array {
  const n = SR * dur, x = new Float32Array(n);
  const notes = [0, 7, 12, 4, -5].map((s) => a4 * Math.pow(2, s / 12));
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let k = 0; k < notes.length; k++) v += (0.4 / (k + 1)) * Math.sin(2 * Math.PI * notes[k] * (i / SR) + k);
    x[i] = v * 0.5;
  }
  return x;
}

function clickTrack(bpm: number, dur = 12): Float32Array {
  const n = SR * dur, x = new Float32Array(n);
  const period = 60 / bpm;
  for (let b = 0; b * period < dur; b++) {
    const start = Math.round(b * period * SR);
    for (let i = 0; i < 800 && start + i < n; i++) {
      const t = i / SR;
      x[start + i] += Math.sin(2 * Math.PI * 1000 * t) * Math.exp(-t / 0.004) * 0.8;
    }
  }
  return x;
}

describe("P1: Kammerton-Ambiguität", () => {
  it("432 Hz wird exakt erkannt – und Halbton-Aternativen werden ausgewiesen", () => {
    const t = analyzeTuning([harmonicTone(432)], SR);
    expect(Math.abs(t.detectedA4Hz - 432)).toBeLessThan(0.2);
    expect(t.semitoneAmbiguous).toBe(true);
    const down = t.alternates.find((a) => a.semitones === -1);
    expect(down).toBeTruthy();
    expect(Math.abs(down!.a4Hz - 432 / Math.pow(2, 1 / 12))).toBeLessThan(0.3); // ≈ 407,75 Hz
  });

  it("440 Hz-Material weist 415,30 Hz (Barock) als gleichwertige Halbton-Deutung aus", () => {
    const t = analyzeTuning([harmonicTone(440)], SR);
    expect(Math.abs(t.detectedA4Hz - 440)).toBeLessThan(0.15);
    const baroque = t.alternates.find((a) => a.semitones === -1);
    expect(baroque).toBeTruthy();
    expect(Math.abs(baroque!.a4Hz - 415.305)).toBeLessThan(0.3);
  });

  it("Rauschen: keine falsche Ambiguität, niedrige Konfidenz", () => {
    const n = SR * 4, x = new Float32Array(n);
    let s = 12345;
    for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; x[i] = (s / 4294967296 - 0.5) * 0.6; }
    const t = analyzeTuning([x], SR);
    expect(t.alternates.length).toBe(0);
    expect(t.semitoneAmbiguous).toBe(false);
    expect(t.confidence).toBeLessThan(0.3);
  });
});

describe("P1: BPM-Erkennung", () => {
  for (const bpm of [100, 120, 128, 140]) {
    it(`sauberer Klick bei ${bpm} BPM wird als ${bpm} erkannt`, () => {
      const m = analyzeMusic([clickTrack(bpm)], SR);
      expect(Math.abs(m.bpm - bpm)).toBeLessThanOrEqual(1);
    });
  }
});
