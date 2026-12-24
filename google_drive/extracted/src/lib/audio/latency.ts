/**
 * Latenz- und Drift-Messung (rein rechnerisch, ohne Audio-Hardware testbar).
 *
 *  - `describeLatency()`: liest, was der Browser über seinen Ausgabepfad verrät
 *    (`baseLatency`, `outputLatency`, `sampleRate`) und schätzt die Roundtrip-Zeit.
 *  - `driftPpm()`: zwei AudioContexts (Haupt + Cue) laufen auf **verschiedenen
 *    Hardware-Uhren**. Über ein Messfenster lässt sich die relative Drift in
 *    ppm berechnen — statt zu behaupten, sie sei null.
 */

export interface LatencyInfo {
  baseMs: number;
  outputMs: number;
  /** Geschätzte Roundtrip-Zeit (Ausgabe + Render-Quantum). */
  totalMs: number;
  sampleRate: number;
  /** Nur informativ: Quantum in Frames, wenn der Browser es nennt. */
  quantumFrames: number | null;
}

export type LatencyVerdict = "sehr-gut" | "gut" | "spuerbar" | "hoch" | "unbekannt";

interface ContextLike {
  baseLatency?: number;
  outputLatency?: number;
  sampleRate?: number;
}

/** Bewertet eine Roundtrip-Latenz für Live-Einspielung. */
export function latencyVerdict(totalMs: number): LatencyVerdict {
  if (!Number.isFinite(totalMs) || totalMs <= 0) return "unbekannt";
  if (totalMs <= 10) return "sehr-gut";
  if (totalMs <= 20) return "gut";
  if (totalMs <= 40) return "spuerbar";
  return "hoch";
}

/**
 * Liest die Latenz-Angaben eines AudioContext. Fehlt `outputLatency` (Safari,
 * ältere Firefox-Versionen), wird das ehrlich als 0 gemeldet — nicht geschätzt
 * und nicht als Messwert ausgegeben.
 */
export function describeLatency(ctx: ContextLike): LatencyInfo {
  const sampleRate = ctx.sampleRate && ctx.sampleRate > 0 ? ctx.sampleRate : 48000;
  const baseMs = Math.max(0, (ctx.baseLatency ?? 0) * 1000);
  const outputMs = Math.max(0, (ctx.outputLatency ?? 0) * 1000);
  const quantumFrames = ctx.baseLatency ? Math.round(ctx.baseLatency * sampleRate) : null;
  return {
    baseMs: Math.round(baseMs * 100) / 100,
    outputMs: Math.round(outputMs * 100) / 100,
    totalMs: Math.round((baseMs + outputMs) * 100) / 100,
    sampleRate,
    quantumFrames,
  };
}

export interface DriftSample {
  /** Uhr des Haupt-Kontexts in Sekunden. */
  main: number;
  /** Uhr des Cue-Kontexts in Sekunden. */
  cue: number;
}

/**
 * Relative Drift zweier Uhren in ppm (positive Zahl = Cue läuft schneller).
 * Kleinste-Quadrate-Steigung über die Messpunkte; unter 3 Punkten oder bei zu
 * kurzem Fenster (< 1 s) gibt es keinen belastbaren Wert → `null`.
 */
export function driftPpm(samples: DriftSample[]): number | null {
  if (samples.length < 3) return null;
  const n = samples.length;
  const meanX = samples.reduce((a, s) => a + s.main, 0) / n;
  const meanY = samples.reduce((a, s) => a + s.cue, 0) / n;
  let num = 0, den = 0;
  for (const s of samples) {
    const dx = s.main - meanX;
    num += dx * (s.cue - meanY);
    den += dx * dx;
  }
  if (den <= 0) return null;
  const span = samples[samples.length - 1].main - samples[0].main;
  if (span < 1) return null;
  const slope = num / den;
  const ppm = (slope - 1) * 1e6;
  return Math.abs(ppm) < 1 ? 0 : Math.round(ppm);
}

/** Ab dieser Drift wird der Hinweis in der UI deutlich (hörbar bei langen Sets). */
export const DRIFT_WARN_PPM = 200;

export function driftVerdict(ppm: number | null): "unbekannt" | "stabil" | "unkritisch" | "kritisch" {
  if (ppm === null) return "unbekannt";
  const abs = Math.abs(ppm);
  if (abs <= 20) return "stabil";
  if (abs < DRIFT_WARN_PPM) return "unkritisch";
  return "kritisch";
}
