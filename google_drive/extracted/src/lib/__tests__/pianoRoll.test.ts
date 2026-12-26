import { describe, expect, it } from "vitest";
import {
  activeVersion, loopMsOf, noteAt, pitchRange, playbackQueue, rollSteps,
  snapEvent, stepAtMs, stepVersionPointer, stepMs, toggleNoteAt,
} from "../pianoRoll";
import type { ComposerProject } from "../composer/projectModel";

const proj = (): ComposerProject => ({
  id: "p1", name: "Test", meta: { tempo: 120, timeSigNum: 4, timeSigDen: 4 },
  createdAt: 1, updatedAt: 1,
  patterns: [{
    id: "pat1", kind: "melody", name: "Melodie", createdAt: 1,
    versions: [{ id: "v0", createdAt: 1, events: [{ note: 60, vel: 100, at: 0 }], meta: { quantized: false, bars: 2 } }],
    currentVersion: 0, links: [],
  }],
  takes: [], sections: [],
});

describe("Piano-Roll-Logik (P5.1)", () => {
  it("Rastermathematik: 2 Takte 4/4 bei 120 BPM = 32 Schritte, Loop 4000 ms", () => {
    expect(rollSteps(2, 4)).toBe(32);
    expect(stepMs(120)).toBe(125);
    expect(loopMsOf(2, 120, 4)).toBe(4000);
    expect(stepAtMs(4, 120)).toBe(500);
    expect(snapEvent(480, 120)).toBe(500); // 480ms → nächster 16tel (500)
  });

  it("toggleNoteAt: setzt eine neue Note als NEUE Version (Owner-Vertrag)", () => {
    const p = proj();
    const next = toggleNoteAt(p, "pat1", 64, 4, 1000);
    expect(next).not.toBe(p); // immutable
    expect(p.patterns[0]!.versions).toHaveLength(1); // Original unangetastet
    expect(next.patterns[0]!.versions).toHaveLength(2); // nur angefügt
    expect(next.patterns[0]!.currentVersion).toBe(1);
    const ev = activeVersion(next.patterns[0]!)!.events;
    expect(ev.some((e) => e.note === 64 && e.at === 500)).toBe(true);
    expect(ev.some((e) => e.note === 60)).toBe(true); // alte Note bleibt
  });

  it("toggleNoteAt: zweiter Klick auf dieselbe Zelle entfernt nur die Note", () => {
    const p = toggleNoteAt(proj(), "pat1", 64, 4, 1000);
    const p2 = toggleNoteAt(p, "pat1", 64, 4, 2000);
    const ev = activeVersion(p2.patterns[0]!)!.events;
    expect(ev.some((e) => e.note === 64)).toBe(false);
    expect(ev.some((e) => e.note === 60)).toBe(true);
    expect(p2.patterns[0]!.versions).toHaveLength(3);
  });

  it("stepVersionPointer schiebt nur den Zeiger (Undo-Prinzip)", () => {
    const p = toggleNoteAt(proj(), "pat1", 64, 4, 1000);
    const back = stepVersionPointer(p, "pat1", -1, 2000);
    expect(back.patterns[0]!.currentVersion).toBe(0);
    expect(back.patterns[0]!.versions).toHaveLength(2); // nichts gelöscht
    expect(activeVersion(back.patterns[0]!)!.events).toHaveLength(1);
    // kein Rückschreißen unter 0
    const further = stepVersionPointer(back, "pat1", -5, 3000);
    expect(further.patterns[0]!.currentVersion).toBe(0);
  });

  it("noteAt/pitchRange/playbackQueue", () => {
    const evs = [{ note: 72, vel: 90, at: 250 }, { note: 55, vel: 80, at: 125 }];
    expect(noteAt(evs, 72, 2, 120)?.at).toBe(250);
    expect(noteAt(evs, 73, 2, 120)).toBeNull();
    const r = pitchRange(evs);
    expect(r.low).toBeLessThanOrEqual(55);
    expect(r.high).toBeGreaterThanOrEqual(72);
    expect(playbackQueue(evs).map((e) => e.at)).toEqual([125, 250]);
  });

  it("unbekanntes Pattern → unverändert (kein stiller Fehler)", () => {
    const p = proj();
    expect(toggleNoteAt(p, "gibt-es-nicht", 60, 0, 1)).toBe(p);
    expect(stepVersionPointer(p, "gibt-es-nicht", 1, 1)).toBe(p);
  });
});
