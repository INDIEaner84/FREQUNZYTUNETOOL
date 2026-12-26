/**
 * §13.1 Latenz-/Jitter-Gate – reine Mathematik + injizierbare Uhr.
 */
import { describe, it, expect } from "vitest";
import {
  JITTER_GATE_MS, jitterStats, measureTimerJitter,
} from "../latencyGate";

describe("jitterStats", () => {
  it("berechnet Mean/Max/P95 der Fehler mit konkreten Zahlen", () => {
    // Soll 100 ms, Ist [100, 102, 98, 101] → Fehler [0, 2, 2, 1]
    const s = jitterStats([100, 102, 98, 101], 100);
    expect(s.count).toBe(4);
    expect(s.meanIntervalMs).toBeCloseTo(100.25, 5);
    expect(s.meanErrMs).toBeCloseTo(1.25, 5);
    expect(s.maxErrMs).toBe(2);
    expect(s.p95ErrMs).toBe(2); // sortiert [0,1,2,2], idx = ceil(0.95·4)−1 = 3
    expect(s.stable).toBe(true); // 2 ≤ Gate 10
    expect(s.gateMs).toBe(JITTER_GATE_MS);
  });

  it("Gate-Verletzung: p95 über der Schwelle → stable=false", () => {
    const s = jitterStats([100, 100, 100, 130], 100); // Fehler [0,0,0,30]
    expect(s.p95ErrMs).toBe(30);
    expect(s.stable).toBe(false);
    expect(s.maxErrMs).toBe(30);
  });

  it("leere Samples oder ungültiges Expected → count 0, stable false (erfindet nichts)", () => {
    expect(jitterStats([], 100).count).toBe(0);
    expect(jitterStats([], 100).stable).toBe(false);
    expect(jitterStats([100], 0).count).toBe(0);
  });

  it("exaktes Perzentil: p95 beim größten von 20 Fehlern", () => {
    const samples = Array.from({ length: 20 }, (_, i) => 100 + i); // Fehler 0..19
    const s = jitterStats(samples, 100);
    expect(s.p95ErrMs).toBe(18);
  });
});

describe("measureTimerJitter", () => {

  it("liefert stabile Stats bei exakter Uhr", async () => {
    let t = 0;
    const queue: (() => void)[] = [];
    const p = measureTimerJitter({
      durationMs: 500,
      intervalMs: 100,
      now: () => t,
      schedule: (cb) => queue.push(cb),
    });
    // Ticks antakten bis Promise auflöst (exakt +100 pro Tick).
    for (let i = 0; i < 12; i++) {
      t += 100;
      queue.shift()?.();
    }
    const stats = await p;
    expect(stats.count).toBeGreaterThan(0);
    expect(stats.meanErrMs).toBe(0);
    expect(stats.p95ErrMs).toBe(0);
    expect(stats.stable).toBe(true);
    expect(stats.expectedMs).toBe(100);
  });

  it("unruhige Uhr → stable false", async () => {
    let t = 0;
    const queue: (() => void)[] = [];
    const p = measureTimerJitter({
      durationMs: 400,
      intervalMs: 100,
      now: () => t,
      schedule: (cb) => queue.push(cb),
    });
    // Jeder Tick verspätet sich um 25 ms.
    for (let i = 0; i < 10; i++) {
      t += 125;
      queue.shift()?.();
    }
    const stats = await p;
    expect(stats.count).toBeGreaterThan(0);
    expect(stats.p95ErrMs).toBe(25);
    expect(stats.stable).toBe(false);
  });
});
