/**
 * EAI – EXTERNAL AUDIO CAPTURE & INTELLIGENCE (Phasen 2–4)
 * --------------------------------------------------------------------------
 * Einheitliche Capture-Schnittstelle für externe Audioquellen.
 *
 *  - Modus 1 (hier implementiert): Browser-Tab-/Fenster-Audio über die
 *    Screen-Capture-API (getDisplayMedia) – explizite Nutzerfreigabe,
 *    digitaler Pfad, kein Mikrofon, keine Raumakustik.
 *  - Modus 2 (vorbereitet, Spezifikation in docs/EAI_CAPTURE.md):
 *    Desktop-Loopback über PipeWire – benötigt eine native Komponente
 *    und wird NICHT von der PWA ohne Systemrechte vorausgesetzt.
 *
 * Grundsätze (Auftrag):
 *  - Unveränderter Capture-Pfad: PCM wird unverändert gesammelt
 *    (Float32, Original-Capture-Rate, tatsächliche Kanalzahl).
 *  - Analyse läuft PARALLEL und destruktiv-frei (Live-Metriken aus den
 *    Blöcken; die End-Analyse nutzt analyzeAudio auf dem Original).
 *  - Keine verlustbehaftete Zwischenkompression, kein Upload, keine
 *    Hintergrundaufnahme: Start nur per Nutzeraktion, sichtbar, stoppbar.
 */
import { getAudioContext } from "./render";

export type EaiSourceId = "browser-tab" | "desktop-loopback";

export type EaiErrorCode =
  | "unsupported"       // API im Browser nicht vorhanden
  | "denied"            // Nutzer hat Freigabe abgelehnt
  | "cancelled"         // Dialog abgebrochen
  | "no-audio"          // freigegebene Quelle ohne Audio-Track
  | "engine"            // Web-Audio-Fehler
  | "limit";            // Aufnahmelimit erreicht

export class EaiError extends Error {
  constructor(readonly code: EaiErrorCode, message: string) {
    super(message);
    this.name = "EaiError";
  }
}

export interface EaiCaptureInfo {
  source: EaiSourceId;
  /** Tatsächliche Capture-Sample-Rate (nicht die Wiedergaberate). */
  sampleRate: number;
  /** Tatsächliche Kanalzahl der Quelle. */
  channelCount: number;
  startedAt: number;
}

export interface EaiLiveMetrics {
  /** Höchster absoluter Sample-Wert (1.0 = digitaler Vollpegel). */
  samplePeak: number;
  /** Root-Mean-Square der bisherigen Blöcke. */
  rms: number;
  /** Samples mit |x| >= 0.999 (digitales Clipping). */
  clippedSamples: number;
  /** NaN/Infinite-Samples (Defektsignal). */
  invalidSamples: number;
  /** Zeitlücken zwischen Audio-Blöcken (> 1,5× Blockdauer). */
  droppedBlocks: number;
  /** Erfasste Frames (Sample-Position, kanalunabhängig). */
  positionSamples: number;
  durationSec: number;
}

export interface EaiPcm {
  channels: Float32Array[];
  sampleRate: number;
  channelCount: number;
}

export interface EaiSession {
  readonly info: EaiCaptureInfo;
  /** Live-Spektrum (read-only, verändert das Original nicht). */
  readonly analyser: AnalyserNode | null;
  metrics(): EaiLiveMetrics;
  /** Vollständiges PCM (Kopie) – unverändertes Original des Captures. */
  takePcm(): EaiPcm;
  stop(): void;
  readonly stopped: boolean;
}

/** Schutz vor unbegrenztem RAM-Verbrauch: automatisches Stop nach 10 Min. */
export const EAI_MAX_CAPTURE_SEC = 600;
/** Blocklänge des PCM-Pfads (Samples). */
export const EAI_BLOCK_SIZE = 4096;
/** Clipping-Schwelle (digitaler Vollpegel). */
export const EAI_CLIP_THRESHOLD = 0.999;

/* ------------------------------------------------------------------ */
/* Pure Hilfsfunktionen (ohne Web-Audio, direkt testbar)              */
/* ------------------------------------------------------------------ */

