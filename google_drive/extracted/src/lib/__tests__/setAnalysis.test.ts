import { describe, expect, it } from "vitest";
import {
  getSetAnalysis, getState, getTransitionTemplates, saveTransitionTemplate,
  deleteTransitionTemplate, recommendNextExercise,
} from "../store";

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

describe("Transition-Templates (P4.2) – speichern/laden/starten", () => {
  it("leere Liste ohne Daten, Speichern verweigert ohne Übergang", () => {
    if (typeof localStorage === "undefined") return; // node-Environment ohne localStorage
    localStorage.removeItem("muscal.transitionTemplates.v1");
    expect(getTransitionTemplates()).toEqual([]);
    // ohne Übergang im Store → false (ehrlich, keine Attrappe)
    const hasTransitions = require("../store").getState().transitions.length > 0;
    const ok = saveTransitionTemplate("Soll-nicht-gehen");
    if (!hasTransitions) expect(ok).toBe(false);
    deleteTransitionTemplate("Soll-nicht-gehen");
    expect(getTransitionTemplates().every((t) => t.name !== "Soll-nicht-gehen")).toBe(true);
  });

  it("localStorage-Roundtrip (wenn Übergänge vorhanden sind)", () => {
    if (typeof localStorage === "undefined") return;
    const st = getState();
    if (st.transitions.length === 0) return; // ohne Daten keine Behauptung
    expect(saveTransitionTemplate("Test-Vorlage")).toBe(true);
    const list = getTransitionTemplates();
    expect(list.some((t) => t.name === "Test-Vorlage")).toBe(true);
    deleteTransitionTemplate("Test-Vorlage");
    expect(getTransitionTemplates().some((t) => t.name === "Test-Vorlage")).toBe(false);
  });
});

describe("Academy-Empfehlung (P6.1) – aus echtem Lernstand", () => {
  it("null ohne Fortschritt, konsistente Struktur danach", () => {
    const hasProgress = Object.keys(getState().learningState.progress ?? {}).length > 0;
    if (!hasProgress) {
      expect(recommendNextExercise()).toBeNull();
      return;
    }
    const rec = recommendNextExercise();
    expect(rec).not.toBeNull();
    expect(typeof rec!.exerciseId).toBe("string");
    expect(rec!.level).toBeGreaterThanOrEqual(1);
    expect(rec!.reason.length).toBeGreaterThan(3);
  });
});
