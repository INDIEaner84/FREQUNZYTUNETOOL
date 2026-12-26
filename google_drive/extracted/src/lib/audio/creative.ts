/**
 * MUSCAL Creative Engine – Polyphones Keyboard (im aktiven A4-Kammerton),
 * Web MIDI, Skalen/Akkorde, Metronom/Rhythmustrainer, Musical Challenge (1–4 Spieler)
 * und 4-Slot Live Loop Station (Mikrofon oder interner Master-Mix).
 * Routet vollständig über den EINEN gemeinsamen Unified Master Bus (kein doppelter Graph).
 */
import { makeLcg } from "./dsp";
import { masterBus } from "./masterBus";
import { getAudioContext } from "./render";
import { midiToHz } from "./tuning";

export type SynthVoiceId = "keys" | "pad" | "bass" | "bell";
export type ScaleId = "minor" | "major" | "pentatonic_minor" | "dorian";

export const SCALE_DEFS: Record<ScaleId, { label: string; intervals: number[] }> = {
  minor: { label: "Natürlich Moll", intervals: [0, 2, 3, 5, 7, 8, 10] },
  major: { label: "Dur (Ionisch)", intervals: [0, 2, 4, 5, 7, 9, 11] },
  pentatonic_minor: { label: "Moll-Pentatonik", intervals: [0, 3, 5, 7, 10] },
  dorian: { label: "Dorisch", intervals: [0, 2, 3, 5, 7, 9, 10] },
};

export const NOTE_LABELS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function isMidiInScale(midi: number, rootPc: number, scale: ScaleId): boolean {
  const pc = ((midi - rootPc) % 12 + 12) % 12;
  return SCALE_DEFS[scale].intervals.includes(pc);
}

/** Baut 4 spielbare diatonische Dreiklänge passend zur gewählten Tonart & Skala. */
export function buildScaleChords(rootPc: number, scale: ScaleId, baseOctave = 3): { label: string; midis: number[] }[] {
  const iv = scale === "pentatonic_minor" ? SCALE_DEFS.minor.intervals : SCALE_DEFS[scale].intervals;
  const degrees = [0, 2, 3, 4, 5]; // i/I, III/iii, iv/IV, v/V, VI/vi
  return degrees.map((deg) => {
    const r = iv[deg % iv.length];
    const third = iv[(deg + 2) % iv.length] + (deg + 2 >= iv.length ? 12 : 0);
    const fifth = iv[(deg + 4) % iv.length] + (deg + 4 >= iv.length ? 12 : 0);
    const baseMidi = (baseOctave + 1) * 12 + rootPc + r;
    const isMin = third - r === 3;
    const pcName = NOTE_LABELS[(rootPc + r) % 12];
    return {
      label: isMin ? `${pcName}m` : pcName,
      midis: [baseMidi, baseMidi + (third - r), baseMidi + (fifth - r)],
    };
  });
}

/** Deterministische Melodie-Erzeugung für die Musical Challenge (Call-and-Response). */
export function generateChallengePattern(
  rootPc: number,
  scale: ScaleId,
  octave: number,
  level: number,
  seed: number
): number[] {
  const iv = SCALE_DEFS[scale].intervals;
  const rng = makeLcg(seed + level * 97 + rootPc * 13);
  const length = Math.min(8, 2 + level); // Level 1 = 3 Töne, Level 6 = 8 Töne
  const base = (octave + 1) * 12 + rootPc;
  const notes: number[] = [base + iv[0]]; // Start auf Grundton für musikalische Orientierung
  let curIdx = 0;
  for (let i = 1; i < length; i++) {
    const step = Math.floor(rng() * 5) - 2; // max. Terzschritt
    curIdx = Math.max(0, Math.min(iv.length - 1, curIdx + step));
    notes.push(base + iv[curIdx]);
  }
  return notes;
}

