/**
 * Phase 1 SongObject – stabile IDs, History, Konfidenz-Regeln.
 */
import { describe, it, expect } from "vitest";
import {
  addSongCue, addSongNote, addSongSection, ANALYSIS_VERSION, buildSongFromTrack,
  createSongObject, fileSourceRef, linkMidiRef,
  rememberSongTab, tabDef, tabForSong, SONG_CONTEXT_TABS,
  recordSongLearning, removeSongCue, removeSongNote, removeSongSection, renameSongSection,
  setSongAnalysis, songIdFor, toTimeMarkers, updateSongMeta, updateSongSection, validateSong, type SongObject } from "../songLibrary";

const makeSong = () => createSongObject({
  source: { kind: "file", ref: fileSourceRef("hit.wav", 1024, 1700000000000) },
  title: "Hit",
  now: 1000,
});

describe("Stabile IDs", () => {
  it("gleiche Datei-Ref → gleiche SongId (Wiedererkennung beim Re-Import)", () => {
    const ref = fileSourceRef("hit.wav", 1024, 1700000000000);
    expect(songIdFor(ref)).toBe(songIdFor(ref));
    expect(songIdFor(ref)).toMatch(/^song_[0-9a-z]+$/);
    const a = createSongObject({ source: { kind: "file", ref }, title: "A", now: 1 });
    const b = createSongObject({ source: { kind: "file", ref }, title: "B", now: 2 });
    expect(a.id).toBe(b.id);
    expect(songIdFor(fileSourceRef("other.wav", 1, 1))).not.toBe(a.id);
  });

  it("Umbenennen ändert Labels, nie die ID", () => {
    const s = makeSong();
    const r = renameSongSection(addSongSection(s, { startSec: 0, endSec: 8, label: "Intro", origin: "manual" }), s.sections[0]?.id ?? "", "Aufbau");
    // frische Section anlegen (obiger rename nutzte leere ID → unverändert)
    const s2 = addSongSection(s, { startSec: 0, endSec: 8, label: "Intro", origin: "manual" });
    const renamed = renameSongSection(s2, s2.sections[0].id, "Aufbau");
    expect(renamed.id).toBe(s.id);
    expect(renamed.sections[0].label).toBe("Aufbau");
    expect(renamed.sections[0].id).toBe(s2.sections[0].id);
    void r;
  });
});

describe("History statt stiller Änderung", () => {
  it("jede Änderung hängt einen lesbaren Eintrag an", () => {
    let s = makeSong();
    expect(s.history).toHaveLength(1);
    s = updateSongMeta(s, { artist: "Nova" }, 2000);
    expect(s.history.at(-1)?.what).toContain("Interpret");
    s = addSongSection(s, { startSec: 0, endSec: 4, origin: "manual" }, 3000);
    expect(s.history.at(-1)?.what).toContain("Abschnitt");
    s = addSongCue(s, { sec: 12.5, label: "Drop", origin: "custom" }, 4000);
    expect(s.history.at(-1)?.what).toContain("Cue");
    s = removeSongCue(s, s.cues[0].id, 5000);
    expect(s.history.at(-1)?.what).toContain("entfernt");
    // unveränderte Meta-Änderung erzeugt KEINEN History-Muell
    const before = s.history.length;
    const same = updateSongMeta(s, { artist: s.meta.artist }, 6000);
    expect(same.history).toHaveLength(before);
  });

  it("Immutable: Original bleibt unangetastet", () => {
    const s = makeSong();
    const s2 = updateSongMeta(s, { title: "Neu" });
    expect(s.meta.title).toBe("Hit");
    expect(s2.meta.title).toBe("Neu");
  });
});

