/**
 * Automatisierte Tests für MUSCAL Music 2.0:
 *  - Mix-Persönlichkeiten (7) & Dramaturgie-Spannungsbögen (4)
 *  - Erklärbare musikalische Übergangsklassifizierung & Confidence-Werte
 *  - Deterministischer Sprachsuch-Parser über echte Track-Metriken
 *  - Feel-Based Control, Duplikat-Erkennung & Basis-Metadaten-Parsing
 *  - Creative Mode (Skalen, Akkorde, Musical Challenge, Rhythmustrainer-Bewertung)
 *  - Versionierte Plattformprofile (inkl. Amazon, Deezer, DJ-Mix, −2 dBTP Loud-Warnung)
 *  - Alle 6 dokumentierten Mastering-Charakterprofile
 */
import { describe, expect, it } from "vitest";
import {
  buildScaleChords, evaluateRhythmTap, generateChallengePattern, isMidiInScale,
} from "../creative";
import { toCamelot, type PlaylistTrack } from "../djmix";
import {
  analyzeTransitionPair, arrangeByDramaturgy, DRAMATURGY_ARCS, FEEL_CONTROLS,
  findDuplicateTracks, MIX_PERSONALITIES, parseBasicMetadata, runLibraryQuery,
} from "../intelligence";
import { estimatePlatformPlayback, getPlatformPreset, PLATFORM_PRESETS } from "../platforms";
import { buildChain, PROFILE_LIST } from "../rules";

function mkTrack(over: Partial<PlaylistTrack> & { id: string; name: string }): PlaylistTrack {
  const keyPc = over.keyPc ?? 9;
  const keyMode = over.keyMode ?? "Moll";
  return {
    channels: [new Float32Array(128), new Float32Array(128)],
    sampleRate: 44100,
    duration: 180,
    bpm: 120,
    keyPc,
    keyName: "A",
    keyMode,
    camelot: toCamelot(keyPc, keyMode),
    integratedLufs: -14,
    detectedA4Hz: 440,
    tuningConfidence: 0.9,
    transitionOut: "equal_power",
    transitionSec: 8,
    energy: 0.5,
    brightness: 0.5,
    mood: "Ausgeglichen",
    tags: [],
    playCount: 0,
    ...over,
  };
}

describe("MUSCAL Mix Intelligence (Persönlichkeiten, Dramaturgie, Erklärbare Übergänge)", () => {
  it("stellt alle 7 Mix-Persönlichkeiten & 4 Dramaturgie-Bögen bereit", () => {
    expect(MIX_PERSONALITIES.length).toBe(7);
    expect(DRAMATURGY_ARCS.length).toBe(4);
  });

  it("sortiert Tracks bei Dramaturgie 'rising' nach ansteigender Energie", () => {
    const hi = mkTrack({ id: "hi", name: "Peak", energy: 0.92, bpm: 128 });
    const lo = mkTrack({ id: "lo", name: "Warmup", energy: 0.22, bpm: 118 });
    const mid = mkTrack({ id: "mid", name: "Groove", energy: 0.56, bpm: 123 });
    const ordered = arrangeByDramaturgy([hi, lo, mid], "rising", "progressive_build");
    expect(ordered.map((t) => t.id)).toEqual(["lo", "mid", "hi"]);
  });

  it("klassifiziert direkte Camelot-Nachbarn bei nahem BPM als Harmonic Transition mit hoher Konfidenz", () => {
    const a = mkTrack({ id: "a", name: "A", bpm: 122, keyPc: 9, keyMode: "Moll", energy: 0.6 }); // 8A
    const b = mkTrack({ id: "b", name: "B", bpm: 124, keyPc: 4, keyMode: "Moll", energy: 0.64 }); // 9A
    const res = analyzeTransitionPair(a, b, "hypnotic_journey");
    expect(res.category).toBe("Harmonic Transition");
    expect(res.confidence).toBeGreaterThanOrEqual(80);
    expect(res.reason).toContain("8A → 9A");
  });

  it("klassifiziert große Tempo-/Tonart-Sprünge als Contrast Transition", () => {
    const a = mkTrack({ id: "a", name: "A", bpm: 92, keyPc: 9, keyMode: "Moll", energy: 0.5 }); // 8A
    const b = mkTrack({ id: "b", name: "B", bpm: 136, keyPc: 3, keyMode: "Dur", energy: 0.55 }); // 5B
    const res = analyzeTransitionPair(a, b, "experimental_glitch");
    expect(res.category).toBe("Contrast Transition");
    expect(res.confidence).toBeLessThan(50);
  });
});