/** Bewertet den Timing-Versatz eines Rhythmus-Taps in ms relativ zum Metronom-Beat. */
export function evaluateRhythmTap(offsetMs: number): {
  rating: "Perfekt" | "Gut" | "Knapp" | "Daneben";
  points: number;
  direction: "exakt" | "zu früh" | "zu spät";
} {
  const abs = Math.abs(offsetMs);
  const direction = abs <= 12 ? "exakt" : offsetMs < 0 ? "zu früh" : "zu spät";
  if (abs <= 30) return { rating: "Perfekt", points: 100, direction };
  if (abs <= 65) return { rating: "Gut", points: 65, direction };
  if (abs <= 115) return { rating: "Knapp", points: 30, direction };
  return { rating: "Daneben", points: 0, direction };
}

/* ---------------- Polyphoner Web Audio Synthesizer ---------------- */

interface ActiveVoice {
  stop: () => void;
  oscs: OscillatorNode[];
  baseDetune: number[];
}

/**
 * P6.4: Equal-Power-Crossfade-Gains für den Stimmen-A/B-Vergleich.
 * t=0 → nur A, t=1 → nur B, t=0.5 → beide mit 1/√2 (≈ −3 dB, konstante Gesamtleistung).
 */
export function crossfadeGains(t: number): { a: number; b: number } {
  const x = Math.min(1, Math.max(0, t));
  return { a: Math.cos((x * Math.PI) / 2), b: Math.sin((x * Math.PI) / 2) };
}

interface VoiceLayer {
  oscs: OscillatorNode[];
  flt: BiquadFilterNode;
  env: GainNode;
  rel: number;
}

class CreativeSynthEngine {
  private voices = new Map<number, ActiveVoice>();
  private voiceId: SynthVoiceId = "keys";
  private a4Hz = 440.0;
  private gain = 0.28;
  /** Filter-Cutoff-Skalierung (0..1 aus MIDI-CC → 0,15..4,0). */
  private cutoff = 0.55;
  /** Resonanz (0..1 → Q 0,4..14). */
  private resonance = 0.1;
  /** Pitch-Bend in Halbtönen (−2 .. +2). */
  private bendSemis = 0;
  /** P6.4: Stimmen-Paar für A/B-Crossfade (null = Einzelstimme, Legacy). */
  private voicePair: [SynthVoiceId, SynthVoiceId] | null = null;
  /** P6.4: Crossfade-Position 0 = nur A, 1 = nur B (Equal-Power). */
  private crossfadePos = 0;

  setVoice(v: SynthVoiceId): void { this.voiceId = v; this.voicePair = null; }
  getVoice(): SynthVoiceId { return this.voiceId; }
  setVoicePair(a: SynthVoiceId, b: SynthVoiceId): void { this.voicePair = [a, b]; }
  getVoicePair(): [SynthVoiceId, SynthVoiceId] | null { return this.voicePair; }
  clearVoicePair(): void { this.voicePair = null; }
  setCrossfadePosition(t: number): void { this.crossfadePos = Math.min(1, Math.max(0, t)); }
  getCrossfadePosition(): number { return this.crossfadePos; }
  setA4(hz: number): void { this.a4Hz = Math.min(480, Math.max(380, hz)); }
  getA4(): number { return this.a4Hz; }
  setGain(g: number): void { this.gain = Math.min(0.6, Math.max(0.05, g)); }
  getGain(): number { return this.gain; }

  /** Filter-Cutoff als 0..1 (MIDI-CC-fähig). */
  setCutoff(v: number): void { this.cutoff = Math.min(1, Math.max(0, v)); }
  getCutoff(): number { return this.cutoff; }

  /** Filter-Resonanz als 0..1 (MIDI-CC-fähig). */
  setResonance(v: number): void { this.resonance = Math.min(1, Math.max(0, v)); }
  getResonance(): number { return this.resonance; }

  /** Pitch-Bend in Halbtönen (typisch −2 .. +2) – wirkt auf klingende Stimmen. */
  setPitchBend(semitones: number): void {
    this.bendSemis = Math.max(-12, Math.min(12, semitones));
    for (const v of this.voices.values()) {
      v.oscs.forEach((o, i) => {
        try { o.detune.setTargetAtTime((v.baseDetune[i] ?? 0) + this.bendSemis * 100, 0, 0.01); }
        catch { /* Oscillator bereits gestoppt */ }
      });
    }
  }
  getPitchBend(): number { return this.bendSemis; }

