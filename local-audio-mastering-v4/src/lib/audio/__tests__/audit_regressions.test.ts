/**
 * Regressions-Tests aus dem Audit (P0-Befunde):
 *  1. ITU-R BS.1770-4 / EBU Tech 3341: Stereo- vs. Mono-Lautheit (Kanal-SUMME, nicht Mittelwert!)
 *  2. True-Peak-Limiter: hält dBTP auch bei Inter-Sample-Peaks (fs/4, 45°-Phase)
 *  3. Output-Gain nach dem Limiter reißt das Ceiling nicht (True-Peak-Safety-Pass)
 *  4. 32-bit-Float-WAV klemmt Headroom über 0 dBFS nicht; 16/24-bit klemmen weiterhin
 *  5. Automatische Ziel-Lautheit: dynamisches Material trifft das Ziel, True-Peak & DC bleiben sauber
 */
import { describe, expect, it } from "vitest";
import { analyzeAudio } from "../analysis";
import { buildChain, qaChecks, runDecisionEngine } from "../rules";
import { renderMasterWithLoudnessTarget, runMastering } from "../render";
import { encodeWav, parseWav } from "../wav";

const SR = 48000;

const sine = (freq: number, amp: number, dur = 2, sr = SR, phase = 0): Float32Array => {
  const n = Math.floor(dur * sr);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin(2 * Math.PI * freq * (i / sr) + phase);
  return x;
};

/** Kette ohne EQ/Kompression, nur Limiter mit definiertem Ceiling. */
function limiterOnlyChain(ceilingDb: number) {
  const c = buildChain("neutral", 0);
  c.highpass.on = false;
  c.lowShelf.on = false;
  c.bands = c.bands.map((b) => ({ ...b, on: false }));
  c.highShelf.on = false;
  c.comp.on = false;
  c.transient.on = false;
  c.stereo.on = false;
  c.limiter = { on: true, ceilingDb, lookaheadMs: 5, releaseMs: 120, inputGainDb: 0 };
  c.outputGainDb = 0;
  return c;
}

describe("Audit-Regression: BS.1770-4 Stereo-Lautheit (EBU Tech 3341 Test 1)", () => {
  it("Stereo 1 kHz, −23 dBFS Peak pro Kanal → −23,0 LUFS ± 0,2", () => {
    const amp = Math.pow(10, -23 / 20);
    const L = sine(1000, amp, 3), R = sine(1000, amp, 3);
    const a = analyzeAudio([L, R], SR);
    expect(Math.abs(a.integratedLufs - -23.0)).toBeLessThan(0.2);
  });

  it("Mono 1 kHz, −23 dBFS Peak → −26,0 LUFS ± 0,2 (Stereo-Mono-Differenz = 3,01 LU)", () => {
    const amp = Math.pow(10, -23 / 20);
    const mono = analyzeAudio([sine(1000, amp, 3)], SR);
    const stereo = analyzeAudio([sine(1000, amp, 3), sine(1000, amp, 3)], SR);
    expect(Math.abs(mono.integratedLufs - -26.0)).toBeLessThan(0.2);
    expect(stereo.integratedLufs - mono.integratedLufs).toBeGreaterThan(2.95);
    expect(stereo.integratedLufs - mono.integratedLufs).toBeLessThan(3.07);
  });
});

