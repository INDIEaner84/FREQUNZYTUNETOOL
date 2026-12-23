import { describe, expect, it } from "vitest";
import { estimateClockBpm, parseMidiClock } from "../audio/midi";

describe("P5.3 MIDI-Clock (0xF8/FA–FC)", () => {
  it("parst Timing- und Transport-Bytes", () => {
    expect(parseMidiClock([0xf8], 100)?.type).toBe("clock");
    expect(parseMidiClock([0xfa], 100)?.type).toBe("start");
    expect(parseMidiClock([0xfb], 100)?.type).toBe("continue");
    expect(parseMidiClock([0xfc], 100)?.type).toBe("stop");
    expect(parseMidiClock([0xf8], 100)?.at).toBe(100);
  });

  it("Note-/CC-Bytes sind kein Clock (keine Schein-Ereignisse)", () => {
    expect(parseMidiClock([0x90, 60, 100], 5)).toBeNull();
    expect(parseMidiClock([0xb0, 7, 127], 5)).toBeNull();
    expect(parseMidiClock([], 5)).toBeNull();
  });

  it("estimateClockBpm: 24 Ticks/Beat", () => {
    // 125 BPM → Beat 480 ms → Tick 20 ms
    const ticks = Array.from({ length: 8 }, () => 20);
    expect(estimateClockBpm(ticks)).toBeCloseTo(125, 1);
    expect(estimateClockBpm([20])).toBeNull(); // zu wenige
    expect(estimateClockBpm([0, 0, 0, 0])).toBeNull(); // ungültig
    expect(estimateClockBpm(Array.from({ length: 8 }, () => 5000))).toBeNull(); // 0.5 BPM → raus
  });
});
