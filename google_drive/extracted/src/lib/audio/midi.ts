/**
 * MIDI-EINGABESCHICHT (Instrument-Learning-Grundlage, §5)
 * --------------------------------------------------------------------------
 * Architekturvorbereitung der gemeinsamen Learning-Engine: eine einzige
 * Eingabe-Schicht, auf der die instrumentspezifischen Eingabemodule
 * (Keyboard, Drumpads, MIDI-Gitarre) aufsetzen. Gesang nutzt später die
 * Pitch-Detection-Eingabe (Mikrofon) statt MIDI – bewusst dieselbe
 * Event-Form (noteon/noteoff + Velocity + Zeitstempel), damit die
 * Bewertungs-Module für alle Instrumente gleich spezifiziert sind.
 *
 * Regeln:
 *  - Explizite Freigabe wie EAI: start() nur auf Nutzeraktion (kein
 *    Hintergrundzugriff), sysex aus.
 *  - Kein KI-Modell, keine Fremd-SDK-Integration – nur WebMIDI.
 *  - Ohne Browser-API (jsdom, alte Browser) ehrlicher Status "unsupported".
 */
export type MidiNoteEvent = {
  type: "noteon" | "noteoff";
  note: number;      // 0..127 (MIDI-Note, 60 = C4)
  velocity: number;  // 0..127
  channel: number;   // 0..15
  at: number;        // performance.now() beim Empfang
};

/** CC-Meldung (§13.4 Controller-Mapping) – nur bei gesetztem Handler relevant. */
export type MidiControlEvent = {
  type: "cc";
  cc: number;       // 0–127 (Controller-Nummer)
  value: number;    // 0–127
  channel: number;  // 0–15
  at: number;       // performance.now() beim Empfang
};

/** P5.3 MIDI-Clock: Timing-Clock (0xF8, 24 PPQN) + Transport (0xFA–0xFC). */
export type MidiClockType = "clock" | "start" | "continue" | "stop";
export interface MidiClockEvent {
  type: MidiClockType;
  /** Empfangszeitpunkt (ms, gleiche Quelle wie die Note-Events). */
  at: number;
}

export type MidiStatus =
  | "unsupported"   // keine WebMIDI-API im Browser
  | "idle"          // noch nicht gestartet / nach stop()
  | "requesting"    // Freigabe wird angefordert
  | "connected"     // Freigabe ok, mind. 1 Eingang vorhanden
  | "ready"         // Freigabe ok, aber kein Gerät angeschlossen
  | "denied"        // Nutzer hat abgelehnt
  | "error";        // unbekannter Fehler

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

/** MMIL-Ebene 1 (Steuerung): MIDI-Ausgangsgerät. */
export interface MidiOutputInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface MidiEngine {
  readonly status: MidiStatus;
  readonly inputs: MidiDeviceInfo[];
  readonly outputs: MidiOutputInfo[];
  /** Wird für jedes noteon/noteoff aufgerufen (Hauptthread). */
  onNote: ((ev: MidiNoteEvent) => void) | null;
  /** Optional: CC-Eingänge für das generische Controller-Mapping (§13.4). */
  onControlChange: ((ev: MidiControlEvent) => void) | null;
  /** P5.3: Timing-Clock/Transport (0xF8/FA–FC) – nur bei echten Clock-Bytes. */
  onClock: ((ev: MidiClockEvent) => void) | null;
  /** Fordert die Berechtigung explizit an (nur bei Nutzeraktion rufen). */
  start(): Promise<MidiStatus>;
  /** Gibt alle Handler und Verbindungen frei. Idempotent. */
  stop(): void;
  /* ---- MMIL Ebene 1: Steuerung (Senden an externe Geräte/DAWs) ---- */
  /** Sendet rohe MIDI-Bytes. Ohne Geräte: false (ehrlich, kein Schein-Erfolg). */
  send(data: number[], outputId?: string): boolean;
  sendNoteOn(note: number, velocity: number, channel: number, outputId?: string): boolean;
  sendNoteOff(note: number, channel: number, outputId?: string): boolean;
  sendControlChange(cc: number, value: number, channel: number, outputId?: string): boolean;
}

/** Wandelt MIDI-Bytes in ein Note-Event (oder null, wenn keine Note). */
export function parseMidiMessage(data: Uint8Array, at: number): MidiNoteEvent | null {
  if (!data || data.length < 3) return null;
  const status = data[0];
  if (status < 0x80 || status >= 0xf0) return null; // SysEx/Realtime raus
  const type = status & 0xf0;
  const channel = status & 0x0f;
  const note = data[1] & 0x7f;
  const velocity = data[2] & 0x7f;
  if (type === 0x90) {
    // Note-On mit Velocity 0 = Note-Off (MIDI-Konvention)
    return { type: velocity > 0 ? "noteon" : "noteoff", note, velocity, channel, at };
  }
  if (type === 0x80) return { type: "noteoff", note, velocity, channel, at };
  return null; // Controller/Pitchbend etc. – Learning-Module hören nur Noten
}

/**
 * Wandelt MIDI-Bytes in ein CC-Event (oder null, wenn keiner).
 * Kompatibel: vorher wurden CCs verworfen – ohne onControlChange-Handler
 * bleibt das Verhalten für bestehende Nutzer identisch.
 */
