/**
 * Frequency Playground – Deterministischer Echtzeit-Frequenz- & Oberton-Synthesizer.
 * Speist sich direkt in den gemeinsamen Unified Master Bus ein (inkl. Party-Safe & Spektrum).
 *
 * Wichtige akustische Trennung:
 *  - Trägerfrequenz (carrierHz, z. B. 108 / 216 / 432 Hz) bestimmt die hörbare Tonhöhe.
 *  - Modulationsfrequenz (isoRateHz / lfoRateHz, z. B. 4–40 Hz) bestimmt den Amplitudenpuls bzw. LFO.
 *  - Eine 432-Hz-Referenzstimmung ist kein 432-Hz-Amplitudenpuls!
 */
import { masterBus } from "./masterBus";
import { getAudioContext } from "./render";

export type PlaygroundWave = "sine" | "triangle" | "sawtooth" | "square";
export type PlaygroundFilterType = "lowpass" | "bandpass" | "highpass";

export interface PlaygroundParams {
  wave: PlaygroundWave;
  carrierHz: number;        // Hörbarer Grundton (40 .. 1200 Hz)
  subMix: number;           // Subharmonische (−1 Oktave, 0 .. 1)
  overtone2Mix: number;     // 2. Harmonische (+1 Oktave, 0 .. 1)
  overtone3Mix: number;     // 3. Harmonische (Duodezime, 0 .. 1)
  overtone5Mix: number;     // 5. Harmonische (große Terz, 0 .. 1)
  stereoDetuneHz: number;   // L/R-Frequenzdifferenz für Binaural-/Phasen-Experimente (0 .. 20 Hz)
  lfoRateHz: number;        // LFO-Frequenz (0.1 .. 12 Hz)
  lfoFilterDepth: number;   // LFO → Filter-Cutoff-Tiefe (0 .. 1)
  lfoPitchDepthHz: number;  // LFO → Vibrato-Tiefe (0 .. 12 Hz)
  isoEnabled: boolean;      // Isochrone Amplitudenmodulation getrennt von Trägerfrequenz
  isoRateHz: number;        // Isochrone Pulsrate (0.5 .. 40 Hz)
  isoDepth: number;         // Modulationstiefe (0 .. 1)
  filterType: PlaygroundFilterType;
  filterCutoffHz: number;   // 80 .. 14000 Hz
  filterQ: number;          // 0.5 .. 16
  level: number;            // 0 .. 0.65 (konservativ für sicheren Live-Betrieb)
}

export const DEFAULT_PLAYGROUND: PlaygroundParams = {
  wave: "sine",
  carrierHz: 216.0,         // A3 bei A4 = 432 Hz
  subMix: 0.25,
  overtone2Mix: 0.18,
  overtone3Mix: 0.1,
  overtone5Mix: 0.05,
  stereoDetuneHz: 0,
  lfoRateHz: 0.4,
  lfoFilterDepth: 0.2,
  lfoPitchDepthHz: 0,
  isoEnabled: false,
  isoRateHz: 8.0,
  isoDepth: 0.85,
  filterType: "lowpass",
  filterCutoffHz: 2200,
  filterQ: 2.2,
  level: 0.25,
};

/** Reines Validierungs- und Berechnungs-Hilfsprogramm (unabhängig testbar). */
export function computePlaygroundFrequencies(p: PlaygroundParams): {
  leftHz: number; rightHz: number; subHz: number; h2Hz: number; h3Hz: number; h5Hz: number;
  isoRateHz: number; isCarrierSeparateFromIso: boolean;
} {
  const c = Math.min(1200, Math.max(40, p.carrierHz));
  const det = Math.min(20, Math.max(0, p.stereoDetuneHz));
  const iso = Math.min(40, Math.max(0.5, p.isoRateHz));
  return {
    leftHz: Math.max(20, c - det / 2),
    rightHz: c + det / 2,
    subHz: c * 0.5,
    h2Hz: c * 2,
    h3Hz: c * 3,
    h5Hz: c * 5,
    isoRateHz: iso,
    isCarrierSeparateFromIso: Math.abs(c - iso) >= 1 || !p.isoEnabled,
  };
}

