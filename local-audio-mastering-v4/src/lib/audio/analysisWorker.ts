/**
 * Web-Worker für die schwere Audio-Analyse (BS.1770-Lautheit, True-Peak, Spektrum,
 * Kammerton-Analyse, MICA-Musikintelligenz). Hält den Main-Thread frei, damit die
 * Oberfläche während der Analyse flüssig bleibt (5-min-Stereo ≈ 3 s Rechenzeit).
 *
 * Das Worker-Modul wird von Vite als eigener Chunk gebündelt und per URL geladen.
 * Im Node-/Vitest-Kontext oder bei fehlender Worker-Unterstützung fällt der Aufrufer
 * transparent auf die synchrone Berechnung zurück (siehe analyzeInWorker in store.ts).
 */
import { analyzeAudio } from "./analysis";
import { analyzeMusic } from "./music";
import { analyzeTuning } from "./tuning";

export interface AnalyzeRequest {
  id: number;
  channels: Float32Array[];
  sampleRate: number;
  /** true → zusätzlich MICA-Musikintelligenz (BPM, Tonart, Struktur) berechnen */
  withMusic: boolean;
  /** true → zusätzlich Kammerton-Analyse (A4) berechnen */
  withTuning: boolean;
  /** optional: trackName für Logging/Tests */
  trackName?: string;
}

export interface AnalyzeResponse {
  id: number;
  ok: boolean;
  error?: string;
  analysis?: ReturnType<typeof analyzeAudio>;
  music?: ReturnType<typeof analyzeMusic> | null;
  tuning?: ReturnType<typeof analyzeTuning> | null;
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<AnalyzeRequest>) => void) | null;
  postMessage: (msg: AnalyzeResponse, transfer?: Transferable[]) => void;
};

ctx.onmessage = (ev: MessageEvent<AnalyzeRequest>) => {
  const req = ev.data;
  try {
    const analysis = analyzeAudio(req.channels, req.sampleRate);
    let tuning: AnalyzeResponse["tuning"] = null;
    if (req.withTuning) {
      try { tuning = analyzeTuning(req.channels, req.sampleRate); } catch { tuning = null; }
    }
    let music: AnalyzeResponse["music"] = null;
    if (req.withMusic) {
      try { music = analyzeMusic(req.channels, req.sampleRate); } catch { music = null; }
    }
    const msg: AnalyzeResponse = { id: req.id, ok: true, analysis, music, tuning };
    ctx.postMessage(msg);
  } catch (e) {
    ctx.postMessage({ id: req.id, ok: false, error: e instanceof Error ? e.message : String(e), analysis: undefined, music: null, tuning: null });
  }
};
