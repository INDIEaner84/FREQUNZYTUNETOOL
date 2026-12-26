/**
 * Unified Master Audio Bus – Genau EINE gemeinsame Audio-Engine für Party Mode & Pro Extension.
 *
 * Signalfluss:
 *   [Studio A/B Player | Live DJ Deck A & B | Frequency Playground]
 *     → inputBus
 *     → [Dry Bypass Path] ODER [Master FX: 3-Band EQ → Bipolar Filter → Analog Warmth → Stereo Reverb + Echo]
 *     → Stereo / Mono Matrix
 *     → Master Volume (mit Rampen-Schutz gegen Pegelsprünge) & Instant Master Mute
 *     → Party-Safe Schutzebene (Brickwall-Kompressor + Safety-Ceiling-Gain + Soft-Clipper)
 *     → Live Analyser Bus (FFT-Spektrum, Bass/Mid/High-Aktivität, L/R VU, Overload-Detektor)
 *     → Live PCM WAV Session Recorder Tap
 *     → AudioContext.destination
 */
import { dbToLin, makeLcg } from "./dsp";
import { clampMasterFx, NEUTRAL_FX, type MasterFxParams } from "./scenes";
import { encodeWav } from "./wav";

export interface PartySafeState {
  enabled: boolean;
  ceilingDb: number;       // z. B. -1.0, -3.0 oder -6.0 dBTP Schutzdecke
  muted: boolean;
  fxBypass: boolean;
  overloadCount: number;
  lastOverloadAt: number;
}

export interface VisualFrame {
  l: number;
  r: number;
  clip: boolean;
  limitingDb: number;      // aktuelle Party-Safe Gain-Reduktion in dB (>= 0)
  bass: number;            // 0..1 Echtzeit-Aktivität 20–250 Hz
  mid: number;             // 0..1 Echtzeit-Aktivität 250–2500 Hz
  high: number;            // 0..1 Echtzeit-Aktivität 2500–16000 Hz
  spectrum: Uint8Array;    // FFT-Bins (0..255)
  active: boolean;
}

export interface RecordedSession {
  channels: [Float32Array, Float32Array];
  sampleRate: number;
  durationSec: number;
  blob: Blob;
}

/** Generiert eine deterministische Stereo-Impulsantwort für den algorithmischen Raumhall. */
function buildStereoReverbIR(ctx: AudioContext, durationSec = 2.1, decay = 2.6): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(1024, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  const rng = makeLcg(7331432);
  const preDelay = Math.floor(sr * 0.018);

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = preDelay; i < len; i++) {
      const t = (i - preDelay) / Math.max(1, len - preDelay);
      const env = Math.pow(1 - t, decay);
      const white = rng() * 2 - 1;
      // Sanfte Höhen-Bedämpfung im Hall (natürlicher Raumklang)
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * env * 0.65;
    }
  }
  return buf;
}

/** Deterministische tanh-Sättigungskennlinie für Warm Analog (kein hartes Clipping). */
function buildWarmthCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = 1 + Math.max(0, Math.min(1, amount)) * 3.8;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = norm > 1e-6 ? Math.tanh(k * x) / norm : x;
  }
  return curve;
}

/** Brickwall-Soft-Clip-Sicherheitskennlinie bei Party-Safe-Decke. */
function buildSafetyClipCurve(ceilingLin: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const ceil = Math.max(0.1, Math.min(0.99, ceilingLin));
  const knee = ceil * 0.88;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    const ax = Math.abs(x);
    if (ax <= knee) {
      curve[i] = x;
    } else {
      const over = ax - knee;
      const span = Math.max(1e-4, ceil - knee);
      const y = knee + span * Math.tanh(over / span);
      curve[i] = Math.sign(x) * Math.min(ceil, y);
    }
  }
  return curve;
}

class UnifiedMasterBus {
  private ctx: AudioContext | null = null;
  private inputNode: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;

  // Master FX Nodes
  private lowEq: BiquadFilterNode | null = null;
  private midEq: BiquadFilterNode | null = null;
  private highEq: BiquadFilterNode | null = null;
  private colorFilter: BiquadFilterNode | null = null;
  private warmthNode: WaveShaperNode | null = null;
  private reverbSend: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private echoDelay: DelayNode | null = null;

