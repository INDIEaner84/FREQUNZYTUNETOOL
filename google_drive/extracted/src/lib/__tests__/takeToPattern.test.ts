import { describe, expect, it } from "vitest";
import { addTake, createProject, takeToPattern } from "../composer/projectModel";
import { createTake } from "../composer/midiRecording";

describe("P5.4 Take → Pattern → (Export vorbereitet)", () => {
  const base = () => addTake(createProject("T"), createTake(
    [{ note: 60, vel: 100, at: 0 }, { note: 64, vel: 90, at: 500 }, { note: 67, vel: 95, at: 1000 }],
    "take", 4000,
  ));

  it("erzeugt ein NEUES Pattern mit erster Version; Take bleibt erhalten", () => {
    const p = base();
    const next = takeToPattern(p, p.takes[0]!.id, "Meine Melodie");
    expect(next).not.toBe(p);
    expect(next.patterns).toHaveLength(1);
    expect(next.takes).toHaveLength(1); // Take unverändert
    const pat = next.patterns[0]!;
    expect(pat.name).toBe("Meine Melodie");
    expect(pat.versions).toHaveLength(1);
    expect(pat.currentVersion).toBe(0);
    expect(pat.versions[0]!.events).toHaveLength(3);
    expect(pat.versions[0]!.meta.bars).toBeGreaterThanOrEqual(1);
  });

  it("unbekanntes Take / leeres Take → unverändert", () => {
    const p = base();
    expect(takeToPattern(p, "gibt-es-nicht", "X")).toBe(p);
    const empty = addTake(createProject("E"), createTake([], "take", 4000));
    expect(takeToPattern(empty, empty.takes[0]!.id, "X")).toBe(empty);
  });

  it("mehrfaches Übernehmen erzeugt je ein eigenes Pattern", () => {
    const p = base();
    let n = takeToPattern(p, p.takes[0]!.id, "A");
    n = takeToPattern(n, n.takes[0]!.id, "B");
    expect(n.patterns.map((x) => x.name)).toEqual(["A", "B"]);
    expect(n.takes).toHaveLength(1);
  });
});
