/**
 * §6.5 Musikbibliothek – Filter, Eintragsaufbau, Ähnlichkeit.
 * Reine Logik-Tests (kein DOM), echte Modell-Felder.
 */
import { describe, it, expect } from "vitest";
import {
  buildLibrary, currentBars, filterPatterns, patternChroma, similarPatterns,
} from "../library";
import {
  addPattern, addSection, assignPatternToSection, createPattern, createProject,
  appendPatternVersion,
} from "../projectModel";
import type { ComposerProject } from "../projectModel";
import type { MidiRecordEvent } from "@/lib/composer/midiRecording";

const ev = (note: number, at: number): MidiRecordEvent => ({ note, vel: 90, at });

function projectWith(
  name: string,
  tempo: number,
  keyPc: number | undefined,
  patName: string,
  kind: "drum" | "melody",
  bars: number,
  events: MidiRecordEvent[],
): ComposerProject {
  let p = createProject(name, { tempo, keyPc });
  const pat = createPattern(kind, patName);
  p = addPattern(p, {
    ...pat,
    versions: [{
      id: "v1", createdAt: 1, events,
      meta: { quantized: false, bars },
    }],
    currentVersion: 0,
  });
  return p;
}

describe("buildLibrary", () => {
  it("baut Einträge aus mehreren Projekten mit deren Metadaten", () => {
    const a = projectWith("Song A", 120, 7, "Hook", "melody", 4, [ev(60, 0)]);
    const b = projectWith("Song B", 90, undefined, "Groove", "drum", 8, [ev(36, 0)]);
    const lib = buildLibrary([a, b]);
    expect(lib).toHaveLength(2);
    expect(lib[0]).toMatchObject({ projectName: "Song A", tempo: 120, keyPc: 7 });
    expect(lib[1]).toMatchObject({ projectName: "Song B", tempo: 90, keyPc: undefined });
    expect(lib[0].pattern.name).toBe("Hook");
  });
});

describe("filterPatterns", () => {
  const lib = buildLibrary([
    projectWith("A", 120, 7, "Hook Line", "melody", 4, [ev(60, 0)]),
    projectWith("B", 90, undefined, "Groove 909", "drum", 8, [ev(36, 0)]),
    projectWith("C", 128, 2, "Hook Dub", "drum", 4, [ev(38, 0)]),
  ]);

  it("Textfilter ist fallunabhängig und trifft Teilstrings", () => {
    expect(filterPatterns(lib, { text: "hook" })).toHaveLength(2);
    expect(filterPatterns(lib, { text: "909" })).toHaveLength(1);
    expect(filterPatterns(lib, {})).toHaveLength(3);
  });

  it("Kind-, Bars-, BPM- und Key-Filter greifen nur gesetzt", () => {
    expect(filterPatterns(lib, { kind: "drum" }).map((e) => e.pattern.name))
      .toEqual(["Groove 909", "Hook Dub"]);
    expect(filterPatterns(lib, { barsMin: 8 }).map((e) => e.pattern.name))
      .toEqual(["Groove 909"]);
    expect(filterPatterns(lib, { bpmMin: 100, bpmMax: 130 }).map((e) => e.pattern.name))
      .toEqual(["Hook Line", "Hook Dub"]);
    // keyPc: nur Projekte mit gespeicherter Tonart; Song B hat keine → raus
    expect(filterPatterns(lib, { keyPc: 7 }).map((e) => e.pattern.name))
      .toEqual(["Hook Line"]);
  });

  it("aktuelle Version liefert die Taktzahl (currentBars)", () => {
    let p = projectWith("D", 100, undefined, "Grow", "drum", 4, [ev(36, 0)]);
    const pat = p.patterns[0];
    p = appendPatternVersion(p, pat.id,
      [ev(36, 0), ev(38, 600)],
      { quantized: true, bars: 2 });
    const e = buildLibrary([p])[0];
    expect(currentBars(e)).toBe(2); // Zeiger auf neue Version
  });
});

describe("patternChroma", () => {
  it("normalisiert über Pitch-Klassen (C=0, C♯=1 …)", () => {
    const c = patternChroma([ev(60, 0), ev(72, 100), ev(63, 200)]);
    expect(c[0]).toBeCloseTo(2 / 3, 5);
    expect(c[3]).toBeCloseTo(1 / 3, 5);
    expect(c[1]).toBe(0);
    expect(c.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });

  it("leere Events → 12 Nullen (ehrlich, keine Erfindung)", () => {
    expect(patternChroma([])).toEqual(new Array(12).fill(0));
  });
});

describe("similarPatterns", () => {
  it("identische Grooves≈ 1 und über Schwellwert; andere raus; Ziel selbst raus", () => {
    const events = [ev(36, 0), ev(38, 500), ev(42, 1000), ev(38, 1500)];
    const base = projectWith("X", 120, undefined, "Base", "drum", 1, events);
    const clone = projectWith("Y", 120, undefined, "Clone", "drum", 1,
      [...events].map((e) => ({ ...e })));
    const far = projectWith("Z", 120, undefined, "Far", "melody", 4,
      [ev(60, 0), ev(64, 700), ev(67, 1400)]);
    const lib = buildLibrary([base, clone, far]);
    const target = lib[0];
    const hits = similarPatterns(lib, target, 0.8);
    expect(hits.map((h) => h.entry.pattern.name)).toEqual(["Clone"]);
    expect(hits[0].score).toBeGreaterThan(0.9);
    // Ziel selbst wird nie ausgeliefert (nur Ziel in der Liste → 0 Treffer)
    expect(similarPatterns([target], target, 0.5)).toHaveLength(0);
  });

  it("Platzierung in Sections schadet der Suche nicht (reines Pattern-Wissen)", () => {
    const events = [ev(36, 0), ev(38, 500)];
    let p = projectWith("S", 120, undefined, "Placed", "drum", 1, events);
    p = addSection(p, "A", 4);
    p = assignPatternToSection(p, p.sections[0].id, {
      trackKind: "drum", patternId: p.patterns[0].id, versionIdx: 0,
    });
    const lib = buildLibrary([p]);
    expect(filterPatterns(lib, {})).toHaveLength(1);
    expect(similarPatterns(lib, lib[0], 0.99)).toHaveLength(0);
  });
});
