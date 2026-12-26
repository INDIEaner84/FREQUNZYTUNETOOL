import { describe, it, expect } from "vitest";
import {
  addPattern, addSection, addTake, appendPatternVersion, assignPatternToSection,
  createPattern, createProject, currentVersion, deletePattern, deleteSection,
  redoPatternVersion, renamePattern, renameSection,
  undoPatternVersion,
} from "../projectModel";
import type { MidiRecordEvent } from "@/lib/composer/midiRecording";

const ev = (note: number, at: number): MidiRecordEvent => ({ note, vel: 100, at });

describe("createProject / createPattern", () => {
  it("legt neutrale Startwerte an (4/4, 100 BPM)", () => {
    const p = createProject("Song");
    expect(p.name).toBe("Song");
    expect(p.meta).toMatchObject({ tempo: 100, timeSigNum: 4, timeSigDen: 4 });
    expect(p.patterns).toHaveLength(0);
    expect(p.takes).toHaveLength(0);
  });
  it("leerer Name → sinnvoller Default", () => {
    expect(createProject("  ").name).toBe("Neues Projekt");
  });
});

describe("appendPatternVersion (Owner: nie überschreiben)", () => {
  it("hängt an und verschiebt den Zeiger; alte Version bleibt lesbar", () => {
    const p0 = createProject("Song");
    const pat = createPattern("drum", "Beat");
    const p1 = addPattern(p0, pat);

    const p2 = appendPatternVersion(p1, pat.id, [ev(60, 0)], { quantized: false, bars: 4 }, 1000);
    const p3 = appendPatternVersion(p2, pat.id, [ev(60, 0), ev(62, 125)], { quantized: true, bars: 4 }, 2000);

    const stored = p3.patterns[0];
    expect(stored.versions).toHaveLength(2); // nie ersetzt
    expect(stored.currentVersion).toBe(1);
    expect(stored.versions[0].events).toHaveLength(1); // v1 unverändert
    expect(stored.versions[1].events).toHaveLength(2);
    expect(currentVersion(p3, pat.id)?.meta.quantized).toBe(true);
    expect(currentVersion(p3, pat.id)?.id).toBe(stored.versions[1].id);
  });

  it("unbekanntes Pattern → gibt p unverändert zurück", () => {
    const p = createProject("Song");
    expect(appendPatternVersion(p, "gibt-es-nicht", [ev(60, 0)], { quantized: false, bars: 4 })).toBe(p);
  });

  it("immutable: Eingangsprojekt bleibt unverändert", () => {
    const p0 = addPattern(createProject("Song"), createPattern("melody", "Lick"));
    const id = p0.patterns[0].id;
    const p1 = appendPatternVersion(p0, id, [ev(64, 0)], { quantized: false, bars: 2 });
    expect(p0.patterns[0].versions).toHaveLength(0);
    expect(p1.patterns[0].versions).toHaveLength(1);
    // Events werden kopiert, nicht geteilt
    const evs = [ev(65, 10)];
    const p2 = appendPatternVersion(p1, id, evs, { quantized: false, bars: 2 });
    evs[0].note = 99;
    expect(p2.patterns[0].versions[1].events[0].note).toBe(65);
  });

  it("Undo/Redo schiebt nur den Zeiger – Versionen bleiben erhalten", () => {
    const pat = createPattern("bass", "Line");
    let p = addPattern(createProject("Song"), pat);
    p = appendPatternVersion(p, pat.id, [ev(40, 0)], { quantized: false, bars: 4 });
    p = appendPatternVersion(p, pat.id, [ev(41, 0)], { quantized: false, bars: 4 });
    p = appendPatternVersion(p, pat.id, [ev(42, 0)], { quantized: false, bars: 4 });
    expect(p.patterns[0].currentVersion).toBe(2);

    p = undoPatternVersion(p, pat.id);
    expect(p.patterns[0].currentVersion).toBe(1);
    expect(p.patterns[0].versions).toHaveLength(3); // nichts gelöscht
    expect(currentVersion(p, pat.id)?.events[0].note).toBe(41);

    p = redoPatternVersion(p, pat.id);
    expect(p.patterns[0].currentVersion).toBe(2);
    expect(currentVersion(p, pat.id)?.events[0].note).toBe(42);

    // Untergrenze: Undo stoppt bei Version 0, nichts wird zerstört
    p = undoPatternVersion(p, pat.id);
    p = undoPatternVersion(p, pat.id);
    p = undoPatternVersion(p, pat.id);
    expect(p.patterns[0].currentVersion).toBe(0);
    expect(p.patterns[0].versions).toHaveLength(3);
    // Redo-Obergrenze
    p = redoPatternVersion(p, pat.id);
    p = redoPatternVersion(p, pat.id);
    p = redoPatternVersion(p, pat.id);
    expect(p.patterns[0].currentVersion).toBe(2);
  });

  it("currentVersion ist null bei leerem Pattern", () => {
    const pat = createPattern("drum", "Leer");
    const p = addPattern(createProject("Song"), pat);
    expect(currentVersion(p, pat.id)).toBeNull();
  });
});

