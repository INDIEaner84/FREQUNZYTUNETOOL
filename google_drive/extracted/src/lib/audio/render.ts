/**
 * DSP Processing Engine + Export + A/B-Player.
 * Die Kette arbeitet blockweise auf Float32-Verarbeitungskopien –
 * das Original bleibt unverändert. UI-blockierendes wird in Häppchen
 * mit await setTimeout(0) freigegeben.
 */
import { analyzeAudio, type Analysis } from "./analysis";
import {
  calcBiquad, dbToLin, linToDb, makeBiquadStates, makeLimiterState,
  processBiquad, processCompressor, processLimiter, processTransient, processWidth, sanitize,
  type LimiterState,
} from "./dsp";
import { normalizeRackOrder, type ChainSettings } from "./rules";
import { masterBus } from "./masterBus";
import { ditherRngFor, encodeWav, parseWav } from "./wav";
import { encodeFlacAsync } from "./flac";
import { encodeMp3Async, resolveMp3SampleRate } from "./mp3";

export interface RenderResult {
  channels: Float32Array[];
  sampleRate: number;
  grCurveComp: Float32Array;   // Gain Reduction Kompressor (dB)
  grCurveLim: Float32Array;    // Gain Reduction Limiter (dB)
  grStep: number;              // Sekunden pro Wert
  nanFree: boolean;
}

const BLOCK = 131072;
const yieldEvery = 4;

export interface RenderProgress { phase: string; fraction: number }

export async function runMastering(
  channels: Float32Array[], sampleRate: number, settings: ChainSettings,
  onProgress?: (p: RenderProgress) => void
): Promise<RenderResult> {
  const n = channels[0].length;
  const chCount = channels.length;
  const out = channels.map((c) => new Float32Array(c)); // Verarbeitungskopie
  const grComp: number[] = [], grLim: number[] = [];
  const grHop = 256;

  // Filter vorab berechnen
  const hpC = settings.highpass.on ? calcBiquad("highpass", settings.highpass.freq, 0, 0.7071, sampleRate) : null;
  const eqs: { c: ReturnType<typeof calcBiquad>; st: ReturnType<typeof makeBiquadStates>; on: boolean }[] = [];
  const mkEq = (type: Parameters<typeof calcBiquad>[0], f: number, g: number, q: number, on: boolean) =>
    eqs.push({ c: calcBiquad(type, f, g, q, sampleRate), st: makeBiquadStates(chCount), on });
  mkEq("lowshelf", settings.lowShelf.freq, settings.lowShelf.gainDb, 0.7071, settings.lowShelf.on && Math.abs(settings.lowShelf.gainDb) > 0.05);
  settings.bands.forEach((b) => mkEq("peaking", b.freq, b.gainDb, b.q, b.on && Math.abs(b.gainDb) > 0.05));
  mkEq("highshelf", settings.highShelf.freq, settings.highShelf.gainDb, 0.7071, settings.highShelf.on && Math.abs(settings.highShelf.gainDb) > 0.05);

  const hpSt = makeBiquadStates(chCount);
  const compState = { env: 0 };
  const transState = { fast: 1e-4, slow: 1e-4 };
  const limState: LimiterState = makeLimiterState(chCount, Math.ceil((settings.limiter.lookaheadMs / 1000) * sampleRate));

  const inGain = dbToLin(settings.inputGainDb);
  const outGain = dbToLin(settings.outputGainDb);
  const rackOrder = normalizeRackOrder(settings.rackOrder);
  const nBlocks = Math.ceil(n / BLOCK);
  let nanFree = true;

  for (let b = 0; b < nBlocks; b++) {
    const s = b * BLOCK, e = Math.min(n, s + BLOCK);
    const segs = out.map((c) => c.subarray(s, e));
    const L = segs[0], R = chCount > 1 ? segs[1] : null;
    if (inGain !== 1) for (const seg of segs) for (let i = 0; i < seg.length; i++) seg[i] *= inGain;
    // Modular Processing Rack: reale Verarbeitungsreihenfolge (validierte Permutation aller 5 Stufen)
    for (const stage of rackOrder) {
      if (stage === "eq") {
        if (hpC) for (let ch = 0; ch < chCount; ch++) processBiquad(hpC, hpSt[ch], segs[ch]);
        for (const eq of eqs) if (eq.on) for (let ch = 0; ch < chCount; ch++) processBiquad(eq.c, eq.st[ch], segs[ch]);
      } else if (stage === "comp") {
        if (settings.comp.on) processCompressor(L, R, settings.comp, sampleRate, compState, grComp, grHop);
      } else if (stage === "transient") {
        if (settings.transient.on) processTransient(L, R, settings.transient.amountDb, sampleRate, transState);
      } else if (stage === "stereo") {
        if (settings.stereo.on && chCount >= 2) processWidth(L!, R!, settings.stereo.width);
      } else if (stage === "limiter") {
        if (settings.limiter.on) processLimiter(segs as Float32Array[], settings.limiter, sampleRate, limState, grLim, grHop);
      }
    }
    if (outGain !== 1) for (const seg of segs) for (let i = 0; i < seg.length; i++) seg[i] *= outGain;
    for (const seg of segs) if (!sanitize(seg)) nanFree = false;
    onProgress?.({ phase: "DSP-Kette rendert", fraction: (b + 1) / nBlocks });
    if (b % yieldEvery === yieldEvery - 1) await new Promise((r) => setTimeout(r, 0));
  }
  return {
    channels: out, sampleRate,
    grCurveComp: Float32Array.from(grComp),
    grCurveLim: Float32Array.from(grLim),
    grStep: (grHop / sampleRate),
    nanFree,
  };
}

