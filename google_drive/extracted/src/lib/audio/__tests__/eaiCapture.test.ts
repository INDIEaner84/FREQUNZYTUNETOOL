// @vitest-environment jsdom
/**
 * EAI – External Audio Capture (Phasen 3/4/5/8)
 * - Pure Metriken (Peak/RMS/Clipping/NaN/Dropout)
 * - PCM-Konkatenation
 * - Capture-Lifecycle mit gemocktem Stream + AudioContext
 * - Fehlerpfade (kein Audio, Ablehnung, fehlende API)
 * - Track-Registry-Integration (adoptCaptureAsTrack)
 * ACHTUNG: Echte Browser-Aufnahme (getDisplayMedia im echten Browser)
 * ist NICHT Teil dieser Tests – siehe docs/EAI_CAPTURE.md (OFFEN).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EAI_BLOCK_SIZE, EAI_MAX_CAPTURE_SEC, EaiError, concatBlocks, emptyAcc,
  startBrowserCapture, updateMetrics,
} from "@/lib/audio/eaiCapture";

/* ---------------- Mocks ---------------- */

interface MockTrack {
  stop: ReturnType<typeof vi.fn>;
  getSettings: () => { sampleRate?: number; channelCount?: number };
  addEventListener: (ev: string, cb: () => void) => void;
  fireEnded: () => void;
}

function mockTrack(settings: { sampleRate?: number; channelCount?: number }): MockTrack {
  const listeners: Record<string, () => void> = {};
  return {
    stop: vi.fn(),
    getSettings: () => settings,
    addEventListener: (ev, cb) => { listeners[ev] = cb; },
    fireEnded: () => listeners["ended"]?.(),
  };
}

function mockStream(audio: MockTrack[], video: MockTrack[] = []) {
  const stream = {
    getAudioTracks: () => audio,
    getVideoTracks: () => video,
    getTracks: () => [...audio, ...video],
  };
  return stream as unknown as MediaStream;
}

type ProcessCb = ((ev: { inputBuffer: { numberOfChannels: number; getChannelData: (c: number) => Float32Array } }) => void) | null;

function installAudioContextMock(opts: { worklet?: boolean } = {}) {
  const state = {
    processors: [] as Array<{ onaudioprocess: ProcessCb; disconnect: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn> }>,
    disconnects: [] as string[],
    addModule: vi.fn(() => Promise.resolve()),
  };
  class FakeAudioContext {
    sampleRate = 48000;
    currentTime = 0;
    state = "running";
    destination = {} as AudioDestinationNode;
    /* E3: nur wenn angefordert vorhanden – sonst greift der ScriptProcessor-Fallback */
    audioWorklet = opts.worklet ? { addModule: state.addModule } : undefined;
    createMediaStreamSource() {
      return { connect: vi.fn(), disconnect: vi.fn() } as unknown as MediaStreamAudioSourceNode;
    }
    createAnalyser() {
      return { fftSize: 0, connect: vi.fn(), disconnect: vi.fn(), getFloatFrequencyData: vi.fn() } as unknown as AnalyserNode;
    }
    createScriptProcessor() {
      const p = {
        onaudioprocess: null as ProcessCb,
        disconnect: vi.fn(() => state.disconnects.push("processor")),
        connect: vi.fn(),
      };
      state.processors.push(p);
      return p as unknown as ScriptProcessorNode;
    }
    createGain() {
      return { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() } as unknown as GainNode;
    }
    resume() { return Promise.resolve(); }
  }
  vi.stubGlobal("AudioContext", FakeAudioContext);
  return state;
}

/** Erzeugt einen Block-Event mit gegebenen Kanaldaten. */
function fireBlock(state: ReturnType<typeof installAudioContextMock>, channels: Float32Array[]) {
  const p = state.processors[0];
  expect(p).toBeTruthy();
  p.onaudioprocess?.({
    inputBuffer: {
      numberOfChannels: channels.length,
      getChannelData: (c: number) => channels[c],
    },
  });
}

/* ---------------- Metriken (pure Funktionen) ---------------- */