describe("Arrangement (D2: Sections + Slots)", () => {
  it("addSection hängt an (immutable), Default-Name bei Leerstring", () => {
    const p0 = createProject("Song");
    const p1 = addSection(p0, "Intro", 4);
    const p2 = addSection(p1, "", 8);
    expect(p1.sections).toHaveLength(1);
    expect(p1.sections[0]).toMatchObject({ name: "Intro", bars: 4, slots: [] });
    expect(p2.sections[1].name).toBe("Abschnitt 2");
    expect(p0.sections).toHaveLength(0);
  });

  it("assignPatternToSection: ein Pattern pro Abschnitt einmal, mehrere Patterns parallel", () => {
    const patA = createPattern("drum", "Beat");
    const patB = createPattern("melody", "Lick");
    let p = addPattern(createProject("Song"), patA);
    p = addPattern(p, patB);
    p = appendPatternVersion(p, patA.id, [ev(60, 0)], { quantized: false, bars: 4 });
    p = appendPatternVersion(p, patB.id, [ev(64, 0)], { quantized: false, bars: 4 });
    p = addSection(p, "Strophe", 8);
    const secId = p.sections[0].id;

    p = assignPatternToSection(p, secId, { trackKind: "drum", patternId: patA.id, versionIdx: 0 });
    p = assignPatternToSection(p, secId, { trackKind: "melody", patternId: patB.id, versionIdx: 0 });
    expect(p.sections[0].slots).toHaveLength(2);

    // gleiche patternId erneut → Slot wird ersetzt (nicht verdoppelt)
    p = assignPatternToSection(p, secId, { trackKind: "drum", patternId: patA.id, versionIdx: 0 });
    expect(p.sections[0].slots).toHaveLength(2);
    expect(p.sections[0].slots.filter((s) => s.patternId === patA.id)).toHaveLength(1);
  });

  it("assignPatternToSection auf unbekanntem Abschnitt → unverändert", () => {
    const p = createProject("Song");
    expect(assignPatternToSection(p, "gibt-es-nicht", { trackKind: "drum", patternId: "x", versionIdx: 0 })).toBe(p);
  });

  it("renameSection benennt um (leer → Default) und ist immutable", () => {
    const p0 = addSection(createProject("Song"), "Intro", 4);
    const p1 = renameSection(p0, p0.sections[0].id, "Strophe");
    expect(p1.sections[0].name).toBe("Strophe");
    expect(p0.sections[0].name).toBe("Intro");
    const p2 = renameSection(p1, p1.sections[0].id, "   ");
    expect(p2.sections[0].name).toBe("Abschnitt 1");
    expect(renameSection(p1, "unbekannt", "X")).toBe(p1);
  });
});

describe("addTake", () => {
  it("hängt Takes an, immutable", () => {
    const p0 = createProject("Song");
    const take = {
      id: "take-1", mode: "take" as const, createdAt: 5,
      events: [ev(60, 0)], quantized: false, rawEvents: [ev(60, 0)],
    };
    const p1 = addTake(p0, take);
    expect(p1.takes).toHaveLength(1);
    expect(p0.takes).toHaveLength(0);
  });
});

describe("renamePattern / deleteSection / deletePattern (UI-Iteration §11.8)", () => {
  it("benennt ein Pattern um; leerer Name ändert nichts", () => {
    const p = createProject("T");
    const pat = createPattern("melody", "Take 1");
    const withPat = addPattern(p, pat);
    const renamed = renamePattern(withPat, pat.id, "Hook Melodie");
    expect(renamed.patterns[0].name).toBe("Hook Melodie");
    const unchanged = renamePattern(renamed, pat.id, "   ");
    expect(unchanged.patterns[0].name).toBe("Hook Melodie");
    expect(unchanged).toBe(renamed);
  });

  it("löscht einen Abschnitt samt Slots, andere Abschnitte bleiben", () => {
    const p = addSection(addSection(createProject("T"), "Intro", 4), "Hook", 4);
    const pat = createPattern("melody", "M");
    const withPat = addPattern(p, pat);
    const assigned = assignPatternToSection(withPat, p.sections[1].id, {
      trackKind: "melody",
      patternId: pat.id,
      versionIdx: 0,
    });
    const out = deleteSection(assigned, assigned.sections[1].id);
    expect(out.sections).toHaveLength(1);
    expect(out.sections[0].name).toBe("Intro");
    expect(out.patterns).toHaveLength(1);
    expect(deleteSection(out, "gibts-nicht")).toBe(out);
  });

  it("löscht ein Pattern und alle Slot-Referenzen darauf", () => {
    const p = addSection(createProject("T"), "A", 4);
    const pat = createPattern("drum", "Beat");
    const withPat = addPattern(p, pat);
    const assigned = assignPatternToSection(withPat, p.sections[0].id, {
      trackKind: "drum",
      patternId: pat.id,
      versionIdx: 0,
    });
    const out = deletePattern(assigned, pat.id);
    expect(out.patterns).toHaveLength(0);
    expect(out.sections[0].slots).toHaveLength(0);
    expect(deletePattern(out, "gibts-nicht")).toBe(out);
  });
});