/* ---------------- Dekodierung ---------------- */

export interface SourceAudio {
  channels: Float32Array[];
  sampleRate: number;
  bitDepth: number | null;
  container: string;
}

let sharedCtx: AudioContext | null = null;

/* ---------------- AudioContext-Lebenszyklus ----------------
 * Ein Browser kann den Context jederzeit anhalten: Autoplay-Policy, Tab im
 * Hintergrund, Standby, Gerätewechsel, Safari „interrupted". Vorher fiel das
 * nirgends auf – die App blieb stumm und zeigte weiter „läuft". Diese Schicht
 * macht den Zustand sichtbar und bietet eine ehrliche Wiederaufnahme an.
 */
export type AudioContextStateName = "running" | "suspended" | "interrupted" | "closed" | "unknown";

export interface AudioContextStatus {
  state: AudioContextStateName;
  /** Zeitpunkt der Meldung (Date.now), nicht die Audio-Uhr. */
  at: number;
  sampleRate: number;
  reason: "init" | "statechange" | "visibility" | "resume" | "suspend";
}

type StatusListener = (s: AudioContextStatus) => void;
const statusListeners = new Set<StatusListener>();
let lastStatus: AudioContextStatus = { state: "unknown", at: 0, sampleRate: 0, reason: "init" };
let suspendGate: (() => boolean) | null = null;
let lifecycleAttached = false;

function normalizeState(raw: string | undefined): AudioContextStateName {
  if (raw === "running" || raw === "suspended" || raw === "closed" || raw === "interrupted") return raw;
  return "unknown";
}

/** Registriert einen Status-Listener (Rückgabe: Abmeldefunktion). */
export function onAudioContextStatus(cb: StatusListener): () => void {
  statusListeners.add(cb);
  return () => { statusListeners.delete(cb); };
}

export function getAudioContextStatus(): AudioContextStatus { return lastStatus; }

/**
 * Gate: Solange es `true` liefert, wird der Context NICHT automatisch
 * angehalten (z. B. während Aufnahme oder laufendem Export).
 */
export function setAudioSuspendGate(fn: (() => boolean) | null): void { suspendGate = fn; }

function emitStatus(state: AudioContextStateName, reason: AudioContextStatus["reason"]): void {
  lastStatus = {
    state,
    at: Date.now(),
    sampleRate: sharedCtx?.sampleRate ?? 0,
    reason,
  };
  for (const cb of statusListeners) {
    try { cb(lastStatus); } catch { /* ein Listener darf die anderen nicht blockieren */ }
  }
}

/** Versucht, den Context wieder aufzunehmen – und meldet, ob es geklappt hat. */
export async function resumeAudioContext(reason: AudioContextStatus["reason"] = "resume"): Promise<boolean> {
  if (!sharedCtx) return false;
  if (String(sharedCtx.state) === "running") { emitStatus("running", reason); return true; }
  try {
    await sharedCtx.resume();
  } catch {
    emitStatus(normalizeState(sharedCtx.state), reason);
    return false;
  }
  const stateAfter = String(sharedCtx.state);
  const ok = stateAfter === "running";
  emitStatus(normalizeState(sharedCtx.state), reason);
  return ok;
}

