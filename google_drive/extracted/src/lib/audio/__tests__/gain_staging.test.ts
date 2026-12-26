/**
 * Audit 2026-12-24, Teil B/D: Gain-Staging, Loudness-Politik und Clipping-
 * Bewertung. Diese Tests belegen, dass ohne ausdrückliche Freigabe nichts
 * verstärkt wird und dass die Neutral-Kette signalneutral bleibt.
 */
import { describe, expect, it } from "vitest";
import {
  chainGainStages, chainGainTotalDb, clippingReport, exportNormalizationTarget,
  isSignalNeutral, normalizationGainDb, sanitizeChain, TRANSPARENT_CHAIN,
} from "../gainStaging";
import { buildChain, NEUTRAL_CHAIN, runDecisionEngine } from "../rules";
import type { Analysis } from "../analysis";

const analysis = (lufs: number, tp = -3, clip = 0): Pick<Analysis, "hardClipSamples" | "truePeakDb"> & Partial<Analysis> =>
  ({ integratedLufs: lufs, truePeakDb: tp, hardClipSamples: clip } as never);

describe("Signalneutralität", () => {
  it("transparente Kette verändert nichts", () => {
    expect(isSignalNeutral(TRANSPARENT_CHAIN)).toBe(true);
    expect(chainGainTotalDb(TRANSPARENT_CHAIN)).toBe(0);
    expect(chainGainStages(TRANSPARENT_CHAIN).every((s) => !s.active || s.db === 0)).toBe(true);
  });

  it("Neutral-Profil ist signalneutral (kein Compressor, kein Limiter, kein Gain)", () => {
    const neutral = buildChain("neutral", 70);
    expect(neutral.comp.on).toBe(false);
    expect(neutral.limiter.on).toBe(false);
    expect(neutral.inputGainDb).toBe(0);
    expect(neutral.outputGainDb).toBe(0);
    expect(isSignalNeutral(neutral)).toBe(true);
    expect(chainGainTotalDb(neutral)).toBe(0);
  });

  it("erkennt einen nur zugeschalteten Kompressor als nicht-neutral", () => {
    const compOnly = {
      ...TRANSPARENT_CHAIN,
      comp: { ...TRANSPARENT_CHAIN.comp, on: true, ratio: 2, makeupDb: 3 },
    };
    expect(isSignalNeutral(compOnly)).toBe(false);
    const limiterOnly = {
      ...TRANSPARENT_CHAIN,
      limiter: { ...TRANSPARENT_CHAIN.limiter, on: true, inputGainDb: 2 },
    };
    expect(isSignalNeutral(limiterOnly)).toBe(false);
  });

  it("kreative Profile sind nicht signalneutral (Dynamik/Limiter wirken wirklich)", () => {
    for (const p of ["warm", "powerful", "club", "cinematic", "hypnotic"] as const) {
      expect(isSignalNeutral(buildChain(p, 100))).toBe(false);
    }
  });

  it("kreative Profile verstärken sichtbar über mehrere Stufen (dokumentiert, nicht versteckt)", () => {
    const club = buildChain("club", 100);
    const active = chainGainStages(club).filter((s) => s.active && Math.abs(s.db) > 0.01);
    expect(club.comp.makeupDb).toBeGreaterThan(0);
    expect(club.limiter.inputGainDb).toBeGreaterThan(0);
    expect(active.map((s) => s.id)).toEqual(expect.arrayContaining(["comp_makeup", "limiter_drive"]));
    expect(chainGainTotalDb(club)).toBeGreaterThan(0);
  });
});

describe("Auto-Normalisierung", () => {
  it("verstärkt ohne Freigabe nicht", () => {
    expect(normalizationGainDb({
      enabled: false, integratedLufs: -22, truePeakDb: -12, targetLufs: -14, ceilingDb: -1,
    })).toBe(0);
  });

  it("greift mit Freigabe, respektiert Ceiling und Grenzen", () => {
    expect(normalizationGainDb({
      enabled: true, integratedLufs: -20, truePeakDb: -12, targetLufs: -14, ceilingDb: -1,
    })).toBeCloseTo(6, 3);
    // True-Peak-Bremse: nur 3 dB Reserve bis zum Ceiling.
    expect(normalizationGainDb({
      enabled: true, integratedLufs: -20, truePeakDb: -4, targetLufs: -14, ceilingDb: -1,
    })).toBeCloseTo(3, 3);
    // Kleine Abweichung unter der Schwelle bleibt unangetastet.
    expect(normalizationGainDb({
      enabled: true, integratedLufs: -14.4, truePeakDb: -6, targetLufs: -14, ceilingDb: -1, thresholdDb: 0.75,
    })).toBe(0);
  });

  it("zieht Stille nicht hoch (kein Messwert = kein Gain)", () => {
    expect(normalizationGainDb({
      enabled: true, integratedLufs: -120, truePeakDb: -120, targetLufs: -14, ceilingDb: -1,
    })).toBe(0);
  });

  it("Export normalisiert nur auf Wunsch", () => {
    expect(exportNormalizationTarget({ autoNormalize: false, exportNormalize: false, targetLufs: -14 })).toBeNull();
    expect(exportNormalizationTarget({ autoNormalize: true, exportNormalize: false, targetLufs: -14 })).toBeNull();
    expect(exportNormalizationTarget({ autoNormalize: false, exportNormalize: true, targetLufs: -14 })).toBe(-14);
  });
});

