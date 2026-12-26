/**
 * Audit 2026-12-24, Teil B/D – DSP-Nachweise am gerenderten Signal:
 *  - Neutral/transparent verstärkt nicht und verändert das Signal nicht,
 *  - der Limiter ist wirklich separat schaltbar,
 *  - Clipping entsteht nur, wenn Gain ohne Limiter anliegt, und wird erkannt,
 *  - Einstellungen verändern den Klang messbar (keine Attrappen),
 *  - das Original-Array bleibt unverändert.
 */
import { describe, expect, it } from "vitest";
import { analyzeAudio } from "../analysis";
import { runMastering } from "../render";
import { buildChain, NEUTRAL_CHAIN } from "../rules";
import { TRANSPARENT_CHAIN, clippingReport, cloneChain } from "../gainStaging";

const SR = 44100;

function sine(seconds: number, freq = 1000, amp = 0.5): Float32Array[] {
  const n = Math.round(seconds * SR);
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = Math.sin((2 * Math.PI * freq * i) / SR) * amp;
    l[i] = v;
    r[i] = v;
  }
  return [l, r];
}

const maxAbs = (channels: Float32Array[]): number =>
  channels.reduce((m, c) => c.reduce((mm, v) => Math.max(mm, Math.abs(v)), m), 0);

const rmsDb = (channels: Float32Array[]): number => {
  let sum = 0;
  let n = 0;
  for (const c of channels) { for (const v of c) { sum += v * v; n++; } }
  return 10 * Math.log10(sum / n);
};

describe("Signalneutralität im Renderer", () => {
  it("transparente Kette gibt das Signal bitgleich zurück", async () => {
    const src = sine(0.25);
    const before = src.map((c) => new Float32Array(c));
    const out = await runMastering(src, SR, cloneChain(TRANSPARENT_CHAIN));
    for (let ch = 0; ch < src.length; ch++) {
      for (let i = 0; i < src[ch].length; i++) expect(out.channels[ch][i]).toBe(src[ch][i]);
      // Original bleibt unverändert (keine In-Place-Verarbeitung).
      expect(Array.from(src[ch])).toEqual(Array.from(before[ch]));
    }
    expect(out.nanFree).toBe(true);
  });

  it("Neutral-Profil erzeugt keinen Loudness-Zuwachs", async () => {
    const src = sine(0.3);
    const out = await runMastering(src, SR, buildChain("neutral", 70));
    expect(rmsDb(out.channels)).toBeCloseTo(rmsDb(src), 5);
    expect(maxAbs(out.channels)).toBeCloseTo(maxAbs(src), 5);
    expect(NEUTRAL_CHAIN.limiter.on).toBe(false);
  });

  it("Analyse allein verändert das Signal nicht (Messung ist neutral)", () => {
    const src = sine(0.2);
    const before = src.map((c) => new Float32Array(c));
    analyzeAudio(src, SR);
    expect(Array.from(src[0])).toEqual(Array.from(before[0]));
  });
});

describe("Limiter separat schaltbar", () => {
  it("hält mit Limiter das Ceiling ein", async () => {
    const chain = cloneChain(TRANSPARENT_CHAIN);
    chain.limiter = { ...chain.limiter, on: true, ceilingDb: -3, inputGainDb: 6 };
    const out = await runMastering(sine(0.5, 1000, 0.5), SR, chain);
    const a = analyzeAudio(out.channels, SR);
    expect(a.truePeakDb).toBeLessThanOrEqual(-2.8);
    expect(a.hardClipSamples).toBe(0);
    expect(clippingReport(a, -3).level).toBe("OK");
  });

  it("ohne Limiter entsteht aus demselben Gain echtes Clipping – und wird erkannt", async () => {
    const chain = cloneChain(TRANSPARENT_CHAIN);
    chain.limiter = { ...chain.limiter, on: false };
    chain.inputGainDb = 12;
    const out = await runMastering(sine(0.5, 1000, 0.5), SR, chain);
    expect(maxAbs(out.channels)).toBeGreaterThan(1);
    const a = analyzeAudio(out.channels, SR);
    expect(a.hardClipSamples).toBeGreaterThan(0);
    const report = clippingReport(a, -1);
    expect(report.level).toBe("KRITISCH");
    expect(report.hardClips).toBe(a.hardClipSamples);
  });
});

describe("Einstellungen verändern den Klang nachweislich", () => {
  it("Output-Gain ändert den Pegel messbar und berechenbar", async () => {
    const src = sine(0.2);
    const chain = cloneChain(TRANSPARENT_CHAIN);
    chain.outputGainDb = -6;
    const out = await runMastering(src, SR, chain);
    expect(rmsDb(out.channels) - rmsDb(src)).toBeCloseTo(-6, 1);
  });

  it("Club-Profil unterscheidet sich vom Original (A/B ist sinnvoll)", async () => {
    const src = sine(0.5, 120, 0.5);
    const out = await runMastering(src, SR, buildChain("club", 100));
    const delta = Math.abs(rmsDb(out.channels) - rmsDb(src));
    expect(delta).toBeGreaterThan(0.5);
  });
});
