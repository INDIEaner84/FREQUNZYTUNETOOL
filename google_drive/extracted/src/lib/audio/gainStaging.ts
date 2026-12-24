/**
 * Gain-Staging & Loudness-Politik (Audit 2026-12-24, Teil B).
 *
 * Problem vor dem Audit: Verstärkung passierte an mehreren Stellen gleichzeitig
 * und unsichtbar (Profil-Makeup, Limiter-Input-Gain, Auto-Normalisierung im
 * zweiten Renderdurchlauf, Export-Normalisierung). Diese Datei macht die
 * Gain-Stufen sichtbar und kapselt die Entscheidungen als reine Funktionen,
 * damit sie testbar sind und nicht wieder in der UI versteckt entstehen.
 *
 * Leitlinie:
 *  - Messung (LUFS/True-Peak/Clipping) ist immer aktiv und signalneutral.
 *  - Verstärkung ist immer eine *explizite* Entscheidung des Nutzers.
 *  - Auto-Normalisierung ist standardmäßig aus und ändert nie die Kette.
 */
import type { Analysis } from "./analysis";
import type { ChainSettings } from "./rules";
import { NEUTRAL_CHAIN, normalizeRackOrder } from "./rules";

/* ---------------- Transparente Kette (Messung ohne Klangänderung) ---------------- */

/** Kette ohne jede Pegel- oder Klangänderung: alle Module aus, alle Gains 0 dB. */
export const TRANSPARENT_CHAIN: ChainSettings = {
  inputGainDb: 0,
  highpass: { freq: 28, on: false },
  lowShelf: { freq: 110, gainDb: 0, on: false },
  bands: [
    { freq: 300, gainDb: 0, q: 1.0, on: false },
    { freq: 2500, gainDb: 0, q: 1.2, on: false },
    { freq: 8000, gainDb: 0, q: 0.9, on: false },
  ],
  highShelf: { freq: 11000, gainDb: 0, on: false },
  comp: { on: false, thresholdDb: -20, ratio: 1.4, attackMs: 30, releaseMs: 280, kneeDb: 8, makeupDb: 0 },
  transient: { on: false, amountDb: 0 },
  stereo: { on: false, width: 1.0 },
  limiter: { on: false, ceilingDb: -1.0, lookaheadMs: 5, releaseMs: 120, inputGainDb: 0 },
  outputGainDb: 0,
  rackOrder: ["eq", "comp", "transient", "stereo", "limiter"],
};

export function cloneChain(chain: ChainSettings): ChainSettings {
  return JSON.parse(JSON.stringify(chain)) as ChainSettings;
}

/** True, wenn die Kette das Signal nicht verändert (alle Module aus, Gains 0). */
export function isSignalNeutral(chain: ChainSettings, tolDb = 0.001): boolean {
  const near = (v: number) => Math.abs(v) <= tolDb;
  if (!near(chain.inputGainDb) || !near(chain.outputGainDb)) return false;
  if (chain.highpass.on) return false;
  if (chain.lowShelf.on && Math.abs(chain.lowShelf.gainDb) > tolDb) return false;
  if (chain.highShelf.on && Math.abs(chain.highShelf.gainDb) > tolDb) return false;
  if (chain.bands.some((b) => b.on && Math.abs(b.gainDb) > tolDb)) return false;
  if (chain.transient.on && chain.transient.amountDb > tolDb) return false;
  if (chain.stereo.on && Math.abs(chain.stereo.width - 1) > tolDb) return false;
  if (chain.comp.on && (chain.comp.ratio > 1.01 || chain.comp.makeupDb > tolDb)) return false;
  if (chain.limiter.on && (chain.limiter.inputGainDb > tolDb || chain.limiter.ceilingDb > -0.05)) return false;
  return true;
}

/* ---------------- Sichtbare Gain-Stufen ---------------- */