  private cutoffScale(): number { return 0.15 + this.cutoff * 3.85; }
  private resoQ(): number { return 0.4 + this.resonance * 13.6; }
  /** Wendet die Cutoff-Skalierung auf eine Filterfrequenz an (geklemmt). */
  private fc(base: number): number { return Math.min(18000, Math.max(40, base * this.cutoffScale())); }

  /** Baut einen Stimmen-Layer (Oszillatoren + Filter + Hüllkurve) mit Pegel-Skalierung. */
  private buildLayer(voiceId: SynthVoiceId, ctx: AudioContext, freq: number, now: number, peak: number): VoiceLayer {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);

    const oscs: OscillatorNode[] = [];
    const flt = ctx.createBiquadFilter();
    flt.type = "lowpass";

    if (voiceId === "keys") {
      const o1 = ctx.createOscillator(); o1.type = "triangle"; o1.frequency.setValueAtTime(freq, now);
      const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.setValueAtTime(freq * 2, now);
      const g2 = ctx.createGain(); g2.gain.value = 0.25;
      o1.connect(flt); o2.connect(g2); g2.connect(flt);
      flt.Q.value = this.resoQ();
      flt.frequency.setValueAtTime(this.fc(Math.min(9000, freq * 6)), now);
      flt.frequency.exponentialRampToValueAtTime(this.fc(Math.max(300, freq * 2.2)), now + 0.45);
      env.gain.linearRampToValueAtTime(peak, now + 0.01);
      env.gain.exponentialRampToValueAtTime(peak * 0.42, now + 0.35);
      oscs.push(o1, o2);
    } else if (voiceId === "pad") {
      const o1 = ctx.createOscillator(); o1.type = "sawtooth"; o1.frequency.setValueAtTime(freq, now); o1.detune.value = -6;
      const o2 = ctx.createOscillator(); o2.type = "sawtooth"; o2.frequency.setValueAtTime(freq, now); o2.detune.value = 6;
      o1.connect(flt); o2.connect(flt);
      flt.frequency.setValueAtTime(this.fc(Math.min(5000, freq * 3.5)), now);
      flt.Q.value = this.resoQ() * 1.2;
      env.gain.linearRampToValueAtTime(peak * 0.65, now + 0.22);
      oscs.push(o1, o2);
    } else if (voiceId === "bass") {
      const o1 = ctx.createOscillator(); o1.type = "sawtooth"; o1.frequency.setValueAtTime(freq * 0.5, now);
      const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.setValueAtTime(freq * 0.5, now);
      o1.connect(flt); o2.connect(flt);
      flt.Q.value = this.resoQ();
      flt.frequency.setValueAtTime(this.fc(Math.min(2800, freq * 5)), now);
      flt.frequency.exponentialRampToValueAtTime(this.fc(Math.max(120, freq * 1.4)), now + 0.2);
      env.gain.linearRampToValueAtTime(peak * 0.9, now + 0.008);
      env.gain.exponentialRampToValueAtTime(peak * 0.35, now + 0.28);
      oscs.push(o1, o2);
    } else {
      // bell
      const o1 = ctx.createOscillator(); o1.type = "sine"; o1.frequency.setValueAtTime(freq, now);
      const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.setValueAtTime(freq * 3, now);
      const g2 = ctx.createGain(); g2.gain.value = 0.22;
      o1.connect(flt); o2.connect(g2); g2.connect(flt);
      flt.Q.value = this.resoQ();
      flt.frequency.setValueAtTime(this.fc(10000), now);
      env.gain.linearRampToValueAtTime(peak * 0.85, now + 0.006);
      env.gain.exponentialRampToValueAtTime(peak * 0.08, now + 1.1);
      oscs.push(o1, o2);
    }

