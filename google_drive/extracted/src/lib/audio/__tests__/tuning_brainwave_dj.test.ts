/**
 * Automatisierte Tests für:
 *  - Kammerton-Analyse & 432-Hz-Präzisions-Pitching (Vari-Speed Sinc & Tempo-Lock WSOLA)
 *  - Isochrone Töne, Binaurale Beats, Hemi-Sync & Track-Integration
 *  - Camelot Wheel, alle 8 DJ-Übergangstechniken, Zufallsauswahl & Playlist-Mixdown
 */
import { describe, expect, it } from "vitest";
import { analyzeAudio } from "../analysis";
import {
  BRAINWAVE_PRESETS, mixBrainwaveIntoTrack, suggestHarmonicCarriers, synthesizeBrainwave,
} from "../brainwave";
import {
  camelotDistance, DEFAULT_MIX_CONFIG, pickRandomTransitions, renderPlaylistMix,
  renderTransitionSegment, sortPlaylistHarmonic, toCamelot, TRANSITION_TYPES,
  type PlaylistTrack,
} from "../djmix";
import { fft, hannWindow } from "../dsp";
import {
  analyzeTuning, pitchShiftTempoLockSync, pitchShiftVariSpeedSync,
} from "../tuning";

const SR = 44100;

function chordAtA4(a4Hz: number, midis: number[], dur = 3, sr = SR): Float32Array {
  const n = Math.floor(dur * sr);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let v = 0;
    for (const m of midis) {
      const f = a4Hz * Math.pow(2, (m - 69) / 12);
      v += 0.25 * Math.sin(2 * Math.PI * f * t) + 0.1 * Math.sin(2 * Math.PI * f * 2 * t);
    }
    x[i] = v * 0.5;
  }
  return x;
}

function dominantFreqHz(x: Float32Array, sr = SR): number {
  const nfft = 16384;
  const win = hannWindow(nfft);
  const re = new Float32Array(nfft), im = new Float32Array(nfft);
  for (let i = 0; i < nfft && i < x.length; i++) re[i] = x[i] * win[i];
  fft(re, im);
  let bestBin = 1, bestMag = 0;
  for (let b = 2; b < nfft / 2; b++) {
    const m = Math.hypot(re[b], im[b]);
    if (m > bestMag) { bestMag = m; bestBin = b; }
  }
  return (bestBin * sr) / nfft;
}

describe("Kammerton-Analyse & 432-Hz-Präzisions-Pitching", () => {
  it("erkennt 440,00 Hz Kammerton auf ± 0,25 Hz genau", () => {
    const x = chordAtA4(440.0, [57, 61, 64, 69], 2.5);
    const tu = analyzeTuning([x, x], SR);
    expect(Math.abs(tu.detectedA4Hz - 440.0)).toBeLessThan(0.25);
    expect(tu.confidence).toBeGreaterThan(0.5);
    expect(Math.abs(tu.fundamentalHz - 220.0)).toBeLessThan(2.0);
  });

  it("erkennt 432,00 Hz Kammerton auf ± 0,25 Hz genau", () => {
    const x = chordAtA4(432.0, [57, 61, 64, 69], 2.5);
    const tu = analyzeTuning([x, x], SR);
    expect(Math.abs(tu.detectedA4Hz - 432.0)).toBeLessThan(0.25);
    expect(tu.offsetFrom440Cents).toBeLessThan(-30);
    expect(tu.offsetFrom440Cents).toBeGreaterThan(-33.5);
  });

  it("Vari-Speed (64-Tap Sinc) stimmt 440 Hz mathematisch exakt auf 432 Hz um", () => {
    const x = chordAtA4(440.0, [57, 61, 64, 69], 2.5);
    const shifted = pitchShiftVariSpeedSync([x, new Float32Array(x)], 432 / 440);
    expect(shifted[0].length).toBeGreaterThan(x.length); // 432/440 < 1 → minimal länger (+1,85 %)
    const tu = analyzeTuning(shifted, SR);
    expect(Math.abs(tu.detectedA4Hz - 432.0)).toBeLessThan(0.35);
    for (let i = 0; i < shifted[0].length; i++) expect(Number.isFinite(shifted[0][i])).toBe(true);
  });

  it("Tempo-Lock (WSOLA + Sinc) stimmt 440 Hz auf 432 Hz bei exakt gleicher Sample-Länge", () => {
    const x = chordAtA4(440.0, [57, 61, 64, 69], 2.5);
    const shifted = pitchShiftTempoLockSync([x, new Float32Array(x)], SR, 432 / 440);
    expect(shifted[0].length).toBe(x.length); // Dauer / BPM bleibt exakt erhalten!
    const tu = analyzeTuning(shifted, SR);
    expect(Math.abs(tu.detectedA4Hz - 432.0)).toBeLessThan(0.9);
  });
});

