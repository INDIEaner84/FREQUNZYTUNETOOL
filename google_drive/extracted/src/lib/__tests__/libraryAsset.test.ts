/**
 * Audit 2026-12-24, Teil A/D: gemeinsame Asset-ID zwischen Musikbibliothek und
 * Mastering, Original bleibt unverändert, Analyse wird wiederverwendet.
 */
import { describe, expect, it } from "vitest";
import { buildMasterStatus, channelsEqual, copyForProcessing, prepareLibraryTransfer } from "../libraryAsset";
import type { Analysis } from "../audio/analysis";

const fakeAnalysis = (lufs: number): Analysis => ({
  sampleRate: 44100, channelCount: 2, samples: 4410, duration: 0.1,
  samplePeak: 0.5, samplePeakDb: -6.02, truePeak: 0.52, truePeakDb: -5.7,
  rms: 0.35, rmsDb: -9.1, crestDb: 3.1,
  integratedLufs: lufs, shortTermMaxLufs: lufs, momentaryMaxLufs: lufs, lra: 1,
  dcOffset: [0, 0], clippingSamples: 0, hardClipSamples: 0,
  bands: [], spectralCentroid: 1000, spectralFlatnessDb: -30,
  balanceDb: 0, corrMean: 1, corrMin: 1, msRatioDb: -60, widthEstimate: 0.2,
  loudnessMomentary: new Float32Array([lufs]), momentaryStep: 0.1,
} as unknown as Analysis);

function makeAsset() {
  const left = new Float32Array([0.1, 0.2, 0.3, 0.4]);
  const right = new Float32Array([-0.1, -0.2, -0.3, -0.4]);
  return { id: "lib_track_1", name: "Testtrack.wav", channels: [left, right], sampleRate: 44100 };
}

describe("Bibliothek → Mastering (Asset-ID)", () => {
  it("führt die Asset-ID der Bibliothek mit und kopiert das Audio", () => {
    const asset = makeAsset();
    const transfer = prepareLibraryTransfer(asset, null);
    expect(transfer.assetId).toBe("lib_track_1");
    expect(transfer.sourceKind).toBe("library");
    expect(transfer.sampleRate).toBe(44100);
    expect(channelsEqual(transfer.channels, asset.channels)).toBe(true);
    // Kopie, keine Referenz: Bearbeitung darf das Original nicht erreichen.
    expect(transfer.channels[0]).not.toBe(asset.channels[0]);
  });

  it("verändert die Originaldatei auch nach Bearbeitung der Kopie nicht", () => {
    const asset = makeAsset();
    const before = copyForProcessing(asset.channels);
    const transfer = prepareLibraryTransfer(asset, null);
    transfer.channels.forEach((c) => { for (let i = 0; i < c.length; i++) c[i] *= 4; });
    expect(channelsEqual(asset.channels, before)).toBe(true);
  });

  it("verwendet eine vorhandene Analyse wieder, statt neu zu rechnen", () => {
    const asset = makeAsset();
    const cached = { analysis: fakeAnalysis(-9.5), music: { bpm: 120 }, tuning: null, findings: [] };
    const transfer = prepareLibraryTransfer(asset, cached);
    expect(transfer.reusedAnalysis).toBe(true);
    expect(transfer.cached?.analysis.integratedLufs).toBeCloseTo(-9.5, 5);
    // Ohne Cache ehrlich als "nicht wiederverwendet" markiert.
    expect(prepareLibraryTransfer(asset, null).reusedAnalysis).toBe(false);
  });

  it("lehnt Titel ohne nutzbare Audiodaten ab, statt leere Kopien zu erzeugen", () => {
    const asset = makeAsset();
    expect(() => prepareLibraryTransfer({ ...asset, channels: [] }, null)).toThrow();
    expect(() => prepareLibraryTransfer({ ...asset, sampleRate: 0 }, null)).toThrow();
    expect(() => prepareLibraryTransfer({ ...asset, channels: [new Float32Array(0)] }, null)).toThrow();
  });

  it("schreibt den Masteringstatus an den Titel (Analyse + Master zusammen)", () => {
    const status = buildMasterStatus({
      lufs: -14.2, truePeakDb: -1.0, versionId: "mv_1", profile: "warm", qaStatus: "PASS", at: 1234,
    });
    expect(status).toEqual({
      at: 1234, lufs: -14.2, truePeakDb: -1.0, versionId: "mv_1", profile: "warm", qaStatus: "PASS",
    });
  });
});
