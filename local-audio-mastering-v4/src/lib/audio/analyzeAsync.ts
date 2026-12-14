/**
 * Asynchrone Analyse-Fassade: führt die schwere Audio-Analyse in einem Web-Worker aus
 * und fällt auf den Main-Thread zurück, wenn Worker nicht verfügbar sind (SSR/Node/Tests).
 *
 * Erwartet exakt dieselben Ergebnisse wie der synchrone Pfad (analyzeAudio/analyzeTuning/analyzeMusic).
 */
import { analyzeAudio, type Analysis } from "./analysis";
import { analyzeMusic, type MusicAnalysis } from "./music";
import { analyzeTuning, type TuningAnalysis } from "./tuning";
import type { AnalyzeRequest, AnalyzeResponse } from "./analysisWorker";

export interface AnalyzeBundle {
  analysis: Analysis;
  tuning: TuningAnalysis | null;
  music: MusicAnalysis | null;
}

let worker: Worker | null = null;
let workerFailed = false;
let nextId = 1;
const pending = new Map<number, { resolve: (r: AnalyzeResponse) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./analysisWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (ev: MessageEvent<AnalyzeResponse>) => {
      const req = pending.get(ev.data.id);
      if (!req) return;
      pending.delete(ev.data.id);
      if (ev.data.ok && ev.data.analysis) req.resolve(ev.data);
      else req.reject(new Error(ev.data.error ?? "Analyse im Worker fehlgeschlagen"));
    };
    worker.onerror = () => {
      // Worker ausgefallen → alle wartenden Aufträge auf den Main-Thread-Fallback umlenken
      workerFailed = true;
      for (const [, p] of pending) p.reject(new Error("worker-error"));
      pending.clear();
      try { worker?.terminate(); } catch { /* ignore */ }
      worker = null;
    };
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

/** Analysiert Kanäle gebündelt (Lautheit/True-Peak/Spektrum + optional Kammerton & MICA). */
export async function analyzeBundle(
  channels: Float32Array[],
  sampleRate: number,
  opts: { withMusic?: boolean; withTuning?: boolean } = {}
): Promise<AnalyzeBundle> {
  const withMusic = !!opts.withMusic;
  const withTuning = opts.withTuning ?? true;
  const w = getWorker();
  if (w) {
    try {
      const id = nextId++;
      // Kopien erstellen und deren Buffer transferieren (zero-copy Übergabe, Original bleibt unberührt)
      const copies = channels.map((c) => new Float32Array(c));
      const transfers: Transferable[] = copies.map((c) => c.buffer);
      const req: AnalyzeRequest = { id, channels: copies, sampleRate, withMusic, withTuning };
      const res = await new Promise<AnalyzeResponse>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        try {
          w.postMessage(req, transfers);
        } catch (e) {
          pending.delete(id);
          reject(e instanceof Error ? e : new Error("postMessage fehlgeschlagen"));
        }
      });
      return { analysis: res.analysis!, tuning: res.tuning ?? null, music: res.music ?? null };
    } catch {
      // Fallthrough auf synchronen Pfad
    }
  }
  // Synchroner Fallback (Node/Tests/Browser ohne Worker)
  const analysis = analyzeAudio(channels, sampleRate);
  let tuning: TuningAnalysis | null = null;
  if (withTuning) { try { tuning = analyzeTuning(channels, sampleRate); } catch { tuning = null; } }
  let music: MusicAnalysis | null = null;
  if (withMusic) { try { music = analyzeMusic(channels, sampleRate); } catch { music = null; } }
  return { analysis, tuning, music };
}
