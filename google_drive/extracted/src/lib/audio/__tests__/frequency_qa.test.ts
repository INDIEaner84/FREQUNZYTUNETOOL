/**
 * QA: Unabhängiger messtechnischer Frequenznachweis für die Tuning-Pipeline.
 *
 * Misst die Ausgangsfrequenz mit EIGENER Autokorrelation (unabhängig von
 * analyzeTuning) und bewertet Artefakte gegen den idealen Sinus.
 */
import { describe, expect, it } from "vitest";
import { pitchShiftTempoLockSync, pitchShiftVariSpeedSync } from "../tuning";

/** Unabhängige Frequenzmessung via Autokorrelation + parabolischer Interpolation. */
function measureHz(x: Float32Array, sr: number, minHz = 60, maxHz = 1200): number {
  const minLag = Math.floor(sr / maxHz);
  const maxLag = Math.min(Math.floor(sr / minHz), x.length >> 1);
  let mean = 0;
  for (let i = 0; i < x.length; i++) mean += x[i];
  mean /= x.length;
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i] - mean;

  let bestLag = 0;
  let bestCorr = -Infinity;
  const corr = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i + lag < y.length; i++) s += y[i] * y[i + lag];
    corr[lag] = s;
    if (s > bestCorr) { bestCorr = s; bestLag = lag; }
  }
  const c0 = corr[bestLag - 1] ?? 0;
  const c1 = corr[bestLag];
  const c2 = corr[bestLag + 1] ?? 0;
  const denom = c0 - 2 * c1 + c2;
  const delta = denom !== 0 ? (0.5 * (c0 - c2)) / denom : 0;
  const lag = bestLag + Math.max(-1, Math.min(1, delta));
  return sr / lag;
}

/** RMS-Abweichung zum idealen Sinus (Artefakt-Maß, 0 = perfekt). */
function deviationFromIdeal(x: Float32Array, sr: number, freq: number): number {
  const n = x.length;
  const c = new Float32Array(n);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ph = (2 * Math.PI * freq * i) / sr;
    c[i] = Math.cos(ph);
    s[i] = Math.sin(ph);
  }
  let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    a11 += c[i] * c[i]; a12 += c[i] * s[i]; a22 += s[i] * s[i];
    b1 += c[i] * x[i]; b2 += s[i] * x[i];
  }
  const det = a11 * a22 - a12 * a12;
  const a = (a22 * b1 - a12 * b2) / det;
  const b = (a11 * b2 - a12 * b1) / det;
  let err = 0;
  let sig = 0;
  for (let i = 0; i < n; i++) {
    const d = x[i] - (a * c[i] + b * s[i]);
    err += d * d;
    sig += x[i] * x[i];
  }
  return Math.sqrt(err / n) / (Math.sqrt(sig / n) || 1);
}

function sine(freq: number, sr: number, dur: number, amp = 0.8): Float32Array {
  const n = Math.floor(sr * dur);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = Math.min(1, t * 20) * Math.min(1, (dur - t) * 20);
    x[i] = amp * Math.sin(2 * Math.PI * freq * t) * env;
  }
  return x;
}

describe("QA: Unabhängige Frequenzmessung Tuning-Pipeline (eigene Autokorrelation)", () => {
  it("Vari-Speed 440 → 432 Hz: gemessen 432 ±0,5 Hz (Länge ändert sich tarifartig)", () => {
    const sr = 44100;
    const input = [sine(440, sr, 4)];
    const ratio = 432 / 440;
    const [out] = pitchShiftVariSpeedSync(input, ratio);
    // Vari-Speed: Ausgangslänge = n / r; Frequenz im Mittelteil messen
    const mid = out.subarray(Math.floor(sr * 1), Math.floor(sr * 3));
    const hz = measureHz(mid, sr);
    console.log(`    [Messung] Vari-Speed 440→432: gemessen ${hz.toFixed(3)} Hz`);
    expect(Math.abs(hz - 432)).toBeLessThan(0.5);
  });

  it("Vari-Speed 440 → 528 Hz: gemessen 528 ±0,8 Hz", () => {
    const sr = 44100;
    const input = [sine(440, sr, 4)];
    const [out] = pitchShiftVariSpeedSync(input, 528 / 440);
    const mid = out.subarray(Math.floor(sr * 1), Math.floor(sr * 2));
    const hz = measureHz(mid, sr);
    console.log(`    [Messung] Vari-Speed 440→528: gemessen ${hz.toFixed(3)} Hz`);
    expect(Math.abs(hz - 528)).toBeLessThan(0.8);
  });

  it("Tempo-Lock 440 → 432 Hz: gemessen 432 ±0,5 Hz bei erhaltener Länge", () => {
    const sr = 44100;
    const input = [sine(440, sr, 4)];
    const [out] = pitchShiftTempoLockSync(input, sr, 432 / 440);
    expect(out.length).toBe(input[0].length); // Länge bleibt
    const mid = out.subarray(Math.floor(sr * 1), Math.floor(sr * 3));
    const hz = measureHz(mid, sr);
    console.log(`    [Messung] Tempo-Lock 440→432: gemessen ${hz.toFixed(3)} Hz`);
    expect(Math.abs(hz - 432)).toBeLessThan(0.5);
  });

  it("Artefakte: Vari-Speed-Ausgang 440→432 weicht < 15 % RMS vom Idealsinus ab", () => {
    const sr = 44100;
    const [out] = pitchShiftVariSpeedSync([sine(440, sr, 4)], 432 / 440);
    const mid = out.subarray(Math.floor(sr * 1), Math.floor(sr * 3));
    const dev = deviationFromIdeal(mid, sr, 432);
    console.log(`    [Messung] Artefakt-Abweichung Vari-Speed: ${(dev * 100).toFixed(2)} % RMS`);
    expect(dev).toBeLessThan(0.15);
  });

  it("Identität (ratio 1.0): beide Verfahren liefern unveränderte Kopie", () => {
    const sr = 44100;
    const input = [sine(440, sr, 2)];
    const [vs] = pitchShiftVariSpeedSync(input, 1);
    const [tl] = pitchShiftTempoLockSync(input, sr, 1);
    expect(vs.length).toBe(input[0].length);
    expect(tl.length).toBe(input[0].length);
    let maxDiff = 0;
    for (let i = 0; i < input[0].length; i++) {
      maxDiff = Math.max(maxDiff, Math.abs(vs[i] - input[0][i]), Math.abs(tl[i] - input[0][i]));
    }
    expect(maxDiff).toBeLessThan(1e-6);
  });
});