export interface GainStage {
  id: "input" | "comp_makeup" | "limiter_drive" | "output" | "auto_normalize";
  label: string;
  /** Verstärkung in dB; 0 = wirkungslos. */
  db: number;
  /** Herkunft: Nutzer, Profil/Regel-Engine oder Automatik. */
  origin: "user" | "profile" | "auto";
  /** False, wenn die Stufe im aktuellen Zustand nicht im Signalweg liegt. */
  active: boolean;
}

/**
 * Listet alle Pegel-Stufen der aktuellen Kette in Signalreihenfolge.
 * Nur aktive Stufen mit |dB| > 0 verstärken tatsächlich.
 */
export function chainGainStages(chain: ChainSettings, autoNormalizeDb = 0): GainStage[] {
  const stages: GainStage[] = [
    { id: "input", label: "Input Gain", db: chain.inputGainDb, origin: "user", active: true },
    {
      id: "comp_makeup",
      label: "Kompressor-Makeup",
      db: chain.comp.makeupDb,
      origin: "profile",
      active: chain.comp.on,
    },
    {
      id: "limiter_drive",
      label: "Limiter-Input-Gain",
      db: chain.limiter.inputGainDb,
      origin: "profile",
      active: chain.limiter.on,
    },
    { id: "output", label: "Output Gain", db: chain.outputGainDb, origin: "user", active: true },
    {
      id: "auto_normalize",
      label: "Auto-Normalisierung",
      db: autoNormalizeDb,
      origin: "auto",
      active: Math.abs(autoNormalizeDb) > 0.001,
    },
  ];
  return stages;
}

/** Summe aller aktiven, tatsächlich wirksamen Verstärkungen in dB. */
export function chainGainTotalDb(chain: ChainSettings, autoNormalizeDb = 0): number {
  return chainGainStages(chain, autoNormalizeDb)
    .filter((s) => s.active)
    .reduce((sum, s) => sum + s.db, 0);
}

/* ---------------- Auto-Normalisierung ---------------- */

export interface NormalizationRequest {
  /** Ohne explizite Freigabe wird nie verstärkt. */
  enabled: boolean;
  integratedLufs: number;
  truePeakDb: number;
  targetLufs: number;
  ceilingDb: number;
  /** Obergrenze der Korrektur (Standard ±12 dB). */
  maxDb?: number;
  /** Ab dieser Änderung wird überhaupt eingegriffen (Standard 0,3 dB). */
  thresholdDb?: number;
}

/**
 * Gain einer optionalen Loudness-Angleichung. Gibt immer 0 zurück, wenn die
 * Normalisierung nicht eingeschaltet ist – kein „stiller" Auto-Gain.
 */
export function normalizationGainDb(req: NormalizationRequest): number {
  if (!req.enabled) return 0;
  if (!Number.isFinite(req.integratedLufs) || !Number.isFinite(req.truePeakDb)) return 0;
  if (!Number.isFinite(req.targetLufs) || !Number.isFinite(req.ceilingDb)) return 0;
  if (req.integratedLufs <= -70) return 0; // Stille/kein Messwert – nicht "hochziehen"
  const max = req.maxDb ?? 12;
  const threshold = req.thresholdDb ?? 0.3;
  const lufsGain = req.targetLufs - req.integratedLufs;
  const tpHeadroom = req.ceilingDb - req.truePeakDb;
  const gain = Math.min(Math.max(lufsGain, -max), Math.min(max, tpHeadroom));
  return Math.abs(gain) >= threshold ? Number(gain.toFixed(3)) : 0;
}

/** Export-Normalisierung: separat und standardmäßig aus. */
export function exportNormalizationTarget(
  settings: { autoNormalize: boolean; exportNormalize?: boolean; targetLufs: number },
): number | null {
  const requested = settings.exportNormalize ?? settings.autoNormalize;
  return requested ? settings.targetLufs : null;
}

/* ---------------- True-Peak- und Clipping-Bewertung ---------------- */

export type ClippingLevel = "OK" | "WARNUNG" | "KRITISCH";

