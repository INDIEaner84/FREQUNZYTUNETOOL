/**
 * DSP Processing Engine + Export + A/B-Player.
 * Die Kette arbeitet blockweise auf Float32-Verarbeitungskopien –
 * das Original bleibt unverändert. UI-blockierendes wird in Häppchen
 * mit await setTimeout(0) freigegeben.
 */
import { analyzeAudio, type Analysis } from "./analysis";
import {
  calcBiquad, dbToLin, limiterLatencySamples, linToDb, makeBiquadStates, makeLcg, makeLimiterState,
  processBiquad, processCompressor, processDcBlock, processLimiter, processTruePeakSafety, processTransient,
  processWidth, resampleHighQuality, sanitize, type LimiterState } from "./dsp";
import type { ChainSettings } from "./rules";
import { masterBus } from "./masterBus";
import { encodeWav, parseWav } from "./wav";
import { encodeCompressed, type EncodeExportOptions, type ExportFormat } from "./encodeExport";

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
  // Latenz-Kompensation: Der Lookahead-Limiter verzögert das Signal um N Samples.
  // Wir hängen N Nullsamples an, verarbeiten die verlängerte Kopie und schneiden vorne
  // die ersten N Samples ab → Ausgabe-Timeline == Quell-Timeline (samplegenau).
  const limLatency = settings.limiter.on ? limiterLatencySamples(settings.limiter, sampleRate) : 0;
  const nWork = n + limLatency;
  const out = channels.map((c) => {
    const o = new Float32Array(nWork); // Verarbeitungskopie (mit N Nullsamples am Ende)
    o.set(c);
    return o;
  });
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
  const limState: LimiterState = makeLimiterState(chCount, Math.max(1, limLatency));
  const safetyState: LimiterState = makeLimiterState(chCount, 1);

  const inGain = dbToLin(settings.inputGainDb);
  const outGain = dbToLin(settings.outputGainDb);
  const nBlocks = Math.ceil(nWork / BLOCK);
  let nanFree = true;

  for (let b = 0; b < nBlocks; b++) {
    const s = b * BLOCK, e = Math.min(nWork, s + BLOCK);
    const segs = out.map((c) => c.subarray(s, e));
    const L = segs[0], R = chCount > 1 ? segs[1] : null;
    if (inGain !== 1) for (const seg of segs) for (let i = 0; i < seg.length; i++) seg[i] *= inGain;
    if (hpC) for (let ch = 0; ch < chCount; ch++) processBiquad(hpC, hpSt[ch], segs[ch]);
    for (const eq of eqs) if (eq.on) for (let ch = 0; ch < chCount; ch++) processBiquad(eq.c, eq.st[ch], segs[ch]);
    if (settings.comp.on) processCompressor(L, R, settings.comp, sampleRate, compState, grComp, grHop);
    if (settings.transient.on) processTransient(L, R, settings.transient.amountDb, sampleRate, transState);
    if (settings.stereo.on && chCount >= 2) processWidth(L!, R!, settings.stereo.width);
    if (settings.limiter.on) processLimiter(segs as Float32Array[], settings.limiter, sampleRate, limState, grLim, grHop);
    if (outGain !== 1) for (const seg of segs) for (let i = 0; i < seg.length; i++) seg[i] *= outGain;
    // DC-Blocker nach Output-Gain (nichtlineare Gain-Stufen können Gleichanteil erzeugen)
    if (settings.limiter.on) processDcBlock(segs as Float32Array[], sampleRate);
    // True-Peak-Safety-Pass NACH Output-Gain: verhindert, dass ein nach dem Limiter
    // angehobener Pegel (oder ein Inter-Sample-Überschwinger) das Ceiling reißt.
    if (settings.limiter.on) processTruePeakSafety(segs as Float32Array[], settings.limiter.ceilingDb, sampleRate, safetyState);
    for (const seg of segs) if (!sanitize(seg)) nanFree = false;
    onProgress?.({ phase: "DSP-Kette rendert", fraction: (b + 1) / nBlocks });
    if (b % yieldEvery === yieldEvery - 1) await new Promise((r) => setTimeout(r, 0));
  }
  // Latenzausgleich: die ersten limLatency Samples sind die Delayline-Vorlaufzeit.
  const channelsOut = limLatency > 0 ? out.map((c) => c.slice(limLatency, limLatency + n)) : out;
  return {
    channels: channelsOut, sampleRate,
    grCurveComp: Float32Array.from(grComp),
    grCurveLim: Float32Array.from(grLim),
    grStep: (grHop / sampleRate),
    nanFree,
  };
}