describe("EAI Metriken", () => {
  it("zählt Peak, Clipping und NaN korrekt", () => {
    let acc = emptyAcc();
    const block = new Float32Array([0.1, -0.5, 1.0, 1.2, NaN, 0.3]);
    acc = updateMetrics(acc, [block], 0.01, null);
    expect(acc.m.samplePeak).toBeCloseTo(1.2, 5);
    expect(acc.m.clippedSamples).toBe(2); // 1.0 und 1.2
    expect(acc.m.invalidSamples).toBe(1); // NaN
    expect(acc.m.positionSamples).toBe(block.length);
    expect(acc.m.durationSec).toBeCloseTo(0.01, 5);
  });

  it("RMS akkumuliert über mehrere Blöcke korrekt", () => {
    let acc = emptyAcc();
    const a = new Float32Array([1, 1, 1, 1]);
    const b = new Float32Array([0, 0, 0, 0]);
    acc = updateMetrics(acc, [a], 0.01, null);
    expect(acc.m.rms).toBeCloseTo(1, 5);
    acc = updateMetrics(acc, [b], 0.01, null);
    // (4*1 + 4*0) / 8 = 0.5 → RMS = sqrt(0.5)
    expect(acc.m.rms).toBeCloseTo(Math.sqrt(0.5), 5);
  });

  it("erkennt Dropout bei Blocklücke > 1,5× Blockdauer", () => {
    let acc = emptyAcc();
    const block = new Float32Array(8);
    acc = updateMetrics(acc, [block], 0.01, 0.011); // knapp innerhalb
    expect(acc.m.droppedBlocks).toBe(0);
    acc = updateMetrics(acc, [block], 0.01, 0.05); // deutliche Lücke
    expect(acc.m.droppedBlocks).toBe(1);
  });

  it("concatBlocks führt Kanäle getrennt zusammen", () => {
    const out = concatBlocks([
      [new Float32Array([1, 2]), new Float32Array([10, 20])],
      [new Float32Array([3]), new Float32Array([30])],
    ]);
    expect(out).toHaveLength(2);
    expect(Array.from(out[0])).toEqual([1, 2, 3]);
    expect(Array.from(out[1])).toEqual([10, 20, 30]);
    expect(concatBlocks([])).toHaveLength(0);
  });

  it("Limit-Konstante schützt vor unbegrenztem Speicher", () => {
    expect(EAI_MAX_CAPTURE_SEC).toBe(600);
    expect(EAI_BLOCK_SIZE).toBe(4096);
  });
});

/* ---------------- Capture-Lifecycle ---------------- */