describe("Analyse & Konfidenz (eine Pipeline, nichts erfinden)", () => {
  it("setSongAnalysis speichert bpm/key/camelot + confidence wie übergeben", () => {
    const s = setSongAnalysis(makeSong(), {
      bpm: 124, keyPc: 7, keyMode: "Dur", camelot: "9B", confidence: 0.83,
    }, 2000);
    expect(s.analysis).toEqual({
      bpm: 124, keyPc: 7, keyMode: "Dur", camelot: "9B", confidence: 0.83,
      analysisVersion: ANALYSIS_VERSION, // Konsolidierung: Re-Analyse-Nachweis
      analyzedAt: 2000,
    });
  });

  it("Auto-Abschnitte MÜSSEN gültige Konfidenz tragen (validateSong)", () => {
    const ok = addSongSection(makeSong(), { startSec: 0, endSec: 8, confidence: 0.7, origin: "auto" });
    expect(validateSong(ok)).toEqual([]);
    const bad = { ...makeSong(), sections: [{
      id: "x", startSec: 0, endSec: 8, label: "L", origin: "auto" as const,
    }] };
    expect(validateSong(bad).some((p) => p.includes("Konfidenz"))).toBe(true);
  });

  it("manuelne Abschnitte brauchen KEINE Konfidenz", () => {
    const s = addSongSection(makeSong(), { startSec: 0, endSec: 8, origin: "manual" });
    expect(validateSong(s)).toEqual([]);
  });
});

describe("Abschnitte: Sortierung, Korrektur, Entfernen", () => {
  it("Sections bleiben nach Start sortiert", () => {
    let s = makeSong();
    s = addSongSection(s, { startSec: 20, endSec: 32, label: "C", origin: "manual" });
    s = addSongSection(s, { startSec: 0, endSec: 16, label: "A", origin: "manual" });
    s = addSongSection(s, { startSec: 16, endSec: 24, label: "B", origin: "manual" });
    expect(s.sections.map((x) => x.label)).toEqual(["A", "B", "C"]);
  });

  it("updateSongSection korrigiert Start/Ende (end nie < start)", () => {
    const s = addSongSection(makeSong(), { startSec: 0, endSec: 16, origin: "manual" });
    const fixed = updateSongSection(s, s.sections[0].id, { endSec: 4, startSec: 10 });
    expect(fixed.sections[0].startSec).toBe(10);
    expect(fixed.sections[0].endSec).toBe(16); // end=4 < start=10 wird verworfen
    const same = updateSongSection(s, s.sections[0].id, {});
    expect(same).toBe(s); // nichts geändert → identsches Objekt
  });

  it("removeSongSection entfernt nur die eine", () => {
    let s = addSongSection(makeSong(), { startSec: 0, endSec: 4, origin: "manual" });
    s = addSongSection(s, { startSec: 4, endSec: 8, origin: "manual" });
    const out = removeSongSection(s, s.sections[0].id);
    expect(out.sections).toHaveLength(1);
    expect(out.sections[0].id).toBe(s.sections[1].id);
    expect(removeSongSection(out, "gibts-nicht")).toBe(out);
  });
});

describe("Verknüpfungen & Lernen", () => {
  it("linkMidiRef dedupliziert (Referenz, keine Kopie)", () => {
    const ref = { patternId: "pat_1", versionIdx: 0, offsetSec: 4 };
    let s = linkMidiRef(makeSong(), ref);
    s = linkMidiRef(s, ref);
    expect(s.midiRefs).toHaveLength(1);
  });

  it("recordSongLearning sammelt Übungen + letztes Ergebnis", () => {
    let s = recordSongLearning(makeSong(), "interval-3", 0.9, 2000);
    s = recordSongLearning(s, "rhythm-1", 0.75, 3000);
    expect(s.learning.exerciseIds).toEqual(["interval-3", "rhythm-1"]);
    expect(s.learning.lastResult).toEqual({ at: 3000, score: 0.75 });
    expect(s.history).toHaveLength(3);
  });
});

