/**
 * DSP-, Analyse- und WAV-Tests mit synthetischen, mathematisch
 * nachvollziehbaren Testsignalen (Sinus, Stille, Stereo/Phase, Clipping).
 */
import { describe, expect, it } from "vitest";
import { analyzeAudio } from "../analysis";
import {
  calcBiquad, dbToLin, makeBiquadStates, makeLimiterState, processBiquad,
  processCompressor, processLimiter, truePeakChannel,
} from "../dsp";
import { buildChain, qaChecks } from "../rules";
import { runMastering } from "../render";
import { generateDemoTrack } from "../demo";
import { encodeWav, parseWav } from "../wav";

const SR = 48000;
const sine = (freq: number, amp: number, dur = 1, sr = SR, phase = 0): Float32Array => {
  const n = Math.floor(dur * sr);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin(2 * Math.PI * freq * (i / sr) + phase);
  return x;
};

describe("Biquad-Filter", () => {
  it("Peaking +6 dB @ 1 kHz hebt 1-kHz-Sinus um ≈ 6 dB an", () => {
    const c = calcBiquad("peaking", 1000, 6, 1, SR);
    const st = makeBiquadStates(1)[0];
    const x = sine(1000, 0.2, 0.5);
    processBiquad(c, st, x);
    // eingeschwungener Zustand (letzte Hälfte)
    let peak = 0;
    for (let i = x.length >> 1; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    expect(peak).toBeGreaterThan(0.2 * 1.85);
    expect(peak).toBeLessThan(0.2 * 2.15);
  });

  it("Peaking @ 1 kHz lässt 100 Hz nahezu unverändert", () => {
    const c = calcBiquad("peaking", 1000, 6, 1, SR);
    const st = makeBiquadStates(1)[0];
    const x = sine(100, 0.2, 0.5);
    processBiquad(c, st, x);
    let peak = 0;
    for (let i = x.length >> 1; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    expect(peak).toBeGreaterThan(0.2 * 0.9);
    expect(peak).toBeLessThan(0.2 * 1.1);
  });

  it("Highpass 100 Hz dämpft 40 Hz um > 10 dB", () => {
    const c = calcBiquad("highpass", 100, 0, 0.7071, SR);
    const st = makeBiquadStates(1)[0];
    const x = sine(40, 0.5, 1);
    processBiquad(c, st, x);
    let peak = 0;
    for (let i = x.length >> 1; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    expect(peak).toBeLessThan(0.5 * 0.32);
  });

  it("Filter bleiben bei Stille stabil (keine NaN/Oszillation)", () => {
    const c = calcBiquad("lowshelf", 120, 4, 0.7071, SR);
    const st = makeBiquadStates(1)[0];
    const x = new Float32Array(4096);
    processBiquad(c, st, x);
    for (let i = 0; i < x.length; i++) {
      expect(Number.isFinite(x[i])).toBe(true);
      expect(Math.abs(x[i])).toBeLessThan(1e-9);
    }
  });
});

describe("True Peak (4x-Oversampling)", () => {
  it("Sinus 0,9 → True Peak ≈ 0,9 (± 3 %)", () => {
    const tp = truePeakChannel(sine(997, 0.9, 0.2));
    expect(tp).toBeGreaterThan(0.885);
    expect(tp).toBeLessThan(0.927);
  });
  it("True Peak ≥ Sample Peak", () => {
    const x = sine(997, 0.7, 0.1);
    expect(truePeakChannel(x)).toBeGreaterThanOrEqual(0.7 * 0.99);
  });
});

describe("Kompressor", () => {
  it("reduziert Pegel über dem Threshold und liefert GR-Kurve", () => {
    const x = sine(200, 0.8, 0.5);
    const gr: number[] = [];
    processCompressor(x, null, { thresholdDb: -20, ratio: 4, attackMs: 5, releaseMs: 100, kneeDb: 6, makeupDb: 0 }, SR, { env: 0 }, gr, 128);
    let peak = 0;
    for (let i = x.length >> 1; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    // stationär: −1,94 dBFS Eingang → −15,4 dB Ausgang (≈ Amp 0,17)
    expect(peak).toBeLessThan(0.8);
    expect(peak).toBeGreaterThan(0.12);
    expect(peak).toBeLessThan(0.5);
    expect(Math.max(...gr)).toBeGreaterThan(3);
  });
});

describe("Brickwall-Limiter", () => {
  it("hält das Ceiling bei heißem Signal ein", () => {
    const x = sine(60, 1, 1).map((v) => v * 2.2) as Float32Array;
    const st = makeLimiterState(1, Math.ceil(0.005 * SR));
    processLimiter([x], { ceilingDb: -6, lookaheadMs: 5, releaseMs: 100, inputGainDb: 0 }, SR, st, null, 256);
    const ceil = dbToLin(-6);
    let max = 0;
    for (let i = x.length >> 2; i < x.length; i++) max = Math.max(max, Math.abs(x[i]));
    expect(max).toBeLessThanOrEqual(ceil * 1.03);
    expect(max).toBeGreaterThan(ceil * 0.6); // nicht stumm geregelt
  });

  it("arbeitet korrekt über Blockgrenzen (kein Einfrieren der Gain-Regelung)", () => {
    const BLOCK = 131072;
    const x = sine(60, 1, 4).map((v) => v * 2.2) as Float32Array; // 192000 Samples = 2 Blöcke
    const st = makeLimiterState(1, Math.ceil(0.005 * SR));
    const p = { ceilingDb: -6, lookaheadMs: 5, releaseMs: 100, inputGainDb: 0 };
    // blockweise Verarbeitung wie in der Rendering-Engine
    for (let s = 0; s < x.length; s += BLOCK) {
      const seg = [x.subarray(s, Math.min(x.length, s + BLOCK))] as unknown as Float32Array[];
      processLimiter(seg, p, SR, st, null, 256);
    }
    const ceil = dbToLin(-6);
    // zweite Blockhälfte: voll ausgeliefert nahe Ceiling, nicht eingefroren leise
    let rms = 0;
    const from = x.length >> 1;
    for (let i = from; i < x.length; i++) rms += x[i] * x[i];
    rms = Math.sqrt(rms / (x.length - from));
    expect(rms).toBeGreaterThan((ceil / Math.SQRT2) * 0.8);
    expect(rms).toBeLessThan((ceil / Math.SQRT2) * 1.05);
  });
});

describe("Loudness (ITU-R BS.1770)", () => {
  it("−20 dBFS 1-kHz-Sinus (Mono) = −23,0 LUFS (BS.1770-4: K-Gewichtung +0,698 dB bei 1 kHz)", () => {
    const a = analyzeAudio([sine(1000, 0.1, 3)], SR);
    // −0,691 + 10·log10(0,1²/2) = −23,70 dB ohne Gewichtung; mit exakter K-Gewichtung (+0,698 dB) = −23,00 LUFS.
    // Referenz: EBU Tech 3341 Test 1 (Stereo −23 dBFS Peak/Kanal = −23,0 LUFS).
    const unweighted = -0.691 + 10 * Math.log10(0.1 * 0.1 / 2);
    expect(Math.abs(a.integratedLufs - (unweighted + 0.698))).toBeLessThan(0.2);
  });
  it("halber Pegel → −6,0 LU (± 0,15)", () => {
    const a1 = analyzeAudio([sine(997, 0.4, 3)], SR);
    const a2 = analyzeAudio([sine(997, 0.2, 3)], SR);
    expect(Math.abs(a1.integratedLufs - a2.integratedLufs - 6.02)).toBeLessThan(0.15);
  });
  it("Stille wird gegatet und als still erkannt", () => {
    const a = analyzeAudio([new Float32Array(SR * 2)], SR);
    expect(a.integratedLufs).toBeLessThan(-60);
    expect(a.silent).toBe(true);
  });
  it("Grundmetriken des 0,5-Amp-Sinus sind mathematisch korrekt", () => {
    const a = analyzeAudio([sine(1000, 0.5, 2)], SR);
    expect(Math.abs(a.samplePeak - 0.5)).toBeLessThan(0.005);
    expect(Math.abs(a.rms - 0.5 / Math.SQRT2)).toBeLessThan(0.003);
    expect(Math.abs(a.crestDb - 3.01)).toBeLessThan(0.08);
    expect(a.clippingSamples).toBe(0);
    expect(a.nanFree).toBe(true);
  });
});

describe("Stereo-Analyse", () => {
  it("identische Kanäle → Korrelation +1, Balance 0", () => {
    const x = sine(440, 0.3, 2);
    const a = analyzeAudio([new Float32Array(x), new Float32Array(x)], SR);
    expect(a.corrMean).toBeGreaterThan(0.99);
    expect(Math.abs(a.balanceDb)).toBeLessThan(0.05);
  });
  it("phasengedrehter Kanal → Korrelation ≈ −1", () => {
    const l = sine(440, 0.3, 2);
    const r = sine(440, 0.3, 2, SR, Math.PI);
    const a = analyzeAudio([l, r], SR);
    expect(a.corrMean).toBeLessThan(-0.95);
  });
  it("Pegelunterschied 2:1 → Balance ≈ +6 dB", () => {
    const a = analyzeAudio([sine(440, 0.4, 2), sine(440, 0.2, 2)], SR);
    expect(Math.abs(a.balanceDb - 6.02)).toBeLessThan(0.1);
  });
  it("DC-Offset wird erkannt", () => {
    const x = sine(440, 0.2, 1);
    for (let i = 0; i < x.length; i++) x[i] += 0.01;
    const a = analyzeAudio([x], SR);
    expect(Math.abs(a.dcOffset[0] - 0.01)).toBeLessThan(0.001);
  });
  it("Clipping-Zähler erfasst Samples ≥ Vollaussteuerung", () => {
    const x = sine(100, 1.4, 0.5);
    const a = analyzeAudio([x], SR);
    expect(a.hardClipSamples).toBeGreaterThan(1000);
  });
});

describe("WAV-Codec", () => {
  const blobToBuf = async (b: Blob) => b.arrayBuffer();
  it("16-bit-Roundtrip innerhalb ±1 LSB", async () => {
    const x = sine(997, 0.9, 0.2);
    const blob = encodeWav([x], SR, 16, false);
    const w = parseWav(await blobToBuf(blob));
    expect(w.sampleRate).toBe(SR);
    expect(w.bitDepth).toBe(16);
    expect(w.channels.length).toBe(1);
    for (let i = 0; i < x.length; i++) expect(Math.abs(w.channels[0][i] - x[i])).toBeLessThan(1 / 32768 + 1e-6);
  });
  it("24-bit-Roundtrip innerhalb ±1 LSB", async () => {
    const x = sine(997, 0.7, 0.2);
    const blob = encodeWav([x], SR, 24, false);
    const w = parseWav(await blobToBuf(blob));
    expect(w.bitDepth).toBe(24);
    for (let i = 0; i < x.length; i++) expect(Math.abs(w.channels[0][i] - x[i])).toBeLessThan(1 / 8388608 + 1e-6);
  });
  it("32-bit-Float-Roundtrip exakt", async () => {
    const x = sine(997, 0.55, 0.1);
    const blob = encodeWav([x], SR, 32, false);
    const w = parseWav(await blobToBuf(blob));
    expect(w.bitDepth).toBe(32);
    for (let i = 0; i < x.length; i++) expect(w.channels[0][i]).toBeCloseTo(x[i], 6);
  });
  it("Dither hält Werte im gültigen Bereich", async () => {
    const x = sine(997, 0.999, 0.2);
    const blob = encodeWav([x], SR, 16, true);
    const w = parseWav(await blobToBuf(blob));
    for (let i = 0; i < x.length; i++) expect(Math.abs(w.channels[0][i])).toBeLessThanOrEqual(1.0001);
  });
});

describe("Mastering-Kette (Integration)", () => {
  it("rendert deterministisch ohne NaN und hält das Limiter-Ceiling", async () => {
    const demo = generateDemoTrack(44100);
    const cut = demo.channels.map((c) => c.subarray(0, 44100 * 6)) as Float32Array[];
    const chain = buildChain("powerful", 100);
    const res = await runMastering(cut, 44100, chain);
    expect(res.nanFree).toBe(true);
    const a = analyzeAudio(res.channels, res.sampleRate);
    expect(a.truePeakDb).toBeLessThanOrEqual(chain.limiter.ceilingDb + 0.3);
    expect(a.integratedLufs).toBeGreaterThan(-30);
  }, 60000);

  it("QA prüft tatsächlich gemessene Werte", async () => {
    const demo = generateDemoTrack(44100);
    const cut = demo.channels.map((c) => c.subarray(0, 44100 * 4)) as Float32Array[];
    const chain = buildChain("neutral", 70);
    const res = await runMastering(cut, 44100, chain);
    const a = analyzeAudio(res.channels, res.sampleRate);
    const checks = qaChecks(a, chain, -14);
    expect(checks.length).toBeGreaterThanOrEqual(8);
    const tp = checks.find((c) => c.id === "QA-TP")!;
    expect(tp.status).toBe("PASS");
  }, 60000);
});