    flt.connect(env);
    const rel = voiceId === "pad" ? 0.55 : voiceId === "bell" ? 0.8 : 0.22;
    return { oscs, flt, env, rel };
  }

  noteOn(midi: number, velocity = 0.85, autoReleaseSec?: number): void {
    this.noteOff(midi);
    const ctx = getAudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const bus = masterBus.ensure(ctx);
    const freq = midiToHz(midi, this.a4Hz);
    const now = ctx.currentTime;
    const peak = this.gain * Math.max(0.15, Math.min(1, velocity));

    const layers: VoiceLayer[] = [];
    if (this.voicePair) {
      // P6.4-Crossfade: beide Stimmen gleichzeitig, Equal-Power-Pegel.
      const { a, b } = crossfadeGains(this.crossfadePos);
      if (a > 0.001) layers.push(this.buildLayer(this.voicePair[0], ctx, freq, now, peak * a));
      if (b > 0.001) layers.push(this.buildLayer(this.voicePair[1], ctx, freq, now, peak * b));
      if (layers.length === 0) layers.push(this.buildLayer(this.voicePair[0], ctx, freq, now, peak));
    } else {
      layers.push(this.buildLayer(this.voiceId, ctx, freq, now, peak));
    }

    for (const l of layers) {
      l.env.connect(bus);
      for (const o of l.oscs) o.start(now);
    }

    const rel = Math.max(...layers.map((l) => l.rel));
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      for (const l of layers) {
        l.env.gain.cancelScheduledValues(t);
        l.env.gain.setValueAtTime(Math.max(0.0001, l.env.gain.value), t);
        l.env.gain.exponentialRampToValueAtTime(0.0001, t + l.rel);
      }
      setTimeout(() => {
        for (const l of layers) {
          for (const o of l.oscs) { try { o.stop(); o.disconnect(); } catch { /* ignore */ } }
          try { l.flt.disconnect(); l.env.disconnect(); } catch { /* ignore */ }
        }
      }, Math.ceil((rel + 0.08) * 1000));
    };
    // Alle Oszillatoren beider Layer (Crossfade-Paar) für Pitch-Bend/Release.
    const oscs = layers.flatMap((l) => l.oscs);
    this.voices.set(midi, { stop, oscs, baseDetune: oscs.map((o) => o.detune.value) });
    if (autoReleaseSec) {
      setTimeout(() => this.noteOff(midi), Math.round(autoReleaseSec * 1000));
    }
  }

  noteOff(midi: number): void {
    const v = this.voices.get(midi);
    if (v) { v.stop(); this.voices.delete(midi); }
  }

  playChord(midis: number[], durSec = 0.85): void {
    for (const m of midis) this.noteOn(m, 0.7, durSec);
  }

  stopAll(): void {
    for (const v of this.voices.values()) v.stop();
    this.voices.clear();
  }
}

export const creativeSynth = new CreativeSynthEngine();

/* ---------------- Metronom ---------------- */

class MetronomeEngine {
  private handle: ReturnType<typeof setInterval> | null = null;
  private bpm = 100;
  private beat = 0;
  private running = false;
  private lastBeatTimeMs = 0;
  private onBeat: ((beatInBar: number) => void) | null = null;

  setBpm(b: number): void {
    this.bpm = Math.min(200, Math.max(40, b));
    if (this.running) {
      this.stop();
      this.start(this.onBeat ?? undefined);
    }
  }
  getBpm(): number { return this.bpm; }
  isRunning(): boolean { return this.running; }
  getLastBeatMs(): number { return this.lastBeatTimeMs; }