describe("buildSongFromTrack (Brücke Import → SongObject)", () => {
  const track = {
    id: "pl_1_2", name: "Night Drive.mp3", artist: "Nova", album: "Neon", genre: "Synth",
    duration: 214.5, sampleRate: 44100, bpm: 124, keyPc: 7, keyMode: "Dur" as const,
    camelot: { code: "9B" }, tuningConfidence: 0.87,
    cuePoints: [{ label: "Start", timeSec: 0.4 }, { label: "Drop", timeSec: 64.2 }],
  };

  it("übernimmt Metadaten + Analyse + Auto-Cues, berechnet selbst nichts neu", () => {
    const ref = fileSourceRef("Night Drive.mp3", 5_000_000, 1_700_000_000_000);
    const song = buildSongFromTrack(track, ref, 5000);
    expect(song.id).toBe(songIdFor(ref));
    expect(song.meta).toMatchObject({
      title: "Night Drive.mp3", artist: "Nova", album: "Neon", genre: "Synth",
      durationSec: 214.5, sampleRate: 44100,
    });
    expect(song.analysis).toEqual({
      bpm: 124, keyPc: 7, keyMode: "Dur", camelot: "9B",
      confidence: 0.87, analyzedAt: 5000,
    });
    expect(song.cues.map((c) => c.label)).toEqual(["Start", "Drop"]);
    expect(song.cues.every((c) => c.origin === "auto")).toBe(true);
    expect(validateSong(song)).toEqual([]);
    expect(song.history).toHaveLength(1);
  });

  it("stabile ID auch bei erneutem Import derselben Datei", () => {
    const ref = fileSourceRef("Night Drive.mp3", 5_000_000, 1_700_000_000_000);
    expect(buildSongFromTrack(track, ref, 1).id).toBe(buildSongFromTrack(track, ref, 2).id);
  });
});

describe("P2 Kontext-Navigation (Tab-Merker)", () => {
  it("merkt den zuletzt gewählten Tab je Song und stellt ihn wieder her", () => {
    let map: Record<string, import("../songLibrary").SongContextTab> = {};
    map = rememberSongTab(map, "song_a", "analyse");
    map = rememberSongTab(map, "song_b", "dj");
    map = rememberSongTab(map, "song_a", "composer");
    expect(tabForSong(map, "song_a")).toBe("composer");
    expect(tabForSong(map, "song_b")).toBe("dj");
    expect(tabForSong(map, "song_c")).toBe("uebersicht"); // unbekannt → Default
    expect(tabForSong(map, null)).toBe("uebersicht");
  });

  it("unbekannte Tab-IDs werden nie gespeichert (nur uebersicht)", () => {
    const map = rememberSongTab({}, "song_a", "gibts-nicht" as never);
    expect(map.song_a).toBe("uebersicht");
  });

  it("acht Tabs in Anzeige-Reihenfolge, jede mit ehrlichem Ziel", () => {
    expect(SONG_CONTEXT_TABS).toHaveLength(8);
    expect(SONG_CONTEXT_TABS[0].id).toBe("uebersicht");
    const ueben = tabDef("ueben");
    expect(ueben.page).toBe("ueben"); // P4 geliefert: Tab zeigt die echte Seite
    expect(ueben.plannedFor).toBeUndefined();
    expect(tabDef("analyse").page).toBe("analyse");
  });
});

describe("P3: Auto-Abschnitte mit Konfidenz ins SongObject", () => {
  it("buildSongFromTrack übernimmt structure als origin=auto inkl. confidence", () => {
    const track = {
      id: "pl_9", name: "Struct.wav", duration: 120, sampleRate: 44100,
      bpm: 120, keyPc: 0, keyMode: "Dur" as const, camelot: { code: "8B" },
      structure: [
        { startSec: 0, endSec: 30, label: "A", confidence: 0.55 },
        { startSec: 30, endSec: 75, label: "B", confidence: 0.82 },
      ],
    };
    const song = buildSongFromTrack(track, fileSourceRef("Struct.wav", 1, 1), 42);
    expect(song.sections).toHaveLength(2);
    expect(song.sections[0]).toMatchObject({ label: "A", origin: "auto", confidence: 0.55 });
    expect(song.sections[1]).toMatchObject({ label: "B", origin: "auto", confidence: 0.82 });
    expect(validateSong(song)).toEqual([]);
    expect(song.sections.map((x) => x.startSec)).toEqual([0, 30]);
  });

  it("ohne structure bleiben die Abschnitte leer (nichts erfinden)", () => {
    const track = {
      id: "pl_10", name: "Ohne.wav", duration: 60, sampleRate: 44100,
      bpm: 100, keyPc: 5, keyMode: "Moll" as const, camelot: { code: "4A" },
    };
    const song = buildSongFromTrack(track, "file:Ohne.wav:1:1", 1);
    expect(song.sections).toHaveLength(0);
  });
});

