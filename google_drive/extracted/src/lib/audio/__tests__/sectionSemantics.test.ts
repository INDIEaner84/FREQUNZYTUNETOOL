import { describe, expect, it } from "vitest";
import { semanticSectionLabel, type Section } from "../music";

const sec = (rmsDb: number, onsetRate: number, start = 0, end = 10): Section => ({
  start, end, label: "Abschnitt A", cluster: 0, occurrences: 1, rmsDb, centroid: 0, onsetRate,
});

describe("Section-Semantik (ergänzt Cluster-Label, heuristisch)", () => {
  it("erster Abschnitt → Intro (mit Beat-Variante)", () => {
    const list = [sec(-24, 4), sec(-20, 5), sec(-35, 0.5)];
    expect(semanticSectionLabel(list, 0)).toBe("Intro-Beat");
    const calm = [sec(-38, 0.4), sec(-20, 5), sec(-35, 0.5)];
    expect(semanticSectionLabel(calm, 0)).toBe("Intro");
  });

  it("letzter Abschnitt → Outro", () => {
    const list = [sec(-24, 4), sec(-20, 5), sec(-35, 0.5)];
    expect(semanticSectionLabel(list, 2)).toContain("Outro"); // „Outro (Ausfade)“ zählt
  });

  it("Lautsteigerung + Dichte → Build; starker Abfall → Break/Drop-Aus", () => {
    const list = [sec(-30, 2), sec(-24, 3.2), sec(-32, 1)];
    expect(semanticSectionLabel(list, 1)).toBe("Build");
    expect(semanticSectionLabel(list, 2)).toContain("Outro"); // letzter (hier Ausfade)
    const mid = [sec(-30, 2), sec(-24, 3.2), sec(-34, 1), sec(-20, 6)];
    expect(semanticSectionLabel(mid, 2)).toBe("Break / Drop-Aus");
    expect(semanticSectionLabel(mid, 3)).toContain("Outro"); // letzter gewinnt
  });

  it("hohe Dichte + laut → Drop; sehr ruhig → Break", () => {
    const list = [sec(-30, 2), sec(-18, 6), sec(-40, 0.4), sec(-25, 3)];
    expect(semanticSectionLabel(list, 1)).toBe("Drop / Peak");
    expect(semanticSectionLabel(list, 2)).toContain("Break"); // Ruhe-/Ausfall-Region
  });

  it("leerer/zugriffsloser Index → leerer String", () => {
    expect(semanticSectionLabel([], 0)).toBe("");
    expect(semanticSectionLabel([sec(-20, 3)], 5)).toBe("");
  });
});