  // Output / Mono / Volume / Party-Safe
  private stereoGain: GainNode | null = null;
  private monoGain: GainNode | null = null;
  private volumeNode: GainNode | null = null;
  private limiterComp: DynamicsCompressorNode | null = null;
  private safetyClipper: WaveShaperNode | null = null;
  private outputTap: GainNode | null = null;

  // Live Analysis
  private fftAnalyser: AnalyserNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private fftBins = new Uint8Array(128);
  private timeL = new Float32Array(1024);
  private timeR = new Float32Array(1024);

  // Live PCM Session Recorder (AudioWorkletNode mit ScriptProcessor-Fallback)
  private recNode: AudioNode | null = null;
  private recSink: GainNode | null = null;
  private workletLoadedCtx: AudioContext | null = null;
  private recording = false;
  private recChunksL: Float32Array[] = [];
  private recChunksR: Float32Array[] = [];
  private recSamples = 0;
  private recStartedAt = 0;
  private sinkId = "";
  /** Split-Cue: Master nur links, Cue nur rechts (ein Stereo-Ausgang, mono je Seite). */
  private splitCueNodes: { merger: ChannelMergerNode; cueGain: GainNode } | null = null;
  private cueLevel = 0.8;

  /** Optionale Audio-Ausgabegerät-Wahl (nur in Browsern mit AudioContext.setSinkId). */
  supportsSinkSelection(): boolean {
    return typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype;
  }

  getSinkId(): string { return this.sinkId; }

  async setOutputDevice(ctx: AudioContext, deviceId: string): Promise<boolean> {
    this.ensure(ctx);
    const ext = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (typeof ext.setSinkId !== "function") return false;
    await ext.setSinkId(deviceId);
    this.sinkId = deviceId;
    this.onChange?.();
    return true;
  }

  /** Ist der Split-Cue-Modus aktiv (Master links, Cue rechts)? */
  isSplitCueActive(): boolean { return this.splitCueNodes !== null; }

  /**
   * Split-Cue auf EINEM Stereo-Ausgang: Master landet ausschließlich auf dem linken,
   * der Cue-Bus ausschließlich auf dem rechten Kanal (jeweils Mono-Summe).
   * Notbehelf ohne zweites Gerät – dafür funktioniert es überall.
   */
  setSplitCue(ctx: AudioContext, enabled: boolean, cueSource?: AudioNode | null): boolean {
    this.ensure(ctx);
    if (!this.outputTap) return false;
    if (enabled === this.isSplitCueActive()) return true;

    if (!enabled) {
      const nodes = this.splitCueNodes;
      this.splitCueNodes = null;
      try { nodes?.cueGain.disconnect(); } catch { /* egal */ }
      try { nodes?.merger.disconnect(); } catch { /* egal */ }
      try { this.outputTap.disconnect(nodes!.merger); } catch { /* egal */ }
      try { this.outputTap.connect(ctx.destination); } catch { /* egal */ }
      return true;
    }

    if (!cueSource) return false;
    const merger = ctx.createChannelMerger(2);
    const cueGain = ctx.createGain();
    cueGain.gain.value = this.cueLevel;
    // ChannelMerger-Eingänge sind mono: ein Stereo-Signal wird summiert (0,5·(L+R)).
    try { this.outputTap.disconnect(ctx.destination); } catch { /* war nicht verbunden */ }
    this.outputTap.connect(merger, 0, 0);
    cueSource.connect(cueGain);
    cueGain.connect(merger, 0, 1);
    merger.connect(ctx.destination);
    this.splitCueNodes = { merger, cueGain };
    return true;
  }

  /** Cue-Pegel im Kopfhörer (gilt für Split-Cue); 0..1. */
  setCueLevel(level: number): void {
    this.cueLevel = Math.max(0, Math.min(1, level));
    if (this.splitCueNodes) this.splitCueNodes.cueGain.gain.value = this.cueLevel;
  }
  getCueLevel(): number { return this.cueLevel; }

