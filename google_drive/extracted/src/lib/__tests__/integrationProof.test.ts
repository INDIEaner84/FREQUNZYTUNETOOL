// MUSCAL Integrations-Proof (Konsolidierung 2026-12-14, Phase 8):
// EIN Song wird einmal geladen und über mehrere Werkzeuge hinweg
// konsistent referenziert – Bibliothek, Metadaten/Analyse, gemeinsame
// Timeline (Passage), DJ-Bezug + Zoom-Seek, MIDI-Referenz an derselben
// Position, Academy-Übung mit derselben Song-ID, Kontext-Navigation.
// Datenvertrag-Nachweis (eine ID, dieselben Sekunden) – KEIN Audio-E2E
// (Browser-/Klang-Abnahme bleibt manuell offen, s. Konsolidierungsdoku §8).
import { describe, expect, it } from "vitest";
import {
  fileSourceRef, buildSongFromTrack, rememberSongTab, tabForSong, setSongAnalysis,
} from "../songLibrary";
import {
  getState, recordLearningAttempt, setSongContext, upsertSongLocal,
} from "../store";
import { viewSeekSec, waveformView } from "../audio/deckFeatures";
import type { PlaylistTrack } from "../audio/djmix";

describe("P8 Integrations-Proof: eine Song-ID über alle Werkzeuge", () => {
  it("Bibliothek → Analyse → Timeline → DJ → MIDI → Academy → Navigation", () => {
    /* 1+2. Song in der Bibliothek anlegen (Originaldaten + Auto-Analyse) */
    const srcRef = fileSourceRef("Proof.wav", 12345, 1700000000000);
    const track = {
      id: "pl_proof", name: "Proof.wav", duration: 180, sampleRate: 44100,
      bpm: 120, keyPc: 9, keyMode: "Moll" as const, camelot: { code: "12A" },
      cuePoints: [{ label: "Intro", timeSec: 0 }],
      structure: [
        { startSec: 0, endSec: 32, label: "Part 1", confidence: 0.6 },
        { startSec: 32, endSec: 80, label: "Part 2", confidence: 0.75 },
      ],
    };
    const base = buildSongFromTrack(track, srcRef, 1000);
    // Analyse-Referenz wie der Import sie schreibt (B-Klasse)
    const song = setSongAnalysis(
      { ...base, midiRefs: [{ patternId: "pat_proof", versionIdx: 0, offsetSec: 40 }] },
      { bpm: 120, keyPc: 9, keyMode: "Moll", camelot: "12A", confidence: 0.9 },
      1001,
    );
    upsertSongLocal(song);

    const loaded = getState().songs.find((s) => s.id === song.id);
    expect(loaded).toBeDefined();
    /* 3. Metadaten + Analyse lesbar */
    expect(loaded!.meta.title).toBe("Proof.wav");
    expect(loaded!.analysis?.bpm).toBe(120);
    expect(loaded!.analysis?.confidence).toBe(0.9);

    /* 4. Gemeinsame Timeline: Sections sind Zeitmarker derselben songId */
    expect(loaded!.sections).toHaveLength(2);
    const passage = loaded!.sections[1]; // manuell/markierbare Passage
    expect(passage.origin).toBe("auto");
    expect(passage.startSec).toBe(32);

    /* 5. DJ-Bezug: Playlist-Track verweist auf dieselbe songId;
          dieselbe Zeitachse (Zoom-Seek im Deck zeigt den Passagen-Anfang) */
    const djTrack: PlaylistTrack = {
      id: "pl_proof", name: "Proof.wav", channels: [new Float32Array(8)],
      sampleRate: 44100, duration: 180, bpm: 120, keyPc: 9, keyMode: "Moll",
      camelot: { code: "12A" }, songId: song.id,
      audibleStartSec: 0, audibleEndSec: 180,
      // Zeitachse des Decks = dieselben Marker wie die Bibliothek
      structure: loaded!.sections.map((s) => ({
        startSec: s.startSec, endSec: s.endSec, label: s.label, confidence: s.confidence ?? 0.5,
      })),
    } as PlaylistTrack;
    expect(djTrack.songId).toBe(song.id);
    // Playhead-zentrierter Zoom: Position = Passagen-Start → Klick-Mitte = dieselbe Sekunde
    const view = waveformView(djTrack.duration, passage.startSec, 4);
    expect(viewSeekSec(view, 0.5)).toBeCloseTo(passage.startSec, 3);

    /* 6. MIDI-Bezug an derselben Songposition (innerhalb der Passage) */
    const midiRef = loaded!.midiRefs[0];
    expect(midiRef.offsetSec).toBeGreaterThanOrEqual(passage.startSec);
    expect(midiRef.offsetSec).toBeLessThan(passage.endSec);
    expect(midiRef.patternId).toBe("pat_proof");

    /* 7. Academy-Übung mit derselben Song-ID (P1-Verankerung) */
    setSongContext(song.id, "uebersicht");
    recordLearningAttempt("timing_beat", 85);
    const st = getState();
    expect(st.learningState.progress["timing_beat"]?.attempts).toBe(1);
    const anchored = st.songs.find((s) => s.id === song.id)!;
    expect(anchored.learning.exerciseIds).toContain("timing_beat");
    expect(anchored.learning.lastResult?.score).toBeCloseTo(0.85, 5); // Skala 0..1
    // Songkontext bleibt von der Übung unberührt
    expect(st.songContext.songId).toBe(song.id);

    /* 8. Zurück zur Bibliothek: Tab-Kontext-Roundtrip (Kontext bleibt) */
    const map = rememberSongTab({}, song.id, "dj");
    expect(tabForSong(map, song.id)).toBe("dj");
    expect(getState().songContext.songId).toBe(song.id); // Player-/Songkontext erhalten
  });

  it("Referenzstabilität: gleicher File-Source-Ref → gleiche Song-ID", () => {
    const a = fileSourceRef("Proof.wav", 12345, 1700000000000);
    const b = fileSourceRef("Proof.wav", 12345, 1700000000000);
    expect(a).toBe(b);
    const t = {
      id: "x", name: "Proof.wav", duration: 10, sampleRate: 44100,
      bpm: 100, keyPc: 0, keyMode: "Dur" as const, camelot: { code: "8B" },
    };
    expect(buildSongFromTrack(t, a, 1).source.ref).toBe(b);
  });
});
