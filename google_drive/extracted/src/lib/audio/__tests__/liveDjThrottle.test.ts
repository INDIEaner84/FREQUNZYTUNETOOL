/**
 * Store-Meldungen der Live-DJ-Engine unter Fake-Timern.
 *
 * Behauptung, die hier geprüft wird: Fortschritts-Ticks (Übergang, 110 ms) lösen
 * maximal 4 Meldungen pro Sekunde aus, diskrete Aktionen aber sofort – und nach
 * dem Stoppen läuft nichts nach (kein Timer-Leak).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAudioContext } from "../../__tests__/support/fakeAudio";

type EngineModule = typeof import("../liveDj");

function makeTrack(id: string, duration = 200): import("../djmix").PlaylistTrack {
  const sr = 44100;
  const n = Math.floor(sr * 2); // nur 2 s Audio; `duration` ist die Metadaten-Länge
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    L[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / sr);
    R[i] = 0.2 * Math.sin((2 * Math.PI * 330 * i) / sr);
  }
  return {
    id,
    name: `${id}.wav`,
    channels: [L, R],
    sampleRate: sr,
    duration,
    bpm: 120,
    keyPc: 0,
    keyName: "C",
    keyMode: "Dur",
    camelot: { num: 8, letter: "B", code: "8B" },
    integratedLufs: -14,
    detectedA4Hz: 440,
    tuningConfidence: 0.9,
    transitionOut: "equal_power",
    transitionSec: 20,
    audibleStartSec: 0,
    audibleEndSec: duration,
  };
}

async function setup() {
  vi.resetModules();
  const mod: EngineModule = await import("../liveDj");
  const dj = new mod.LiveDjPlayer();
  let emits = 0;
  dj.setCallbacks(() => { emits++; }, () => undefined);
  dj.setPlaylist([makeTrack("t1"), makeTrack("t2")]);
  return { dj, emits: () => emits };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", FakeAudioContext);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("T1: Drosselung während eines Übergangs", () => {
  it("2000 ms Übergang erzeugen höchstens 4 Meldungen pro Sekunde", async () => {
    const { dj, emits } = await setup();

    dj.togglePlay();
    expect(dj.isDeckPlaying("A")).toBe(true);
    dj.triggerTransitionNow();
    expect(dj.getSnapshot().transitioning).toBe(true);

    const before = emits();
    const posBefore = dj.getDeckPosition("A");

    // 2000 ms / 110 ms ≈ 18 Ticks; ungedrosselt wären es 18 Meldungen.
    vi.advanceTimersByTime(2000);

    const during = emits() - before;
    expect(during).toBeLessThanOrEqual(10);
    expect(during).toBeGreaterThanOrEqual(3);
    // Der Übergang lief weiter – gedrosselt wird nur die Meldung, nicht die Zeit.
    expect(dj.getSnapshot().transitioning).toBe(true);
    expect(dj.getDeckPosition("A")).toBeGreaterThan(posBefore + 1.5);
  });

  it("die Position ist auch zwischen den Meldungen abrufbar (rAF-Pfad)", async () => {
    const { dj } = await setup();
    dj.togglePlay();
    dj.triggerTransitionNow();
    vi.advanceTimersByTime(500);
    const a = dj.getDeckPosition("A");
    vi.advanceTimersByTime(500);
    const b = dj.getDeckPosition("A");
    expect(b).toBeGreaterThan(a);
  });
});

describe("T2: diskrete Aktionen melden sofort", () => {
  it("EQ, Seek und Play/Pause warten nicht auf das 250-ms-Fenster", async () => {
    const { dj, emits } = await setup();
    dj.togglePlay();
    const base = emits();

    // Keine Zeit vergeht: jede Aktion muss trotzdem sofort emittieren.
    dj.setDeckEq("A", { lowDb: -3 });
    expect(emits()).toBe(base + 1);

    dj.seekDeck("A", 12);
    expect(emits()).toBe(base + 2);

    dj.toggleDeckPlay("A");
    expect(emits()).toBe(base + 3);
  });

  it("ein Übergangsstart selbst meldet sofort, nicht erst nach 250 ms", async () => {
    const { dj, emits } = await setup();
    dj.togglePlay();
    const base = emits();
    dj.triggerTransitionNow();
    expect(emits()).toBeGreaterThan(base);
  });
});

describe("T3: Cleanup und kein Timer-Leak", () => {
  it("nach stopAll() kommen keine Meldungen mehr", async () => {
    const { dj, emits } = await setup();
    dj.togglePlay();
    dj.triggerTransitionNow();
    vi.advanceTimersByTime(400);

    dj.stopAll();
    const afterStop = emits();
    vi.advanceTimersByTime(5000);

    expect(emits()).toBe(afterStop);
    expect(dj.isDeckPlaying("A")).toBe(false);
    expect(dj.isDeckPlaying("B")).toBe(false);
    expect(dj.getSnapshot().playing).toBe(false);
  });

  it("nach stopAll() bleibt die Position stehen (kein Nachlauf)", async () => {
    const { dj } = await setup();
    dj.togglePlay();
    vi.advanceTimersByTime(300);
    dj.stopAll();
    const pos = dj.getDeckPosition("A");
    vi.advanceTimersByTime(3000);
    expect(dj.getDeckPosition("A")).toBe(pos);
  });
});
