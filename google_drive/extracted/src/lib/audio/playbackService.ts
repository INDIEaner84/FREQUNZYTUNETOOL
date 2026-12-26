/**
 * Gemeinsamer Playback-Service (P1.2, read-only Fundament).
 * Koordiniert die SICHT auf beide Wiedergabe-Welt (Bibliothek-Player und
 * DJ-Decks), ohne Zustand zu ändern – eine Quelle für „was spielt gerade?".
 * Zusammenlegung der Engines ist bewusst NICHT Teil (K7: kein zweites System).
 */
import { getState, player } from "../store";

export interface PlaybackView {
  /** true, wenn irgendetwas aktiv spielt (Player ODER mindestens ein Deck). */
  playing: boolean;
  /** Position des Haupt-Players (Bibliothek/Mix) in Sekunden. */
  playerSec: number;
  /** Deck-Positionen (undefined = kein Track geladen). */
  deckA: number | undefined;
  deckB: number | undefined;
}

/** Aktuelle, konsistente Sicht auf alle Wiedergaben (ein Aufruf, eine Antwort). */
export function getPlaybackView(): PlaybackView {
  const s = getState();
  return {
    playing: s.playing || s.dj.playing,
    playerSec: player.currentTime(),
    deckA: s.dj.deckA?.position,
    deckB: s.dj.deckB?.position,
  };
}

/** Primärposition: DJ-Deck A spielt → dessen Position, sonst der Player. */
export function primaryPositionSec(): number {
  const v = getPlaybackView();
  return v.deckA ?? v.playerSec;
}
