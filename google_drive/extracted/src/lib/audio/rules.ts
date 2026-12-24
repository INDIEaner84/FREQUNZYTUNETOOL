/**
 * Rule-Based Mastering Decision Engine + Mix Intelligence + QA.
 * Deterministisch: Jede Regel besitzt ID, Priorität, Auslösebedingung,
 * Grenzwerte und dokumentierte Begründung. Keine KI.
 */
import type { Analysis } from "./analysis";
import type { MusicAnalysis } from "./music";

/* ---------------- Ketten-Einstellungen ---------------- */

export interface EqBand { freq: number; gainDb: number; q: number; on: boolean }
export interface ChainSettings {
  inputGainDb: number;
  highpass: { freq: number; on: boolean };
  lowShelf: { freq: number; gainDb: number; on: boolean };
  bands: EqBand[]; // 3 parametrische Bänder
  highShelf: { freq: number; gainDb: number; on: boolean };
  comp: { on: boolean; thresholdDb: number; ratio: number; attackMs: number; releaseMs: number; kneeDb: number; makeupDb: number };
  transient: { on: boolean; amountDb: number };
  stereo: { on: boolean; width: number };
  limiter: { on: boolean; ceilingDb: number; lookaheadMs: number; releaseMs: number; inputGainDb: number };
  outputGainDb: number;
  /** Modular Processing Rack: echte Verarbeitungsreihenfolge der fünf DSP-Stufen (Input/Output bleiben fix außen). */
  rackOrder?: RackStageId[];
}

export type RackStageId = "eq" | "comp" | "transient" | "stereo" | "limiter";

export const RACK_STAGE_LABELS: Record<RackStageId, string> = {
  eq: "EQ & Highpass",
  comp: "Compressor",
  transient: "Transient",
  stereo: "Stereo M/S",
  limiter: "Brickwall-Limiter",
};

export const DEFAULT_RACK_ORDER: RackStageId[] = ["eq", "comp", "transient", "stereo", "limiter"];

/** Validiert und vervollständigt eine Rack-Reihenfolge (immer eine echte Permutation aller 5 Stufen). */
export function normalizeRackOrder(order?: RackStageId[]): RackStageId[] {
  const valid = new Set<RackStageId>(DEFAULT_RACK_ORDER);
  const seen = new Set<RackStageId>();
  const out: RackStageId[] = [];
  for (const id of order ?? []) {
    if (valid.has(id) && !seen.has(id)) { out.push(id); seen.add(id); }
  }
  for (const id of DEFAULT_RACK_ORDER) if (!seen.has(id)) out.push(id);
  return out;
}

/** True, wenn der Brickwall-Limiter die letzte aktive Rack-Stufe ist (garantiert das Ceiling). */
export function isLimiterLast(order?: RackStageId[]): boolean {
  const o = normalizeRackOrder(order);
  return o[o.length - 1] === "limiter";
}

export type ProfileId = "neutral" | "warm" | "powerful" | "club" | "cinematic" | "hypnotic" | "custom";

export interface ProfileMeta {
  id: Exclude<ProfileId, "custom">;
  label: string;
  beginnerLabel: string;
  hint: string;
}

export const PROFILE_LIST: ProfileMeta[] = [
  { id: "neutral", label: "Neutral", beginnerLabel: "Transparent / Natürlich", hint: "Minimaler Eingriff, ursprüngliche Dynamik bleibt erhalten" },
  { id: "warm", label: "Warm", beginnerLabel: "Warm / Analog", hint: "Dezente tonale Verdichtung, weiche Höhen, sanfter Glue" },
  { id: "powerful", label: "Powerful", beginnerLabel: "Punchy / Dynamisch", hint: "Betonte Transienten, klarer Druck, True-Peak-Kontrolle" },
  { id: "club", label: "Loud / Club", beginnerLabel: "Loud / Club", hint: "Strafferer Subbass & Limiter-Drive für maximale Club-Präsenz" },
  { id: "cinematic", label: "Cinematic", beginnerLabel: "Cinematic / Wide", hint: "Großzügige Dynamik, sanftes Air-Band, kontrollierte Weite" },
  { id: "hypnotic", label: "Hypnotic", beginnerLabel: "Hypnotic / Atmospheric", hint: "Tiefes Fundament, zurückgenommene Härte, runde Höhen" },
];

export const NEUTRAL_CHAIN: ChainSettings = {
  inputGainDb: 0,
  highpass: { freq: 28, on: false },
  lowShelf: { freq: 110, gainDb: 0, on: true },
  bands: [
    { freq: 300, gainDb: 0, q: 1.0, on: true },
    { freq: 2500, gainDb: 0, q: 1.2, on: true },
    { freq: 8000, gainDb: 0, q: 0.9, on: true },
  ],
  highShelf: { freq: 11000, gainDb: 0, on: true },
  /* Neutral = signalneutral: keine Dynamik, kein Limiter, keine Verstärkung.
   * Messung (LUFS/True-Peak) bleibt davon unberührt und immer aktiv. */
  comp: { on: false, thresholdDb: -20, ratio: 1.4, attackMs: 30, releaseMs: 280, kneeDb: 8, makeupDb: 0 },
  transient: { on: false, amountDb: 0 },
  stereo: { on: true, width: 1.0 },
  limiter: { on: false, ceilingDb: -1.0, lookaheadMs: 5, releaseMs: 120, inputGainDb: 0 },
  outputGainDb: 0,
};

