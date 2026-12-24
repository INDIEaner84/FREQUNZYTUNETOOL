/**
 * Tests für die Band-/Center-Stem-Trennung.
 * Geprüft wird, wohin ein bekanntes Sinussignal wandert – keine Hörprobe, sondern Messung.
 */
import { describe, expect, it } from "vitest";
import { splitStems, stemRms } from "../stems";

const SR = 48000;

function sine(freq: number, seconds = 0.5, amp = 0.5): Float32Array {
  const out = new Float32Array(Math.round(SR * seconds));
  for (let i = 0; i < out.length; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR);
  return out;
}

describe("Band-/Center-Stems", () => {
  it("legt 50 Hz ins Tiefband", () => {
    const s = splitStems([sine(50), sine(50)], SR);
    const bass = stemRms(s.bass), mid = stemRms(s.mid), high = stemRms(s.high);
    expect(bass).toBeGreaterThan(0.3);
    expect(bass).toBeGreaterThan(mid * 20);
    expect(bass).toBeGreaterThan(high * 100);
  });

  it("legt 1 kHz in die Mitten", () => {
    const s = splitStems([sine(1000), sine(1000)], SR);
    const mid = stemRms(s.mid);
    expect(mid).toBeGreaterThan(stemRms(s.bass) * 50);
    expect(mid).toBeGreaterThan(stemRms(s.high) * 20);
  });

  it("legt 10 kHz in die Höhen", () => {
    const s = splitStems([sine(10000), sine(10000)], SR);
    expect(stemRms(s.high)).toBeGreaterThan(stemRms(s.mid) * 10);
    expect(stemRms(s.high)).toBeGreaterThan(stemRms(s.bass) * 1000);
  });

  it("erkennt die Phantommitte (identische Kanäle) korrekt", () => {
    const s = splitStems([sine(440), sine(440)], SR);
    expect(stemRms(s.center)).toBeGreaterThan(0.3);
    expect(stemRms(s.side)).toBeLessThan(1e-6);
  });

  it("erkennt Gegentakt-Signale korrekt (kein Center, alles Seite)", () => {
    const l = sine(440);
    const r = new Float32Array(l.length);
    for (let i = 0; i < l.length; i++) r[i] = -l[i];
    const s = splitStems([l, r], SR);
    expect(stemRms(s.center)).toBeLessThan(1e-6);
    expect(stemRms(s.side)).toBeGreaterThan(0.3);
  });

  it("behält Mono-Material ehrlich mono (kein Seitenanteil)", () => {
    const s = splitStems([sine(440)], SR);
    expect(s.bass.length).toBe(1);
    expect(stemRms(s.side)).toBe(0);
    expect(stemRms(s.center)).toBeGreaterThan(0.3);
  });

  it("liefert für leere Eingaben leere, aber stabile Ergebnisse", () => {
    const s = splitStems([], SR);
    expect(s.bass[0].length).toBe(0);
    expect(stemRms(s.bass)).toBe(0);
  });

  it("ist deterministisch", () => {
    const a = splitStems([sine(220), sine(660)], SR);
    const b = splitStems([sine(220), sine(660)], SR);
    expect(Array.from(a.bass[0].slice(0, 128))).toEqual(Array.from(b.bass[0].slice(0, 128)));
  });

  it("hat bei geglättetem Rauschen eine plausible Summen-Energie", () => {
    // Band-Summe ≈ Ausgangssignal (LR4-Bänder sind phasenkompensiert, kleine Abweichung erlaubt)
    const l = sine(300), r = sine(300);
    const s = splitStems([l, r], SR);
    const sum = new Float32Array(l.length);
    for (const stem of [s.bass[0], s.mid[0], s.high[0]]) {
      for (let i = 0; i < sum.length; i++) sum[i] += stem[i];
    }
    const err = stemRms([sum]) / stemRms([l]);
    expect(err).toBeGreaterThan(0.8);
    expect(err).toBeLessThan(1.25);
  });
});