describe("EAI Browser-Capture-Lifecycle", () => {
  let ctxState: ReturnType<typeof installAudioContextMock>;

  beforeEach(() => {
    ctxState = installAudioContextMock();
    // jsdom kennt MediaStream nicht – der Fake-Context nimmt den Stream eh nur entgegen.
    vi.stubGlobal("MediaStream", class FakeMediaStream {
      constructor(readonly tracks: unknown[] = []) {}
      getTracks() { return this.tracks; }
      getAudioTracks() { return this.tracks; }
      getVideoTracks() { return []; }
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("startet, sammelt PCM unverändert und gibt Ressourcen frei", async () => {
    const track = mockTrack({ sampleRate: 48000, channelCount: 2 });
    const video = mockTrack({});
    const stream = mockStream([track as never], [video as never]);

    const session = await startBrowserCapture({ testStream: stream });
    expect(session.info.source).toBe("browser-tab");
    expect(session.info.sampleRate).toBe(48000);
    expect(session.info.channelCount).toBe(2);
    // Video wird sofort verworfen (nur Ton ist das Ziel)
    expect((video.stop as ReturnType<typeof vi.fn>)).toHaveBeenCalled();

    // Zwei Blöcke einspeisen
    const l = new Float32Array(EAI_BLOCK_SIZE).fill(0.5);
    const r = new Float32Array(EAI_BLOCK_SIZE).fill(-0.25);
    fireBlock(ctxState, [l, r]);
    fireBlock(ctxState, [l, r]);

    const m = session.metrics();
    expect(m.positionSamples).toBe(EAI_BLOCK_SIZE * 2);
    expect(m.samplePeak).toBeCloseTo(0.5, 5);
    expect(m.rms).toBeCloseTo(Math.sqrt((0.5 * 0.5 + 0.25 * 0.25) / 2), 4);

    const pcm = session.takePcm();
    expect(pcm.channels).toHaveLength(2);
    expect(pcm.channels[0]).toHaveLength(EAI_BLOCK_SIZE * 2);
    expect(pcm.channels[0][0]).toBeCloseTo(0.5, 5); // unverändert
    expect(pcm.sampleRate).toBe(48000);

    session.stop();
    expect(session.stopped).toBe(true);
    expect((track.stop as ReturnType<typeof vi.fn>)).toHaveBeenCalled();
    expect(ctxState.disconnects).toContain("processor");
    // Stop ist idempotent
    session.stop();
    expect(session.stopped).toBe(true);
  });

  it("Auto-Ende bei Track-Verlust (Browser-Stopp/Tab zu)", async () => {
    let ended: (() => void) | undefined;
    const track = {
      stop: vi.fn(),
      getSettings: () => ({ sampleRate: 44100, channelCount: 1 }),
      addEventListener: (ev: string, cb: () => void) => { if (ev === "ended") ended = cb; },
    };
    const session = await startBrowserCapture({ testStream: mockStream([track as never]) });
    expect(session.stopped).toBe(false);
    ended?.();
    expect(session.stopped).toBe(true);
    expect(track.stop).toHaveBeenCalled();
  });

  it("Fehler: Quelle ohne Audio-Track wird abgelehnt, Ressourcen frei", async () => {
    const video = mockTrack({});
    const stream = mockStream([], [video as never]);
    await expect(startBrowserCapture({ testStream: stream })).rejects.toMatchObject({ code: "no-audio" });
    expect((video.stop as ReturnType<typeof vi.fn>)).toHaveBeenCalled();
  });

  it("Fehler: getDisplayMedia fehlt → unsupported", async () => {
    vi.stubGlobal("navigator", { mediaDevices: {} });
    await expect(startBrowserCapture()).rejects.toMatchObject({ code: "unsupported" });
  });

  it("Fehler: Nutzer lehnt ab → denied (es wird nichts aufgenommen)", async () => {
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getDisplayMedia: vi.fn().mockRejectedValue(Object.assign(new Error("no"), { name: "NotAllowedError" })),
      },
    });
    const err = await startBrowserCapture().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EaiError);
    expect((err as EaiError).code).toBe("denied");
    expect(ctxState.processors).toHaveLength(0); // gar nicht erst gestartet
  });
});

/* ---------------- Track-Registry-Integration ---------------- */

describe("EAI → Track Registry", () => {
  it("adoptCaptureAsTrack legt einen voll analysierten Track in die Bibliothek", async () => {
    const { adoptCaptureAsTrack, getState } = await import("@/lib/store");
    const before = getState().playlist.length;

    // 0,5-s-Sinus @44100 Hz (genug Material für Analyse-Pipeline)
    const sr = 44100;
    const n = Math.floor(sr * 0.5);
    const ch = new Float32Array(n);
    for (let i = 0; i < n; i++) ch[i] = 0.4 * Math.sin((2 * Math.PI * 440 * i) / sr);

    adoptCaptureAsTrack("EAI_Test_Capture.wav", [ch], sr);
    const after = getState().playlist;
    expect(after.length).toBe(before + 1);
    const tr = after[after.length - 1];
    expect(tr.name).toBe("EAI_Test_Capture.wav");
    expect(tr.sampleRate).toBe(sr);
    expect(tr.duration).toBeCloseTo(0.5, 1);
    // Volle Analyse erzeugt Registry-Daten (Messwerte, nicht gesetzt → leer)
    expect(Number.isFinite(tr.bpm)).toBe(true);
    expect(Number.isFinite(tr.integratedLufs)).toBe(true);
  });

  it("adoptCaptureAsTrack lehnt leere Daten ab (kein Leichtgewicht-Track)", async () => {
    const { adoptCaptureAsTrack, getState } = await import("@/lib/store");
    const before = getState().playlist.length;
    adoptCaptureAsTrack("leer.wav", [new Float32Array(0)], 44100);
    expect(getState().playlist.length).toBe(before);
  });
});

/* ---------------- E3: AudioWorklet-Pfad ---------------- */

