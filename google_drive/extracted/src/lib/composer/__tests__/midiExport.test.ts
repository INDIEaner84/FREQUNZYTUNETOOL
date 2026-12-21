import { describe, it, expect } from "vitest";
import {
  buildArrangementTracks, exportArrangement, exportMidi, writeVlq, PPQ,
  type MidiExportTrack,
} from "../midiExport";
import type { MidiRecordEvent } from "../midiRecording";
import {
  addPattern, addSection, appendPatternVersion, assignPatternToSection, createPattern, createProject,
} from "../projectModel";

const ev = (note: number, at: number, vel = 100): MidiRecordEvent => ({ note, vel, at });

const str = (bytes: Uint8Array, from: number, len: number): string =>
  String.fromCharCode(...bytes.slice(from, from + len));

describe("writeVlq", () => {
  it("kodiert kleine Werte als ein Byte", () => {
    expect(writeVlq(0)).toEqual([0x00]);
    expect(writeVlq(0x7f)).toEqual([0x7f]);
  });
  it("kodiert größere Werte mehrbyteig (Setzen des Fortsetzungsbits)", () => {
    expect(writeVlq(0x80)).toEqual([0x81, 0x00]);
    expect(writeVlq(0x3fff)).toEqual([0xff, 0x7f]);
    expect(writeVlq(4000)).toEqual([0x9f, 0x20]); // 4000 = 31·128 + 32, hochwertiges Byte zuerst
  });
});

describe("exportMidi (Standard-.mid, Format 1)", () => {
  it("Header: MThd, Format 1, division = PPQ", () => {
    const bytes = exportMidi([], 120);
    expect(str(bytes, 0, 4)).toBe("MThd");
    expect(bytes[8]).toBe(0);
    expect(bytes[9]).toBe(1); // Format 1
    expect((bytes[10] << 8) | bytes[11]).toBe(1); // nur Tempotrack
    expect((bytes[12] << 8) | bytes[13]).toBe(PPQ);
  });

  it("ohne Spuren: ein Tempotrack mit FF 51 und Ende", () => {
    const bytes = exportMidi([], 100);
    const all = String.fromCharCode(...bytes);
    expect(all).toContain("MTrk");
    expect(bytes[bytes.length - 3]).toBe(0xff);
    expect(bytes[bytes.length - 2]).toBe(0x2f);
    expect(bytes[bytes.length - 1]).toBe(0x00);
    // Tempo: 60 000 000 / 100 = 600 000 µs → 0x09 0x27 0xC0
    const idx = Array.from(bytes).findIndex((b, i) => b === 0xff && bytes[i + 1] === 0x51);
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(bytes[idx + 2]).toBe(0x03);
    const usec = (bytes[idx + 3] << 16) | (bytes[idx + 4] << 8) | bytes[idx + 5];
    expect(usec).toBe(600000);
  });

  it("mit Spuren: ntracks = 1 + Spuren, Spurname und Note-On enthalten", () => {
    const tracks: MidiExportTrack[] = [
      { name: "Take 1 (take)", events: [ev(60, 0, 100), ev(64, 250, 90)] },
      { name: "Take 2 (overdub)", events: [ev(67, 0, 80)] },
    ];
    const bytes = exportMidi(tracks, 120);
    expect(str(bytes, 0, 4)).toBe("MThd");
    expect((bytes[10] << 8) | bytes[11]).toBe(3); // 1 Tempo + 2 Noten
    const all = String.fromCharCode(...bytes);
    expect(all).toContain("MTrk");
    expect(all).toContain("Take 1 (take)");
    expect(all).toContain("Take 2 (overdub)");
    // Note On für C4 (0x3C) auf Kanal 0
    expect(Array.from(bytes).some((b, i) => b === 0x90 && bytes[i + 1] === 0x3c && bytes[i + 2] === 100)).toBe(true);
    // Note Off (0x80) vorhanden
    expect(Array.from(bytes).includes(0x80)).toBe(true);
  });

  it("ms→Ticks: 1000 ms bei 60 BPM = ein Viertel = 480 Ticks (Delta)", () => {
    const bytes = exportMidi([{ name: "T", events: [ev(60, 1000)] }], 60);
    // Note On muss als Delta 480 (0x83 0x60) nach Trackname kommen –
    // wir prüfen indirekt: Die Datei enthält das VLQ 0x83,0x60 VOR 0x90.
    const arr = Array.from(bytes);
    const noteOn = arr.findIndex((b, i) => b === 0x90 && arr[i + 1] === 0x3c);
    expect(noteOn).toBeGreaterThan(0);
    expect(arr[noteOn - 2]).toBe(0x83);
    expect(arr[noteOn - 1]).toBe(0x60);
  });

  it("ungültiges bpm fällt auf 120 zurück (Header bleibt gültig)", () => {
    const bytes = exportMidi([], 0);
    expect(str(bytes, 0, 4)).toBe("MThd");
    const idx = Array.from(bytes).findIndex((b, i) => b === 0xff && bytes[i + 1] === 0x51);
    const usec = (bytes[idx + 3] << 16) | (bytes[idx + 4] << 8) | bytes[idx + 5];
    expect(usec).toBe(500000); // 60 000 000 / 120
  });
});