describe("P6: ChangeEvents (wer/was/wann)", () => {
  it("automatische Anlage/Übernahmen tragen by=system, Nutzer-Edits nicht", () => {
    const track = {
      id: "pl_11", name: "Sys.wav", duration: 60, sampleRate: 44100,
      bpm: 120, keyPc: 0, keyMode: "Dur" as const, camelot: { code: "8B" },
      cuePoints: [{ label: "Start", timeSec: 0 }],
      structure: [{ startSec: 0, endSec: 30, label: "A", confidence: 0.6 }],
    };
    const song = buildSongFromTrack(track, "file:Sys.wav:1:1", 99);
    expect(song.history[0]).toMatchObject({ by: "system" });

    // Nutzer-Edit: kein by (Default = Nutzer), neuer History-Eintrag
    const renamed = renameSongSection(song, song.sections[0].id, "Hook", 100);
    const last = renamed.history.at(-1)!;
    expect(last.what).toContain("Hook");
    expect(last.by).toBeUndefined(); // nicht system → UI zeigt „Nutzer“
    expect(renamed.history[0].by).toBe("system"); // Bestand bleibt erhalten
  });

  it("validateSong duldet optionales by-Feld", () => {
    const base = buildSongFromTrack({
      id: "pl_12", name: "B.wav", duration: 30, sampleRate: 44100,
      bpm: 100, keyPc: 5, keyMode: "Moll" as const, camelot: { code: "4A" },
    }, "file:B.wav:1:1", 5);
    expect(validateSong({ ...base, history: [...base.history, { at: 1, what: "x", by: "system" }] })).toEqual([]);
  });
});

describe("Konsolidierung A: chords/notes/analysisVersion", () => {
  const track = {
    id: "pl_k", name: "K.wav", duration: 90, sampleRate: 44100,
    bpm: 120, keyPc: 0, keyMode: "Dur" as const, camelot: { code: "8B" },
    chords: [
      { t: 0, dur: 4, label: "C", conf: 0.8 },
      { t: 4, dur: 4, label: "G", conf: 0.7 },
    ],
    structure: [{ startSec: 0, endSec: 30, label: "Part 1", confidence: 0.6 }],
  };

  it("buildSongFromTrack übernimmt chords (B-Klasse) mit Konfidenz", () => {
    const song = buildSongFromTrack(track, "file:K.wav:1:1", 1);
    expect(song.chords).toHaveLength(2);
    expect(song.chords![1]).toMatchObject({ label: "G", conf: 0.7 });
    expect(validateSong(song)).toEqual([]);
  });

  it("setSongAnalysis trägt analysisVersion (Re-Analyse-Nachweis)", () => {
    const song = buildSongFromTrack(track, "file:K.wav:1:1", 1);
    const withA = setSongAnalysis(song, { bpm: 121, confidence: 0.88 }, 5);
    expect(withA.analysis?.analysisVersion).toBe(ANALYSIS_VERSION);
    expect(withA.analysis?.bpm).toBe(121);
  });

  it("Notizen: anlegen, verankern, entfernen (C-Klasse, immutable)", () => {
    const song = buildSongFromTrack(track, "file:K.wav:1:1", 1);
    const withNote = addSongNote(song, "  Bridge prüfen ", 42);
    expect(withNote.notes).toHaveLength(1);
    expect(withNote.notes![0]).toMatchObject({ text: "Bridge prüfen", sec: 42 });
    expect(withNote.history.at(-1)?.what).toContain("Notiz hinzugefügt");
    expect(validateSong(withNote)).toEqual([]);
    // leere Notiz = no-op
    expect(addSongNote(withNote, "   ")).toBe(withNote);
    const removed = removeSongNote(withNote, withNote.notes![0].id);
    expect(removed.notes).toHaveLength(0);
    expect(song.notes ?? []).toHaveLength(0); // Original unverändert
  });
});

