/**
 * P6.4-Crossfade: Equal-Power-Gains + Stimmen-Paar-Modus der CreativeSynthEngine.
 * Der AudioContext wird gemockt; gezählt werden die erzeugten Oszillatoren
 * (1 Layer = 2 Oszillatoren, Paar-Modus in der Mitte = 2 Layer = 4 Oszillatoren).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const oscCount = { n: 0 };

function param(value = 0) {
  return {
    value,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

function fakeNode(): any {
  return {
    connect: vi.fn(),
    disconnect: vi.fn(),
    gain: param(1),
    frequency: param(440),
    detune: param(0),
    Q: param(1),
    type: "sine",
    start: vi.fn(),
    stop: vi.fn(),
  };
}

const fakeCtx: any = {
  state: "running",
  currentTime: 0,
  resume: vi.fn(() => Promise.resolve()),
  createGain: () => fakeNode(),
  createBiquadFilter: () => fakeNode(),
  createOscillator: () => {
    oscCount.n += 1;
    return fakeNode();
  },
};

vi.mock("../render", () => ({ getAudioContext: () => fakeCtx }));
vi.mock("../masterBus", () => ({ masterBus: { ensure: () => fakeNode() } }));

import { crossfadeGains, creativeSynth } from "../creative";

beforeEach(() => {
  oscCount.n = 0;
  creativeSynth.clearVoicePair();
  creativeSynth.setVoice("keys");
  creativeSynth.setCrossfadePosition(0);
  creativeSynth.stopAll();
});

describe("crossfadeGains (Equal-Power)", () => {
  it("t=0 → nur A, t=1 → nur B", () => {
    const g0 = crossfadeGains(0);
    expect(g0.a).toBeCloseTo(1, 12);
    expect(g0.b).toBeCloseTo(0, 12);
    const g1 = crossfadeGains(1);
    expect(g1.a).toBeCloseTo(0, 12);
    expect(g1.b).toBeCloseTo(1, 12);
  });

  it("t=0.5 → beide 1/√2 (konstante Gesamtleistung)", () => {
    const { a, b } = crossfadeGains(0.5);
    expect(a).toBeCloseTo(Math.SQRT1_2, 6);
    expect(b).toBeCloseTo(Math.SQRT1_2, 6);
    expect(a * a + b * b).toBeCloseTo(1, 6);
  });

  it("clamp: außerhalb [0,1] wird begrenzt", () => {
    expect(crossfadeGains(-2).a).toBeCloseTo(1, 12);
    expect(crossfadeGains(-2).b).toBeCloseTo(0, 12);
    expect(crossfadeGains(5).a).toBeCloseTo(0, 12);
    expect(crossfadeGains(5).b).toBeCloseTo(1, 12);
  });
});

describe("CreativeSynthEngine Stimmen-Paar", () => {
  it("Einzelstimme (Legacy): 1 Layer = 2 Oszillatoren", () => {
    creativeSynth.noteOn(60, 0.8);
    expect(oscCount.n).toBe(2);
  });

  it("Paar bei Position 0: nur A-Layer (2 Oszillatoren)", () => {
    creativeSynth.setVoicePair("keys", "pad");
    creativeSynth.setCrossfadePosition(0);
    creativeSynth.noteOn(60, 0.8);
    expect(oscCount.n).toBe(2);
  });

  it("Paar bei Position 1: nur B-Layer (2 Oszillatoren)", () => {
    creativeSynth.setVoicePair("keys", "pad");
    creativeSynth.setCrossfadePosition(1);
    creativeSynth.noteOn(60, 0.8);
    expect(oscCount.n).toBe(2);
  });

  it("Paar in der Mitte (0.5): beide Layer gleichzeitig (4 Oszillatoren)", () => {
    creativeSynth.setVoicePair("keys", "pad");
    creativeSynth.setCrossfadePosition(0.5);
    creativeSynth.noteOn(60, 0.8);
    expect(oscCount.n).toBe(4);
  });

  it("setVoice schaltet zurück in den Einzelstimmen-Modus", () => {
    creativeSynth.setVoicePair("keys", "pad");
    creativeSynth.setVoice("bell");
    expect(creativeSynth.getVoicePair()).toBeNull();
    creativeSynth.noteOn(60, 0.8);
    expect(oscCount.n).toBe(2);
  });

  it("setCrossfadePosition clamppt auf [0,1]", () => {
    creativeSynth.setCrossfadePosition(7);
    expect(creativeSynth.getCrossfadePosition()).toBe(1);
    creativeSynth.setCrossfadePosition(-3);
    expect(creativeSynth.getCrossfadePosition()).toBe(0);
  });
});
