/**
 * QA: Unabhängiger messtechnischer Frequenznachweis.
 *
 * Misst die Ausgangsfrequenz der Pitch-Shift-Pipeline mit EIGENER
 * Autokorrelation (unabhängig von der App-eigenen detectPitch-Funktion)
 * und bewertet Artefakte über die Abweichung zu einem idealen Sinus.
 */
import { describe, it } from 'node:test'
import * as assert from 'node:assert/strict'
import { pitchShiftChannels, hzToCents } from '../src/audio/index'

/** Unabhängige Frequenzmessung via Autokorrelation + parabolischer Interpolation. */
function measureHz(x: Float32Array, sr: number, minHz = 60, maxHz = 1200): number {
  const minLag = Math.floor(sr / maxHz)
  const maxLag = Math.min(Math.floor(sr / minHz), x.length >> 1)
  // Mittelwert abziehen (DC)
  let mean = 0
  for (let i = 0; i < x.length; i++) mean += x[i]
  mean /= x.length
  const y = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) y[i] = x[i] - mean

  let bestLag = 0
  let bestCorr = -Infinity
  const corr = new Float32Array(maxLag + 2)
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0
    for (let i = 0; i + lag < y.length; i++) s += y[i] * y[i + lag]
    corr[lag] = s
    if (s > bestCorr) { bestCorr = s; bestLag = lag }
  }
  // Parabolische Interpolation um das Maximum
  const c0 = corr[bestLag - 1] ?? 0
  const c1 = corr[bestLag]
  const c2 = corr[bestLag + 1] ?? 0
  const denom = c0 - 2 * c1 + c2
  const delta = denom !== 0 ? (0.5 * (c0 - c2)) / denom : 0
  const lag = bestLag + Math.max(-1, Math.min(1, delta))
  return sr / lag
}

/** RMS-Abweichung zum idealen Sinus gleicher Frequenz & Amplitude (Artefakt-Maß). */
function deviationFromIdeal(x: Float32Array, sr: number, freq: number): number {
  // Amplitude & Phase über eine Sinus-Regression schätzen
  let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0, n = x.length
  const c = new Float32Array(n), s = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const ph = (2 * Math.PI * freq * i) / sr
    c[i] = Math.cos(ph); s[i] = Math.sin(ph)
  }
  // Normale Gleichungen für [a,b] mit y = a*cos + b*sin
  let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0
  for (let i = 0; i < n; i++) {
    a11 += c[i] * c[i]; a12 += c[i] * s[i]; a22 += s[i] * s[i]
    b1 += c[i] * x[i]; b2 += s[i] * x[i]
  }
  const det = a11 * a22 - a12 * a12
  const a = (a22 * b1 - a12 * b2) / det
  const b = (a11 * b2 - a12 * b1) / det
  void sxx; void sxy; void syy; void sx; void sy
  let err = 0
  for (let i = 0; i < n; i++) {
    const d = x[i] - (a * c[i] + b * s[i])
    err += d * d
  }
  const rmsErr = Math.sqrt(err / n)
  const rmsSig = Math.sqrt(Array.from(x).reduce((acc, v) => acc + v * v, 0) / n)
  return rmsErr / (rmsSig || 1)
}

function sine(freq: number, sr: number, dur: number, amp = 0.8): Float32Array {
  const n = Math.floor(sr * dur)
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const env = Math.min(1, t * 20) * Math.min(1, (dur - t) * 20)
    x[i] = amp * Math.sin(2 * Math.PI * freq * t) * env
  }
  return x
}

describe('QA: Unabhängige Frequenzmessung (eigene Autokorrelation)', () => {
  it('440 → 432 Hz: gemessene Ausgangsfrequenz liegt innerhalb 0,5 Hz auf 432 Hz', () => {
    const sr = 44100
    const input = sine(440, sr, 4)
    const [out] = pitchShiftChannels([input], sr, 432 / 440, true)
    // Mittleren Abschnitt messen (Fade-in/out überspringen)
    const mid = out.subarray(Math.floor(sr * 1), Math.floor(sr * 3))
    const hz = measureHz(mid, sr)
    const errCents = Math.abs(hzToCents(432, hz))
    console.log(`    [Messung] 440→432 Hz: gemessen ${hz.toFixed(3)} Hz, Fehler ${errCents.toFixed(3)} Cent`)
    assert.ok(Math.abs(hz - 432) < 0.5, `gemessen ${hz.toFixed(3)} Hz, erwartet 432 ±0,5 Hz`)
    assert.ok(errCents < 2, `Fehler ${errCents.toFixed(3)} Cent < 2 Cent`)
  })

  it('440 → 528 Hz: gemessene Ausgangsfrequenz liegt innerhalb 0,8 Hz auf 528 Hz', () => {
    const sr = 44100
    const input = sine(440, sr, 4)
    const [out] = pitchShiftChannels([input], sr, 528 / 440, true)
    const mid = out.subarray(Math.floor(sr * 1), Math.floor(sr * 3))
    const hz = measureHz(mid, sr)
    console.log(`    [Messung] 440→528 Hz: gemessen ${hz.toFixed(3)} Hz`)
    assert.ok(Math.abs(hz - 528) < 0.8, `gemessen ${hz.toFixed(3)} Hz, erwartet 528 ±0,8 Hz`)
  })

  it('Artefakte: Ausgang 440→432 weicht von ideal432-Hz-Sinus um < 15 % RMS ab', () => {
    const sr = 44100
    const input = sine(440, sr, 4)
    const [out] = pitchShiftChannels([input], sr, 432 / 440, true)
    const mid = out.subarray(Math.floor(sr * 1), Math.floor(sr * 3))
    const dev = deviationFromIdeal(mid, sr, 432)
    console.log(`    [Messung] Artefakt-Abweichung zum Idealsinus: ${(dev * 100).toFixed(2)} % RMS`)
    assert.ok(dev < 0.15, `Abweichung ${(dev * 100).toFixed(2)} % < 15 %`)
  })

  it('Identität (ratio 1.0): Frequenz bleibt exakt erhalten', () => {
    const sr = 44100
    const input = sine(440, sr, 3)
    const [out] = pitchShiftChannels([input], sr, 1, true)
    const mid = out.subarray(Math.floor(sr * 0.5), Math.floor(sr * 2.5))
    const hz = measureHz(mid, sr)
    console.log(`    [Messung] ratio=1: gemessen ${hz.toFixed(3)} Hz`)
    assert.ok(Math.abs(hz - 440) < 0.5, `gemessen ${hz.toFixed(3)} Hz, erwartet 440 ±0,5 Hz`)
  })

  it('Längentreue: 440→432 hält die Eingangslänge exakt (kein Trim/Pad sichtbar)', () => {
    const sr = 44100
    const input = sine(440, sr, 3)
    const [out] = pitchShiftChannels([input], sr, 432 / 440, true)
    assert.equal(out.length, input.length)
    // Keine Stille am Ende: letzte 0,5 s haben Energie
    const tail = out.subarray(out.length - Math.floor(sr * 0.5))
    let energy = 0
    for (let i = 0; i < tail.length; i++) energy += tail[i] * tail[i]
    assert.ok(energy / tail.length > 0.01, 'Ende ist nicht verstummt')
  })
})