describe("Konsolidierung B: TimeMarker-Vertrag", () => {
  it("toTimeMarkers liefert alle Marker mit EINER songId, sortiert", () => {
    let song = buildSongFromTrack({
      id: "pl_tm", name: "TM.wav", duration: 60, sampleRate: 44100,
      bpm: 120, keyPc: 5, keyMode: "Moll" as const, camelot: { code: "4A" },
      cuePoints: [{ label: "Start", timeSec: 0 }],
      structure: [{ startSec: 0, endSec: 30, label: "A", confidence: 0.6 }],
      chords: [{ t: 0, dur: 4, label: "Am", conf: 0.75 }],
    }, "file:TM.wav:1:1", 1);
    song = addSongNote(song, "Hook", 12);
    song = { ...song, midiRefs: [{ patternId: "p1", versionIdx: 0, offsetSec: 20 }] };

    const markers = toTimeMarkers(song);
    expect(markers.length).toBeGreaterThanOrEqual(5); // section+cue+chord+note+midi
    expect(new Set(markers.map((m) => m.songId)).size).toBe(1);
    expect(markers.map((m) => m.startSec)).toEqual([...markers.map((m) => m.startSec)].sort((a, b) => a - b));
    const sec = markers.find((m) => m.kind === "section")!;
    expect(sec.origin).toBe("auto");
    expect(sec.confidence).toBe(0.6);
    expect(sec.analysisVersion).toBeDefined();
    const note = markers.find((m) => m.kind === "note")!;
    expect(note.origin).toBe("user");
    expect(note.label).toBe("Hook");
    const midi = markers.find((m) => m.kind === "midi")!;
    expect(midi.startSec).toBe(20);
    const chord = markers.find((m) => m.kind === "chord")!;
    expect(chord.endSec).toBe(4);
  });

  it("manuelle Sections werden als user-Marker markiert (kein Auto-Claim)", () => {
    let song = buildSongFromTrack({
      id: "pl_tm2", name: "T2.wav", duration: 40, sampleRate: 44100,
      bpm: 100, keyPc: 0, keyMode: "Dur" as const, camelot: { code: "8B" },
    }, "file:T2.wav:1:1", 1);
    song = addSongSection(song, { startSec: 10, endSec: 20, label: "Mein Break", origin: "manual" }, 9);
    const markers = toTimeMarkers(song);
    const manual = markers.find((m) => m.kind === "section" && m.label === "Mein Break")!;
    expect(manual.origin).toBe("user");
    expect(manual.method).toBeUndefined(); // keine Analyse-Erfindung
  });
});

describe("Long-Run E: Taktart (assumedMeter, ehrlich als Annahme)", () => {
  it("buildSongFromTrack übernimmt timeSignature ins meta", () => {
    const song = buildSongFromTrack({
      id: "pl_ts", name: "TS.wav", duration: 40, sampleRate: 44100,
      bpm: 120, keyPc: 0, keyMode: "Dur" as const, camelot: { code: "8B" },
      timeSignature: "4/4 (angenommen – Downbeat alle 4 Schläge)",
    }, "file:TS.wav:1:1", 1);
    expect(song.meta.timeSignature).toContain("angenommen"); // keine Hehligkeitsbehauptung
    expect(validateSong(song)).toEqual([]);
  });

  it("ohne Taktart bleibt das Feld leer (nichts erfinden)", () => {
    const song = buildSongFromTrack({
      id: "pl_ts2", name: "T2.wav", duration: 40, sampleRate: 44100,
      bpm: 100, keyPc: 5, keyMode: "Moll" as const, camelot: { code: "4A" },
    }, "file:T2.wav:1:1", 1);
    expect(song.meta.timeSignature).toBeUndefined();
  });
});