describe("Binaurale Beats, Isochrone Töne & Hemi-Sync", () => {
  it("Binaural Beat erzeugt exakte L/R-Frequenzdifferenz (200 Hz ± 5 Hz = 10 Hz Beat)", () => {
    const [L, R] = synthesizeBrainwave([
      { id: "b1", label: "Test", kind: "binaural", on: true, carrierHz: 200, beatStartHz: 10, beatEndHz: 10, isoShape: "smooth", dutyCycle: 0.5, gainDb: -3 },
    ], 1.5, SR, 0.05);
    const fL = dominantFreqHz(L.subarray(8000), SR);
    const fR = dominantFreqHz(R.subarray(8000), SR);
    expect(Math.abs(fL - 195)).toBeLessThan(3);
    expect(Math.abs(fR - 205)).toBeLessThan(3);
    expect(Math.abs((fR - fL) - 10)).toBeLessThan(3);
  });

  it("Isochroner Ton ist 100 % mono-kompatibel (L === R) und moduliert die Amplitude", () => {
    const [L, R] = synthesizeBrainwave([
      { id: "i1", label: "Iso", kind: "isochronic", on: true, carrierHz: 216, beatStartHz: 10, beatEndHz: 10, isoShape: "trapezoid", dutyCycle: 0.5, gainDb: -3 },
    ], 1.0, SR, 0.02);
    let diff = 0;
    let hasZero = false, hasHigh = false;
    for (let i = 4000; i < L.length - 4000; i++) {
      diff += Math.abs(L[i] - R[i]);
      if (Math.abs(L[i]) < 1e-5) hasZero = true;
      if (Math.abs(L[i]) > 0.5) hasHigh = true;
    }
    expect(diff).toBe(0);
    expect(hasZero).toBe(true);
    expect(hasHigh).toBe(true);
  });

  it("Harmonische Träger-Kopplung bei A (pc=9) @ 432 Hz ergibt exakt A2=108 Hz & A3=216 Hz", () => {
    const h = suggestHarmonicCarriers(9, 432);
    expect(h.rootHz).toBeCloseTo(108.0, 2);
    expect(h.octaveHz).toBeCloseTo(216.0, 2);
    expect(h.rootLabel).toBe("A2");
  });

  it("Hemi-Sync-Preset mischt sauber in einen Track ohne Clipping oder Längenänderung", () => {
    const track = [chordAtA4(432, [57, 60, 64], 2), chordAtA4(432, [57, 60, 64], 2)];
    const preset = BRAINWAVE_PRESETS.find((p) => p.id === "hemisync_multi")!;
    const mixed = mixBrainwaveIntoTrack(track, SR, preset.layers, -18, 0.2);
    expect(mixed.length).toBe(2);
    expect(mixed[0].length).toBe(track[0].length);
    const a = analyzeAudio(mixed, SR);
    expect(a.nanFree).toBe(true);
    expect(a.samplePeak).toBeLessThanOrEqual(0.99);
  });
});