export function parseControlChange(data: Uint8Array, at: number): MidiControlEvent | null {
  if (!data || data.length < 3) return null;
  const status = data[0];
  if (status < 0x80 || status >= 0xf0) return null; // SysEx/Realtime raus
  if ((status & 0xf0) !== 0xb0) return null;        // nur Control Change
  return {
    type: "cc",
    cc: data[1] & 0x7f,
    value: data[2] & 0x7f,
    channel: status & 0x0f,
    at,
  };
}

/** Erzeugt eine frische, isolierte MIDI-Engine (eine Quelle, kein Singleton-Zwang). */
/**
 * P5.3 Clock-Parsing: Einzel-Bytes 0xF8 (clock), 0xFA (start), 0xFB (continue),
 * 0xFC (stop). Alles andere → null (nichts geraten, keine Schein-Ereignisse).
 */
export function parseMidiClock(data: Uint8Array | number[], at: number): MidiClockEvent | null {
  if (data.length < 1) return null;
  const b0 = data[0]!;
  if (b0 === 0xf8) return { type: "clock", at };
  if (b0 === 0xfa) return { type: "start", at };
  if (b0 === 0xfb) return { type: "continue", at };
  if (b0 === 0xfc) return { type: "stop", at };
  return null;
}

/**
 * Schätzt BPM aus 24 PPQN-Clocks: 24 Ticks = 1 Beat.
 * Unvollständige Daten → null (ehrlich, kein Wert ohne Grundlage).
 */
export function estimateClockBpm(tickIntervalsMs: readonly number[]): number | null {
  const xs = tickIntervalsMs.filter((x) => Number.isFinite(x) && x > 0);
  if (xs.length < 4) return null;
  const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
  const bpm = 60000 / (avg * 24);
  if (!(bpm > 20 && bpm < 300)) return null;
  return Math.round(bpm * 10) / 10;
}

export function createMidiEngine(): MidiEngine {
  let status: MidiStatus = "idle";
  let inputs: MidiDeviceInfo[] = [];
  let outputs: MidiOutputInfo[] = [];
  let access: MIDIAccess | null = null;
  const attached: MIDIInput[] = [];

  const collectInputs = (): void => {
    if (!access) return;
    inputs = [];
    access.inputs.forEach((input) => {
      inputs.push({
        id: input.id,
        name: input.name || "MIDI-Eingang",
        manufacturer: input.manufacturer || "",
      });
      input.onmidimessage = (ev: MIDIMessageEvent) => {
        if (!ev.data) return;
        const at = typeof performance !== "undefined" ? performance.now() : Date.now();
        const clock = parseMidiClock(ev.data, at);
        if (clock) {
          engine.onClock?.(clock);
        } else {
          const parsed = parseMidiMessage(ev.data, at);
          if (parsed) {
            engine.onNote?.(parsed);
          } else if (engine.onControlChange) {
            // Ohne Handler bleiben CCs ungenutzt – wie vorher (kompatibel).
            const cc = parseControlChange(ev.data, at);
            if (cc) engine.onControlChange(cc);
          }
        }
      };
      attached.push(input);
    });
    // MMIL Ebene 1: Ausgänge (Steuerung) mitführen
    outputs = [];
    access.outputs.forEach((out) => {
      outputs.push({
        id: out.id,
        name: out.name || "MIDI-Ausgang",
        manufacturer: out.manufacturer || "",
      });
    });
    status = inputs.length > 0 || outputs.length > 0 ? "connected" : "ready";
  };

  const resolveOutput = (outputId?: string): MIDIOutput | null => {
    if (!access) return null;
    let found: MIDIOutput | null = null;
    access.outputs.forEach((o) => {
      if (outputId ? o.id === outputId : found === null) found = o;
    });
    return found;
  };

  const engine: MidiEngine = {
    get status() { return status; },
    get inputs() { return inputs; },
    get outputs() { return outputs; },
    onNote: null,
    onControlChange: null,
    onClock: null,
    async start(): Promise<MidiStatus> {
      const nav = typeof navigator !== "undefined" ? navigator : undefined;
      if (!nav || typeof (nav as Navigator).requestMIDIAccess !== "function") {
        status = "unsupported";
        return status;
      }
      status = "requesting";
      try {
        access = await (nav as Navigator).requestMIDIAccess({ sysex: false });
        access.onstatechange = () => collectInputs();
        collectInputs();
      } catch {
        status = "denied";
        access = null;
      }
      return status;
    },
    stop(): void {
      for (const node of attached) node.onmidimessage = null;
      attached.length = 0;
      if (access) access.onstatechange = null;
      access = null;
      inputs = [];
      outputs = [];
      status = "idle";
    },
    /* ---- MMIL Ebene 1: Steuerung (Senden) ---- */
    send(data: number[], outputId?: string): boolean {
      const out = resolveOutput(outputId);
      if (!out) return false; // kein Gerät = ehrlich false, kein Schein-Erfolg
      try {
        out.send(data);
        return true;
      } catch {
        return false; // Buffer-/Zustandsfehler des Geräts
      }
    },
    sendNoteOn(note: number, velocity: number, channel: number, outputId?: string): boolean {
      return engine.send([0x90 | (channel & 0x0f), note & 0x7f, velocity & 0x7f], outputId);
    },
    sendNoteOff(note: number, channel: number, outputId?: string): boolean {
      return engine.send([0x80 | (channel & 0x0f), note & 0x7f, 0], outputId);
    },
    sendControlChange(cc: number, value: number, channel: number, outputId?: string): boolean {
      return engine.send([0xb0 | (channel & 0x0f), cc & 0x7f, value & 0x7f], outputId);
    },
  };
  return engine;
}