/** Einmalige Verdrahtung von `statechange` + `visibilitychange`. */
function attachLifecycle(ctx: AudioContext): void {
  if (lifecycleAttached) return;
  lifecycleAttached = true;
  try {
    ctx.onstatechange = () => emitStatus(normalizeState(ctx.state), "statechange");
  } catch { /* Attrappen ohne Setter */ }

  if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      // Nicht anhalten, wenn gerade aufgenommen/gerendert wird.
      if (suspendGate?.()) return;
      if (ctx.state !== "running") return;
      void ctx.suspend().then(
        () => emitStatus("suspended", "suspend"),
        () => emitStatus(normalizeState(ctx.state), "suspend"),
      );
      return;
    }
    // Rückkehr in den Tab: Wiederaufnahme anbieten (Autoplay-Policy kann sie verweigern).
    if (ctx.state === "running") return;
    void resumeAudioContext("visibility");
  });
}

export function getAudioContext(): AudioContext {
  if (!sharedCtx) {
    sharedCtx = new AudioContext();
    attachLifecycle(sharedCtx);
    emitStatus(normalizeState(sharedCtx.state), "init");
  }
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

export async function decodeAudioFile(file: File): Promise<SourceAudio> {
  const buf = await file.arrayBuffer();
  const name = file.name.toLowerCase();
  if (name.endsWith(".wav") || name.endsWith(".wave")) {
    try {
      const w = parseWav(buf);
      return { channels: w.channels, sampleRate: w.sampleRate, bitDepth: w.bitDepth, container: `WAV ${w.bitDepth}-bit` };
    } catch {
      /* Fallback auf Browser-Decoder */
    }
  }
  // FLAC/MP3/OGG/M4A über den lokalen Browser-Decoder (kein Upload)
  const ctx = getAudioContext();
  const ab: AudioBuffer = await ctx.decodeAudioData(buf.slice(0));
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < ab.numberOfChannels; ch++) channels.push(new Float32Array(ab.getChannelData(ch)));
  const ext = file.name.split(".").pop()?.toUpperCase() ?? "AUDIO";
  return { channels, sampleRate: ab.sampleRate, bitDepth: null, container: ext };
}

/* ---------------- Resampling (Browser-SRC mit Anti-Alias-Filterung) ---------------- */

export async function resampleAudio(channels: Float32Array[], fromRate: number, toRate: number): Promise<Float32Array[]> {
  if (toRate === fromRate) return channels.map((c) => new Float32Array(c));
  const len = Math.ceil((channels[0].length / fromRate) * toRate);
  const off = new OfflineAudioContext(channels.length, len, toRate);
  const buf = off.createBuffer(channels.length, channels[0].length, fromRate);
  for (let ch = 0; ch < channels.length; ch++) buf.copyToChannel(channels[ch] as Float32Array<ArrayBuffer>, ch);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start(0);
  const rendered = await off.startRendering();
  const out: Float32Array[] = [];
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) out.push(new Float32Array(rendered.getChannelData(ch)));
  return out;
}

/* ---------------- Export ---------------- */

/**
 * Exportformat:
 *  - "wav"  verlustfrei, unkomprimiert (16/24-bit PCM, 32-bit Float)
 *  - "flac" verlustfrei, komprimiert (16/24-bit)
 *  - "mp3"  verlustbehaftet (nur wenn der optionale LAME-Encoder lokal liegt)
 */
export type ExportFormat = "wav" | "flac" | "mp3";

export interface ExportOptions {
  /** Standard: "wav". FLAC ist ebenfalls verlustfrei, aber komprimiert. */
  format?: ExportFormat;
  bitDepth: 16 | 24 | 32;
  sampleRate: number;
  targetLufs: number | null;   // finale Loudness-Normalisierung (null = aus)
  ceilingDb: number;
  /**
   * Optionaler, fachlicher Dither-Seed (z. B. Asset-ID + Version).
   * Gleicher Seed + gleicher Input ⇒ bitgleiche Datei; verschiedene Seeds
   * ergeben unterschiedliches (aber jeweils reproduzierbares) Dither-Rauschen.
   */
  ditherSeed?: string;
}

