/**
 * SOUND-DESIGN-REKONSTRUKTION – Bewertungskern des Syntorial-artigen Spiels
 * --------------------------------------------------------------------------
 * Spielprinzip: Referenz-Klang anhören → mit eigenen Synth-Reglern nach-
 * bauen. Bewertet wird ZWEIGLIEDRIG (bewusst, weil ein Spektrum allein die
 * zeitliche Entwicklung nicht abbildet):
 *
 *  1. SPEKTRAL: mittlere absolute Differenz der dB-Spektren (gleiche
 *     FFT-Basis wie der bestehende Analysepfad – keine zweite Pipeline).
 *  2. PARAMETER: pro Regler Soll/Ist gegen Toleranz – das System zeigt
 *     GENAU, welche Parameter stimmen und welche nicht.
 *
 * Reine Rechenfunktionen (Float-Arrays rein, Zahlen raus) – UI kommt
 * später. KI-frei, keine Fremd-Abhängigkeiten.
 */

/** Die Regler, die ein Patch im Lernspiel besitzt (kompakte Synth-Grundlage). */
export interface SynthParams {
  oscType: "sine" | "saw" | "square" | "triangle";
  frequencyHz: number;
  detuneCents: number;
  cutoffHz: number;
  resonance: number;      // 0..1
  attackMs: number;
  decayMs: number;
  sustain: number;        // 0..1
  releaseMs: number;
  lfoRateHz: number;      // 0 = kein LFO
  lfoDepth: number;       // 0..1
}

export type SynthParamKey = keyof SynthParams;

/** Absolute Toleranzen pro numerischem Parameter (Kategorie: exakter Vergleich). */
export const PARAM_TOLERANCES: Partial<Record<SynthParamKey, number>> = {
  frequencyHz: 0.02,   // ±2 % (gehört als gleiche Note)
  detuneCents: 10,     // ±10 ct
  cutoffHz: 0.10,      // ±10 %
  resonance: 0.08,     // ±0.08 (Skala 0..1)
  attackMs: 25,        // ±25 ms
  decayMs: 40,         // ±40 ms
  sustain: 0.08,       // ±0.08
  releaseMs: 50,       // ±50 ms
  lfoRateHz: 0.5,      // ±0.5 Hz
  lfoDepth: 0.08,      // ±0.08
};

export interface ParamCheck {
  key: SynthParamKey;
  ok: boolean;
  /** 0..100 – linearer Annäherungswert innerhalb/außerhalb der Toleranz. */
  score: number;
  target: number | string;
  actual: number | string;
}

/**
 * Prüft jeden Regler einzeln gegen das Ziel und liefert Soll/Ist + Score.
 * Kategorie-Parameter (oscType) sind binär (stimmt/stimmt nicht).
 */
