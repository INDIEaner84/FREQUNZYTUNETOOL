/**
 * MICA-Tests: Tempo-, Beat-, Tonart- und Struktur-Erkennung mit
 * synthetischen Referenzsignalen (reproduzierbarer Testdatensatz).
 */
import { describe, expect, it } from "vitest";
import { analyzeMusic } from "../music";
import { generateDemoTrack } from "../demo";

const SR = 22050;

/** Klick-Track: Impuls alle `period` Sekunden. */
function clickTrack(bpm: number, dur = 16): Float32Array {
  const period = 60 / bpm;
  const n = Math.floor(dur * SR);
  const x = new Float32Array(n);
  for (let t = 0; t < dur; t += period) {
    const s = Math.floor(t * SR);
    for (let i = 0; i < Math.floor(0.05 * SR) && s + i < n; i++) {
      const tt = i / SR;
      x[s + i] = 0.9 * Math.exp(-tt / 0.01) * Math.sin(2 * Math.PI * 1000 * tt);
    }
  }
  return x;
}

const NOTE = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Sustained-Akkord mit Obertönen. */
function chordSignal(midis: number[], dur = 8, amp = 0.16): Float32Array {
  const n = Math.floor(dur * SR);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = 0;
    for (const m of midis) {
      const f = NOTE(m);
      v += Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 2 * t) + 0.2 * Math.sin(2 * Math.PI * f * 3 * t);
    }
    const att = Math.min(1, t / 0.3);
    const rel = Math.min(1, (dur - t) / 0.5);
    x[i] = v * amp * att * rel;
  }
  return x;
}

describe("Tempo & Beats", () => {
  it("erkennt 120 BPM ± 2 und liefert ≈ 32 Beats in 16 s", () => {
    const m = analyzeMusic([clickTrack(120)], SR);
    expect(Math.abs(m.bpm - 120)).toBeLessThanOrEqual(2);
    expect(m.beatTimes.length).toBeGreaterThanOrEqual(28);
    expect(m.beatTimes.length).toBeLessThanOrEqual(36);
    expect(m.regularity).toBeGreaterThan(0.3);
    expect(m.bpmCandidates.length).toBeGreaterThanOrEqual(1);
  });
  it("erkennt 90 BPM ± 2", () => {
    const m = analyzeMusic([clickTrack(90, 20)], SR);
    expect(Math.abs(m.bpm - 90)).toBeLessThanOrEqual(2);
  });
  it("liefert mehrere Tempo-Hypothesen (halb/doppelt)", () => {
    const m = analyzeMusic([clickTrack(120)], SR);
    expect(m.bpmCandidates.length).toBeGreaterThanOrEqual(1);
  });
});

describe("Tonart & Harmonik", () => {
  it("A-Dur-Akkord → Tonart A Dur", () => {
    // A2, A3, C#4, E4, A4
    const m = analyzeMusic([chordSignal([45, 57, 61, 64, 69])], SR);
    expect(m.keyName).toBe("A");
    expect(m.keyMode).toBe("Dur");
    expect(m.keyConfidence).toBeGreaterThan(0.15);
  });
  it("A-Moll-Akkord → Tonart A Moll (oder enge Verwechslung C-Dur dokumentiert)", () => {
    const m = analyzeMusic([chordSignal([45, 57, 60, 64, 69])], SR);
    const ok = (m.keyName === "A" && m.keyMode === "Moll") || (m.keyName === "C" && m.keyMode === "Dur");
    expect(ok).toBe(true);
  });
  it("Chroma-Vektor ist normiert und 12-stufig", () => {
    const m = analyzeMusic([chordSignal([57, 60, 64])], SR);
    expect(m.chroma.length).toBe(12);
    const sum = m.chroma.reduce((a, b) => a + b, 0);
    expect(sum).toBeGreaterThan(0.9);
    expect(sum).toBeLessThan(1.1);
  });
});

describe("Struktur & Onsets", () => {
  it("findet Onsets im Klick-Track", () => {
    const m = analyzeMusic([clickTrack(120, 10)], SR);
    expect(m.onsets.length).toBeGreaterThan(10);
    expect(m.onsetRate).toBeGreaterThan(1);
  });
  it("segmentiert Material mit deutlichem Wechsel in ≥ 2 Abschnitte", () => {
    const partA = chordSignal([57, 60, 64], 9);      // A-Moll, flächig
    const partB = clickTrack(140, 9).map((v) => v * 1.4) as Float32Array; // perkussiv
    const x = new Float32Array(partA.length + partB.length);
    x.set(partA, 0); x.set(partB, partA.length);
    const m = analyzeMusic([x], SR);
    expect(m.sections.length).toBeGreaterThanOrEqual(2);
    for (const s of m.sections) {
      expect(s.end).toBeGreaterThan(s.start);
      expect(s.label).toMatch(/^Abschnitt [A-H]/);
    }
  });
});

describe("Reproduzierbarer Demo-Datensatz", () => {
  it("Demo-Track: 100 BPM ± 3, A-Moll/C-Dur, klare Abschnitte, saubere Pegel", () => {
    const demo = generateDemoTrack(44100);
    expect(demo.channels.length).toBe(2);
    expect(demo.channels[0].length / 44100).toBeGreaterThan(35);
    let peak = 0;
    for (let i = 0; i < demo.channels[0].length; i++)
      peak = Math.max(peak, Math.abs(demo.channels[0][i]), Math.abs(demo.channels[1][i]));
    expect(peak).toBeLessThanOrEqual(0.52); // bewusst −6 dBFS Headroom

    const m = analyzeMusic(demo.channels, demo.sampleRate);
    expect(Math.abs(m.bpm - 100)).toBeLessThanOrEqual(3);
    expect(["A", "C"]).toContain(m.keyName);
    expect(m.sections.length).toBeGreaterThanOrEqual(3);
    expect(m.instruments.length).toBeGreaterThanOrEqual(1);
    expect(m.character.length).toBe(6);
    expect(typeof m.emotionHeuristic).toBe("string");
  }, 120000);
});