export class FrequencyPlaygroundEngine {
  private ctx: AudioContext | null = null;
  private running = false;
  private params: PlaygroundParams = { ...DEFAULT_PLAYGROUND };

  private oscL: OscillatorNode | null = null;
  private oscR: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscH2: OscillatorNode | null = null;
  private oscH3: OscillatorNode | null = null;
  private oscH5: OscillatorNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private isoOsc: OscillatorNode | null = null;

  private gainSub: GainNode | null = null;
  private gainH2: GainNode | null = null;
  private gainH3: GainNode | null = null;
  private gainH5: GainNode | null = null;
  private lfoFilterGain: GainNode | null = null;
  private lfoPitchGain: GainNode | null = null;
  private isoAmpGain: GainNode | null = null;
  private isoDepthGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private outGain: GainNode | null = null;

  private onChange: (() => void) | null = null;
  setOnChange(cb: () => void): void { this.onChange = cb; }

  isRunning(): boolean { return this.running; }
  getParams(): PlaygroundParams { return { ...this.params }; }

  start(): void {
    if (this.running) return;
    const ctx = getAudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    this.ctx = ctx;
    const busInput = masterBus.ensure(ctx);

    const merge = ctx.createGain();

    // L/R-Träger für Stereo-/Phasen-/Binaural-Experimente
    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();
    const panL = ctx.createStereoPanner(); panL.pan.value = -1;
    const panR = ctx.createStereoPanner(); panR.pan.value = 1;
    const mainGain = ctx.createGain(); mainGain.gain.value = 0.55;
    oscL.connect(panL); panL.connect(mainGain);
    oscR.connect(panR); panR.connect(mainGain);
    mainGain.connect(merge);

    // Subharmonische & Obertöne (2., 3., 5. Harmonische)
    const mkHarm = () => {
      const o = ctx.createOscillator();
      o.type = "sine";
      const g = ctx.createGain();
      o.connect(g); g.connect(merge);
      return { o, g };
    };
    const sub = mkHarm();
    const h2 = mkHarm();
    const h3 = mkHarm();
    const h5 = mkHarm();

    // Resonanz-Filter
    const flt = ctx.createBiquadFilter();
    merge.connect(flt);

    // Isochrone Amplitudenmodulation: gain = (1 - depth/2) + (depth/2) * sin(2π * isoRate * t)
    const isoAmp = ctx.createGain();
    const isoOsc = ctx.createOscillator();
    isoOsc.type = "sine";
    const isoDepthG = ctx.createGain();
    isoOsc.connect(isoDepthG);
    isoDepthG.connect(isoAmp.gain);

    // LFO für Filter-Cutoff & Pitch-Vibrato
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    const lfoFltG = ctx.createGain();
    const lfoPitchG = ctx.createGain();
    lfo.connect(lfoFltG); lfoFltG.connect(flt.frequency);
    lfo.connect(lfoPitchG);
    lfoPitchG.connect(oscL.frequency);
    lfoPitchG.connect(oscR.frequency);

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    flt.connect(isoAmp);
    isoAmp.connect(out);
    out.connect(busInput);

    this.oscL = oscL; this.oscR = oscR;
    this.oscSub = sub.o; this.oscH2 = h2.o; this.oscH3 = h3.o; this.oscH5 = h5.o;
    this.gainSub = sub.g; this.gainH2 = h2.g; this.gainH3 = h3.g; this.gainH5 = h5.g;
    this.lfoOsc = lfo; this.lfoFilterGain = lfoFltG; this.lfoPitchGain = lfoPitchG;
    this.isoOsc = isoOsc; this.isoAmpGain = isoAmp; this.isoDepthGain = isoDepthG;
    this.filterNode = flt; this.outGain = out;

    this.applyParams();

    const now = ctx.currentTime;
    for (const o of [oscL, oscR, sub.o, h2.o, h3.o, h5.o, lfo, isoOsc]) o.start(now);
    this.running = true;
    this.onChange?.();
  }

