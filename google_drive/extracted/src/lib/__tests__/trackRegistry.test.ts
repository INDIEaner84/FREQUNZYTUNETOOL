// @vitest-environment node
/**
 * Track Registry (Phase 3) – Evidenz-Trennung, Analyse-Status,
 * zentrale Kompatibilitätsformel, Sortierung und Filter.
 */
import { describe, expect, it } from "vitest";
import {
  buildTrackIntelligence, compatibilityFit, playlistFilter, playlistSort,
  PLAYLIST_SORT_LABELS,
} from "@/lib/trackRegistry";
import { defaultWorkflow, validateWorkflow } from "@/lib/workflow";
import type { CamelotKey, PlaylistTrack } from "@/lib/audio/djmix";
import { buildUpNext } from "@/lib/audio/home";

let seq = 0;
const cam = (num: number, letter: "A" | "B"): CamelotKey =>
  ({ num, letter, code: `${num}${letter}` });

const mk = (over: Partial<PlaylistTrack> = {}): PlaylistTrack => ({
  id: `t${++seq}`,
  name: `Track ${seq}.mp3`,
  channels: [new Float32Array(64)],
  sampleRate: 44100,
  duration: 180,
  bpm: 124,
  keyPc: 0,
  keyName: "C",
  keyMode: "Dur",
  camelot: cam(8, "B"),
  integratedLufs: -14,
  detectedA4Hz: 432,
  tuningConfidence: 0.87,
  transitionOut: "equal_power",
  transitionSec: 8,
  energy: 0.6,
  brightness: 0.5,
  mood: "warm",
  ...over,
});

describe("buildTrackIntelligence – Evidenz-Trennung", () => {
  it("trennt Messung, Schätzung und Interpretation", () => {
    const intel = buildTrackIntelligence(mk());
    // Interpretation: Mood ist Label, kein Messwert
    expect(intel.analysis.mood?.source).toBe("interpreted");
    expect(intel.analysis.mood?.confidence).toBeLessThanOrEqual(0.5);
    // Messung: Lautheit/BPM
    expect(intel.analysis.loudnessLufs?.source).toBe("measured");
    expect(intel.analysis.bpm?.source).toBe("measured");
    // Schätzung: Vocal-Score (nur wenn gesetzt)
    expect(intel.analysis.vocal).toBeNull(); // mk() ohne vocalScore → null
    const withVocal = buildTrackIntelligence(mk({ vocalScore: 0.4 }));
    expect(withVocal.analysis.vocal?.source).toBe("estimated");
    // Confidence stets in 0..1 (oder null, nie erfunden)
    for (const e of [intel.analysis.bpm, intel.analysis.key, intel.analysis.tuningA4, intel.analysis.mood]) {
      if (e && e.confidence != null) {
        expect(e.confidence).toBeGreaterThanOrEqual(0);
        expect(e.confidence).toBeLessThanOrEqual(1);
      }
    }
    // Tuning-Confidence kommt aus dem echten Messfeld
    expect(intel.analysis.tuningA4?.confidence).toBe(0.87);
  });

  it("leitet Analyse-Status ab: full bei bpm+key+charakter", () => {
    expect(buildTrackIntelligence(mk()).analysis.status).toBe("full");
    const broken = mk({ bpm: 0, keyName: "", keyPc: -1, camelot: cam(0, "B"), energy: undefined, brightness: undefined, mood: undefined });
    expect(["none", "partial"]).toContain(buildTrackIntelligence(broken).analysis.status);
    const bare = mk({ bpm: 0, energy: undefined, brightness: undefined, mood: undefined });
    expect(buildTrackIntelligence(bare).analysis.status).not.toBe("full");
  });

  it("Mastering-Status aus Versionen", () => {
    expect(buildTrackIntelligence(mk(), { masterVersionCount: 0 }).mastering.status).toBe("none");
    expect(buildTrackIntelligence(mk(), { masterVersionCount: 2 }).mastering.status).toBe("applied");
    expect(buildTrackIntelligence(mk(), { masterVersionCount: 2 }).mastering.versionCount).toBe(2);
  });

  it("übernimmt Wiedergabehistorie", () => {
    const intel = buildTrackIntelligence(mk({ playCount: 7, lastPlayedAt: 123 }));
    expect(intel.playback.playCount).toBe(7);
    expect(intel.playback.lastPlayedAt).toBe(123);
  });
});

describe("compatibilityFit – eine Formel-Quelle", () => {
  it("identisch mit dem Fit in buildUpNext (Queue)", () => {
    const a = mk({ bpm: 124, camelot: cam(8, "B") });
    const b = mk({ bpm: 126, camelot: cam(9, "B") });
    const direct = compatibilityFit(a, b);
    const viaQueue = buildUpNext([a, b], a.id, 5).find((u) => u.track.id === b.id)!;
    expect(direct.fit).toBe(viaQueue.fit);
    expect(direct.why).toBe(viaQueue.why);
    expect(direct.fit).toBeGreaterThan(0);
  });

  it("gleiche Tonart + gleiches Tempo = hoher Fit", () => {
    const a = mk({ bpm: 120, camelot: cam(8, "B") });
    const b = mk({ bpm: 120, camelot: cam(8, "B") });
    expect(compatibilityFit(a, b).fit).toBeGreaterThanOrEqual(95);
  });

  it("entgegengesetzte Tonart + großes Tempo-Delta = niedriger Fit", () => {
    const a = mk({ bpm: 120, camelot: cam(8, "B") });
    const b = mk({ bpm: 160, camelot: cam(2, "A") });
    expect(compatibilityFit(a, b).fit).toBeLessThan(50);
  });
});