/** Kumulatoren für das inkrementelle RMS (sumSq/count über alle Blöcke). */
export interface EaiMetricsAcc {
  m: EaiLiveMetrics;
  sumSq: number;
  count: number;
}

export function emptyAcc(): EaiMetricsAcc {
  return { m: emptyMetrics(), sumSq: 0, count: 0 };
}

/**
 * Aktualisiert die Laufmetriken um ein empfangenes PCM-Block.
 * @param nowDeltaSec echte Zeit zwischen den Echtzeit-Events der Blöcke
 *        (performance.now-Differenz) – Lücken > 1,5× Blockdauer = Dropout.
 */
export function updateMetrics(
  acc: EaiMetricsAcc,
  blocks: Float32Array[],
  blockDurationSec: number,
  nowDeltaSec: number | null,
): EaiMetricsAcc {
  const m = { ...acc.m };
  let sumSq = 0;
  let count = 0;
  for (const ch of blocks) {
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i];
      if (!Number.isFinite(v)) {
        m.invalidSamples++;
        continue;
      }
      const a = Math.abs(v);
      if (a > m.samplePeak) m.samplePeak = a;
      if (a >= EAI_CLIP_THRESHOLD) m.clippedSamples++;
      sumSq += v * v;
      count++;
    }
  }
  if (count > 0) {
    acc.sumSq += sumSq;
    acc.count += count;
    m.rms = Math.sqrt(acc.sumSq / acc.count);
    m.positionSamples += blocks[0]?.length ?? 0;
    m.durationSec += blockDurationSec;
  }
  // Blocklücke: Echtzeit-Abstand deutlich über der Blockdauer.
  if (nowDeltaSec != null && nowDeltaSec > blockDurationSec * 1.5) {
    m.droppedBlocks++;
  }
  return { m, sumSq: acc.sumSq, count: acc.count };
}

export function emptyMetrics(): EaiLiveMetrics {
  return {
    samplePeak: 0, rms: 0, clippedSamples: 0, invalidSamples: 0,
    droppedBlocks: 0, positionSamples: 0, durationSec: 0,
  };
}