describe("Audit-Regression: True-Peak-Limiter", () => {
  it("hält dBTP auch bei Inter-Sample-Peaks (fs/4-Sinus mit 45°-Phase)", async () => {
    // Sample-Peak = 0,9 · cos(45°) = 0,636, True-Peak ≈ 0,9 → nur der Steuerpfad mit
    // 4x-Oversampling erkennt die Spitzen; der Sample-Peak-Limiter tat das nicht.
    const n = SR * 2;
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      L[i] = 0.9 * Math.sin(2 * Math.PI * (SR / 4) * (i / SR) + Math.PI / 4);
      R[i] = 0.9 * Math.sin(2 * Math.PI * (SR / 4) * (i / SR) + Math.PI / 4 + 0.3);
    }
    const chain = limiterOnlyChain(-1.0);
    chain.limiter.inputGainDb = 3;
    const res = await runMastering([L, R], SR, chain);
    const a = analyzeAudio(res.channels, SR);
    expect(a.truePeakDb).toBeLessThanOrEqual(-1.0 + 0.15);
    const qa = qaChecks(a, chain, -14);
    expect(qa.find((q) => q.id === "QA-TP")!.status).toBe("PASS");
  }, 60000);

  it("Output-Gain nach dem Limiter reißt das Ceiling nicht", async () => {
    const L = sine(100, 0.5, 2), R = sine(100, 0.5, 2);
    const chain = limiterOnlyChain(-1.0);
    chain.outputGainDb = 6;
    const res = await runMastering([L, R], SR, chain);
    const a = analyzeAudio(res.channels, SR);
    expect(a.truePeakDb).toBeLessThanOrEqual(-1.0 + 0.15);
    expect(a.samplePeakDb).toBeLessThanOrEqual(-1.0 + 0.15);
  }, 60000);
});

describe("Audit-Regression: WAV-Encoder", () => {
  it("32-bit Float bewahrt Pegel über 0 dBFS (Headroom bleibt erhalten)", async () => {
    const x = sine(100, 1.4, 0.05);
    const w = parseWav(await encodeWav([x], SR, 32, false).arrayBuffer());
    let max = 0;
    for (const v of w.channels[0]) max = Math.max(max, Math.abs(v));
    expect(max).toBeGreaterThan(1.3);
    expect(max).toBeLessThan(1.5);
  });

  it("16-bit PCM klemmt weiterhin sauber auf ±Vollaussteuerung", async () => {
    const x = sine(100, 1.4, 0.05);
    const w = parseWav(await encodeWav([x], SR, 16, false).arrayBuffer());
    let max = 0;
    for (const v of w.channels[0]) max = Math.max(max, Math.abs(v));
    expect(max).toBeLessThanOrEqual(1.0 + 1e-4);
  });
});

describe("Audit-Regression: Automatische Ziel-Lautheit (Auto-Normalisierung)", () => {
  it("dynamisches Material: Ziel −14 LUFS ± 0,7 wird getroffen, True-Peak bleibt unter Ceiling, DC ≈ 0", async () => {
    const SR2 = 44100, n = SR2 * 8;
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR2;
      const ph = (i % (SR2 / 2)) / SR2;                       // 120 BPM
      const kick = Math.sin(2 * Math.PI * 55 * ph) * Math.exp(-ph / 0.08);
      const pad = 0.05 * Math.sin(2 * Math.PI * 220 * t);
      L[i] = 0.5 * kick + pad;
      R[i] = 0.5 * kick + pad * 0.9;
    }
    const base = analyzeAudio([L, R], SR2);
    const dec = runDecisionEngine("powerful", 70, {
      analysis: base, music: null, targetLufs: -14, ceilingDb: -1, maxEqDb: 3, maxGainDb: 6,
    });
    const m = await renderMasterWithLoudnessTarget([L, R], SR2, dec.settings, -14, true);
    expect(Math.abs(m.analysis.integratedLufs - -14)).toBeLessThan(0.7);
    expect(m.analysis.truePeakDb).toBeLessThanOrEqual(-1 + 0.15);
    expect(Math.max(...m.analysis.dcOffset.map(Math.abs))).toBeLessThan(0.001);
    // mit ausgeschalteter Auto-Normalisierung bleibt genau ein Durchlauf mit Original-Kette
    const off = await renderMasterWithLoudnessTarget([L, R], SR2, dec.settings, -14, false);
    expect(off.chain.outputGainDb).toBe(dec.settings.outputGainDb);
    expect(off.chain.limiter.inputGainDb).toBe(dec.settings.limiter.inputGainDb);
  }, 120000);
});