const WARM: ChainSettings = {
  inputGainDb: 0,
  highpass: { freq: 32, on: true },
  lowShelf: { freq: 115, gainDb: 1.6, on: true },
  bands: [
    { freq: 320, gainDb: -0.8, q: 0.9, on: true },
    { freq: 2800, gainDb: 0.4, q: 1.1, on: true },
    { freq: 9000, gainDb: 0.5, q: 0.8, on: true },
  ],
  highShelf: { freq: 11500, gainDb: -1.0, on: true },
  comp: { on: true, thresholdDb: -21, ratio: 2.0, attackMs: 25, releaseMs: 320, kneeDb: 10, makeupDb: 1.2 },
  transient: { on: false, amountDb: 0 },
  stereo: { on: true, width: 1.0 },
  limiter: { on: true, ceilingDb: -1.0, lookaheadMs: 5, releaseMs: 140, inputGainDb: 1.0 },
  outputGainDb: 0,
};

const POWERFUL: ChainSettings = {
  inputGainDb: 0,
  highpass: { freq: 30, on: true },
  lowShelf: { freq: 90, gainDb: 1.2, on: true },
  bands: [
    { freq: 350, gainDb: -1.2, q: 1.0, on: true },
    { freq: 3000, gainDb: 0.8, q: 1.2, on: true },
    { freq: 10000, gainDb: 1.0, q: 0.8, on: true },
  ],
  highShelf: { freq: 12000, gainDb: 1.5, on: true },
  comp: { on: true, thresholdDb: -23, ratio: 2.6, attackMs: 12, releaseMs: 180, kneeDb: 6, makeupDb: 2.0 },
  transient: { on: true, amountDb: 2.0 },
  stereo: { on: true, width: 1.05 },
  limiter: { on: true, ceilingDb: -1.0, lookaheadMs: 5, releaseMs: 100, inputGainDb: 3.0 },
  outputGainDb: 0,
};

const CLUB: ChainSettings = {
  inputGainDb: 0.6,
  highpass: { freq: 34, on: true },
  lowShelf: { freq: 88, gainDb: 1.8, on: true },
  bands: [
    { freq: 310, gainDb: -1.4, q: 1.0, on: true },
    { freq: 2900, gainDb: 1.0, q: 1.2, on: true },
    { freq: 9500, gainDb: 1.2, q: 0.9, on: true },
  ],
  highShelf: { freq: 12000, gainDb: 1.4, on: true },
  comp: { on: true, thresholdDb: -24, ratio: 3.0, attackMs: 10, releaseMs: 150, kneeDb: 5, makeupDb: 2.6 },
  transient: { on: true, amountDb: 2.4 },
  stereo: { on: true, width: 1.04 },
  limiter: { on: true, ceilingDb: -0.8, lookaheadMs: 5, releaseMs: 90, inputGainDb: 4.0 },
  outputGainDb: 0,
};

const CINEMATIC: ChainSettings = {
  inputGainDb: 0,
  highpass: { freq: 26, on: true },
  lowShelf: { freq: 95, gainDb: 1.1, on: true },
  bands: [
    { freq: 280, gainDb: -0.6, q: 0.85, on: true },
    { freq: 2400, gainDb: 0.3, q: 1.0, on: true },
    { freq: 8500, gainDb: 0.8, q: 0.75, on: true },
  ],
  highShelf: { freq: 13000, gainDb: 1.7, on: true },
  comp: { on: true, thresholdDb: -19, ratio: 1.5, attackMs: 36, releaseMs: 360, kneeDb: 12, makeupDb: 0.6 },
  transient: { on: false, amountDb: 0 },
  stereo: { on: true, width: 1.16 },
  limiter: { on: true, ceilingDb: -1.0, lookaheadMs: 6, releaseMs: 180, inputGainDb: 0.6 },
  outputGainDb: 0,
};

const HYPNOTIC: ChainSettings = {
  inputGainDb: 0,
  highpass: { freq: 30, on: true },
  lowShelf: { freq: 105, gainDb: 2.0, on: true },
  bands: [
    { freq: 340, gainDb: -0.9, q: 0.95, on: true },
    { freq: 3200, gainDb: -0.9, q: 1.1, on: true },
    { freq: 8000, gainDb: -0.5, q: 0.85, on: true },
  ],
  highShelf: { freq: 11500, gainDb: -0.8, on: true },
  comp: { on: true, thresholdDb: -22, ratio: 2.1, attackMs: 22, releaseMs: 290, kneeDb: 9, makeupDb: 1.4 },
  transient: { on: false, amountDb: 0 },
  stereo: { on: true, width: 1.1 },
  limiter: { on: true, ceilingDb: -1.2, lookaheadMs: 5, releaseMs: 150, inputGainDb: 1.4 },
  outputGainDb: 0,
};

