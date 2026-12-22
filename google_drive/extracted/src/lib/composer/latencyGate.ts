/**
 * MUSCAL Composer / MMIL – §13.1 Latenz- & Jitter-Gate.
 *
 * §13.1 (Risiken): „Timing im Browser: Metronom/Jitter unter Last –
 * echte Messung offen (Gate wie E2). Bei Bedarf: nativer Takt-Dienst
 * (Phase E)."
 *
 * Ehrliche Abgrenzung (Owner-Vorgabe: Nicht-Verifizierbares = „offen"):
 *  - Dieses Modul misst den TIMER-/SCHEDULING-JITTER im Browser
 *    (Ist-Abstände geplanter Callbacks via performance.now()).
 *  - Es misst NICHT die Audio-Ausgabe-Latenz (DAC/PipeWire) – dafür
 *    fehlt der native Audio-Stack (Phase E, nie im Container).
 *  - Das Gate ist eine PROJEKT-Entscheidung (p95-Fehler ≤ 10 ms =
 *    brauchbar für Web-Scheduling), kein physiologischer oder
 *    hardwarebezogener Wirkungsclaim.
 *
 * Reine Mathematik + injizierbare Uhr → testbar ohne DOM/Audio.
 */

/** Projektschwelle für das Scheduling-Gate (siehe Kopfkommentar). */
export const JITTER_GATE_MS = 10;

export interface JitterStats {
  /** Anzahl verwerteter Abstände (erster Anlauf verworfen). */
  count: number;
  /** Erwarteter (geplanter) Abstand. */
  expectedMs: number;
  /** Mittlerer gemessener Abstand. */
  meanIntervalMs: number;
  /** Größter absoluter Fehler |Ist − Soll|. */
  maxErrMs: number;
  /** 95. Perzentil der absoluten Fehler (aufsteigend, exakt). */
  p95ErrMs: number;
  /** Mittlerer absoluter Fehler. */
  meanErrMs: number;
  /** p95ErrMs ≤ gateMs. */
  stable: boolean;
  /** Verwendete Schwellwert-Instanz (Gate). */
  gateMs: number;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

/**
 * Statistik über gemessene Abstände (ms) gegen den Soll-Abstand.
 * `errors = |s − expectedMs|`; stable ⇔ p95(errors) ≤ gateMs.
 */
export function jitterStats(
  samples: readonly number[],
  expectedMs: number,
  gateMs: number = JITTER_GATE_MS,
): JitterStats {
  const n = samples.length;
  if (n === 0 || !(expectedMs > 0)) {
    return {
      count: 0, expectedMs, meanIntervalMs: 0, maxErrMs: 0,
      p95ErrMs: 0, meanErrMs: 0, stable: false, gateMs,
    };
  }
  const mean = samples.reduce((a, b) => a + b, 0) / n;
  const errors = samples.map((s) => Math.abs(s - expectedMs)).sort((a, b) => a - b);
  const maxErr = errors[errors.length - 1];
  const meanErr = errors.reduce((a, b) => a + b, 0) / n;
  const p95 = percentile(errors, 0.95);
  return {
    count: n,
    expectedMs,
    meanIntervalMs: mean,
    maxErrMs: maxErr,
    p95ErrMs: p95,
    meanErrMs: meanErr,
    stable: p95 <= gateMs,
    gateMs,
  };
}

export interface TimerJitterOptions {
  /** Messdauer, default 5000 ms. */
  durationMs?: number;
  /** Geplanter Abstand, default 100 ms (10 Hz). */
  intervalMs?: number;
  /** Uhr (default performance.now) – injizierbar für Tests. */
  now?: () => number;
  /** Scheduler (default setTimeout) – injizierbar für Tests. */
  schedule?: (cb: () => void, ms: number) => void;
}

/**
 * Misst Ist-Abstände geplanter Timer-Callbacks über `durationMs`.
 * Der erste Abstand (Anlauf) wird verworfen. Löst nie aus:
 * planbare, isolierte Messung ohne Gerätezugriff.
 */
export function measureTimerJitter(options: TimerJitterOptions = {}): Promise<JitterStats> {
  const durationMs = options.durationMs ?? 5000;
  const intervalMs = options.intervalMs ?? 100;
  const now = options.now ?? (typeof performance !== "undefined" ? () => performance.now() : () => Date.now());
  const schedule = options.schedule ?? ((cb, ms) => setTimeout(cb, ms));

  return new Promise((resolve) => {
    const start = now();
    let last: number | null = null;
    let warmup = true;
    const samples: number[] = [];

    const tick = () => {
      const t = now();
      if (last !== null) {
        if (warmup) {
          warmup = false; // Anlauf verwerfen
        } else {
          samples.push(t - last);
        }
      }
      last = t;
      if (t - start < durationMs) {
        schedule(tick, intervalMs);
      } else {
        resolve(jitterStats(samples, intervalMs));
      }
    };
    schedule(tick, intervalMs);
  });
}
