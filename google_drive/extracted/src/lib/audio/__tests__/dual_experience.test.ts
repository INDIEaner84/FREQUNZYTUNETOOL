/**
 * Tests für die Dual Experience Architecture:
 *  - ScenePresetEngine (4 dokumentierte Klang-Szenen, Parameter-Clamping, Neutral)
 *  - Frequency Playground (strikte Trennung Trägerfrequenz vs. Modulationsfrequenz, Harmonische)
 *  - Beat-Sync-Faktor (inkl. Halb-/Doppeltempo & ±16 %-Begrenzung)
 *  - UnifiedSessionState (Moduswechsel PARTY ↔ PRO verändert keinen musikalischen Zustand)
 */
import { describe, expect, it } from "vitest";
import { computeBeatSyncFactor } from "../liveDj";
import { computePlaygroundFrequencies, DEFAULT_PLAYGROUND } from "../playground";
import { clampMasterFx, getScenePreset, NEUTRAL_FX, SOUND_SCENES } from "../scenes";
import { applySoundScene, getState, setExperienceMode, setPartyLevel, setUnifiedTuning } from "../../store";

describe("ScenePresetEngine (Klang-Szenen)", () => {
  it("stellt alle 4 dokumentierten Klang-Szenen mit Begründung & sicherem Parameterbereich bereit", () => {
    const ids = SOUND_SCENES.map((s) => s.id);
    expect(ids).toEqual(["deep_atmosphere", "club_energy", "frequency_lab", "warm_analog"]);
    for (const s of SOUND_SCENES) {
      expect(s.documentedSummary.length).toBeGreaterThanOrEqual(3);
      expect(s.fx.reverbMix).toBeLessThanOrEqual(0.65);
      expect(s.fx.warmth).toBeGreaterThanOrEqual(0);
      expect(s.fx.warmth).toBeLessThanOrEqual(1);
    }
    expect(getScenePreset("frequency_lab")?.suggestedTuningHz).toBe(432.0);
    expect(getScenePreset("warm_analog")?.fx.warmth).toBeGreaterThan(0.3);
  });

  it("begrenzt extreme / NaN-Master-FX-Werte deterministisch", () => {
    const safe = clampMasterFx({
      bassDb: 99, midDb: -99, highDb: Number.NaN, filter: 5, warmth: 4, reverbMix: 3, echoMix: -2, stereoWidth: 9,
    });
    expect(safe.bassDb).toBe(12);
    expect(safe.midDb).toBe(-12);
    expect(safe.highDb).toBe(0);
    expect(safe.filter).toBe(1);
    expect(safe.warmth).toBe(1);
    expect(safe.reverbMix).toBe(0.65);
    expect(safe.echoMix).toBe(0);
    expect(safe.stereoWidth).toBe(1.4);
  });
});

describe("Frequency Playground – Trennung Träger vs. Modulation", () => {
  it("trennt 432-Hz-Trägerfrequenz exakt von 8-Hz-Isochron-Modulation & berechnet korrekte Obertöne", () => {
    const f = computePlaygroundFrequencies({
      ...DEFAULT_PLAYGROUND,
      carrierHz: 432,
      stereoDetuneHz: 4,
      isoEnabled: true,
      isoRateHz: 8,
    });
    expect(f.leftHz).toBeCloseTo(430, 3);
    expect(f.rightHz).toBeCloseTo(434, 3);
    expect(f.subHz).toBeCloseTo(216, 3);
    expect(f.h2Hz).toBeCloseTo(864, 3);
    expect(f.h3Hz).toBeCloseTo(1296, 3);
    expect(f.h5Hz).toBeCloseTo(2160, 3);
    expect(f.isoRateHz).toBe(8);
    expect(f.isCarrierSeparateFromIso).toBe(true);
  });
});

describe("Beat-Sync-Mathematik", () => {
  it("synchronisiert 120 BPM auf 126 BPM exakt (+5 %)", () => {
    expect(computeBeatSyncFactor(120, 126)).toBeCloseTo(1.05, 4);
  });
  it("erkennt Halb-/Doppeltempo (70 ↔ 140 BPM → Faktor 1,0)", () => {
    expect(computeBeatSyncFactor(70, 140)).toBeCloseTo(1.0, 4);
    expect(computeBeatSyncFactor(140, 70)).toBeCloseTo(1.0, 4);
  });
  it("klemmt extreme Differenzen sicher auf ±16 %", () => {
    expect(computeBeatSyncFactor(90, 130)).toBeLessThanOrEqual(1.16);
    expect(computeBeatSyncFactor(130, 90)).toBeGreaterThanOrEqual(0.84);
  });
});

describe("UnifiedSessionState – nahtloser Moduswechsel PARTY ↔ PRO", () => {
  it("bewahrt Szene, 432-Hz-Tuning, Master FX & Adaptive Level beim Wechsel zwischen Party und Pro", () => {
    setExperienceMode("party");
    setPartyLevel("creative");
    applySoundScene("frequency_lab"); // setzt 432 Hz + Frequency Lab FX
    const before = getState();
    expect(before.experienceMode).toBe("party");
    expect(before.activeSceneId).toBe("frequency_lab");
    expect(before.masterTargetHz).toBe(432.0);
    expect(before.masterTuningMode).toBe("432");

    // Wechsel in die Pro Extension – musikalischer Zustand darf NICHT verändert werden!
    setExperienceMode("pro");
    const inPro = getState();
    expect(inPro.experienceMode).toBe("pro");
    expect(inPro.activeSceneId).toBe("frequency_lab");
    expect(inPro.masterTargetHz).toBe(432.0);
    expect(inPro.masterFx).toEqual(before.masterFx);
    expect(inPro.partyLevel).toBe("creative");

    // Zurück in den Party Mode & Neutral-Reset prüfen
    setUnifiedTuning("440");
    setExperienceMode("party");
    expect(getState().masterTargetHz).toBe(440.0);
    applySoundScene("neutral");
    expect(getState().masterFx).toEqual(NEUTRAL_FX);
  });
});