export async function renderExport(
  channels: Float32Array[], sampleRate: number, opts: ExportOptions,
  onProgress?: (p: RenderProgress) => void
): Promise<{ blob: Blob; channels: Float32Array[]; sampleRate: number; analysis: Analysis }> {
  onProgress?.({ phase: "Vor-Export-QA", fraction: 0.1 });
  let work = channels, sr = sampleRate;
  // Finale Loudness-Normalisierung mit True-Peak-Schutz
  if (opts.targetLufs !== null) {
    const pre = analyzeAudio(work, sr);
    const lufsGain = opts.targetLufs - pre.integratedLufs;
    const tpLimit = opts.ceilingDb - pre.truePeakDb;
    const gainDb = Math.min(Math.max(lufsGain, -12), Math.max(-12, Math.min(12, tpLimit)));
    if (Math.abs(gainDb) >= 0.3) {
      const g = dbToLin(gainDb);
      work = work.map((c) => { const o = new Float32Array(c); for (let i = 0; i < o.length; i++) o[i] *= g; return o; });
    }
  }
  onProgress?.({ phase: "Resampling", fraction: 0.4 });
  // MP3 kennt nur 8–48 kHz in Stufen – ggf. auf die passende Rate rendern.
  const targetRate = opts.format === "mp3" ? resolveMp3SampleRate(opts.sampleRate) : opts.sampleRate;
  if (targetRate !== sr) {
    work = await resampleAudio(work, sr, targetRate);
    sr = targetRate;
  }
  onProgress?.({ phase: "Kodierung", fraction: 0.75 });
  const format = opts.format ?? "wav";
  let blob: Blob;
  if (format === "flac") {
    // FLAC kennt kein 32-bit-Float: auf 24-bit PCM abbilden (verlustfrei
    // gegenüber dem 24-bit-Master; 32-bit-Float-Master werden auf 24-bit gerundet).
    const { bytes } = await encodeFlacAsync(
      work,
      sr,
      { bitDepth: opts.bitDepth === 32 ? 24 : opts.bitDepth },
      (f) => onProgress?.({ phase: "FLAC-Kodierung", fraction: 0.75 + 0.2 * f }),
    );
    blob = new Blob([bytes as unknown as BlobPart], { type: "audio/flac" });
  } else if (format === "mp3") {
    const bytes = await encodeMp3Async(
      work,
      sr,
      {},
      (f) => onProgress?.({ phase: "MP3-Kodierung", fraction: 0.75 + 0.2 * f }),
    );
    blob = new Blob([bytes as unknown as BlobPart], { type: "audio/mpeg" });
  } else {
    /* Dither nur bei echter Reduktion der Bit-Tiefe (Float → PCM).
     * Seed kommt aus den Exportparametern, nicht aus der Zeit: identischer
     * Input + identische Einstellungen → bitgleiche Datei (Q8). */
    const dither = opts.bitDepth !== 32;
    const seedParts: Array<string | number> = [
      "muscal-export", opts.ditherSeed ?? "default", format, opts.bitDepth, sr,
      opts.ceilingDb ?? "none", opts.targetLufs ?? "none", work.length, work[0]?.length ?? 0,
    ];
    blob = encodeWav(work, sr, opts.bitDepth, dither, ditherRngFor(seedParts));
  }
  onProgress?.({ phase: "Integritätsprüfung", fraction: 0.95 });
  const analysis = analyzeAudio(work, sr);
  return { blob, channels: work, sampleRate: sr, analysis };
}

export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function downloadText(name: string, text: string): void {
  downloadBlob(name, new Blob([text], { type: "text/markdown;charset=utf-8" }));
}

export { linToDb };

/* ---------------- A/B-Player (lautheitsangepasst) ---------------- */

export type VariantId = "original" | "master" | "reference" | "brainwave" | "mix";

interface VariantData { channels: Float32Array[]; sampleRate: number; integratedLufs: number }

export class Player {
  private ctx: AudioContext | null = null;
  private src: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private variants = new Map<VariantId, VariantData>();
  private buffers = new Map<VariantId, AudioBuffer>();
  playing = false;
  variant: VariantId = "original";
  time = 0;
  matchLoudness = true;
  targetLufs = -23;
  volume = 0.95;
  mono = false;
  onChange: (() => void) | null = null;
  onWillPlay: (() => void) | null = null;
  private startedAt = 0;
  private busInput: AudioNode | null = null;

  setVariantData(id: VariantId, channels: Float32Array[] | null, sampleRate: number, integratedLufs: number): void {
    if (!channels) { this.variants.delete(id); this.buffers.delete(id); }
    else this.variants.set(id, { channels, sampleRate, integratedLufs });
    if (this.playing && this.variant === id && !channels) this.stop();
    this.notify();
  }