describe("Regelbasierte Sprachsuche, Duplikate & Metadaten", () => {
  const tDark = mkTrack({ id: "dark", name: "Artist A - Hypnotic Shade.mp3", bpm: 126, energy: 0.78, brightness: 0.22, keyPc: 9, keyMode: "Moll", duration: 300, playCount: 1 });
  const tWarm = mkTrack({ id: "warm", name: "Artist B - Morning Light.wav", bpm: 96, energy: 0.28, brightness: 0.78, keyPc: 0, keyMode: "Dur", duration: 240, playCount: 8, favorite: true });
  const tDup = mkTrack({ id: "dup", name: "Artist B - Morning Light.flac", bpm: 96, energy: 0.28, brightness: 0.78, keyPc: 0, keyMode: "Dur", duration: 240, playCount: 0 });

  it("bevorzugt bei 'dunkel und hypnotisch' den dunklen Moll-Track", () => {
    const r = runLibraryQuery("dunkel und hypnotisch", [tWarm, tDark], null);
    expect(r.matchedIds[0]).toBe("dark");
    expect(r.suggestedPersonality).toBe("hypnotic_journey");
    expect(r.appliedRules.length).toBeGreaterThan(0);
  });

  it("begrenzt das Ergebnis bei Zeitangabe ('5 min')", () => {
    const r = runLibraryQuery("5 min ruhiger Einstieg", [tWarm, tDark], null);
    expect(r.matchedIds).toEqual(["warm"]);
  });

  it("findet Duplikate trotz unterschiedlicher Dateiendung", () => {
    const groups = findDuplicateTracks([tDark, tWarm, tDup]);
    expect(groups.length).toBe(1);
    expect(groups[0].ids).toEqual(["warm", "dup"]);
  });

  it("extrahiert Interpret & Titel sauber aus Dateinamen und prüft Feel-Controls", () => {
    const m = parseBasicMetadata(null, "Daft_Test - Around_432.wav");
    expect(m.artist).toBe("Daft Test");
    expect(m.title).toBe("Around 432");
    expect(FEEL_CONTROLS.length).toBeGreaterThanOrEqual(8);
  });
});

describe("Creative Mode (Skalen, Akkorde, Challenge & Rhythmustrainer)", () => {
  it("erkennt Skalentöne & baut 5 Dreiklänge für A-Moll", () => {
    expect(isMidiInScale(69, 9, "minor")).toBe(true);  // A
    expect(isMidiInScale(70, 9, "minor")).toBe(false); // A#
    const chords = buildScaleChords(9, "minor", 3);
    expect(chords.length).toBe(5);
    expect(chords[0].label).toBe("Am");
  });

  it("generiert reproduzierbare Musical-Challenge-Muster innerhalb der Skala", () => {
    const p1 = generateChallengePattern(9, "minor", 4, 2, 42);
    const p2 = generateChallengePattern(9, "minor", 4, 2, 42);
    expect(p1).toEqual(p2);
    expect(p1.length).toBe(4);
    for (const m of p1) expect(isMidiInScale(m, 9, "minor")).toBe(true);
  });

  it("bewertet Rhythmus-Taps korrekt in ms", () => {
    expect(evaluateRhythmTap(8).rating).toBe("Perfekt");
    expect(evaluateRhythmTap(-48).rating).toBe("Gut");
    expect(evaluateRhythmTap(140).rating).toBe("Daneben");
  });
});

describe("Versionierte Plattformprofile & 6 Mastering-Charaktere", () => {
  it("enthält Amazon Music, Deezer & separates DJ-Mix-Profil mit Versionierung", () => {
    const ids = PLATFORM_PRESETS.map((p) => p.id);
    expect(ids).toContain("amazon");
    expect(ids).toContain("deezer");
    expect(ids).toContain("soundcloud_dj");
    for (const p of PLATFORM_PRESETS) {
      expect(p.version.length).toBeGreaterThan(0);
      expect(p.sourceLabel.length).toBeGreaterThan(0);
    }
    // Loud-Master-Warnung (−2 dBTP) bei Spotify > −13 LUFS
    const warn = estimatePlatformPlayback(-9.5, -1.0, getPlatformPreset("spotify"));
    expect(warn.message).toContain("-2.0 dBTP");
  });

  it("erzeugt valide DSP-Parameter für alle 6 Klangcharakterprofile", () => {
    expect(PROFILE_LIST.length).toBe(6);
    for (const p of PROFILE_LIST) {
      const c = buildChain(p.id, 80);
      /* Audit 2026-12-24: „Neutral" ist per Definition signalneutral
       * (kein Limiter, kein Compressor). Die kreativen Profile limitieren
       * weiterhin, damit Loudness-Ziele ohne Clipping erreichbar sind. */
      expect(c.limiter.on).toBe(p.id !== "neutral");
      expect(c.comp.on).toBe(p.id !== "neutral");
      expect(c.comp.ratio).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("Long-Run I: Song-Wissen als Trefferquelle (Notizen/Cues/Abschnitte)", () => {
  it("Notiztext trifft auch wenn Track-Name nicht passt", async () => {
    const { runLibraryQuery } = await import("../intelligence");
    const t = mkTrack({ id: "pl_q1", name: "Unbekannter Titel", songId: "song_q1" });
    const song = {
      id: "song_q1",
      source: { kind: "file" as const, ref: "file:x:1:1" },
      meta: { title: "x", artist: "", album: "", genre: "", durationSec: 10, sampleRate: 44100 },
      sections: [{ id: "s1", startSec: 0, endSec: 5, label: "Mein Break", origin: "manual" as const }],
      cues: [{ id: "c1", sec: 1, label: "Drop hier", origin: "custom" as const }],
      midiRefs: [], takes: [], learning: { exerciseIds: [] },
      history: [], createdAt: 1, updatedAt: 1,
      notes: [{ id: "n1", at: 1, text: "Bridge mit Reverse-Cymbal" }],
    };
    const r = runLibraryQuery("reverse-cymbal", [t], null, [song]);
    expect(r.matchedIds).toContain("pl_q1");
    expect(r.reasons["pl_q1"]).toContain("Notiz");
    const r2 = runLibraryQuery("drop hier", [t], null, [song]);
    expect(r2.matchedIds).toContain("pl_q1");
    expect(r2.reasons["pl_q1"]).toContain("Cue: Drop hier");
    const r3 = runLibraryQuery("gibt-es-nirgends", [t], null, [song]);
    expect(r3.matchedIds).not.toContain("pl_q1");
  });
});
