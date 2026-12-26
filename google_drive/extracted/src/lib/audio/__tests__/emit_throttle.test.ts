/**
 * Store-Drossel: Fortschritts-Ticks dürfen die App-Shell nicht 9×/s neu
 * rendern, Zustandswechsel müssen aber sofort ankommen.
 */
import { describe, expect, it } from "vitest";
import { EmitThrottle, LiveDjPlayer } from "../liveDj";

describe("EmitThrottle", () => {
  it("lässt das erste Update sofort durch", () => {
    const t = new EmitThrottle(250);
    expect(t.take(1000)).toBe(true);
  });

  it("blockiert Updates innerhalb des Fensters und nennt die Restzeit", () => {
    const t = new EmitThrottle(250);
    expect(t.take(1000)).toBe(true);
    expect(t.take(1100)).toBe(false);
    expect(t.waitMs(1100)).toBe(150);
    expect(t.take(1250)).toBe(true);
  });

  it("mark() setzt die Uhr auch für direkt gesendete Zustandswechsel", () => {
    const t = new EmitThrottle(250);
    t.mark(500);
    expect(t.take(600)).toBe(false);
    expect(t.take(750)).toBe(true);
  });

  it("4 Hz ist die Obergrenze: in einer Sekunde höchstens 4 Durchlässe", () => {
    const t = new EmitThrottle(250);
    let passes = 0;
    for (let ms = 0; ms <= 1000; ms += 10) if (t.take(ms)) passes++;
    expect(passes).toBeLessThanOrEqual(5); // 0 ms + 250 + 500 + 750 + 1000
    expect(passes).toBeGreaterThanOrEqual(4);
  });
});

describe("LiveDjPlayer-Meldungen", () => {
  it("Zustandswechsel (EQ) melden sofort – nicht gedrosselt", () => {
    const dj = new LiveDjPlayer();
    let calls = 0;
    dj.setCallbacks(() => { calls++; }, () => undefined);

    dj.setDeckEq("A", { lowDb: -6 });
    dj.setDeckEq("A", { highDb: 3 });
    expect(calls).toBe(2);
  });

  it("zählt die Meldungen mit (Diagnose statt Behauptung)", () => {
    const dj = new LiveDjPlayer();
    dj.setCallbacks(() => undefined, () => undefined);
    const before = dj.getEmitCount();
    dj.setDeckEq("B", { filter: 0.4 });
    expect(dj.getEmitCount()).toBe(before + 1);
  });

  it("liefert die Deck-Position ohne Snapshot-Erzeugung", () => {
    const dj = new LiveDjPlayer();
    expect(dj.getDeckPosition("A")).toBe(0);
    expect(dj.isDeckPlaying("A")).toBe(false);
  });
});