export function checkParams(target: SynthParams, actual: SynthParams): ParamCheck[] {
  const checks: ParamCheck[] = [];
  const push = (key: SynthParamKey, ok: boolean, score: number, t: number | string, a: number | string): void => {
    checks.push({ key, ok, score: Math.round(Math.max(0, Math.min(100, score))), target: t, actual: a });
  };

  push("oscType", target.oscType === actual.oscType, target.oscType === actual.oscType ? 100 : 0, target.oscType, actual.oscType);

  const numeric: Array<[Exclude<SynthParamKey, "oscType">, (d: number) => number]> = [
    // score-Funktionen: 100 innerhalb Toleranz, linear fallend bis 0 bei 3× Toleranz
    ["frequencyHz", (d) => 100 * (1 - Math.max(0, d - 0.02) / (0.06))],
    ["detuneCents", (d) => 100 * (1 - Math.max(0, d - 10) / 20)],
    ["cutoffHz", (d) => 100 * (1 - Math.max(0, d - 0.10) / 0.20)],
    ["resonance", (d) => 100 * (1 - Math.max(0, d - 0.08) / 0.16)],
    ["attackMs", (d) => 100 * (1 - Math.max(0, d - 25) / 50)],
    ["decayMs", (d) => 100 * (1 - Math.max(0, d - 40) / 80)],
    ["sustain", (d) => 100 * (1 - Math.max(0, d - 0.08) / 0.16)],
    ["releaseMs", (d) => 100 * (1 - Math.max(0, d - 50) / 100)],
    ["lfoRateHz", (d) => 100 * (1 - Math.max(0, d - 0.5) / 1.0)],
    ["lfoDepth", (d) => 100 * (1 - Math.max(0, d - 0.08) / 0.16)],
  ];
  for (const [key, scoreOf] of numeric) {
    const t = target[key] as number;
    const a = actual[key] as number;
    let d: number;
    if (key === "frequencyHz" || key === "cutoffHz" || key === "lfoRateHz") {
      d = t > 0 ? Math.abs(a / t - 1) : 0;
      if (key === "frequencyHz" || key === "cutoffHz") {
        // Verhältnis-Skala: scoreOf erwartet absolute relative Abweichung
        push(key, d <= PARAM_TOLERANCES[key]!, 100 * (1 - Math.max(0, d - (PARAM_TOLERANCES[key] as number)) / (2 * (PARAM_TOLERANCES[key] as number))), t, a);
        continue;
      }
    } else {
      d = Math.abs(a - t);
    }
    push(key, d <= (PARAM_TOLERANCES[key] as number), scoreOf(d), t, a);
  }

  // LFO-Fall „aus" (beide 0) explizit sauber bewerten
  if (target.lfoRateHz === 0 && actual.lfoRateHz === 0) {
    const c = checks.find((x) => x.key === "lfoRateHz");
    if (c) { c.ok = true; c.score = 100; }
  }
  return checks;
}

/**
 * Mittlere absolute Differenz zweier dB-Spektren gleicher Länge.
 * Verschiedene Längen: auf die kürzere gekürzt (ehrlich, kein Padding-Lärm).
 * Rückgabe in dB (0 = identisch).
 */
export function spectralDistanceDb(refDb: ArrayLike<number>, userDb: ArrayLike<number>): number {
  const n = Math.min(refDb.length, userDb.length);
  if (n === 0) return 100; // keine Daten = keine Übereinstimmung (ehrlich)
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs((refDb[i] as number) - (userDb[i] as number));
  return sum / n;
}

/** Spektral-Score: 100 bei 0 dB Abweichung, linear bis 0 bei ≥25 dB. */
export function spectralScoreFromDistance(meanAbsDiffDb: number): number {
  return Math.round(Math.max(0, Math.min(100, 100 * (1 - meanAbsDiffDb / 25))));
}

export interface ReconstructionScore {
  /** parts für aggregateScore(): { spectral, parameters } */
  parts: Record<string, number>;
  /** Einzelne Parameter mit Soll/Ist – Grundlage des Feedback-Texts. */
  checks: ParamCheck[];
  /** Mittlere spektrale Abweichung in dB (Messwert, ehrlich). */
  meanAbsDiffDb: number;
}

/**
 * Vollständige Rekonstruktions-Bewertung: Spektrum + Parameter.
 * Gewichtung: Spektral 40 %, Parameter 60 – der Nutzer-Wunsch
 * („welche Parameter stimmen") schlägt an, das Ohr behält das letzte Wort.
 */
export function scoreReconstruction(
  refSpectrumDb: ArrayLike<number>,
  userSpectrumDb: ArrayLike<number>,
  target: SynthParams,
  actual: SynthParams,
): ReconstructionScore {
  const diff = spectralDistanceDb(refSpectrumDb, userSpectrumDb);
  const checks = checkParams(target, actual);
  const paramScore = checks.length > 0
    ? checks.reduce((s, c) => s + c.score, 0) / checks.length
    : 0;
  return {
    parts: {
      spectral: spectralScoreFromDistance(diff),
      parameters: Math.round(paramScore),
    },
    checks,
    meanAbsDiffDb: Math.round(diff * 10) / 10,
  };
}