  duration(): number {
    const v = this.variants.get(this.variant);
    return v ? v.channels[0].length / v.sampleRate : 0;
  }

  /** A/B-Nachweis: welche Variante liegt in welcher Lautheit im Player? */
  variantInfo(id: VariantId): { sampleRate: number; integratedLufs: number; samples: number } | null {
    const v = this.variants.get(id);
    if (!v || !v.channels[0]) return null;
    return { sampleRate: v.sampleRate, integratedLufs: v.integratedLufs, samples: v.channels[0].length };
  }

  trimDb(id: VariantId): number {
    const v = this.variants.get(id);
    if (!v || !this.matchLoudness) return 0;
    const base = this.variants.get("original")?.integratedLufs ?? this.targetLufs;
    const t = Number.isFinite(base) && base > -60 ? base : this.targetLufs;
    return Math.max(-18, Math.min(18, t - v.integratedLufs));
  }

  private ensure(): AudioContext {
    const ctx = getAudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    this.ctx = ctx;
    this.busInput = masterBus.ensure(ctx);
    return ctx;
  }

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    masterBus.setVolume(this.volume);
    this.notify();
  }

  setMono(on: boolean): void {
    this.mono = on;
    masterBus.setMono(on);
    this.notify();
  }

  getLevels(): { l: number; r: number; clip: boolean } {
    const f = masterBus.getVisualFrame();
    return { l: f.l, r: f.r, clip: f.clip };
  }

  private buildBuffer(id: VariantId): AudioBuffer | null {
    if (this.buffers.has(id)) return this.buffers.get(id)!;
    const v = this.variants.get(id);
    if (!v) return null;
    const ctx = this.ensure();
    const buf = ctx.createBuffer(v.channels.length, v.channels[0].length, v.sampleRate);
    for (let ch = 0; ch < v.channels.length; ch++) buf.copyToChannel(v.channels[ch] as Float32Array<ArrayBuffer>, ch);
    this.buffers.set(id, buf);
    return buf;
  }

  async play(fromTime?: number): Promise<void> {
    const ctx = this.ensure();
    this.onWillPlay?.();
    this.stopSource();
    const buf = this.buildBuffer(this.variant);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = dbToLin(this.trimDb(this.variant));
    src.connect(g); g.connect(this.busInput!);
    const t0 = fromTime !== undefined ? Math.max(0, Math.min(fromTime, buf.duration - 0.01)) : this.time;
    src.start(0, t0);
    src.onended = () => {
      if (this.src === src) {
        this.playing = false; this.time = 0; this.src = null; this.notify();
      }
    };
    this.src = src; this.gainNode = g;
    this.startedAt = ctx.currentTime - t0;
    this.time = t0;
    this.playing = true;
    this.notify();
  }

  pause(): void {
    if (!this.playing) return;
    this.time = this.currentTime();
    this.stopSource();
    this.playing = false;
    this.notify();
  }

  stop(): void {
    this.stopSource();
    this.playing = false;
    this.time = 0;
    this.notify();
  }

  seek(t: number): void {
    const wasPlaying = this.playing;
    const d = this.duration();
    this.time = Math.max(0, Math.min(d - 0.01, t));
    if (wasPlaying) void this.play(this.time);
    else this.notify();
  }

  setVariant(id: VariantId): void {
    if (!this.variants.has(id)) return;
    const t = this.playing ? this.currentTime() : this.time;
    this.variant = id;
    this.time = Math.min(t, Math.max(0, this.duration() - 0.01));
    if (this.playing) void this.play(this.time);
    else this.notify();
  }

  setMatch(m: boolean): void {
    this.matchLoudness = m;
    if (this.playing && this.gainNode && this.ctx)
      this.gainNode.gain.setTargetAtTime(dbToLin(this.trimDb(this.variant)), this.ctx.currentTime, 0.02);
    this.notify();
  }

  currentTime(): number {
    if (this.playing && this.ctx) {
      const d = this.duration();
      return Math.min(d, this.ctx.currentTime - this.startedAt);
    }
    return this.time;
  }

  private stopSource(): void {
    if (this.src) {
      try {
        if (this.gainNode && this.ctx) {
          this.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.004);
          const old = this.src;
          setTimeout(() => { try { old.stop(); } catch { /* bereits gestoppt */ } }, 30);
        } else this.src.stop();
      } catch { /* bereits gestoppt */ }
      this.src.onended = null;
      this.src = null;
    }
  }

  private notify(): void { this.onChange?.(); }
}