  stop(): void {
    if (!this.running || !this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this.outGain;
    const oscs = [this.oscL, this.oscR, this.oscSub, this.oscH2, this.oscH3, this.oscH5, this.lfoOsc, this.isoOsc];
    if (out) {
      out.gain.cancelScheduledValues(now);
      out.gain.setTargetAtTime(0.0001, now, 0.02);
    }
    setTimeout(() => {
      for (const o of oscs) { try { o?.stop(); o?.disconnect(); } catch { /* ignore */ } }
      try { out?.disconnect(); } catch { /* ignore */ }
    }, 90);
    this.oscL = this.oscR = this.oscSub = this.oscH2 = this.oscH3 = this.oscH5 = this.lfoOsc = this.isoOsc = null;
    this.outGain = this.filterNode = this.isoAmpGain = this.isoDepthGain = null;
    this.running = false;
    this.onChange?.();
  }

  setParams(patch: Partial<PlaygroundParams>): void {
    this.params = { ...this.params, ...patch };
    this.applyParams();
    this.onChange?.();
  }

  /** Auslösen eines sanften, deterministischen Frequenz-Sweeps am Resonanzfilter. */
  triggerFilterSweep(fromHz = 180, toHz = 7200, durationSec = 4.0): void {
    if (!this.running || !this.ctx || !this.filterNode) return;
    const now = this.ctx.currentTime;
    const f = this.filterNode.frequency;
    f.cancelScheduledValues(now);
    f.setValueAtTime(Math.max(40, fromHz), now);
    f.exponentialRampToValueAtTime(Math.max(40, toHz), now + durationSec * 0.55);
    f.exponentialRampToValueAtTime(Math.max(40, this.params.filterCutoffHz), now + durationSec);
  }

  private applyParams(): void {
    if (!this.ctx || !this.oscL || !this.oscR || !this.filterNode || !this.outGain) return;
    const now = this.ctx.currentTime;
    const tc = 0.025;
    const p = this.params;
    const freqs = computePlaygroundFrequencies(p);

    this.oscL.type = p.wave;
    this.oscR.type = p.wave;
    this.oscL.frequency.setTargetAtTime(freqs.leftHz, now, tc);
    this.oscR.frequency.setTargetAtTime(freqs.rightHz, now, tc);

    this.oscSub?.frequency.setTargetAtTime(freqs.subHz, now, tc);
    this.oscH2?.frequency.setTargetAtTime(freqs.h2Hz, now, tc);
    this.oscH3?.frequency.setTargetAtTime(freqs.h3Hz, now, tc);
    this.oscH5?.frequency.setTargetAtTime(freqs.h5Hz, now, tc);

    this.gainSub?.gain.setTargetAtTime(p.subMix * 0.4, now, tc);
    this.gainH2?.gain.setTargetAtTime(p.overtone2Mix * 0.3, now, tc);
    this.gainH3?.gain.setTargetAtTime(p.overtone3Mix * 0.22, now, tc);
    this.gainH5?.gain.setTargetAtTime(p.overtone5Mix * 0.16, now, tc);

    this.filterNode.type = p.filterType;
    this.filterNode.frequency.setTargetAtTime(Math.min(14000, Math.max(60, p.filterCutoffHz)), now, tc);
    this.filterNode.Q.setTargetAtTime(Math.min(16, Math.max(0.5, p.filterQ)), now, tc);

    this.lfoOsc?.frequency.setTargetAtTime(Math.min(12, Math.max(0.1, p.lfoRateHz)), now, tc);
    this.lfoFilterGain?.gain.setTargetAtTime(p.lfoFilterDepth * p.filterCutoffHz * 0.6, now, tc);
    this.lfoPitchGain?.gain.setTargetAtTime(p.lfoPitchDepthHz, now, tc);

    this.isoOsc?.frequency.setTargetAtTime(freqs.isoRateHz, now, tc);
    if (this.isoAmpGain && this.isoDepthGain) {
      if (p.isoEnabled) {
        const d = Math.min(1, Math.max(0, p.isoDepth));
        this.isoAmpGain.gain.setTargetAtTime(1 - d * 0.5, now, tc);
        this.isoDepthGain.gain.setTargetAtTime(d * 0.5, now, tc);
      } else {
        this.isoAmpGain.gain.setTargetAtTime(1, now, tc);
        this.isoDepthGain.gain.setTargetAtTime(0, now, tc);
      }
    }

    this.outGain.gain.setTargetAtTime(Math.min(0.65, Math.max(0, p.level)), now, 0.03);
  }
}

export const playground = new FrequencyPlaygroundEngine();
