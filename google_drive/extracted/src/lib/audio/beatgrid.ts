/**
 * P4.3 Beatgrid-Modell (aus P1.1 Tempo-Map) – §12-Lücke schließen.
 * Konstantes BPM ohne Map → bisheriges snapToBeat (kompatibel).
 * Mit tempoMap → beatAt/secOfBeat-gestütztes Grid (K8: sec↔beat).
 */
import type { SongObject } from "@/lib/songLibrary";
import { beatAt } from "@/lib/songLibrary";
import { snapToBeat } from "./deckFeatures";

/** Umkehrfunktion zu beatAt: Beat → Sekunden (tempoMap-Segmente). */
export function secOfBeat(song: SongObject, beat: number): number {
  const map = song.tempoMap;
  if (!map || map.length === 0) {
    // Fallback: erstes (und einziges) BPM aus dem Song – aber ohne Angabe 120
    return beat * 0.5;
  }
  // Segment suchen: letzter Eintrag mit atSec <= Ziel-Sekunde... hier im Beat-Raum:
  // Segmente über ihre Start-Beats laufen lassen.
  let segIdx = 0;
  for (let i = 0; i < map.length; i++) {
    if (beatAt(song, map[i]!.atSec) <= beat) segIdx = i;
    else break;
  }
  const seg = map[segIdx]!;
  const startBeat = beatAt(song, seg.atSec);
  const bpm = seg.bpm > 0 ? seg.bpm : 120;
  return seg.atSec + ((beat - startBeat) * 60) / bpm;
}

/**
 * Song-Grid-Snap: mit Tempo-Map beatgenau über beatAt/secOfBeat,
 * ohne Map (oder bpm ungültig) identisch zum bisherigen snapToBeat.
 */
export function snapToSongGrid(song: SongObject | null | undefined, sec: number, fallbackBpm: number): number {
  if (!song?.tempoMap || song.tempoMap.length === 0) return snapToBeat(sec, fallbackBpm);
  if (!(fallbackBpm > 0) && !Number.isFinite(sec)) return sec;
  const beat = Math.round(beatAt(song, sec));
  const snapped = secOfBeat(song, beat);
  return Number.isFinite(snapped) ? snapped : sec;
}