/** Konkateniert Blocklisten zu kanalgetrennten Float32-Puffern. */
export function concatBlocks(chunks: Float32Array[][]): Float32Array[] {
  if (chunks.length === 0) return [];
  const chCount = chunks[0].length;
  const out: Float32Array[] = [];
  for (let c = 0; c < chCount; c++) {
    let total = 0;
    for (const block of chunks) total += block[c].length;
    const merged = new Float32Array(total);
    let off = 0;
    for (const block of chunks) {
      merged.set(block[c], off);
      off += block[c].length;
    }
    out.push(merged);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Browser-Tab-Capture (Modus 1)                                      */
/* ------------------------------------------------------------------ */

interface StartOptions {
  /** Nur für Tests: vorbestehender Stream statt getDisplayMedia. */
  testStream?: MediaStream;
}

/**
 * Startet den Browser-Capture-Pfad per Nutzeraktion.
 * Fordert Audio-Freigabe an; Video wird ausschließlich als technisches
 * Pflicht-Element angefordert und sofort verworfen (Ton zählt).
 */
export async function startBrowserCapture(opts: StartOptions = {}): Promise<EaiSession> {
  let stream: MediaStream;
  if (opts.testStream) {
    stream = opts.testStream;
  } else {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
      throw new EaiError("unsupported", "Screen-Capture-API (getDisplayMedia) ist in diesem Browser nicht verfügbar.");
    }
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } catch (e) {
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError") {
        throw new EaiError("denied", "Freigabe abgelehnt oder abgebrochen – es wurde nichts aufgenommen.");
      }
      if (name === "AbortError") {
        throw new EaiError("cancelled", "Auswahl abgebrochen – es wurde nichts aufgenommen.");
      }
      throw new EaiError("engine", `Freigabe fehlgeschlagen: ${(e as Error)?.message ?? String(e)}`);
    }
  }

  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) {
    stream.getTracks().forEach((t) => t.stop());
    throw new EaiError("no-audio", "Die freigegebene Quelle enthält keinen Ton – bitte Tab/Fenster mit Audio wählen.");
  }

  // Video ist nur Pflicht-Element der Anfrage; Ton ist das Ziel.
  stream.getVideoTracks().forEach((t) => t.stop());
  const track = audioTracks[0];
  const settings = track.getSettings();
  const channelCount = Math.max(1, settings.channelCount ?? 2);

  const ctx = getAudioContext();
  const source = ctx.createMediaStreamSource(new MediaStream([track]));
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const info: EaiCaptureInfo = {
    source: "browser-tab",
    sampleRate: settings.sampleRate || ctx.sampleRate,
    channelCount,
    startedAt: Date.now(),
  };

  let acc = emptyAcc();
  const chunks: Float32Array[][] = [];
  let lastEventAt: number | null = null;
  let stopped = false;

  // PCM-Pfad: Blöcke unverändert kopieren (Analyse/Verarbeitung laufen
  // separat und dürfen das Original nie anfassen).
  const processor = ctx.createScriptProcessor(EAI_BLOCK_SIZE, channelCount, channelCount);
  const sink = ctx.createGain();
  sink.gain.value = 0; // still auf destination, damit der Prozessor läuft
  source.connect(processor);
  processor.connect(sink);
  sink.connect(ctx.destination);

  const blockDur = EAI_BLOCK_SIZE / ctx.sampleRate;
  processor.onaudioprocess = (ev: AudioProcessingEvent) => {
    if (stopped) return;
    const input = ev.inputBuffer;
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const delta = lastEventAt == null ? null : (nowMs - lastEventAt) / 1000;
    lastEventAt = nowMs;

    const blocks: Float32Array[] = [];
    for (let c = 0; c < input.numberOfChannels; c++) {
      blocks.push(new Float32Array(input.getChannelData(c)));
    }
    chunks.push(blocks);
    acc = updateMetrics(acc, blocks, blockDur, delta);

    if (acc.m.durationSec >= EAI_MAX_CAPTURE_SEC) {
      session.stop();
    }
  };

  const session: EaiSession = {
    info,
    analyser,
    metrics: () => acc.m,
    takePcm: () => ({
      channels: concatBlocks(chunks),
      sampleRate: info.sampleRate,
      channelCount: Math.min(info.channelCount, chunks[0]?.length ?? info.channelCount),
    }),
    stop() {
      if (stopped) return;
      stopped = true;
      processor.onaudioprocess = null;
      try { processor.disconnect(); sink.disconnect(); source.disconnect(); analyser.disconnect(); } catch { /* bereits getrennt */ }
      track.stop();
      stream.getTracks().forEach((t) => { try { t.stop(); } catch { /* egal */ } });
    },
    get stopped() { return stopped; },
  };

  // Automatisches Ende bei Track-Verlust (Browser-Stopp, Tab geschlossen).
  track.addEventListener("ended", () => session.stop());

  return session;
}

/** Live-Spektrum (read-only) für die UI-Anzeige – optional nutzbar. */
export function readSpectrum(analyser: AnalyserNode, out: Float32Array<ArrayBufferLike>): void {
  // Cast wegen TS-Generik-Unterschied ArrayBuffer vs. ArrayBufferLike.
  analyser.getFloatFrequencyData(out as Float32Array<ArrayBuffer>);
}

/**
 * Liest die aktuelle Zeitbereichs-Welle (Oszilloskop) aus demselben Analyser
 * wie das Spektrum – EINE Pipeline, keine zweite Audioanalyse.
 * `out.length` muss `analyser.fftSize` sein (bei EAI: 2048 ≈ 43 ms @ 48 kHz).
 */
export function readTimeDomain(analyser: AnalyserNode, out: Float32Array<ArrayBufferLike>): void {
  // Cast wegen TS-Generik-Unterschied ArrayBuffer vs. ArrayBufferLike.
  analyser.getFloatTimeDomainData(out as Float32Array<ArrayBuffer>);
}
