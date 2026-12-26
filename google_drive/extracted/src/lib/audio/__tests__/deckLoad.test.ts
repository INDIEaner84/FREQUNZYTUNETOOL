/**
 * UX (Owner-Zielbild): „Track laden = nur laden, Abspielen bleibt separate Aktion.“
 * Testet loadDeck/clearDeck am LiveDj-Singleton mit Fake-Audio-Graph.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveDjPlayer } from "../liveDj";
import type { PlaylistTrack } from "../djmix";

/** Eigene Instanz – isoliert vom Store-Singleton. */
const liveDj = new LiveDjPlayer();

function param(value = 0) {
  return {
    value,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    setValueCurveAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

function fakeNode(): any {
  const base: any = {
    connect: vi.fn(() => fakeNode()),
    disconnect: vi.fn(),
    gain: param(1),
    frequency: param(1000),
    Q: param(1),
    delayTime: param(0),
    type: "lowpass",
    start: vi.fn(),
    stop: vi.fn(),
    onended: null,
    buffer: null,
    loop: false,
    loopStart: 0,
    loopEnd: 0,
    playbackRate: param(1),
    curve: null,
    oversample: "none",
  };
  // Unbekannte AudioParams (threshold, ratio, pan, …) lazy anlegen
  return new Proxy(base, {
    get(t, k, r) {
      const v = Reflect.get(t, k, r) as unknown;
      if (v === undefined && typeof k === "string" && !k.startsWith("create")) {
        const p = param(0);
        t[k] = p;
        return p;
      }
      return v;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

function installAudioContextMock(): void {
  class FakeAudioContext {
    sampleRate = 48000;
    currentTime = 0;
    state = "running";
    destination = fakeNode();
    createGain() { return fakeNode(); }
    createDelay() { return fakeNode(); }
    createBiquadFilter() { return fakeNode(); }
    createBufferSource() { return fakeNode(); }
    createBuffer(ch: number, len: number, sr: number) {
      return {
        numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr,
        copyToChannel: vi.fn(), getChannelData: () => new Float32Array(len),
      } as unknown as AudioBuffer;
    }
    resume() { return Promise.resolve(); }
  }
  // Alle weiteren createX()-Knoten generisch (WaveShaper, StereoPanner, …)
  const make = () => {
    const base = new FakeAudioContext();
    return new Proxy(base, {
      get(t, k, r) {
        const v = Reflect.get(t, k, r) as unknown;
        if (v === undefined && typeof k === "string" && k.startsWith("create")) {
          return () => fakeNode();
        }
        return v;
      },
    });
  };
  // new AudioContext() → Instanz (nicht Arrow: muss konstruierbar sein)
  vi.stubGlobal("AudioContext", function Ctor(this: unknown) { return make(); } as unknown as typeof AudioContext);
}

const track = (id: string): PlaylistTrack => ({
  id,
  name: `${id}.wav`,
  channels: [new Float32Array(64)],
  sampleRate: 48000,
  duration: 2,
  bpm: 120,
  keyPc: 0,
  keyName: "C",
  keyMode: "Dur",
  camelot: { num: 8, letter: "B", code: "8B" },
  integratedLufs: -14,
  detectedA4Hz: 440,
  tuningConfidence: 0,
  transitionOut: "equal_power",
  transitionSec: 2,
});

describe("UX: Deck laden ohne Auto-Play (Owner-Zielbild)", () => {
  beforeEach(() => {
    installAudioContextMock();
    liveDj.setPlaylist([track("t1"), track("t2")]);
  });
  afterEach(() => {
    liveDj.stopAll();
    liveDj.setPlaylist([]);
    vi.unstubAllGlobals();
  });

  it("loadDeck lädt ins ZIEL-Deck, ohne abzuspielen", () => {
    liveDj.loadDeck("A", 1);
    const snap = liveDj.getSnapshot();
    expect(snap.deckA.trackId).toBe("t2");
    expect(snap.deckA.playing).toBe(false);
    // Deck B bleibt leer – das Ziel bestimmt, wo geladen wird
    expect(snap.deckB.trackId).toBeNull();
    expect(snap.playing).toBe(false);
  });

  it("zweites Deck separat laden (Ziel bleibt stabil)", () => {
    liveDj.loadDeck("A", 0);
    liveDj.loadDeck("B", 1);
    const snap = liveDj.getSnapshot();
    expect(snap.deckA.trackId).toBe("t1");
    expect(snap.deckB.trackId).toBe("t2");
    expect(snap.deckA.playing).toBe(false);
    expect(snap.deckB.playing).toBe(false);
  });

  it("clearDeck entfernt nur das gewählte Deck", () => {
    liveDj.loadDeck("A", 0);
    liveDj.loadDeck("B", 1);
    liveDj.clearDeck("A");
    const snap = liveDj.getSnapshot();
    expect(snap.deckA.trackId).toBeNull();
    expect(snap.deckB.trackId).toBe("t2");
  });

  it("Ungültiger Index → nichts passieren (kein stiller Fehler)", () => {
    liveDj.loadDeck("A", 99);
    expect(liveDj.getSnapshot().deckA.trackId).toBeNull();
  });
});