describe("Long-Run G: Song-JSON-Backup (Export-Format/Restore-Merge)", () => {
  it("importSongLibrary: Formatprüfung, Validierung, Merge schützt eigene Cues", async () => {
    const { importSongLibrary, getState, upsertSongLocal } = await import("../store");
    const { addSongCue, buildSongFromTrack } = await import("../songLibrary");

    // ungültiges JSON / falsches Format
    expect(importSongLibrary("{kaputt")).toEqual({ imported: 0, merged: 0, invalid: 0 });
    expect(importSongLibrary('{"format":"fremd","songs":[]}')).toEqual({ imported: 0, merged: 0, invalid: 0 });

    const song = buildSongFromTrack({
      id: "pl_bk", name: "Backup.wav", duration: 30, sampleRate: 44100,
      bpm: 120, keyPc: 0, keyMode: "Dur" as const, camelot: { code: "8B" },
    }, "file:Backup.wav:1:1", 1);
    const backup = JSON.stringify({ format: "muscal-song-backup", version: 1, songs: [song] });

    const r1 = importSongLibrary(backup);
    expect(r1).toEqual({ imported: 1, merged: 0, invalid: 0 });
    expect(getState().songs.some((x) => x.id === song.id)).toBe(true);

    // Nutzer-Cue setzen, dann re-importieren → Merge behält den Cue
    const stored = getState().songs.find((x) => x.id === song.id)!;
    upsertSongLocal(addSongCue(stored, { sec: 5, origin: "custom", label: "Eigener" }));
    const r2 = importSongLibrary(backup);
    expect(r2).toEqual({ imported: 0, merged: 1, invalid: 0 });
    const after = getState().songs.find((x) => x.id === song.id)!;
    expect(after.cues.some((c) => c.label === "Eigener")).toBe(true);
  });
});

describe("Welle 1–2: Tempo-Map, Snapshots, Lizenzfeld", () => {
  const base = (over: Partial<SongObject> = {}): SongObject => ({
    id: "s_tmp",
    source: { kind: "file", ref: "file:x.wav:1:1" },
    meta: { title: "T", artist: "", album: "", genre: "", durationSec: 60, sampleRate: 44100 },
    analysis: { bpm: 120, keyPc: 0, keyMode: "Dur", camelot: "8B", confidence: 0.9, analyzedAt: 1 },
    sections: [], cues: [], midiRefs: [], takes: [], learning: { exerciseIds: [] }, history: [],
    createdAt: 1, updatedAt: 1,
    ...over,
  });

  it("bpmAt/beatAt: konstantes BPM als Fallback, TempoMap gewinnt", async () => {
    const { bpmAt, beatAt } = await import("../songLibrary");
    const s1 = base();
    expect(bpmAt(s1, 30)).toBe(120);
    expect(beatAt(s1, 60)).toBeCloseTo(120, 5); // 120 BPM → 2 Schläge/Sek * 60

    const s2 = base({ tempoMap: [{ atSec: 0, bpm: 120 }, { atSec: 30, bpm: 140 }] });
    expect(bpmAt(s2, 10)).toBe(120);
    expect(bpmAt(s2, 40)).toBe(140);
    // 30s@120 = 60 beats + 10s@140 = 23.333 beats
    expect(beatAt(s2, 40)).toBeCloseTo(60 + (10 * 140) / 60, 4);
  });

  it("snapshotSong/restoreSongSnapshot: Snapshot-Liste bleibt, Inhalt wird wiederhergestellt", async () => {
    const { snapshotSong, restoreSongSnapshot } = await import("../songLibrary");
    const v1 = base({ meta: { ...base().meta, title: "Original" } });
    const snapped = snapshotSong(v1, "user", "vor Experiment");
    expect(snapped.versions).toHaveLength(1);
    // Titel ändern (arbeitender Song)
    const edited: SongObject = { ...snapped, meta: { ...snapped.meta, title: "Experiment" } };
    // Restore des Snapshots → wieder "Original", versions-Liste bleibt erhalten
    const restored = restoreSongSnapshot(edited, 0);
    expect(restored).not.toBeNull();
    expect(restored!.meta.title).toBe("Original");
    expect(restored!.versions).toHaveLength(1);
    expect(restoreSongSnapshot(edited, 99)).toBeNull();
  });

  it("license-Feld wandert über Backup-Roundtrip (validateSong)", async () => {
    const { validateSong } = await import("../songLibrary");
    const s = base({ meta: { ...base().meta, license: "CC-BY-4.0" } });
    const json = JSON.parse(JSON.stringify(s)) as SongObject;
    expect(validateSong(json)).toHaveLength(0); // keine Validierungsfehler
    expect(json.meta.license).toBe("CC-BY-4.0");
  });
});
