/** Phase 3 B/C: Cue-System, Beatgrid, Beat-/Phrasensprung, Loops, Persistenz. */
import { describe, expect, it } from "vitest";
import {
  BEAT_JUMP_SIZES, barIndex, beatInBar, beatJump, beatDurationSec, cueStorageKey, deleteCue,
  gridStatus, isGridReliable, loopAt, parseCues, phraseJump, quantizeToBeat, retriggerLoop,
  serializeCues, setCue, setLoopIn, setLoopOut, updateCue, isInsideLoop, type BeatGrid, type CuePoint,
} from "../cueGrid";

const grid: BeatGrid = { bpm: 120, firstBeatSec: 0.5, confidence: 0.9 };
const weakGrid: BeatGrid = { bpm: 120, firstBeatSec: 0.5, confidence: 0.1 };

describe("Beatgrid", () => {
  it("rechnet Beatdauer und Taktpositionen (4/4)", () => {
    expect(beatDurationSec(120)).toBeCloseTo(0.5, 6);
    expect(beatInBar(0.5, grid)).toBe(0);
    expect(beatInBar(2.0, grid)).toBe(3);
    expect(barIndex(2.0, grid)).toBe(0);
    expect(barIndex(4.5, grid)).toBe(2);
  });

  it("unterscheidet verlässliche und unsichere Grids, statt Sicherheit zu behaupten", () => {
    expect(gridStatus(grid)).toBe("verlässlich");
    expect(gridStatus(weakGrid)).toBe("unsicher");
    expect(gridStatus(null)).toBe("fehlt");
    expect(isGridReliable({ bpm: 120, firstBeatSec: 0, confidence: 0.9 })).toBe(true);
    expect(isGridReliable({ bpm: 0, firstBeatSec: 0, confidence: 0.9 })).toBe(false);
    expect(isGridReliable({ bpm: 400, firstBeatSec: 0, confidence: 0.9 })).toBe(false);
  });

  it("quantisiert nur bei belastbarem Grid und sagt sonst warum nicht", () => {
    expect(quantizeToBeat(1.02, grid)).toEqual({ timeSec: 1.0, snapped: true });
    expect(quantizeToBeat(1.02, weakGrid)).toEqual({ timeSec: 1.02, snapped: false, reason: "unsicheres-grid" });
    expect(quantizeToBeat(1.02, null)).toEqual({ timeSec: 1.02, snapped: false, reason: "kein-grid" });
  });
});

describe("Cue-System", () => {
  it("setzt Hot Cues quantisiert, vergibt freie Slots und Farben", () => {
    const first = setCue([], { timeSec: 10.07, label: "Drop" }, grid, 300);
    expect(first.cue?.slot).toBe(1);
    expect(first.cue?.timeSec).toBe(10.0);
    expect(first.cue?.color).toBe("amber");
    expect(first.quantized.snapped).toBe(true);

    const second = setCue(first.cues, { timeSec: 30 }, grid, 300);
    expect(second.cue?.slot).toBe(2);
    expect(second.cue?.color).toBe("red");
    expect(second.cues.map((c) => c.slot)).toEqual([1, 2]);
  });

  it("ersetzt einen belegten Hot-Cue-Slot, Memory Cues kommen zusätzlich", () => {
    const a = setCue([], { slot: 3, timeSec: 5 }, grid, 300);
    const b = setCue(a.cues, { slot: 3, timeSec: 25, label: "Neu" }, grid, 300);
    expect(b.replacedSlot).toBe(true);
    expect(b.cues.filter((c) => c.kind === "hot")).toHaveLength(1);
    expect(b.cue?.timeSec).toBe(25);
    expect(b.cue?.label).toBe("Neu");

    const mem1 = setCue(b.cues, { kind: "memory", timeSec: 40 }, grid, 300);
    const mem2 = setCue(mem1.cues, { kind: "memory", timeSec: 80 }, grid, 300);
    expect(mem2.cues.filter((c) => c.kind === "memory")).toHaveLength(2);
    expect(mem2.cues.filter((c) => c.slot === 0)).toHaveLength(2);
  });

  it("begrenzt Cues auf die Tracklänge und behandelt 8 Slots", () => {
    const cue = setCue([], { timeSec: 9999 }, grid, 120);
    expect(cue.cue?.timeSec).toBe(120);
    let cues: CuePoint[] = [];
    for (let slot = 1; slot <= 8; slot++) cues = setCue(cues, { slot, timeSec: slot }, grid, 300).cues;
    expect(cues).toHaveLength(8);
    const wrapped = setCue(cues, { slot: 9, timeSec: 99 }, grid, 300);
    expect(wrapped.cue?.slot).toBe(8);
  });

  it("ändert Namen/Farbe/Position und löscht Cues", () => {
    const created = setCue([], { timeSec: 10 }, grid, 300);
    const id = created.cue!.id;
    const renamed = updateCue(created.cues, id, { label: "Build", color: "violet" }, grid, 300);
    expect(renamed[0].label).toBe("Build");
    expect(renamed[0].color).toBe("violet");
    const moved = updateCue(renamed, id, { timeSec: 22.03 }, grid, 300);
    expect(moved[0].timeSec).toBe(22.0);
    expect(deleteCue(moved, id)).toEqual([]);
  });

  it("speichert Cues pro Track und liest nur gültige Daten", () => {
    expect(cueStorageKey("pl_1")).toBe("muscal.cues.v1:pl_1");
    const cues = setCue([], { timeSec: 12, label: "Intro" }, grid, 300).cues;
    const raw = serializeCues(cues);
    expect(parseCues(raw)).toEqual(cues);
    expect(parseCues("kein json")).toEqual([]);
    expect(parseCues(JSON.stringify([{ timeSec: "x" }, { timeSec: 5, slot: 99, kind: "hot" }]))).toHaveLength(1);
    expect(parseCues(null)).toEqual([]);
  });
});