export interface ClippingReport {
  level: ClippingLevel;
  hardClips: number;
  peakDb: number;
  ceilingDb: number;
  message: string;
}

/** Bewertet echtes digitales Clipping (Samples ≥ 1,0) und Ceiling-Überschreitung. */
export function clippingReport(a: Pick<Analysis, "hardClipSamples" | "truePeakDb">, ceilingDb: number): ClippingReport {
  const peakDb = Number.isFinite(a.truePeakDb) ? a.truePeakDb : -240;
  const hardClips = Number.isFinite(a.hardClipSamples) ? Math.max(0, Math.round(a.hardClipSamples)) : 0;
  const ceiling = Number.isFinite(ceilingDb) ? ceilingDb : -1;
  const over = peakDb > ceiling + 0.15;
  const a2 = { hardClipSamples: hardClips };
  if (a2.hardClipSamples > 0) {
    return {
      level: "KRITISCH",
      hardClips,
      peakDb,
      ceilingDb: ceiling,
      message: `${hardClips} harte Clips – Gain reduzieren oder Limiter einschalten.`,
    };
  }
  if (over) {
    return {
      level: "WARNUNG",
      hardClips: 0,
      peakDb,
      ceilingDb: ceiling,
      message: `True Peak ${peakDb.toFixed(2)} dBTP über Ceiling ${ceiling.toFixed(1)} dBTP.`,
    };
  }
  return { level: "OK", hardClips: 0, peakDb, ceilingDb: ceiling, message: "Kein Clipping, Ceiling eingehalten." };
}

/* ---------------- Ketten-Validierung ---------------- */

/** Repariert eine geladene Kette (alter/fehlender Stand) ohne Pegel zu erfinden. */
export function sanitizeChain(input: unknown, fallback: ChainSettings = TRANSPARENT_CHAIN): ChainSettings {
  if (!input || typeof input !== "object") return cloneChain(fallback);
  const raw = input as Partial<ChainSettings>;
  if (!raw.comp || !raw.limiter || !Array.isArray(raw.bands) || raw.bands.length !== 3) {
    return cloneChain(fallback);
  }
  const base = cloneChain(NEUTRAL_CHAIN);
  const merged: ChainSettings = {
    ...base,
    ...raw,
    highpass: { ...base.highpass, ...raw.highpass },
    lowShelf: { ...base.lowShelf, ...raw.lowShelf },
    highShelf: { ...base.highShelf, ...raw.highShelf },
    bands: raw.bands.map((b, i) => ({ ...base.bands[i], ...b })),
    comp: { ...base.comp, ...raw.comp },
    transient: { ...base.transient, ...raw.transient },
    stereo: { ...base.stereo, ...raw.stereo },
    limiter: { ...base.limiter, ...raw.limiter },
  };
  merged.rackOrder = normalizeRackOrder(merged.rackOrder);
  const num = (v: unknown, d: number, lo = -24, hi = 24) => {
    if (typeof v !== "number" || !Number.isFinite(v)) return d;
    return Math.min(hi, Math.max(lo, v));
  };
  merged.inputGainDb = num(merged.inputGainDb, 0);
  merged.outputGainDb = num(merged.outputGainDb, 0);
  merged.comp.makeupDb = num(merged.comp.makeupDb, 0, 0, 24);
  merged.limiter.inputGainDb = num(merged.limiter.inputGainDb, 0, 0, 24);
  merged.limiter.ceilingDb = num(merged.limiter.ceilingDb, -1, -24, -0.1);
  merged.limiter.lookaheadMs = num(merged.limiter.lookaheadMs, 5, 0.1, 50);
  merged.limiter.releaseMs = num(merged.limiter.releaseMs, 120, 5, 2000);
  merged.comp.ratio = num(merged.comp.ratio, 1.4, 1, 20);
  merged.comp.thresholdDb = num(merged.comp.thresholdDb, -20, -80, 0);
  merged.stereo.width = num(merged.stereo.width, 1, 0, 2);
  return merged;
}