export const PROFILES: Record<Exclude<ProfileId, "custom">, ChainSettings> = {
  neutral: NEUTRAL_CHAIN, warm: WARM, powerful: POWERFUL,
  club: CLUB, cinematic: CINEMATIC, hypnotic: HYPNOTIC,
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function clone(c: ChainSettings): ChainSettings {
  return JSON.parse(JSON.stringify(c));
}

/** Profil bei gegebener Intensität (0–100 %) gegenüber Neutral aufbauen. */
export function buildChain(profile: Exclude<ProfileId, "custom">, intensityPct: number): ChainSettings {
  const t = Math.min(100, Math.max(0, intensityPct)) / 100;
  const base = NEUTRAL_CHAIN, p = PROFILES[profile];
  const c = clone(base);
  c.highpass.freq = lerp(base.highpass.freq, p.highpass.freq, t);
  c.highpass.on = t > 0.15 ? p.highpass.on : base.highpass.on;
  c.lowShelf.gainDb = lerp(0, p.lowShelf.gainDb, t);
  c.lowShelf.freq = p.lowShelf.freq;
  c.bands.forEach((b, i) => {
    b.freq = p.bands[i].freq; b.q = lerp(1, p.bands[i].q, t);
    b.gainDb = lerp(0, p.bands[i].gainDb, t);
  });
  c.highShelf.freq = p.highShelf.freq;
  c.highShelf.gainDb = lerp(0, p.highShelf.gainDb, t);
  c.comp.on = p.comp.on;
  c.comp.thresholdDb = lerp(base.comp.thresholdDb, p.comp.thresholdDb, t);
  c.comp.ratio = lerp(base.comp.ratio, p.comp.ratio, t);
  c.comp.attackMs = lerp(base.comp.attackMs, p.comp.attackMs, t);
  c.comp.releaseMs = lerp(base.comp.releaseMs, p.comp.releaseMs, t);
  c.comp.kneeDb = lerp(base.comp.kneeDb, p.comp.kneeDb, t);
  c.comp.makeupDb = lerp(0, p.comp.makeupDb, t);
  c.transient.on = t > 0.5 ? p.transient.on : false;
  c.transient.amountDb = lerp(0, p.transient.amountDb, t);
  c.stereo.width = lerp(1, p.stereo.width, t);
  c.limiter.on = p.limiter.on;
  c.limiter.inputGainDb = lerp(0, p.limiter.inputGainDb, t);
  c.limiter.ceilingDb = p.limiter.ceilingDb;
  c.limiter.releaseMs = lerp(base.limiter.releaseMs, p.limiter.releaseMs, t);
  return c;
}

/* ---------------- Regel-Engine ---------------- */

export interface Decision {
  ruleId: string;
  title: string;
  priority: number;
  rationale: string;      // Begründung mit Messwerten
  action: string;         // durchgeführte Änderung
  certainty: "sicher" | "Hypothese";
}

export interface EngineContext {
  analysis: Analysis;
  music: MusicAnalysis | null;
  targetLufs: number;
  ceilingDb: number;
  maxEqDb: number;
  maxGainDb: number;
  /** Erlaubt der Regel-Engine automatische Pegel-Anhebung? Standard: nein. */
  autoGain?: boolean;
}

type RuleFn = (ctx: EngineContext, s: ChainSettings, push: (d: Decision) => void) => void;

const dec = (ruleId: string, title: string, priority: number, rationale: string, action: string, certainty: Decision["certainty"] = "sicher"): Decision =>
  ({ ruleId, title, priority, rationale, action, certainty });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Abweichung eines Bandes von einer Rosa-Rauschen-Referenz (-3 dB/Oktave). */
function bandDeviation(a: Analysis): Record<string, number> {
  const out: Record<string, number> = {};
  const ref = a.bands.find((b) => b.id === "mid")?.db ?? -60;
  const octavesFromMid: Record<string, number> = {
    sub: -Math.log2(1000 / 40), bass: -Math.log2(1000 / 155), lowmid: -Math.log2(1000 / 375),
    mid: 0, highmid: Math.log2(4000 / 1000), treble: Math.log2(9000 / 1000), air: Math.log2(16000 / 1000),
  };
  for (const b of a.bands) out[b.id] = b.db - (ref - 3 * (octavesFromMid[b.id] ?? 0));
  return out;
}

const RULES: { id: string; prio: number; fn: RuleFn }[] = [
  {
    id: "GAIN-01", prio: 90,
    fn: (ctx, s, push) => {
      if (ctx.autoGain !== true) return; // keine ungewollte automatische Verstärkung
      const a = ctx.analysis;
      const deficit = ctx.targetLufs - a.integratedLufs;
      const headroom = ctx.ceilingDb - a.truePeakDb;
      if (deficit > 1.5 && headroom > 1) {
        const g = clamp(Math.min(deficit, deficit - 1), 0, Math.min(ctx.maxGainDb, headroom - 1));
        if (g >= 0.5) {
          s.inputGainDb += g;
          push(dec("GAIN-01", "Pegel-Anhebung (Headroom vorhanden)", 90,
            `Integrated ${a.integratedLufs.toFixed(1)} LUFS liegt ${deficit.toFixed(1)} LU unter Ziel ${ctx.targetLufs.toFixed(1)} LUFS; True-Peak-Headroom ${headroom.toFixed(1)} dB.`,
            `Input-Gain +${g.toFixed(1)} dB (begrenzt durch max. ${ctx.maxGainDb.toFixed(1)} dB und Headroom).`));
        }
      }
    },
  },
  {
    id: "GAIN-02", prio: 95,
    fn: (ctx, s, push) => {
      const a = ctx.analysis;
      if (a.truePeakDb > ctx.ceilingDb - 0.5) {
        const g = ctx.ceilingDb - 1.0 - a.truePeakDb;
        if (g < -0.2) {
          s.inputGainDb += g;
          push(dec("GAIN-02", "Pegel-Absenkung (True Peak kritisch)", 95,
            `True Peak ${a.truePeakDb.toFixed(1)} dBTP liegt nur ${(ctx.ceilingDb - a.truePeakDb).toFixed(1)} dB unter Ceiling ${ctx.ceilingDb.toFixed(1)} dBTP – keine zusätzliche Anhebung möglich.`,
            `Input-Gain ${g.toFixed(1)} dB; Limiting übernimmt die Restverdichtung.`));
        }
      }
    },
  },
  {
    id: "EQ-LOW-01", prio: 70,
    fn: (ctx, s, push) => {
      const dev = bandDeviation(ctx.analysis);
      const excess = Math.max(dev.sub ?? 0, dev.bass ?? 0);
      if (excess > 3.5) {
        const g = clamp(-((excess - 3.5) * 0.6), -ctx.maxEqDb, -0.5);
        s.lowShelf.gainDb = clamp(s.lowShelf.gainDb + g, -ctx.maxEqDb, ctx.maxEqDb);
        push(dec("EQ-LOW-01", "Bass-Korrektur (Low-Shelf)", 70,
          `Subbass/Bass weicht ${excess.toFixed(1)} dB von der Rosa-Rauschen-Referenz ab (Toleranz 3,5 dB).`,
          `Low-Shelf ${g.toFixed(1)} dB @ ${s.lowShelf.freq} Hz, begrenzt auf ±${ctx.maxEqDb.toFixed(1)} dB.`));
      }
    },
  },
  {
    id: "EQ-MUD-01", prio: 65,
    fn: (ctx, s, push) => {
      const dev = bandDeviation(ctx.analysis);
      if ((dev.lowmid ?? 0) > 3) {
        const g = clamp(-((dev.lowmid - 3) * 0.5), -ctx.maxEqDb, -0.5);
        s.bands[0].gainDb = clamp(s.bands[0].gainDb + g, -ctx.maxEqDb, ctx.maxEqDb);
        push(dec("EQ-MUD-01", "Low-Mid-Entlastung", 65,
          `Low-Mids (250–500 Hz) ${dev.lowmid.toFixed(1)} dB über Referenz – mögliche Mulmigkeit/Maskierung.`,
          `Bell-Filter ${g.toFixed(1)} dB @ ${s.bands[0].freq} Hz.`));
      }
    },
  },
  {
    id: "EQ-HARSH-01", prio: 65,
    fn: (ctx, s, push) => {
      const dev = bandDeviation(ctx.analysis);
      if ((dev.highmid ?? 0) > 3.5) {
        const g = clamp(-((dev.highmid - 3.5) * 0.5), -ctx.maxEqDb, -0.5);
        s.bands[1].gainDb = clamp(s.bands[1].gainDb + g, -ctx.maxEqDb, ctx.maxEqDb);
        push(dec("EQ-HARSH-01", "Härte in oberen Mitten reduzieren", 65,
          `High-Mids (2–6 kHz) ${dev.highmid.toFixed(1)} dB über Referenz – mögliche Härte/Schärfe.`,
          `Bell-Filter ${g.toFixed(1)} dB @ ${s.bands[1].freq} Hz.`));
      }
    },
  },
  {
    id: "EQ-AIR-01", prio: 50,
    fn: (ctx, s, push) => {
      const dev = bandDeviation(ctx.analysis);
      if ((dev.air ?? 0) < -4 && ctx.analysis.spectrumNyquist >= 16000) {
        const g = clamp(-(dev.air + 4) * 0.4, 0.5, ctx.maxEqDb * 0.8);
        s.highShelf.gainDb = clamp(s.highShelf.gainDb + g, -ctx.maxEqDb, ctx.maxEqDb);
        push(dec("EQ-AIR-01", "Air-Anhebung", 50,
          `Air-Band (>12 kHz) ${Math.abs(dev.air).toFixed(1)} dB unter Referenz.`,
          `High-Shelf +${g.toFixed(1)} dB @ ${(s.highShelf.freq / 1000).toFixed(1)} kHz.`));
      }
    },
  },
  {
    id: "DYN-01", prio: 85,
    fn: (ctx, s, push) => {
      const a = ctx.analysis;
      if (a.crestDb < 7.5 && a.lra < 4) {
        s.comp.ratio = Math.min(s.comp.ratio, 1.3);
        s.comp.thresholdDb = Math.min(s.comp.thresholdDb, -26);
        push(dec("DYN-01", "Dynamik bereits stark reduziert – Kompression zurücknehmen", 85,
          `Crest-Faktor ${a.crestDb.toFixed(1)} dB und LRA ${a.lra.toFixed(1)} LU deuten auf stark verdichtetes Material; weitere Kompression würde pumpen.`,
          "Kompressor-Verhältnis auf ≤ 1,3 begrenzt, Threshold abgesenkt.", "Hypothese"));
      }
    },
  },
  {
    id: "DYN-02", prio: 60,
    fn: (ctx, s, push) => {
      const m = ctx.music;
      if (m && m.onsetRate > 3.5 && m.regularity > 0.45) {
        s.comp.attackMs = Math.max(s.comp.attackMs, 18);
        s.comp.ratio = Math.min(s.comp.ratio, 2.2);
        push(dec("DYN-02", "Perkussives Material: Transienten schonen", 60,
          `${m.onsetRate.toFixed(1)} Onsets/s bei ${(m.regularity * 100).toFixed(0)} % Regelmäßigkeit – kurze Attack-Zeiten würden Anschläge beschneiden.`,
          `Attack ≥ ${s.comp.attackMs.toFixed(0)} ms, Ratio ≤ ${s.comp.ratio.toFixed(1)}.`));
      }
    },
  },
  {
    id: "DYN-03", prio: 60,
    fn: (ctx, s, push) => {
      const m = ctx.music;
      const a = ctx.analysis;
      if (m && m.onsetRate < 1.2 && a.lra > 8) {
        s.comp.on = false;
        s.transient.on = false;
        push(dec("DYN-03", "Flächiges, dynamisches Material: Kompression deaktivieren", 60,
          `Nur ${m.onsetRate.toFixed(1)} Onsets/s bei LRA ${a.lra.toFixed(1)} LU – Kompression würde die räumliche Wirkung zerstören.`,
          "Kompressor und Transienten-Stufe umgangen (Bypass)."));
      }
    },
  },
  {
    id: "WIDTH-01", prio: 88,
    fn: (ctx, s, push) => {
      const a = ctx.analysis;
      if (a.channelCount >= 2 && a.corrMean < 0.3) {
        s.stereo.width = Math.min(s.stereo.width, 1.0);
        push(dec("WIDTH-01", "Phasenproblem – keine Stereo-Verbreiterung", 88,
          `Mittlere L/R-Korrelation ${a.corrMean.toFixed(2)} (< 0,3) – Mono-Abmischung riskiert Auslöschungen.`,
          "Stereo-Breite auf ≤ 1,0 begrenzt; Warnung im QA-Bericht."));
      }
    },
  },
  {
    id: "LIM-01", prio: 99,
    fn: (ctx, s, push) => {
      if (!s.limiter.on) {
        s.limiter.on = true;
        push(dec("LIM-01", "Brickwall-Limmer aktiviert", 99,
          `Ceiling ${ctx.ceilingDb.toFixed(1)} dBTP muss garantiert werden.`, "Limiter eingeschaltet."));
      }
      s.limiter.ceilingDb = ctx.ceilingDb;
    },
  },
  {
    id: "DC-01", prio: 80,
    fn: (ctx, s, push) => {
      const a = ctx.analysis;
      const dc = Math.max(...a.dcOffset.map(Math.abs));
      if (dc > 0.0025) {
        s.highpass.on = true;
        s.highpass.freq = Math.max(s.highpass.freq, 35);
        push(dec("DC-01", "DC-Offset festgestellt", 80,
          `DC-Offset ${(dc * 100).toFixed(2)} % (> 0,25 %) – verschiebt den Arbeitspunkt und kostet Headroom.`,
          `Highpass bei ${s.highpass.freq} Hz aktiviert.`));
      }
    },
  },
];

export function runDecisionEngine(
  profile: Exclude<ProfileId, "custom">,
  intensityPct: number,
  ctx: EngineContext
): { settings: ChainSettings; decisions: Decision[] } {
  const settings = buildChain(profile, intensityPct);
  const decisions: Decision[] = [];
  const push = (d: Decision) => decisions.push(d);
  const ordered = [...RULES].sort((a, b) => b.prio - a.prio);
  for (const r of ordered) r.fn(ctx, settings, push);
  // Wechselwirkung: Input-Gain nie über maxGain
  settings.inputGainDb = clamp(settings.inputGainDb, -ctx.maxGainDb, ctx.maxGainDb);
  return { settings, decisions };
}

/* ---------------- Referenz-Matching (Matchering-Prinzip, regelbasiert & begrenzt) ---------------- */

export interface RefMatchOptions {
  matchFreq: boolean; matchLoudness: boolean; matchStereo: boolean;
  maxEqDb: number; maxGainDb: number;
}

export function referenceDeltas(target: Analysis, ref: Analysis): { id: string; label: string; deltaDb: number }[] {
  return target.bands.map((b, i) => ({
    id: b.id, label: b.label, deltaDb: (ref.bands[i]?.db ?? b.db) - b.db,
  }));
}

export function buildReferenceCorrections(
  target: Analysis, ref: Analysis, opts: RefMatchOptions
): { decisions: Decision[]; applyTo: (s: ChainSettings) => void; loudnessGainDb: number; widthDelta: number } {
  const decisions: Decision[] = [];
  const deltas = referenceDeltas(target, ref);
  const eqCorrections: { band: number; shelf: "low" | "high" | null; gainDb: number; freq: number }[] = [];
  if (opts.matchFreq) {
    for (const d of deltas) {
      let g = clamp(d.deltaDb * 0.5, -opts.maxEqDb, opts.maxEqDb); // nur 50 % der Differenz, begrenzt
      if (Math.abs(g) < 0.4) continue;
      if (d.id === "sub" || d.id === "bass") { eqCorrections.push({ band: -1, shelf: "low", gainDb: g, freq: 110 }); }
      else if (d.id === "treble" || d.id === "air") { eqCorrections.push({ band: -1, shelf: "high", gainDb: g, freq: 11000 }); }
      else if (d.id === "lowmid") { eqCorrections.push({ band: 0, shelf: null, gainDb: g, freq: 320 }); }
      else if (d.id === "highmid") { eqCorrections.push({ band: 1, shelf: null, gainDb: g, freq: 2800 }); }
      else if (d.id === "mid") { eqCorrections.push({ band: 2, shelf: null, gainDb: g * 0.6, freq: 1000 }); }
    }
    if (eqCorrections.length)
      decisions.push(dec("REF-EQ-01", "Spektrale Annäherung an Referenz", 55,
        `Band-Differenzen zur Referenz: ${deltas.map((d) => `${d.label} ${d.deltaDb >= 0 ? "+" : ""}${d.deltaDb.toFixed(1)} dB`).join(", ")}.`,
        `${eqCorrections.length} EQ-Korrekturen (50 % der Differenz, max. ±${opts.maxEqDb.toFixed(1)} dB) – Charakter des Zieltracks bleibt erhalten.`, "Hypothese"));
  }
  let loudnessGainDb = 0;
  if (opts.matchLoudness) {
    loudnessGainDb = clamp(ref.integratedLufs - target.integratedLufs, -opts.maxGainDb, opts.maxGainDb);
    decisions.push(dec("REF-GAIN-01", "Lautheitsangleichung an Referenz", 75,
      `Referenz ${ref.integratedLufs.toFixed(1)} LUFS vs. Ziel ${target.integratedLufs.toFixed(1)} LUFS (Δ ${(ref.integratedLufs - target.integratedLufs).toFixed(1)} LU).`,
      `Gain ${loudnessGainDb >= 0 ? "+" : ""}${loudnessGainDb.toFixed(1)} dB, begrenzt auf ±${opts.maxGainDb.toFixed(1)} dB.`));
  }
  let widthDelta = 0;
  if (opts.matchStereo && target.channelCount >= 2 && ref.channelCount >= 2) {
    widthDelta = clamp(ref.widthEstimate - target.widthEstimate, -0.25, 0.25);
    if (Math.abs(widthDelta) >= 0.03)
      decisions.push(dec("REF-WIDTH-01", "Stereo-Breitenangleichung", 50,
        `Side/Mid-Breite Ziel ${(target.widthEstimate * 100).toFixed(0)} % vs. Referenz ${(ref.widthEstimate * 100).toFixed(0)} %.`,
        `Breitenanpassung ${widthDelta >= 0 ? "+" : ""}${(widthDelta * 100).toFixed(0)} %, begrenzt auf ±25 %.`, "Hypothese"));
    if (target.corrMean < 0.3 && widthDelta > 0) {
      widthDelta = 0;
      decisions.push(dec("WIDTH-01", "Phasenproblem – Referenz-Verbreiterung verworfen", 88,
        `Korrelation ${target.corrMean.toFixed(2)} zu niedrig für Verbreiterung.`, "Keine Änderung."));
    }
  }
  const applyTo = (s: ChainSettings) => {
    for (const c of eqCorrections) {
      if (c.shelf === "low") s.lowShelf.gainDb = clamp(s.lowShelf.gainDb + c.gainDb, -opts.maxEqDb, opts.maxEqDb);
      else if (c.shelf === "high") s.highShelf.gainDb = clamp(s.highShelf.gainDb + c.gainDb, -opts.maxEqDb, opts.maxEqDb);
      else s.bands[c.band].gainDb = clamp(s.bands[c.band].gainDb + c.gainDb, -opts.maxEqDb, opts.maxEqDb);
    }
    s.inputGainDb = clamp(s.inputGainDb + loudnessGainDb, -opts.maxGainDb, opts.maxGainDb);
    if (Math.abs(widthDelta) >= 0.03) s.stereo.width = clamp(s.stereo.width + widthDelta, 0.6, 1.4);
  };
  return { decisions, applyTo, loudnessGainDb, widthDelta };
}

/* ---------------- Mix Intelligence: Problemerkennung ---------------- */

export type Severity = "info" | "warnung" | "kritisch";
export interface Finding {
  id: string; category: "Frequenz" | "Dynamik" | "Stereo" | "Technik";
  title: string; severity: Severity;
  measure: string; range: string;
  cause: string; suggestion: string;
  certainty: "sicher" | "Hypothese";
  fixableInMastering: boolean;
  timeSec?: number;
}

export function mixDiagnostics(a: Analysis, m: MusicAnalysis | null): Finding[] {
  const out: Finding[] = [];
  const dev = bandDeviation(a);
  if ((dev.sub ?? 0) > 5)
    out.push({ id: "MX-SUB-01", category: "Frequenz", title: "Übermäßiger Subbass", severity: "warnung", measure: `${(dev.sub ?? 0).toFixed(1)} dB über Referenz`, range: "20–60 Hz", cause: "Zu viel Energie unter 60 Hz – kann Limiter und Wiedergabesysteme überfordern.", suggestion: "Subbass per Highpass oder Low-Shelf kontrollieren; im Mix: Bass-Spuren prüfen.", certainty: "sicher", fixableInMastering: (dev.sub ?? 0) < 9, timeSec: 0 });
  if ((dev.lowmid ?? 0) > 4)
    out.push({ id: "MX-MUD-01", category: "Frequenz", title: "Low-Mid-Ansammlung (Mulm)", severity: "warnung", measure: `${(dev.lowmid ?? 0).toFixed(1)} dB über Referenz`, range: "250–500 Hz", cause: "Überlagerungen von Bass, Keys und Stimmen in den Low-Mids.", suggestion: "Im Mix einzelne Spuren entlasten; im Mastering leichte Bell-Absenkung möglich.", certainty: "Hypothese", fixableInMastering: true });
  if ((dev.highmid ?? 0) > 4.5)
    out.push({ id: "MX-HARSH-01", category: "Frequenz", title: "Harte obere Mitten", severity: "warnung", measure: `${(dev.highmid ?? 0).toFixed(1)} dB über Referenz`, range: "2–6 kHz", cause: "Mögliche Härte durch Verzerrung, aggressive Kompression oder resonante Mikrofone.", suggestion: "De-Esser/Entzerrung im Mix; Mastering: vorsichtige Absenkung.", certainty: "Hypothese", fixableInMastering: true });
  if ((dev.air ?? 0) < -6 && a.spectrumNyquist >= 16000)
    out.push({ id: "MX-AIR-01", category: "Frequenz", title: "Wenig Air/Energie über 12 kHz", severity: "info", measure: `${Math.abs(dev.air ?? 0).toFixed(1)} dB unter Referenz`, range: ">12 kHz", cause: "Bandbegrenzte Quellen oder dunkles Mixing.", suggestion: "Optional dezenter High-Shelf; kein Fehler an sich.", certainty: "sicher", fixableInMastering: true });
  if (a.crestDb < 7 && a.lra < 3.5)
    out.push({ id: "MX-DYN-01", category: "Dynamik", title: "Sehr geringe Dynamik (starke Vorverdichtung)", severity: "warnung", measure: `Crest ${a.crestDb.toFixed(1)} dB, LRA ${a.lra.toFixed(1)} LU`, range: "gesamter Track", cause: "Mix-Bus-Kompression/Limiting bereits sehr stark.", suggestion: "Mix-Revision mit weniger Bus-Kompression; Mastering kann Dynamik nicht zurückbringen.", certainty: "sicher", fixableInMastering: false });
  if (a.pumpingScore > 0.35)
    out.push({ id: "MX-PUMP-01", category: "Dynamik", title: "Pumping-Verdacht", severity: "info", measure: `Modulations-Score ${(a.pumpingScore * 100).toFixed(0)} %`, range: "0,3–2,5 Hz Modulation", cause: "Periodische Pegelschwankung, typisch für aggressive Gain-Reduktion.", suggestion: "Attack/Release der Mix-Kompressoren prüfen.", certainty: "Hypothese", fixableInMastering: false });
  if (a.hardClipSamples > 0)
    out.push({ id: "MX-CLIP-01", category: "Technik", title: "Digitale Übersteuerung (harte Clips)", severity: "kritisch", measure: `${a.hardClipSamples} Samples ≥ 1,0`, range: "vereinzelt im Zeitverlauf", cause: "Übersteuerung bereits im Mix/Render.", suggestion: "Neuer Render mit Headroom empfohlen; Mastering kann Clipping-Artefakte nicht entfernen.", certainty: "sicher", fixableInMastering: false });
  else if (a.clippingSamples > 100)
    out.push({ id: "MX-CLIP-02", category: "Technik", title: "Clipping-Verdacht (Samples nahe Vollaussteuerung)", severity: "warnung", measure: `${a.clippingSamples} Samples ≥ −0,0003 dBFS`, range: "Zeitverlauf", cause: "Möglicherweise flach limitierter Mix.", suggestion: "Wellenform auf flache Spitzen prüfen.", certainty: "Hypothese", fixableInMastering: false });
  if (Math.max(...a.dcOffset.map(Math.abs)) > 0.0025)
    out.push({ id: "MX-DC-01", category: "Technik", title: "DC-Offset", severity: "warnung", measure: `${(Math.max(...a.dcOffset.map(Math.abs)) * 100).toFixed(2)} %`, range: "0 Hz", cause: "Ursache oft defekte Treiber oder asymmetrische Verarbeitung.", suggestion: "Highpass-Filterung; Quelle prüfen.", certainty: "sicher", fixableInMastering: true });
  if (a.channelCount >= 2) {
    if (Math.abs(a.balanceDb) > 1.5)
      out.push({ id: "MX-BAL-01", category: "Stereo", title: "L/R-Pegelungleichgewicht", severity: "warnung", measure: `${a.balanceDb >= 0 ? "L" : "R"} +${Math.abs(a.balanceDb).toFixed(1)} dB`, range: "gesamter Track", cause: "Breit verteilte Quellen oder Panorama-Asymmetrie.", suggestion: "Panorama im Mix prüfen; Mastering-Korrektur verändert das Stereobild.", certainty: "sicher", fixableInMastering: false });
    if (a.corrMean < 0.2)
      out.push({ id: "MX-PHASE-01", category: "Stereo", title: "Mono-Kompatibilität gefährdet", severity: "kritisch", measure: `Korrelation Ø ${a.corrMean.toFixed(2)} (Minimum ${a.corrMin.toFixed(2)})`, range: "gesamter Track", cause: "Phasenverschobene Stereo-Signale (z. B. Haas-Effekt, korrelierte Effekte).", suggestion: "Mono-Abmischung der Mix-Spuren prüfen; im Mastering keine Verbreiterung.", certainty: "sicher", fixableInMastering: false });
    if (a.msRatioDb > 3)
      out.push({ id: "MX-SIDE-01", category: "Stereo", title: "Sehr hoher Side-Anteil", severity: "info", measure: `S/M ${a.msRatioDb.toFixed(1)} dB`, range: "gesamter Track", cause: "Breites Stereo-Mixing, ggf. übertriebene Widening-Effekte.", suggestion: "Mono-Kompatibilität testen.", certainty: "Hypothese", fixableInMastering: false });
  }
  if (m && m.tempoDrift > 0.06)
    out.push({ id: "MX-TEMPO-01", category: "Technik", title: "Deutliche Tempo-Instabilität", severity: "info", measure: `Ø Abweichung ${(m.tempoDrift * 100).toFixed(1)} % vom Beat-Grid`, range: "Zeitverlauf", cause: "Live-Aufnahme oder bewusstes Rubato.", suggestion: "Kein Fehler – bei Beat-orientiertem Mastering beachten.", certainty: "Hypothese", fixableInMastering: false });
  if (a.silent)
    out.push({ id: "MX-SIL-01", category: "Technik", title: "Signal ist nahezu Stille", severity: "kritisch", measure: `Integrated ${a.integratedLufs.toFixed(1)} LUFS, Peak ${a.samplePeakDb.toFixed(1)} dBFS`, range: "gesamter Track", cause: "Falsche Spur exportiert oder Gain-Problem.", suggestion: "Quelldatei prüfen.", certainty: "sicher", fixableInMastering: false });
  return out;
}

/* ---------------- QA (nach jeder Verarbeitung) ---------------- */

export type QaStatus = "PASS" | "WARNUNG" | "FAIL";
export interface QaCheck { id: string; name: string; status: QaStatus; value: string; detail: string }

export function qaChecks(a: Analysis, settings: ChainSettings, targetLufs: number): QaCheck[] {
  const checks: QaCheck[] = [];
  const ceil = settings.limiter.ceilingDb;
  const tpOk = a.truePeakDb <= ceil + 0.15;
  checks.push({ id: "QA-TP", name: "True Peak ≤ Ceiling", status: tpOk ? "PASS" : "FAIL", value: `${a.truePeakDb.toFixed(2)} dBTP (Ceiling ${ceil.toFixed(1)})`, detail: tpOk ? "Brickwall-Limiter hält das Ceiling ein." : "Ceiling überschritten – Limiter-Parameter prüfen." });
  checks.push({ id: "QA-SP", name: "Sample Peak < Vollaussteuerung", status: a.samplePeak < 1 ? "PASS" : "FAIL", value: `${a.samplePeakDb.toFixed(2)} dBFS`, detail: a.samplePeak < 1 ? "Keine Übersteuerung." : "Samples ≥ 1,0 vorhanden." });
  const lufsDiff = Math.abs(a.integratedLufs - targetLufs);
  checks.push({ id: "QA-LUFS", name: `Integrated Loudness ≈ ${targetLufs.toFixed(1)} LUFS`, status: lufsDiff <= 1.2 ? "PASS" : lufsDiff <= 2.5 ? "WARNUNG" : "FAIL", value: `${a.integratedLufs.toFixed(2)} LUFS (Δ ${lufsDiff.toFixed(2)} LU)`, detail: lufsDiff <= 1.2 ? "Ziellautheit erreicht." : "Auto-Normalisierung (2. Render-Durchlauf) empfohlen." });
  checks.push({ id: "QA-CLIP", name: "Clipping nach Verarbeitung", status: a.hardClipSamples === 0 ? "PASS" : "FAIL", value: `${a.hardClipSamples} harte Clips`, detail: a.hardClipSamples === 0 ? "Keine digitalen Clips." : "Neue Übersteuerung entstanden – Gain reduzieren." });
  const dc = Math.max(...a.dcOffset.map(Math.abs));
  checks.push({ id: "QA-DC", name: "DC-Offset", status: dc < 0.001 ? "PASS" : dc < 0.005 ? "WARNUNG" : "FAIL", value: `${(dc * 100).toFixed(3)} %`, detail: dc < 0.001 ? "Kein relevanter Gleichanteil." : "Gleichanteil vorhanden – Highpass prüfen." });
  const corrOk = a.channelCount < 2 ? "PASS" : a.corrMean >= 0 ? "PASS" : a.corrMean >= -0.3 ? "WARNUNG" : "FAIL";
  checks.push({ id: "QA-CORR", name: "Stereo-Korrelation / Mono-Kompatibilität", status: corrOk, value: a.channelCount < 2 ? "Mono" : `Ø ${a.corrMean.toFixed(2)} / min ${a.corrMin.toFixed(2)}`, detail: corrOk === "PASS" ? "Mono-tauglich." : "Phasenauslöschungen bei Mono-Abmischung möglich." });
  const balOk = a.channelCount < 2 || Math.abs(a.balanceDb) <= 1.5;
  checks.push({ id: "QA-BAL", name: "Kanalbalance", status: balOk ? "PASS" : "WARNUNG", value: a.channelCount < 2 ? "Mono" : `${a.balanceDb >= 0 ? "L" : "R"} +${Math.abs(a.balanceDb).toFixed(2)} dB`, detail: balOk ? "Ausgewogen." : "Deutliche Asymmetrie." });
  checks.push({ id: "QA-SIL", name: "Signalintegrität (keine Stille/NaN)", status: !a.silent && a.nanFree ? "PASS" : "FAIL", value: `${a.integratedLufs.toFixed(1)} LUFS`, detail: !a.silent && a.nanFree ? "Reguläres Audiomaterial, keine NaN/Inf-Werte." : "Stille oder fehlerhafte Daten erkannt." });
  checks.push({ id: "QA-LRA", name: "Loudness Range plausibel", status: a.lra >= 0.5 && a.lra <= 25 ? "PASS" : "WARNUNG", value: `${a.lra.toFixed(2)} LU`, detail: "Extremwerte können auf Messartefakte oder Sondermaterial hinweisen." });
  return checks;
}

export const qaOverall = (checks: QaCheck[]): QaStatus =>
  checks.some((c) => c.status === "FAIL") ? "FAIL" : checks.some((c) => c.status === "WARNUNG") ? "WARNUNG" : "PASS";