  /** Gibt den Master-Ausgangsknoten für lokale PCM-Aufnahmen (z. B. Loop Station) frei. */
  getOutputTap(ctx: AudioContext): AudioNode {
    this.ensure(ctx);
    return this.outputTap!;
  }

  // Einheitlicher Zustand
  private fx: MasterFxParams = { ...NEUTRAL_FX };
  private volume = 0.9;
  private mono = false;
  private safe: PartySafeState = {
    enabled: true,
    ceilingDb: -1.0,
    muted: false,
    fxBypass: false,
    overloadCount: 0,
    lastOverloadAt: 0,
  };
  private onChange: (() => void) | null = null;

  setOnChange(cb: () => void): void { this.onChange = cb; }

  ensure(ctx: AudioContext): AudioNode {
    if (this.ctx === ctx && this.inputNode) return this.inputNode;
    this.ctx = ctx;

    const input = ctx.createGain();
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const fxMerge = ctx.createGain();

    // Master FX Chain
    const low = ctx.createBiquadFilter(); low.type = "lowshelf"; low.frequency.value = 140;
    const mid = ctx.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1000; mid.Q.value = 0.9;
    const high = ctx.createBiquadFilter(); high.type = "highshelf"; high.frequency.value = 7500;
    const filter = ctx.createBiquadFilter(); filter.type = "allpass"; filter.frequency.value = 1000;
    const warmth = ctx.createWaveShaper(); warmth.oversample = "2x";
    warmth.curve = buildWarmthCurve(0);

    // Master Stereo Reverb (algorithmische IR, 100 % lokal)
    const revSend = ctx.createGain(); revSend.gain.value = 0;
    const convolver = ctx.createConvolver();
    convolver.buffer = buildStereoReverbIR(ctx, 2.0, 2.6);
    const revHp = ctx.createBiquadFilter(); revHp.type = "highpass"; revHp.frequency.value = 180;

    // Master Stereo Echo
    const echoSend = ctx.createGain(); echoSend.gain.value = 0;
    const echoDelay = ctx.createDelay(2.0); echoDelay.delayTime.value = 0.375;
    const echoHp = ctx.createBiquadFilter(); echoHp.type = "highpass"; echoHp.frequency.value = 320;
    const echoFb = ctx.createGain(); echoFb.gain.value = 0.44;

    // Verkabelung Master FX
    input.connect(dry);
    dry.connect(fxMerge);

    input.connect(low);
    low.connect(mid);
    mid.connect(high);
    high.connect(filter);
    filter.connect(warmth);
    warmth.connect(wet);
    wet.connect(fxMerge);

    // Send-Wege hängen hinter EQ/Filter/Warmth und gehen durch wetGain (damit Bypass ALLES sauber abschaltet)
    warmth.connect(revSend);
    revSend.connect(convolver);
    convolver.connect(revHp);
    revHp.connect(wet);

    warmth.connect(echoSend);
    echoSend.connect(echoDelay);
    echoDelay.connect(echoHp);
    echoHp.connect(echoFb);
    echoFb.connect(echoDelay);
    echoHp.connect(wet);

    // Stereo / Mono Matrix
    const stereoGain = ctx.createGain();
    const monoGain = ctx.createGain();
    const monoSum = ctx.createGain();
    monoSum.channelCount = 1;
    monoSum.channelCountMode = "explicit";
    monoSum.channelInterpretation = "speakers";
    const postMatrix = ctx.createGain();

    fxMerge.connect(stereoGain);
    fxMerge.connect(monoSum);
    monoSum.connect(monoGain);
    stereoGain.connect(postMatrix);
    monoGain.connect(postMatrix);

    // Master Volume (mit sanfter Slew-Rate gegen Pegelsprünge)
    const vol = ctx.createGain();
    postMatrix.connect(vol);

    // Party-Safe Schutzebene: Brickwall-Kompressor + Soft-Clip-Decke
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -1.5;
    comp.knee.value = 2;
    comp.ratio.value = 20;
    comp.attack.value = 0.001;
    comp.release.value = 0.1;

    const clipper = ctx.createWaveShaper();
    clipper.oversample = "2x";
    clipper.curve = buildSafetyClipCurve(dbToLin(this.safe.ceilingDb));

    const outTap = ctx.createGain();
    vol.connect(comp);
    comp.connect(clipper);
    clipper.connect(outTap);
    outTap.connect(ctx.destination);

    // Live-Analyser (gemeinsam für Spektrum, Bänder & L/R VU)
    const fftAn = ctx.createAnalyser();
    fftAn.fftSize = 256;
    fftAn.smoothingTimeConstant = 0.78;
    outTap.connect(fftAn);

    const splitter = ctx.createChannelSplitter(2);
    outTap.connect(splitter);
    const aL = ctx.createAnalyser(); aL.fftSize = 1024;
    const aR = ctx.createAnalyser(); aR.fftSize = 1024;
    splitter.connect(aL, 0);
    splitter.connect(aR, 1);

    this.inputNode = input;
    this.dryGain = dry;
    this.wetGain = wet;
    this.lowEq = low;
    this.midEq = mid;
    this.highEq = high;
    this.colorFilter = filter;
    this.warmthNode = warmth;
    this.reverbSend = revSend;
    this.echoSend = echoSend;
    this.echoDelay = echoDelay;
    this.stereoGain = stereoGain;
    this.monoGain = monoGain;
    this.volumeNode = vol;
    this.limiterComp = comp;
    this.safetyClipper = clipper;
    this.outputTap = outTap;
    this.fftAnalyser = fftAn;
    this.analyserL = aL;
    this.analyserR = aR;
    this.fftBins = new Uint8Array(fftAn.frequencyBinCount);

    this.applyAllNodes();
    return input;
  }