describe("Beat- und Phrasen-Navigation", () => {
  it("springt in Beat-, Takt- und Phrasenschritten", () => {
    expect(beatJump(10, 4, grid, 300)).toEqual({ timeSec: 12, snapped: true });
    expect(beatJump(10, -2, grid, 300)).toEqual({ timeSec: 9, snapped: true });
    expect(phraseJump(10, grid, 300, 1)).toEqual({ timeSec: 18, snapped: true });
    expect(phraseJump(10, grid, 300, -1)).toEqual({ timeSec: 2, snapped: true });
    expect(BEAT_JUMP_SIZES).toContain(0.25);
    expect(BEAT_JUMP_SIZES).toContain(32);
  });

  it("bleibt im Track und sagt bei unsicherem Grid ehrlich, dass nicht gesprungen wird", () => {
    expect(beatJump(1, -16, grid, 300)).toEqual({ timeSec: 0, snapped: true });
    expect(beatJump(299, 32, grid, 300)).toEqual({ timeSec: 300, snapped: true });
    expect(beatJump(10, 4, weakGrid, 300)).toEqual({ timeSec: 10, snapped: false, reason: "unsicheres-grid" });
    expect(beatJump(10, 4, null, 300)).toEqual({ timeSec: 10, snapped: false, reason: "kein-grid" });
  });
});

describe("Loops", () => {
  it("erzeugt quantisierte Auto-Loops über 4/8/16 Beats", () => {
    const loop = loopAt(10.03, 8, grid, 300)!;
    expect(loop.startSec).toBe(10);
    expect(loop.endSec).toBe(14);
    expect(loop.beats).toBe(8);
    expect(loop.quantized).toBe(true);
    expect(loopAt(10, 8, weakGrid, 300)).toBeNull();
    expect(loopAt(10, 0, grid, 300)).toBeNull();
  });

  it("setzt Loop-In und Loop-Out und hält die Grenzen geordnet", () => {
    const inPoint = setLoopIn(10.02, grid, 300);
    expect(inPoint.startSec).toBe(10);
    expect(inPoint.snapped).toBe(true);
    const range = setLoopOut(inPoint.startSec, 14.01, grid, 300)!;
    expect(range.startSec).toBe(10);
    expect(range.beats).toBe(8);
    expect(setLoopOut(14, 10, grid, 300)).toBeNull();
    expect(isInsideLoop(range, 12)).toBe(true);
    expect(isInsideLoop(range, 15)).toBe(false);
  });

  it("retriggert den Loop an den Anfang, ohne ihn abzuschalten", () => {
    const range = loopAt(4, 4, grid, 300)!;
    expect(retriggerLoop(range, true)).toEqual({ active: true, timeSec: 4 });
    expect(retriggerLoop(null, true)).toEqual({ active: false, timeSec: null });
  });
});