describe("EAI AudioWorklet (E3)", () => {
  class FakeAudioWorkletNode {
    static instances: FakeAudioWorkletNode[] = [];
    port = { onmessage: null as ((ev: MessageEvent<{ channels: Float32Array[] }>) => void) | null };
    connect = vi.fn();
    disconnect = vi.fn();
    constructor(_ctx: unknown, readonly name: string, _opts?: unknown) {
      FakeAudioWorkletNode.instances.push(this);
    }
  }

  let ctxState: ReturnType<typeof installAudioContextMock>;
  /* Frisches Modul je Test: der sharedCtx-Cache in render.ts darf die
     Worklet-Auswahl der anderen Tests (und umgekehrt) nicht beeinflussen. */
  let eai: typeof import("@/lib/audio/eaiCapture");
  const origCreate = (URL as { createObjectURL?: unknown }).createObjectURL;
  const origRevoke = (URL as { revokeObjectURL?: unknown }).revokeObjectURL;

  beforeEach(async () => {
    vi.resetModules();
    FakeAudioWorkletNode.instances = [];
    ctxState = installAudioContextMock({ worklet: true });
    vi.stubGlobal("AudioWorkletNode", FakeAudioWorkletNode);
    (URL as { createObjectURL?: unknown }).createObjectURL = vi.fn(() => "blob:eai-worklet-test");
    (URL as { revokeObjectURL?: unknown }).revokeObjectURL = vi.fn();
    vi.stubGlobal("MediaStream", class FakeMediaStream {
      constructor(readonly tracks: unknown[] = []) {}
      getTracks() { return this.tracks; }
      getAudioTracks() { return this.tracks; }
      getVideoTracks() { return []; }
    });
    eai = await import("@/lib/audio/eaiCapture");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    if (origCreate === undefined) delete (URL as { createObjectURL?: unknown }).createObjectURL;
    else (URL as { createObjectURL?: unknown }).createObjectURL = origCreate;
    if (origRevoke === undefined) delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
    else (URL as { revokeObjectURL?: unknown }).revokeObjectURL = origRevoke;
  });

  it("bevorzugt das Worklet: addModule, eai-capture-Node, Block über port.onmessage", async () => {
    const track = mockTrack({ sampleRate: 48000, channelCount: 2 });
    const session = await eai.startBrowserCapture({ testStream: mockStream([track as never]) });

    expect(ctxState.addModule).toHaveBeenCalledTimes(1);
    expect(FakeAudioWorkletNode.instances).toHaveLength(1);
    const node = FakeAudioWorkletNode.instances[0];
    expect(node.name).toBe("eai-capture");

    // Block über denselben Datenweg wie das echte Worklet (port.postMessage)
    const l = new Float32Array(EAI_BLOCK_SIZE).fill(0.5);
    const r = new Float32Array(EAI_BLOCK_SIZE).fill(-0.5);
    node.port.onmessage?.({ data: { channels: [l, r] } } as MessageEvent<{ channels: Float32Array[] }>);

    const m = session.metrics();
    expect(m.positionSamples).toBe(EAI_BLOCK_SIZE);
    expect(m.samplePeak).toBeCloseTo(0.5, 5);
    const pcm = session.takePcm();
    expect(pcm.channels[0][0]).toBeCloseTo(0.5, 5); // unverändert

    session.stop();
    expect(node.disconnect).toHaveBeenCalled();
    expect(node.port.onmessage).toBeNull(); // kein Nachschuss nach Stop
    // Kein ScriptProcessor im Worklet-Pfad
    expect(ctxState.processors).toHaveLength(0);
  });

  it("Fallback: schlägt addModule fehl, läuft der ScriptProcessor-Pfad weiter", async () => {
    ctxState.addModule.mockRejectedValueOnce(new Error("worklet kaputt"));
    const track = mockTrack({ sampleRate: 48000, channelCount: 2 });
    const session = await eai.startBrowserCapture({ testStream: mockStream([track as never]) });

    expect(FakeAudioWorkletNode.instances).toHaveLength(0); // Node nie gebaut
    expect(ctxState.processors).toHaveLength(1);            // Fallback aktiv

    const l = new Float32Array(EAI_BLOCK_SIZE).fill(0.25);
    fireBlock(ctxState, [l, l]);
    expect(session.metrics().positionSamples).toBe(EAI_BLOCK_SIZE);
    session.stop();
    expect(ctxState.disconnects).toContain("processor");
  });
});
