import { describe, expect, it } from "vitest";
import { secOfBeat, snapToSongGrid } from "../audio/beatgrid";
import { beatAt } from "../songLibrary";
import { snapToBeat } from "../audio/deckFeatures";
import type { SongObject } from "../songLibrary";

const song = (tempoMap?: { atSec: number; bpm: number }[]): SongObject =>
  ({ tempoMap } as SongObject);

describe("P4.3 Beatgrid (tempoMap-gestützt)", () => {
  it("ohne Map: identisch zum bisherigen snapToBeat (Kompatibilität)", () => {
    expect(snapToSongGrid(song(undefined), 7.3, 120)).toBe(snapToBeat(7.3, 120));
    expect(snapToSongGrid(song([]), 10.1, 130)).toBe(snapToBeat(10.1, 130));
  });

  it("mit konstanter Map: Rundtrip beatAt → secOfBeat", () => {
    const s = song([{ atSec: 0, bpm: 120 }]);
    for (const sec of [0, 1, 2.5, 60]) {
      const beat = Math.round(beatAt(s, sec)); // 120bpm → Beat = sec*2
      expect(secOfBeat(s, beat)).toBeCloseTo(sec, 6);
    }
  });

  it("Snap mit variabler Tempo-Map landet auf dem Grid", () => {
    // 0–4s: 120 BPM (2 Beats/s), ab 4s: 60 BPM (1 Beat/s)
    const s = song([{ atSec: 0, bpm: 120 }, { atSec: 4, bpm: 60 }]);
    // sec 5.4 → beatAt = 9.4 → round 9 → secOfBeat(9) = 4 + (9-8)*1 = 5
    const snapped = snapToSongGrid(s, 5.4, 120);
    expect(snapped).toBeCloseTo(5, 6);
    // exaktes Grid bleibt stabil
    expect(snapToSongGrid(s, 10, 120)).toBeCloseTo(10, 6);
  });

  it("secOfBeat ohne Map-Fallback ist endlich", () => {
    expect(Number.isFinite(secOfBeat(song(undefined), 4))).toBe(true);
  });
});