describe("Clipping-Bewertung", () => {
  it("erkennt harte Clips als kritisch", () => {
    const r = clippingReport(analysis(-10, 0.4, 12), -1);
    expect(r.level).toBe("KRITISCH");
    expect(r.hardClips).toBe(12);
    expect(r.message).toContain("12");
  });

  it("warnt bei überschrittenem Ceiling ohne harte Clips", () => {
    expect(clippingReport(analysis(-10, 0.2, 0), -1).level).toBe("WARNUNG");
  });

  it("meldet OK, wenn Ceiling eingehalten wird", () => {
    expect(clippingReport(analysis(-14, -1.1, 0), -1).level).toBe("OK");
  });
});

describe("Regel-Engine ohne automatische Verstärkung", () => {
  const ctx = {
    analysis: { ...(analysis(-22) as Analysis), crestDb: 12, lra: 6, bands: [], dcOffset: [0, 0], corrMean: 0.8, balanceDb: 0 } as Analysis,
    music: null, targetLufs: -14, ceilingDb: -1, maxEqDb: 3, maxGainDb: 6,
  };

  it("hebt den Pegel nicht an, solange autoGain nicht freigegeben ist", () => {
    const r = runDecisionEngine("neutral", 70, ctx);
    expect(r.settings.inputGainDb).toBe(0);
    expect(r.decisions.some((d) => d.ruleId === "GAIN-01")).toBe(false);
  });

  it("hebt den Pegel bei Freigabe kontrolliert an (Schalter wirkt wirklich)", () => {
    const r = runDecisionEngine("neutral", 70, { ...ctx, autoGain: true });
    expect(r.settings.inputGainDb).toBeGreaterThan(0);
    expect(r.settings.inputGainDb).toBeLessThanOrEqual(ctx.maxGainDb);
    expect(r.decisions.some((d) => d.ruleId === "GAIN-01")).toBe(true);
  });
});

describe("Ketten-Validierung", () => {
  it("ersetzt kaputte gespeicherte Ketten durch die neutrale Vorlage", () => {
    expect(sanitizeChain(undefined)).toEqual(TRANSPARENT_CHAIN);
    expect(sanitizeChain({ comp: null })).toEqual(TRANSPARENT_CHAIN);
    expect(sanitizeChain("quatsch")).toEqual(TRANSPARENT_CHAIN);
  });

  it("begrenzt absurde gespeicherte Werte (kein 999-dB-Gain aus dem Speicher)", () => {
    const restored = sanitizeChain({
      ...NEUTRAL_CHAIN,
      inputGainDb: 999,
      outputGainDb: -999,
      comp: { ...NEUTRAL_CHAIN.comp, makeupDb: 300, ratio: 500 },
      limiter: { ...NEUTRAL_CHAIN.limiter, inputGainDb: 200, ceilingDb: 6, lookaheadMs: -5 },
      stereo: { ...NEUTRAL_CHAIN.stereo, width: 42 },
    });
    expect(restored.inputGainDb).toBe(24);
    expect(restored.outputGainDb).toBe(-24);
    expect(restored.comp.makeupDb).toBe(24);
    expect(restored.comp.ratio).toBe(20);
    expect(restored.limiter.inputGainDb).toBe(24);
    expect(restored.limiter.ceilingDb).toBeLessThan(0);
    expect(restored.limiter.lookaheadMs).toBeGreaterThan(0);
    expect(restored.stereo.width).toBe(2);
  });

  it("repariert unvollständige Ketten ohne Pegel zu erfinden", () => {
    const restored = sanitizeChain({ inputGainDb: 3, bands: NEUTRAL_CHAIN.bands, comp: { on: true }, limiter: {} });
    expect(restored.inputGainDb).toBe(3);
    expect(restored.outputGainDb).toBe(0);
    expect(restored.comp.makeupDb).toBe(0);
    expect(restored.limiter.inputGainDb).toBe(0);
    expect(restored.rackOrder).toHaveLength(5);
  });
});