  private applyAllNodes(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tc = 0.02; // 20 ms Rampenzeit verhindert Knacken & plötzliche Pegelsprünge

    if (this.dryGain && this.wetGain) {
      this.dryGain.gain.setTargetAtTime(this.safe.fxBypass ? 1 : 0, now, tc);
      this.wetGain.gain.setTargetAtTime(this.safe.fxBypass ? 0 : 1, now, tc);
    }
    if (this.lowEq) this.lowEq.gain.setTargetAtTime(this.fx.bassDb, now, tc);
    if (this.midEq) this.midEq.gain.setTargetAtTime(this.fx.midDb, now, tc);
    if (this.highEq) this.highEq.gain.setTargetAtTime(this.fx.highDb, now, tc);
    if (this.colorFilter) {
      if (Math.abs(this.fx.filter) < 0.03) {
        this.colorFilter.type = "allpass";
      } else if (this.fx.filter < 0) {
        this.colorFilter.type = "lowpass";
        this.colorFilter.Q.setValueAtTime(1.4, now);
        const fc = 18000 * Math.pow(260 / 18000, -this.fx.filter);
        this.colorFilter.frequency.setTargetAtTime(fc, now, tc);
      } else {
        this.colorFilter.type = "highpass";
        this.colorFilter.Q.setValueAtTime(1.4, now);
        const fc = 30 * Math.pow(5000 / 30, this.fx.filter);
        this.colorFilter.frequency.setTargetAtTime(fc, now, tc);
      }
    }
    if (this.warmthNode) {
      this.warmthNode.curve = buildWarmthCurve(this.fx.warmth);
    }
    if (this.reverbSend) this.reverbSend.gain.setTargetAtTime(this.fx.reverbMix, now, tc);
    if (this.echoSend) this.echoSend.gain.setTargetAtTime(this.fx.echoMix, now, tc);

    if (this.stereoGain && this.monoGain) {
      this.stereoGain.gain.setTargetAtTime(this.mono ? 0 : 1, now, tc);
      this.monoGain.gain.setTargetAtTime(this.mono ? 1 : 0, now, tc);
    }
    if (this.volumeNode) {
      const targetVol = this.safe.muted ? 0 : this.volume;
      this.volumeNode.gain.setTargetAtTime(targetVol, now, 0.025);
    }
    if (this.limiterComp && this.safetyClipper) {
      if (this.safe.enabled) {
        this.limiterComp.threshold.setTargetAtTime(Math.min(-0.5, this.safe.ceilingDb - 0.5), now, tc);
        this.limiterComp.ratio.setTargetAtTime(20, now, tc);
        this.safetyClipper.curve = buildSafetyClipCurve(dbToLin(this.safe.ceilingDb));
      } else {
        this.limiterComp.threshold.setTargetAtTime(0, now, tc);
        this.limiterComp.ratio.setTargetAtTime(1, now, tc);
        this.safetyClipper.curve = buildSafetyClipCurve(0.99);
      }
    }
  }

