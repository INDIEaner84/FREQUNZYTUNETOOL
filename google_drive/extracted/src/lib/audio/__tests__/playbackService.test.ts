import { describe, expect, it } from "vitest";
import { getPlaybackView, primaryPositionSec } from "../playbackService";

describe("Playback-Service (P1.2, read-only)", () => {
  it("liefert konsistente Sicht ohne Zustand zu ändern", () => {
    const before = getPlaybackView();
    const view = getPlaybackView();
    expect(typeof view.playing).toBe("boolean");
    expect(typeof view.playerSec).toBe("number");
    expect(view.playerSec).toBeGreaterThanOrEqual(0);
    // read-only: zweiter Aufruf identisch (kein Side-Effekt)
    expect(getPlaybackView()).toEqual(before);
    expect(typeof primaryPositionSec()).toBe("number");
  });

  it("primäre Position ist numerisch und nicht NaN", () => {
    const p = primaryPositionSec();
    expect(Number.isFinite(p)).toBe(true);
  });
});