describe("DJ-Mix, Camelot Wheel & Playlist-Auto-Tuning", () => {
  it("Camelot Wheel ordnet A-Moll = 8A, C-Dur = 8B und E-Moll = 9A korrekt zu", () => {
    const am = toCamelot(9, "Moll");
    const c = toCamelot(0, "Dur");
    const em = toCamelot(4, "Moll");
    expect(am.code).toBe("8A");
    expect(c.code).toBe("8B");
    expect(em.code).toBe("9A");
    expect(camelotDistance(am, c)).toBe(1);
    expect(camelotDistance(am, em)).toBe(1);
  });

  it("alle 8 DJ-Übergangstechniken rendern stabil ohne NaN oder Ausreißer", () => {
    const len = SR * 2;
    const a = chordAtA4(432, [57, 60, 64], 2);
    const b = chordAtA4(432, [60, 64, 67], 2);
    for (const info of TRANSITION_TYPES) {
      const [L, R] = renderTransitionSegment([a, a], [b, b], info.id, SR, 120, 124);
      expect(L.length).toBe(len);
      expect(R.length).toBe(len);
      let bad = 0, max = 0;
      for (let i = 0; i < len; i++) {
        if (!Number.isFinite(L[i]) || !Number.isFinite(R[i])) bad++;
        else max = Math.max(max, Math.abs(L[i]), Math.abs(R[i]));
      }
      expect(bad, `Übergang ${info.id} hatte nicht-endliche Werte`).toBe(0);
      expect(max, `Übergang ${info.id} zu leise`).toBeGreaterThan(0.05);
      expect(max, `Übergang ${info.id} zu laut`).toBeLessThan(2.5);
    }
  });

  it("Zufalls-Übergangs-Auswahl respektiert den gewählten Pool und ist mit Seed reproduzierbar", () => {
    const mk = (id: string, bpm: number, pc: number): PlaylistTrack => ({
      id, name: id, channels: [new Float32Array(100), new Float32Array(100)], sampleRate: SR,
      duration: 10, bpm, keyPc: pc, keyName: "A", keyMode: "Moll", camelot: toCamelot(pc, "Moll"),
      integratedLufs: -14, detectedA4Hz: 440, tuningConfidence: 0.9, transitionOut: "equal_power", transitionSec: 4,
    });
    const list = [mk("t1", 100, 9), mk("t2", 102, 4), mk("t3", 130, 2)];
    const pool = ["bass_swap", "echo_out", "vinyl_brake"] as const;
    const r1 = pickRandomTransitions(list, [...pool], true, 12345);
    const r2 = pickRandomTransitions(list, [...pool], true, 12345);
    expect(r1).toEqual(r2);
    expect(pool).toContain(r1[0]);
    expect(pool).toContain(r1[1]);
    // Harmonische Sortierung erhält alle Tracks
    expect(sortPlaylistHarmonic(list).length).toBe(3);
  });

  it("Playlist-Mixdown stimmt 440-Hz-Tracks automatisch auf 432 Hz um und erzeugt Cue-Sheet", async () => {
    const a1 = chordAtA4(440, [57, 61, 64], 3);
    const a2 = chordAtA4(440, [64, 68, 71], 3);
    const mk = (id: string, sig: Float32Array): PlaylistTrack => ({
      id, name: id, channels: [sig, new Float32Array(sig)], sampleRate: SR,
      duration: 3, bpm: 120, keyPc: 9, keyName: "A", keyMode: "Dur", camelot: toCamelot(9, "Dur"),
      integratedLufs: -18, detectedA4Hz: 440, tuningConfidence: 0.95, transitionOut: "bass_swap", transitionSec: 1.0,
    });
    const mix = await renderPlaylistMix([mk("T1", a1), mk("T2", a2)], {
      ...DEFAULT_MIX_CONFIG, autoTuneEnabled: true, targetA4Hz: 432.0, pitchMode: "varispeed",
    });
    expect(mix.cues.length).toBe(2);
    expect(mix.cues[0].targetA4Hz).toBe(432.0);
    expect(mix.duration).toBeGreaterThan(4.5);
    const tu = analyzeTuning(mix.channels, mix.sampleRate);
    expect(Math.abs(tu.detectedA4Hz - 432.0)).toBeLessThan(0.5);
    const an = analyzeAudio(mix.channels, mix.sampleRate);
    expect(an.nanFree).toBe(true);
    expect(an.truePeakDb).toBeLessThanOrEqual(-0.5);
  });
});