export interface MasteredRender extends RenderResult {
  analysis: Analysis;
  chain: ChainSettings;
  note: string;
}

/**
 * Rendert die Mastering-Kette und nähert die Integrated Loudness iterativ an das Ziel an.
 *
 *  - Ist der Master zu leise und das True-Peak-Ceiling noch nicht erreicht: Output-Gain.
 *  - Ist der Master zu leise, aber das Ceiling blockiert (typisch für dynamisches Material):
 *    zusaetzlicher Limiter-Drive (inputGainDb), bis das Ziel innerhalb der Toleranz liegt.
 *  - Ist der Master zu laut: Output-Gain absenken.
 * Nach jeder Iteration wird das True-Peak-Ceiling per Safety-Pass garantiert eingehalten.
 * Ohne autoNormalize wird genau ein Durchlauf mit der uebergebenen Kette gerendert.
 */
export async function renderMasterWithLoudnessTarget(
  channels: Float32Array[], sampleRate: number, settings: ChainSettings,
  targetLufs: number, autoNormalize: boolean,
  onProgress?: (p: RenderProgress) => void
): Promise<MasteredRender> {
  const chain: ChainSettings = { ...settings, limiter: { ...settings.limiter }, bands: settings.bands.map((b) => ({ ...b })) };
  const run = async (c: ChainSettings) => {
    const r = await runMastering(channels, sampleRate, c, (p) => onProgress?.({ phase: p.phase, fraction: 0.3 + p.fraction * 0.42 }));
    return { r, a: analyzeAudio(r.channels, r.sampleRate) };
  };
  let { r: res, a: analysis } = await run(chain);
  if (!autoNormalize) {
    return { ...res, analysis, chain, note: "Auto-Normalisierung deaktiviert – ein Durchlauf mit der uebergebenen Kette." };
  }
  // Bestes Ergebnis merken: bei sehr dynamischem Material kann mehr Limiter-Drive die
  // gemessene Lautheit auch senken (Pumping) – dann bleibt der beste Durchlauf erhalten.
  let best = { chain: { ...chain }, res, analysis, err: Math.abs(targetLufs - analysis.integratedLufs) };
  let note = "";
  // Bis zu 24 dB Limiter-Drive, damit auch Club-Ziele (z. B. −8,5 LUFS) aus dynamischem
  // Material erreichbar sind. Bei rein perkussivem Extremmaterial (Crest > 18 dB) bleibt das
  // Ziel physikalisch unerreichbar – die QA meldet dann ehrlich FAIL statt still zu verfehlen.
  const MAX_DRIVE = 24;
  for (let iter = 0; iter < 6; iter++) {
    const cur = best.analysis;
    const diff = targetLufs - cur.integratedLufs;
    if (Math.abs(diff) <= 0.5) break;
    const next: ChainSettings = { ...best.chain, limiter: { ...best.chain.limiter }, bands: best.chain.bands.map((b) => ({ ...b })) };
    let stepNote = "";
    if (diff < 0) {
      // zu laut: Output-Gain senken
      next.outputGainDb = Math.max(-24, next.outputGainDb + diff);
      stepNote = `Lautheit zu hoch – Output-Gain ${diff.toFixed(2)} dB angepasst.`;
    } else {
      const margin = next.limiter.ceilingDb - cur.truePeakDb;
      if (margin > 0.2) {
        const g = Math.min(diff, margin - 0.1);
        next.outputGainDb = Math.min(24, next.outputGainDb + g);
        stepNote = `Output-Gain +${g.toFixed(2)} dB (True-Peak-Reserve ${margin.toFixed(1)} dB).`;
      } else {
        // Bei sehr großer Lücke (z. B. Club-Profil −8,5 LUFS aus dynamischem Material) ist ein
    // konservativer Drive-Schritt effizienter als viele kleine – sonst bremst die best-tracking-
    // Abbruchlogik, bevor das Ziel erreicht ist.
    const want = diff > 2.5 ? Math.min(diff * 0.75, 6) : Math.max(0.5, diff);
    const driveDb = Math.min(MAX_DRIVE - next.limiter.inputGainDb, want);
        if (driveDb <= 0.05) break; // Limiter-Drive am Anschlag
        next.limiter.inputGainDb = next.limiter.inputGainDb + driveDb;
        stepNote = `Limiter-Drive +${driveDb.toFixed(2)} dB (Ceiling aktiv, Ziel ${targetLufs.toFixed(1)} LUFS).`;
      }
    }
    if (iter === 0) onProgress?.({ phase: "Auto-Normalisierung (2. Durchlauf)", fraction: 0.8 });
    const { r: r2, a: a2 } = await run(next);
    const err2 = Math.abs(targetLufs - a2.integratedLufs);
    if (err2 < best.err - 0.02) {
      best = { chain: next, res: r2, analysis: a2, err: err2 };
      note = stepNote;
    } else {
      // Kein Fortschritt (z. B. Pumping durch zu viel Limiter-Drive) → besten Stand behalten
      break;
    }
  }
  if (!note) note = "Ziel-Lautheit bereits im ersten Durchlauf erreicht.";
  return { ...best.res, analysis: best.analysis, chain: best.chain, note };
}