  private click(accent: boolean): void {
    const ctx = getAudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const bus = masterBus.ensure(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(accent ? 1320 : 880, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(accent ? 0.24 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g); g.connect(bus);
    osc.start(now); osc.stop(now + 0.055);
  }

  start(cb?: (beatInBar: number) => void): void {
    if (cb) this.onBeat = cb;
    if (this.running) return;
    this.running = true;
    this.beat = 0;
    const fire = () => {
      this.lastBeatTimeMs = performance.now();
      const b = this.beat % 4;
      this.click(b === 0);
      this.onBeat?.(b);
      this.beat++;
    };
    fire();
    this.handle = globalThis.setInterval(fire, (60 / this.bpm) * 1000);
  }

  stop(): void {
    this.running = false;
    if (this.handle !== null) {
      globalThis.clearInterval(this.handle);
      this.handle = null;
    }
  }

  /** Gibt den Abstand (in ms) eines Taps zum nächstgelegenen Beat zurück. */
  measureTapOffsetMs(): number {
    if (!this.running || this.lastBeatTimeMs === 0) return 0;
    const periodMs = (60 / this.bpm) * 1000;
    const elapsed = (performance.now() - this.lastBeatTimeMs) % periodMs;
    return elapsed > periodMs / 2 ? elapsed - periodMs : elapsed;
  }
}

export const metronome = new MetronomeEngine();

/* ---------------- 4-Slot Live Loop Station ---------------- */

export type LoopSourceKind = "master" | "mic";

export interface LoopSlotSnapshot {
  id: number;
  label: string;
  hasAudio: boolean;
  canUndo: boolean;
  recording: boolean;
  playing: boolean;
  muted: boolean;
  volume: number;
  bars: number;
  bpm: number;
  durationSec: number;
  sampleRate: number;
}

interface InternalLoopSlot extends LoopSlotSnapshot {
  channels: [Float32Array, Float32Array] | null;
  prevChannels: [Float32Array, Float32Array] | null;
  src: AudioBufferSourceNode | null;
  gainNode: GainNode | null;
}

class LoopStationEngine {
  private slots: InternalLoopSlot[] = [0, 1, 2, 3].map((i) => ({
    id: i, label: `Loop ${i + 1}`, hasAudio: false, canUndo: false,
    recording: false, playing: false, muted: false, volume: 0.85,
    bars: 2, bpm: 100, durationSec: 0, sampleRate: 44100,
    channels: null, prevChannels: null, src: null, gainNode: null,
  }));
  private recCleanup: (() => void) | null = null;
  private onChange: (() => void) | null = null;

  setOnChange(cb: () => void): void { this.onChange = cb; }

  getSnapshots(): LoopSlotSnapshot[] {
    return this.slots.map(({ channels: _c, prevChannels: _p, src: _s, gainNode: _g, ...rest }) => ({ ...rest }));
  }

  getSlotAudio(id: number): { channels: [Float32Array, Float32Array]; sampleRate: number; label: string } | null {
    const s = this.slots[id];
    if (!s?.channels) return null;
    return { channels: [new Float32Array(s.channels[0]), new Float32Array(s.channels[1])], sampleRate: s.sampleRate, label: s.label };
  }

  async startRecord(id: number, source: LoopSourceKind, bars: number, bpm: number, overdub = false): Promise<void> {
    this.stopRecord();
    const s = this.slots[id];
    if (!s) return;
    const ctx = getAudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const targetSamples = Math.max(4096, Math.round(((60 / Math.max(40, bpm)) * 4 * bars) * ctx.sampleRate));

    let micStream: MediaStream | null = null;
    let tapSource: AudioNode;
    if (source === "mic") {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Mikrofon-API vom Browser nicht unterstützt.");
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      tapSource = ctx.createMediaStreamSource(micStream);
    } else {
      tapSource = masterBus.getOutputTap(ctx);
    }

    const bufL = new Float32Array(targetSamples);
    const bufR = new Float32Array(targetSamples);
    let written = 0;

    const proc = ctx.createScriptProcessor(2048, 2, 2);
    const sink = ctx.createGain(); sink.gain.value = 0;

    const finish = () => {
      try { tapSource.disconnect(proc); } catch { /* ignore */ }
      try { proc.disconnect(); sink.disconnect(); } catch { /* ignore */ }
      micStream?.getTracks().forEach((t) => t.stop());
      this.recCleanup = null;
      s.recording = false;

      if (written > 1024) {
        const len = overdub && s.channels ? s.channels[0].length : Math.min(written, targetSamples);
        const outL = new Float32Array(len);
        const outR = new Float32Array(len);
        if (overdub && s.channels) {
          for (let i = 0; i < len; i++) {
            outL[i] = Math.max(-0.98, Math.min(0.98, s.channels[0][i] + bufL[i % bufL.length]));
            outR[i] = Math.max(-0.98, Math.min(0.98, s.channels[1][i] + bufR[i % bufR.length]));
          }
        } else {
          outL.set(bufL.subarray(0, len));
          outR.set(bufR.subarray(0, len));
        }
        // Kurzer Anti-Klick-Crossfade am Loop-Rand (10 ms)
        const fade = Math.min(Math.round(ctx.sampleRate * 0.01), len >> 3);
        for (let i = 0; i < fade; i++) {
          const w = i / fade;
          outL[i] *= w; outR[i] *= w;
          outL[len - 1 - i] *= w; outR[len - 1 - i] *= w;
        }
        s.prevChannels = s.channels;
        s.channels = [outL, outR];
        s.hasAudio = true;
        s.canUndo = true;
        s.bars = bars;
        s.bpm = bpm;
        s.sampleRate = ctx.sampleRate;
        s.durationSec = len / ctx.sampleRate;
        this.playSlot(id);
      } else {
        this.onChange?.();
      }
    };

    proc.onaudioprocess = (ev) => {
      if (!s.recording) return;
      const inL = ev.inputBuffer.getChannelData(0);
      const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
      const take = Math.min(inL.length, targetSamples - written);
      for (let i = 0; i < take; i++) {
        bufL[written + i] = inL[i];
        bufR[written + i] = inR[i];
      }
      written += take;
      if (written >= targetSamples) finish();
    };

    s.recording = true;
    tapSource.connect(proc);
    proc.connect(sink);
    sink.connect(ctx.destination);
    this.recCleanup = finish;
    this.onChange?.();
  }

  stopRecord(): void {
    if (this.recCleanup) this.recCleanup();
  }

  playSlot(id: number): void {
    const s = this.slots[id];
    if (!s?.channels) return;
    this.stopSlot(id);
    const ctx = getAudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const bus = masterBus.ensure(ctx);
    const buf = ctx.createBuffer(2, s.channels[0].length, s.sampleRate);
    buf.copyToChannel(s.channels[0] as Float32Array<ArrayBuffer>, 0);
    buf.copyToChannel(s.channels[1] as Float32Array<ArrayBuffer>, 1);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = s.muted ? 0 : s.volume;
    src.connect(g); g.connect(bus);
    src.start(0);
    s.src = src; s.gainNode = g; s.playing = true;
    this.onChange?.();
  }

  stopSlot(id: number): void {
    const s = this.slots[id];
    if (!s) return;
    if (s.src) { try { s.src.stop(); s.src.disconnect(); } catch { /* ignore */ } s.src = null; }
    if (s.gainNode) { try { s.gainNode.disconnect(); } catch { /* ignore */ } s.gainNode = null; }
    s.playing = false;
    this.onChange?.();
  }

  togglePlay(id: number): void {
    const s = this.slots[id];
    if (!s) return;
    if (s.playing) this.stopSlot(id); else this.playSlot(id);
  }

  toggleMute(id: number): void {
    const s = this.slots[id];
    if (!s) return;
    s.muted = !s.muted;
    if (s.gainNode) s.gainNode.gain.value = s.muted ? 0 : s.volume;
    this.onChange?.();
  }

  setVolume(id: number, v: number): void {
    const s = this.slots[id];
    if (!s) return;
    s.volume = Math.min(1, Math.max(0, v));
    if (s.gainNode && !s.muted) s.gainNode.gain.value = s.volume;
    this.onChange?.();
  }

  undoSlot(id: number): void {
    const s = this.slots[id];
    if (!s || !s.canUndo) return;
    this.stopSlot(id);
    s.channels = s.prevChannels;
    s.prevChannels = null;
    s.hasAudio = !!s.channels;
    s.durationSec = s.channels ? s.channels[0].length / s.sampleRate : 0;
    s.canUndo = false;
    this.onChange?.();
  }

  clearSlot(id: number): void {
    const s = this.slots[id];
    if (!s) return;
    this.stopSlot(id);
    if (s.channels) { s.prevChannels = s.channels; s.canUndo = true; }
    s.channels = null; s.hasAudio = false; s.durationSec = 0;
    this.onChange?.();
  }

  stopAll(): void {
    this.stopRecord();
    for (const s of this.slots) this.stopSlot(s.id);
  }
}

export const loopStation = new LoopStationEngine();
