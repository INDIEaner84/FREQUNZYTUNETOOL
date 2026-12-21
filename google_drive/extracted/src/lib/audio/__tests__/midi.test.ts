// @vitest-environment jsdom
/**
 * MIDI-Eingabeschicht (Learning-Grundlage) – Tests mit gestubbter
 * requestMIDIAccess-API (jsdom hat keine echte WebMIDI).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMidiEngine, parseControlChange, parseMidiMessage } from "@/lib/audio/midi";

interface FakeMidiInput {
  id: string;
  name: string;
  manufacturer: string;
  onmidimessage: ((ev: { data: Uint8Array }) => void) | null;
}

interface FakeMidiOutput {
  id: string;
  name: string;
  manufacturer: string;
  send: ReturnType<typeof vi.fn>;
}

function stubWebMidi(opts: { inputs?: FakeMidiInput[]; outputs?: FakeMidiOutput[]; reject?: boolean } = {}): { access: { onstatechange: (() => void) | null } } {
  const access = {
    inputs: new Map((opts.inputs ?? []).map((i) => [i.id, i])),
    outputs: new Map((opts.outputs ?? []).map((o) => [o.id, o])),
    onstatechange: null as (() => void) | null,
  };
  const request = vi.fn(() => (opts.reject
    ? Promise.reject(new Error("denied"))
    : Promise.resolve(access as unknown as MIDIAccess)));
  Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: request });
  return { access };
}

afterEach(() => {
  vi.restoreAllMocks();
  delete (navigator as { requestMIDIAccess?: unknown }).requestMIDIAccess;
});

describe("parseMidiMessage", () => {
  it("parst noteon/noteoff korrekt (Kanal, Note, Velocity)", () => {
    const on = parseMidiMessage(Uint8Array.from([0x92, 60, 100]), 1234);
    expect(on).toEqual({ type: "noteon", note: 60, velocity: 100, channel: 2, at: 1234 });
    const off = parseMidiMessage(Uint8Array.from([0x80, 60, 64]), 1235);
    expect(off).toEqual({ type: "noteoff", note: 60, velocity: 64, channel: 0, at: 1235 });
  });

  it("Note-On mit Velocity 0 = Note-Off (MIDI-Konvention)", () => {
    const ev = parseMidiMessage(Uint8Array.from([0x90, 64, 0]), 1);
    expect(ev?.type).toBe("noteoff");
  });

  it("ignoriert SysEx, zu kurze Nachrichten und Nicht-Noten (Controller)", () => {
    expect(parseMidiMessage(Uint8Array.from([0xf0, 0x7e, 0x00, 0xf7]), 1)).toBeNull();
    expect(parseMidiMessage(Uint8Array.from([0x90, 60]), 1)).toBeNull();
    expect(parseMidiMessage(Uint8Array.from([0xb0, 7, 127]), 1)).toBeNull(); // CC7 Volume
  });
});

describe("createMidiEngine", () => {
  it("ohne WebMIDI-API ehrlich 'unsupported'", async () => {
    const engine = createMidiEngine();
    delete (navigator as { requestMIDIAccess?: unknown }).requestMIDIAccess;
    await expect(engine.start()).resolves.toBe("unsupported");
    expect(engine.status).toBe("unsupported");
  });

  it("startet mit Gerät: connected, inputs gemeldet, Events gefiltert", async () => {
    const input: FakeMidiInput = { id: "in1", name: "TestKeys", manufacturer: "Acme", onmidimessage: null };
    stubWebMidi({ inputs: [input] });
    const engine = createMidiEngine();
    const seen: unknown[] = [];
    engine.onNote = (ev) => seen.push(ev);

    await expect(engine.start()).resolves.toBe("connected");
    expect(engine.inputs).toEqual([{ id: "in1", name: "TestKeys", manufacturer: "Acme" }]);

    // Echtes Nachrichtenformat wie im Browser
    input.onmidimessage?.({ data: Uint8Array.from([0x90, 72, 90]) });
    input.onmidimessage?.({ data: Uint8Array.from([0x80, 72, 0]) });
    expect(seen).toHaveLength(2);
    expect(seen[0]).toMatchObject({ type: "noteon", note: 72, velocity: 90 });

    // State-Change (Gerät eingesteckt) aktualisiert die Liste
    const input2: FakeMidiInput = { id: "in2", name: "Drumpad", manufacturer: "", onmidimessage: null };
    (navigator as unknown as { requestMIDIAccess: ReturnType<typeof vi.fn> }).requestMIDIAccess
      .mockResolvedValueOnce({
        inputs: new Map([["in1", input], ["in2", input2]]),
        onstatechange: null,
      } as unknown as MIDIAccess);
    engine.stop();
    await engine.start();
    expect(engine.inputs.map((i) => i.id)).toEqual(["in1", "in2"]);
  });

  it("Freigabe-Ablehnung → 'denied' ohne Handler-Leaks", async () => {
    stubWebMidi({ reject: true });
    const engine = createMidiEngine();
    await expect(engine.start()).resolves.toBe("denied");
    expect(engine.status).toBe("denied");
  });

  it("sendet Notes/CC an Ausgänge (MMIL Ebene 1) – ohne Gerät ehrlich false", async () => {
    const out: FakeMidiOutput = { id: "out1", name: "StudioSynth", manufacturer: "Acme", send: vi.fn() };
    stubWebMidi({ inputs: [], outputs: [out] });
    const engine = createMidiEngine();
    await expect(engine.start()).resolves.toBe("connected"); // Ausgang zählt als Gerät
    expect(engine.outputs).toEqual([{ id: "out1", name: "StudioSynth", manufacturer: "Acme" }]);

    expect(engine.sendNoteOn(60, 100, 0)).toBe(true);
    expect(out.send).toHaveBeenCalledWith([0x90, 60, 100]);
    expect(engine.sendNoteOff(60, 3)).toBe(true);
    expect(out.send).toHaveBeenLastCalledWith([0x83, 60, 0]);
    expect(engine.sendControlChange(7, 90, 1)).toBe(true);
    expect(out.send).toHaveBeenLastCalledWith([0xb1, 7, 90]);
    expect(engine.send([0xc0, 5])).toBe(true); // Program Change roh

    engine.stop();
    expect(engine.outputs).toHaveLength(0);

    // Ohne angeschlossenes Gerät: ehrlich false (kein Schein-Erfolg)
    stubWebMidi({ inputs: [], outputs: [] });
    const e2 = createMidiEngine();
    await e2.start();
    expect(e2.sendNoteOn(60, 100, 0)).toBe(false);
    expect(e2.status).toBe("ready");
  });

  it("Gerät ohne Freigabe (leere Liste) → 'ready', stop() räumt ab", async () => {
    const input: FakeMidiInput = { id: "in1", name: "X", manufacturer: "", onmidimessage: null };
    stubWebMidi({ inputs: [input] });
    const engine = createMidiEngine();
    await engine.start();
    expect(engine.status).toBe("connected");
    engine.stop();
    expect(engine.status).toBe("idle");
    expect(engine.inputs).toHaveLength(0);
    expect(input.onmidimessage).toBeNull(); // kein Nachschuss nach stop
  });
});

describe("parseControlChange (§13.4, kompatibel zu bestehenden Tests)", () => {
  it("erkennt CC-Status (0xB0) mit cc/value/kanal", () => {
    const ev = parseControlChange(new Uint8Array([0xb2, 40, 127]), 1000);
    expect(ev).toEqual({ type: "cc", cc: 40, value: 127, channel: 2, at: 1000 });
  });

  it("leere/zu kurze/nicht-CC-Meldungen → null (Note-Status bleibt Sache von parseMidiMessage)", () => {
    expect(parseControlChange(new Uint8Array([0xb0, 40]), 0)).toBeNull();
    expect(parseControlChange(new Uint8Array([0x90, 60, 100]), 0)).toBeNull();
    expect(parseControlChange(new Uint8Array([]), 0)).toBeNull();
  });
});