/* ---------------- Dekodierung ---------------- */

export interface SourceAudio {
  channels: Float32Array[];
  sampleRate: number;
  bitDepth: number | null;
  container: string;
}

let sharedCtx: AudioContext | null = null;
export function getAudioContext(): AudioContext {
  if (!sharedCtx) sharedCtx = new AudioContext();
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
  // Deterministisches, bandbegrenztes Sinc-Resampling (64 Taps) – identisches Ergebnis in
  // jedem Browser und in Node/Vitest (kein OfflineAudioContext, daher auch testbar).
  // Für 44,1↔48 kHz bleibt das Hörband flach; der True-Peak-Safety-Pass danach fängt etwaige
  // Inter-Sample-Überschwinger des Resamplers ab.
  return channels.map((c) => resampleHighQuality(c, fromRate, toRate));
}

/* ---------------- Export ---------------- */

export interface ExportOptions {
  bitDepth: 16 | 24 | 32;
  sampleRate: number;
  targetLufs: number | null;   // finale Loudness-Normalisierung (null = aus)
  ceilingDb: number;
  /** Ausgabeformat: WAV (Standard) oder komprimiert (FLAC/OGG/MP3) */
  format?: ExportFormat;
  /** Feineinstellungen für die komprimierten Formate */
  compressed?: EncodeExportOptions;
}

export interface ExportResult {
  blob: Blob;
  channels: Float32Array[];
  sampleRate: number;
  analysis: Analysis;
  /** Tatsächlich geschriebenes Format/Endung */
  format: ExportFormat;
  ext: string;
  mime: string;
  note?: string;
}