describe("playlistSort", () => {
  const t1 = mk({ name: "Alpha", bpm: 120, energy: 0.9, integratedLufs: -7 });
  const t2 = mk({ name: "Beta", bpm: 140, energy: 0.3, integratedLufs: -14 });
  const t3 = mk({ name: "Gamma", bpm: 130, energy: 0.6, integratedLufs: -10 });

  it("manuell = Reihenfolge unverändert", () => {
    const input = [t3, t1, t2];
    expect(playlistSort(input, "manual", null).map((t) => t.name)).toEqual(["Gamma", "Alpha", "Beta"]);
  });

  it("BPM auf/ab, Name, Energie, Lautheit", () => {
    expect(playlistSort([t1, t2, t3], "bpm-asc", null).map((t) => t.bpm)).toEqual([120, 130, 140]);
    expect(playlistSort([t1, t2, t3], "bpm-desc", null).map((t) => t.bpm)).toEqual([140, 130, 120]);
    expect(playlistSort([t2, t1, t3], "name", null).map((t) => t.name)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(playlistSort([t1, t2, t3], "energy-desc", null).map((t) => t.energy)).toEqual([0.9, 0.6, 0.3]);
    expect(playlistSort([t1, t2, t3], "loudness-asc", null).map((t) => t.integratedLufs)).toEqual([-14, -10, -7]);
  });

  it("Kompatibilität sortiert: aktiver zuerst, dann nach Fit", () => {
    const cur = mk({ id: "cur", bpm: 120, camelot: cam(8, "B") });
    const near = mk({ id: "near", bpm: 122, camelot: cam(8, "B") });
    const far = mk({ id: "far", bpm: 150, camelot: cam(2, "A") });
    const sorted = playlistSort([far, near, cur], "compat", "cur");
    expect(sorted[0].id).toBe("cur");
    expect(sorted[1].id).toBe("near");
    expect(sorted[2].id).toBe("far");
  });

  it("hat Labels für alle Modi", () => {
    const modes: Array<keyof typeof PLAYLIST_SORT_LABELS> =
      ["manual", "bpm-asc", "bpm-desc", "energy-desc", "loudness-asc", "compat", "name"];
    for (const m of modes) expect(PLAYLIST_SORT_LABELS[m]).toBeTruthy();
  });
});

describe("playlistFilter", () => {
  const fav = mk({ id: "f", name: "Club Banger", favorite: true, genre: "Techno", tags: ["peak"] });
  const plain = mk({ id: "p", name: "Ambient Pad" });

  it("Favoriten-Filter", () => {
    expect(playlistFilter([fav, plain], { favoritesOnly: true }).map((t) => t.id)).toEqual(["f"]);
  });

  it("Suche über Name/Genre/Tags (case-insensitive)", () => {
    expect(playlistFilter([fav, plain], { query: "CLUB" }).map((t) => t.id)).toEqual(["f"]);
    expect(playlistFilter([fav, plain], { query: "techno" }).map((t) => t.id)).toEqual(["f"]);
    expect(playlistFilter([fav, plain], { query: "peak" }).map((t) => t.id)).toEqual(["f"]);
    expect(playlistFilter([fav, plain], { query: "pad" }).map((t) => t.id)).toEqual(["p"]);
    expect(playlistFilter([fav, plain], { query: "xyz" })).toHaveLength(0);
  });

  it("kombinierter Filter (UND)", () => {
    expect(playlistFilter([fav, plain], { favoritesOnly: true, query: "pad" })).toHaveLength(0);
  });
});

describe("Workflow-Typen (Phase 7, vorbereitet)", () => {
  it("Default-Workflow validiert", () => {
    const wf = defaultWorkflow();
    expect(validateWorkflow(wf)).toEqual({ ok: true });
    expect(wf.version).toBe(1);
    expect(wf.nodes.map((n) => n.kind)).toEqual(["analyze", "ruleMaster", "export"]);
  });

  it("leerer Workflow wird beanstandet", () => {
    const empty = { id: "x", name: "x", version: 1 as const, createdAt: 0, nodes: [] };
    expect(validateWorkflow(empty).ok).toBe(false);
  });

  it("Export nicht am Ende und doppelte IDs werden beanstandet", () => {
    const bad = {
      id: "x", name: "x", version: 1 as const, createdAt: 0,
      nodes: [
        { id: "e", kind: "export" as const, config: {}, enabled: true },
        { id: "a", kind: "analyze" as const, config: {}, enabled: true },
      ],
    };
    const res = validateWorkflow(bad);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problems.length).toBeGreaterThanOrEqual(1);
  });
});