describe("Arrangement-Export (buildArrangementTracks / exportArrangement)", () => {
  const makeProject = () => {
    let p = createProject("Song", { tempo: 100 });
    const pat = createPattern("drum", "Beat");
    p = addPattern(p, pat);
    p = appendPatternVersion(p, pat.id, [ev(60, 0), ev(64, 500)], { quantized: false, bars: 4 });
    p = addSection(p, "Strophe", 8);
    p = assignPatternToSection(p, p.sections[0].id, { trackKind: "drum", patternId: pat.id, versionIdx: 0 });
    return p;
  };

  it("leeres Projekt ohne Slots → null", () => {
    expect(buildArrangementTracks(createProject("Leer"))).toBeNull();
    const onlySection = addSection(createProject("Leer"), "Intro", 4);
    expect(buildArrangementTracks(onlySection)).toBeNull();
    expect(exportArrangement(createProject("Leer"))).toBeNull();
  });

  it("Pattern wiederholt sich in der Section (8 Takte / 4-Takt-Loop = 2 Durchgänge)", () => {
    const p = makeProject();
    const tracks = buildArrangementTracks(p);
    expect(tracks).not.toBeNull();
    expect(tracks!).toHaveLength(1);
    expect(tracks![0].name).toBe("Beat");
    const ats = tracks![0].events.map((e) => e.at).sort((a, b) => a - b);
    // Loop 9600 ms: Events 0/500 und 9600/10100 (secEnd 19200)
    expect(ats).toEqual([0, 500, 9600, 10100]);
  });

  it("Sections laufen nacheinander (Offset der zweiten Section)", () => {
    const p0 = makeProject();
    const p1 = addSection(p0, "Refrain", 4); // ab 8 Takte = 19 200 ms
    const patId = p0.patterns[0].id;
    const p2 = assignPatternToSection(p1, p1.sections[1].id, { trackKind: "drum", patternId: patId, versionIdx: 0 });
    const tracks = buildArrangementTracks(p2)!;
    const ats = tracks[0].events.map((e) => e.at).sort((a, b) => a - b);
    expect(ats).toContain(19200); // erster Event der Refrain-Section
    expect(ats).toContain(19700);
  });

  it("exportArrangement liefert gültige Bytes mit ntracks = 2", () => {
    const bytes = exportArrangement(makeProject());
    expect(bytes).not.toBeNull();
    expect(str(bytes!, 0, 4)).toBe("MThd");
    expect((bytes![10] << 8) | bytes![11]).toBe(2); // Tempo + Beat-Spur
  });
});
