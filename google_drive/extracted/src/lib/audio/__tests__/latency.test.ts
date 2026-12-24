/** Tests für Latenz-Auswertung und Uhren-Drift (reine Rechnung, keine Hardware). */
import { describe, expect, it } from "vitest";
import { describeLatency, driftPpm, driftVerdict, latencyVerdict, DRIFT_WARN_PPM } from "../latency";

describe("Latenz-Anzeige", () => {
  it("liest baseLatency/outputLatency und rechnet in Millisekunden", () => {
    const info = describeLatency({ baseLatency: 0.00267, outputLatency: 0.0107, sampleRate: 48000 });
    expect(info.baseMs).toBeCloseTo(2.67, 2);
    expect(info.outputMs).toBeCloseTo(10.7, 2);
    expect(info.totalMs).toBeCloseTo(13.37, 2);
    expect(info.quantumFrames).toBe(128);
    expect(info.sampleRate).toBe(48000);
  });

  it("meldet fehlende Angaben ehrlich als 0 statt sie zu schätzen", () => {
    const info = describeLatency({ sampleRate: 44100 });
    expect(info.baseMs).toBe(0);
    expect(info.outputMs).toBe(0);
    expect(info.quantumFrames).toBeNull();
    expect(latencyVerdict(info.totalMs)).toBe("unbekannt");
  });

  it("bewertet Latenzen nach Live-Tauglichkeit", () => {
    expect(latencyVerdict(5)).toBe("sehr-gut");
    expect(latencyVerdict(15)).toBe("gut");
    expect(latencyVerdict(30)).toBe("spuerbar");
    expect(latencyVerdict(60)).toBe("hoch");
    expect(latencyVerdict(0)).toBe("unbekannt");
  });
});

describe("Uhren-Drift zweier Kontexte", () => {
  it("meldet 0 bei identischen Uhren", () => {
    const samples = [0, 2, 4, 6, 8, 10].map((t) => ({ main: t, cue: t }));
    expect(driftPpm(samples)).toBe(0);
    expect(driftVerdict(0)).toBe("stabil");
  });

  it("erkennt eine schnellere Cue-Uhr (+300 ppm)", () => {
    const ppm = 300;
    const samples = [0, 2, 4, 6, 8, 10].map((t) => ({ main: t, cue: t * (1 + ppm / 1e6) }));
    const measured = driftPpm(samples);
    expect(measured).toBeGreaterThan(250);
    expect(measured).toBeLessThan(350);
    expect(driftVerdict(measured)).toBe("kritisch");
  });

  it("erkennt eine langsamere Cue-Uhr (−60 ppm)", () => {
    const samples = [0, 3, 6, 9, 12].map((t) => ({ main: t, cue: t * (1 - 60 / 1e6) }));
    const measured = driftPpm(samples);
    expect(measured).toBeLessThan(-30);
    expect(measured).toBeGreaterThan(-100);
    expect(driftVerdict(measured)).toBe("unkritisch");
  });

  it("liefert ohne belastbares Fenster null statt einer Scheinzahl", () => {
    expect(driftPpm([])).toBeNull();
    expect(driftPpm([{ main: 0, cue: 0 }, { main: 1, cue: 1 }])).toBeNull();
    expect(driftPpm([{ main: 5, cue: 5 }, { main: 5.1, cue: 5.1 }, { main: 5.2, cue: 5.2 }])).toBeNull();
    expect(driftVerdict(null)).toBe("unbekannt");
  });

  it("nutzt die gleiche Warnschwelle wie die UI", () => {
    expect(DRIFT_WARN_PPM).toBe(200);
  });
});