  setFx(patch: Partial<MasterFxParams>): void {
    this.fx = clampMasterFx({ ...this.fx, ...patch });
    this.applyAllNodes();
    this.onChange?.();
  }

  getFx(): MasterFxParams { return { ...this.fx }; }

  setEchoBpm(bpm: number): void {
    if (!this.echoDelay || !this.ctx || bpm < 40) return;
    const sec = Math.min(1.5, Math.max(0.12, (60 / bpm) * 0.75));
    this.echoDelay.delayTime.setTargetAtTime(sec, this.ctx.currentTime, 0.04);
  }

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    this.applyAllNodes();
    this.onChange?.();
  }

  getVolume(): number { return this.volume; }

  setMono(on: boolean): void {
    this.mono = on;
    this.applyAllNodes();
    this.onChange?.();
  }

  setPartySafe(patch: Partial<PartySafeState>): void {
    this.safe = { ...this.safe, ...patch };
    this.applyAllNodes();
    this.onChange?.();
  }

  getPartySafe(): PartySafeState { return { ...this.safe }; }

  /* ---------------- Echtzeit-Visualisierungs-Frame ---------------- */

  getVisualFrame(): VisualFrame {
    if (!this.fftAnalyser || !this.analyserL || !this.analyserR || !this.ctx) {
      return {
        l: 0, r: 0, clip: false, limitingDb: 0,
        bass: 0, mid: 0, high: 0, spectrum: this.fftBins, active: false,
      };
    }

    this.fftAnalyser.getByteFrequencyData(this.fftBins);
    this.analyserL.getFloatTimeDomainData(this.timeL);
    this.analyserR.getFloatTimeDomainData(this.timeR);

    let pkL = 0, pkR = 0;
    for (let i = 0; i < this.timeL.length; i++) {
      const al = Math.abs(this.timeL[i]);
      const ar = Math.abs(this.timeR[i]);
      if (al > pkL) pkL = al;
      if (ar > pkR) pkR = ar;
    }

    const ceilLin = dbToLin(this.safe.ceilingDb);
    const clip = pkL >= Math.min(0.985, ceilLin * 0.995) || pkR >= Math.min(0.985, ceilLin * 0.995);
    const limitingDb = this.limiterComp ? Math.max(0, -this.limiterComp.reduction) : 0;

    if (clip && Date.now() - this.safe.lastOverloadAt > 400) {
      this.safe = {
        ...this.safe,
        overloadCount: this.safe.overloadCount + 1,
        lastOverloadAt: Date.now(),
      };
    }

    // Echte Band-Aktivität direkt aus FFT-Bins (20–250 Hz, 250–2500 Hz, 2500–16000 Hz)
    const nyquist = this.ctx.sampleRate / 2;
    const binHz = nyquist / this.fftBins.length;
    const avgRange = (f0: number, f1: number) => {
      const b0 = Math.max(1, Math.floor(f0 / binHz));
      const b1 = Math.min(this.fftBins.length - 1, Math.ceil(f1 / binHz));
      let s = 0, c = 0;
      for (let b = b0; b <= b1; b++) { s += this.fftBins[b]; c++; }
      return c > 0 ? s / (c * 255) : 0;
    };

    const bass = avgRange(25, 250);
    const mid = avgRange(250, 2500);
    const high = avgRange(2500, 16000);
    const active = pkL > 0.0005 || pkR > 0.0005;

    return {
      l: Math.min(1, pkL),
      r: Math.min(1, pkR),
      clip,
      limitingDb,
      bass, mid, high,
      spectrum: this.fftBins,
      active,
    };
  }

  /* ---------------- Verlustfreier Live-PCM-WAV-Session-Recorder ---------------- */

  isRecording(): boolean { return this.recording; }

  recordingDurationSec(): number {
    if (!this.recording || !this.ctx) return 0;
    return this.recSamples / this.ctx.sampleRate;
  }

  startRecording(ctx: AudioContext): void {
    if (this.recording) return;
    this.ensure(ctx);
    if (!this.outputTap) return;
    this.recChunksL = [];
    this.recChunksR = [];
    this.recSamples = 0;
    this.recStartedAt = Date.now();
    this.recording = true;
    this.onChange?.();

    const startLegacyFallback = () => {
      if (!this.recording || !this.outputTap) return;
      const proc = ctx.createScriptProcessor(4096, 2, 2);
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0;
      proc.onaudioprocess = (ev) => {
        if (!this.recording) return;
        const inL = ev.inputBuffer.getChannelData(0);
        const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
        this.recChunksL.push(new Float32Array(inL));
        this.recChunksR.push(new Float32Array(inR));
        this.recSamples += inL.length;
      };
      this.outputTap.connect(proc);
      proc.connect(silentSink);
      silentSink.connect(ctx.destination);
      this.recNode = proc;
      this.recSink = silentSink;
    };

    if (typeof AudioWorkletNode !== "undefined" && ctx.audioWorklet) {
      const setupWorklet = async () => {
        try {
          if (this.workletLoadedCtx !== ctx) {
            const workletCode = `
              class MuscalPcmRecorder extends AudioWorkletProcessor {
                process(inputs) {
                  const inp = inputs[0];
                  if (inp && inp.length > 0 && inp[0].length > 0) {
                    const l = new Float32Array(inp[0]);
                    const r = new Float32Array(inp.length > 1 ? inp[1] : inp[0]);
                    this.port.postMessage({ l, r }, [l.buffer, r.buffer]);
                  }
                  return true;
                }
              }
              registerProcessor("muscal-pcm-recorder", MuscalPcmRecorder);
            `;
            const url = URL.createObjectURL(new Blob([workletCode], { type: "application/javascript" }));
            try {
              await ctx.audioWorklet.addModule(url);
              this.workletLoadedCtx = ctx;
            } finally {
              URL.revokeObjectURL(url);
            }
          }
          if (!this.recording || !this.outputTap) return;
          const node = new AudioWorkletNode(ctx, "muscal-pcm-recorder", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
          const silentSink = ctx.createGain();
          silentSink.gain.value = 0;
          node.port.onmessage = (ev: MessageEvent<{ l: Float32Array; r: Float32Array }>) => {
            if (!this.recording) return;
            this.recChunksL.push(ev.data.l);
            this.recChunksR.push(ev.data.r);
            this.recSamples += ev.data.l.length;
          };
          this.outputTap.connect(node);
          node.connect(silentSink);
          silentSink.connect(ctx.destination);
          this.recNode = node;
          this.recSink = silentSink;
        } catch {
          startLegacyFallback();
        }
      };
      void setupWorklet();
    } else {
      startLegacyFallback();
    }
  }

  stopRecording(): RecordedSession | null {
    if (!this.recording || !this.ctx) return null;
    this.recording = false;
    try {
      this.recNode?.disconnect();
      this.recSink?.disconnect();
    } catch { /* ignore */ }
    this.recNode = null;
    this.recSink = null;

    if (this.recSamples === 0) {
      this.onChange?.();
      return null;
    }

    const L = new Float32Array(this.recSamples);
    const R = new Float32Array(this.recSamples);
    let off = 0;
    for (let i = 0; i < this.recChunksL.length; i++) {
      L.set(this.recChunksL[i], off);
      R.set(this.recChunksR[i], off);
      off += this.recChunksL[i].length;
    }
    this.recChunksL = [];
    this.recChunksR = [];

    const sr = this.ctx.sampleRate;
    const blob = encodeWav([L, R], sr, 24, true);
    void this.recStartedAt;
    this.onChange?.();
    return { channels: [L, R], sampleRate: sr, durationSec: L.length / sr, blob };
  }
}

export const masterBus = new UnifiedMasterBus();
