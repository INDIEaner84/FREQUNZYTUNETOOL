import { describe, expect, it } from "vitest";
import { getSetAnalysis } from "../store";
import { getState } from "../store";

describe("Set-Analyse (P4.1) – echte Daten, keine Simulation", () => {
  it("liefert null ohne Daten und konsistente Zählung mit Übergängen", () => {
    const st = getState();
    const hadTransitions = st.transitions.length;
    const hadPlaylist = st.playlist.length;
    if (hadTransitions === 0 && hadPlaylist === 0) {
      expect(getSetAnalysis()).toBeNull();
      return;
    }
    const a = getSetAnalysis();
    expect(a).not.toBeNull();
    expect(a!.transitions).toBe(hadTransitions);
    if (hadTransitions > 0) expect(a!.avgBpmDelta).toBeGreaterThanOrEqual(0);
    if (a!.energyPath.length > 0) {
      for (const e of a!.energyPath) expect(e.energy).toBeGreaterThan(0);
    }
  });
});