export async function renderExport(
  channels: Float32Array[], sampleRate: number, opts: ExportOptions,
  onProgress?: (p: RenderProgress) => void
): Promise<ExportResult> {
  onProgress?.({ phase: "Vor-Export-QA", fraction: 0.1 });
  // Arbeitskopie: DC-Blocker & True-Peak-Safety arbeiten in-place. Ohne Kopie würde ein
  // zweiter Export (z. B. WAV und danach FLAC) den Master erneut verarbeiten (Drift).
  let work: Float32Array[] = channels.map((c) => new Float32Array(c));
  let sr = sampleRate;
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
  if (opts.sampleRate !== sr) {
    work = await resampleAudio(work, sr, opts.sampleRate);
    sr = opts.sampleRate;
  }
  // DC-Blocker + True-Peak-Safety nach Resampling/Normalisierung (kann Überschwinger erzeugen)
  if (Number.isFinite(opts.ceilingDb)) {
    processDcBlock(work, sr);
    processTruePeakSafety(work, opts.ceilingDb, sr, makeLimiterState(work.length, 1));
  }
  const format: ExportFormat = opts.format ?? "wav";
  let blob: Blob, ext: string, mime: string, note: string | undefined;
  if (format === "wav") {
    onProgress?.({ phase: "Kodierung", fraction: 0.75 });
    // Dither nur bei echter Reduktion der Bit-Tiefe (Float → PCM)
    const dither = opts.bitDepth !== 32;
    blob = encodeWav(work, sr, opts.bitDepth, dither, makeLcg(20260213));
    ext = "wav"; mime = "audio/wav";
  } else {
    onProgress?.({ phase: `Kodierung (${format.toUpperCase()})`, fraction: 0.75 });
    const enc = await encodeCompressed(work, sr, format, opts.compressed ?? {});
    blob = enc.blob; ext = enc.ext; mime = enc.mime; note = enc.note;
  }
  onProgress?.({ phase: "Integritätsprüfung", fraction: 0.95 });
  const analysis = analyzeAudio(work, sr);
  return { blob, channels: work, sampleRate: sr, analysis, format, ext, mime, note };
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
  /** Loop der aktuellen Variante (Ende → Anfang) */
  loop = false;
  /** Wiedergabe-Rate (nur für den Hörcheck der Zielstimmung – verändert Tonhöhe UND Tempo) */
  rate = 1;
  matchLoudness = true;
  targetLufs = -23;
  volume = 0.95;
  mono = false;
  onChange: (() => void) | null = null;
  onWillPlay: (() => void) | null = null;
  private startedAt = 0;
  private busInput: AudioNode | null = null;

  setVariantData(id: VariantId, channels: Float32Array[] | null, sampleRate: number, integratedLufs: number): void {
    // Wichtig: Auch bei NEUEN Daten den gecachten AudioBuffer verwerfen, sonst
    // spielt der Player nach einem erneuten Mastering weiter den alten Master.
    this.buffers.delete(id);
    if (!channels) this.variants.delete(id);
    else this.variants.set(id, { channels, sampleRate, integratedLufs });
    if (this.playing && this.variant === id && !channels) this.stop();
    this.notify();
  }

  duration(): number {
    const v = this.variants.get(this.variant);
    return v ? v.channels[0].length / v.sampleRate : 0;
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
    src.loop = this.loop;
    const rate = Math.min(2, Math.max(0.5, this.rate || 1));
    src.playbackRate.value = rate;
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
    // Startzeitpunkt so setzen, dass currentTime = t0 + (now − startedAt) · rate
    this.startedAt = ctx.currentTime - t0 / rate;
    this.time = t0;
    this.playing = true;
    this.notify();
  }

  /** Schaltet den Loop der aktuellen Wiedergabe um (sofort wirksam). */
  setLoop(on: boolean): void {
    this.loop = on;
    if (this.src) this.src.loop = on;
    if (this.playing) this.time = Math.min(this.time, Math.max(0, this.currentTime()));
    this.notify();
  }

  /**
   * Setzt die Wiedergabe-Rate (Hörcheck der Zielstimmung, 0.5–2.0).
   * Ändert Tonhöhe und Tempo (reines Vari-Speed) – das gerenderte Mastering bleibt unberührt.
   */
  setRate(rate: number): void {
    const r = Math.min(2, Math.max(0.5, Number.isFinite(rate) && rate > 0 ? rate : 1));
    if (Math.abs(r - this.rate) < 1e-6) return;
    const wasPlaying = this.playing;
    const pos = wasPlaying ? this.currentTime() : this.time;
    this.rate = r;
    this.time = Math.min(pos, Math.max(0, this.duration() - 0.01));
    if (wasPlaying) void this.play(this.time);
    else this.notify();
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
      return Math.min(d, (this.ctx.currentTime - this.startedAt) * (this.rate || 1));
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
