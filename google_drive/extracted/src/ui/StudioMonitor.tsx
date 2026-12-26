/**
 * Studio Monitoring – echte Laufzeit-Telemetrie (keine simulierten Werte).
 *
 * Gemessen werden ausschließlich reale Browser-/Audio-Engine-Daten:
 *  - AudioContext-Zustand, tatsächliche Sample-Rate, baseLatency & outputLatency
 *  - Main-Thread-Frame-Zeit (rAF-Delta) & daraus abgeleitete Bildrate
 *  - JS-Heap (nur wenn der Browser performance.memory bereitstellt, sonst „nicht verfügbar“)
 *  - aktive Echtzeit-Quellen (Studio-Player, DJ-Deck, Playground, Loop-Slots, Aufnahme)
 *  - Renderstatus der Offline-DSP-Kette, AudioWorklet-Recorder, Service-Worker, Storage-Quota
 */
import { useEffect, useRef, useState } from "react";
import { masterBus } from "@/lib/audio/masterBus";
import { getAudioContext } from "@/lib/audio/render";
import { useApp } from "@/lib/store";
import { fmtBytes, storageEstimate } from "@/lib/storage";
import { Icon } from "./components";
import { tr } from "@/i18n";

interface MonitorData {
  ctxState: string;
  sampleRate: number;
  baseLatencyMs: number | null;
  outputLatencyMs: number | null;
  /** Geschätzter Wiedergabe-Rückstand (ctx.currentTime − outputTimestamp.contextTime), Chrome-only sonst null. */
  playbackLagMs: number | null;
  frameMs: number;
  fps: number;
  heapUsedMb: number | null;
  heapLimitMb: number | null;
  activeSources: string[];
  workletSupported: boolean;
  recording: boolean;
  swState: string;
  online: boolean;
  usage: number | null;
  quota: number | null;
  storagePersisted: boolean | null;
}

const EMPTY: MonitorData = {
  ctxState: "–", sampleRate: 0, baseLatencyMs: null, outputLatencyMs: null,
  playbackLagMs: null,
  frameMs: 0, fps: 0, heapUsedMb: null, heapLimitMb: null, activeSources: [],
  workletSupported: false, recording: false, swState: "–", online: true,
  usage: null, quota: null, storagePersisted: null,
};

export function StudioMonitor() {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<MonitorData>(EMPTY);
  const appRef = useRef(app);
  appRef.current = app;

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    let disposed = false;
    let frames = 0;
    let lastFrameTs = performance.now();
    let lastPublish = performance.now();
    let lastStorage = 0;

    // Echtzeit-Frame-Messung direkt im rAF-Takt (unabhängig von React-Renders)
    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      const dt = ts - lastFrameTs;
      lastFrameTs = ts;
      if (dt > 0 && dt < 2000) {
        frames++;
        (window as unknown as { __muscalFrameAcc?: { sum: number; n: number } }).__muscalFrameAcc =
          (window as unknown as { __muscalFrameAcc?: { sum: number; n: number } }).__muscalFrameAcc ?? { sum: 0, n: 0 };
        const acc = (window as unknown as { __muscalFrameAcc: { sum: number; n: number } }).__muscalFrameAcc;
        acc.sum += dt; acc.n++;
      }
      if (ts - lastPublish < 500) return;
      lastPublish = ts;
      const acc = (window as unknown as { __muscalFrameAcc?: { sum: number; n: number } }).__muscalFrameAcc;
      const avgFrame = acc && acc.n > 0 ? acc.sum / acc.n : 16.7;
      if (acc) { acc.sum = 0; acc.n = 0; }
      frames = 0;

      let ctxState = "nicht initialisiert";
      let sampleRate = 0;
      let baseLatencyMs: number | null = null;
      let outputLatencyMs: number | null = null;
      let playbackLagMs: number | null = null;
      try {
        const ctx = getAudioContext();
        ctxState = ctx.state;
        sampleRate = ctx.sampleRate;
        baseLatencyMs = typeof ctx.baseLatency === "number" ? ctx.baseLatency * 1000 : null;
        outputLatencyMs = typeof ctx.outputLatency === "number" ? ctx.outputLatency * 1000 : null;
        // Latenz-Ergänzung: realer Wiedergabe-Rückstand (ctx.currentTime − contextTime), Chrome-only sonst null
        try {
          const ext = ctx as AudioContext & { getOutputTimestamp?: () => { contextTime?: number } };
          const ts = typeof ext.getOutputTimestamp === "function" ? ext.getOutputTimestamp() : null;
          if (ts && typeof ts.contextTime === "number" && ts.contextTime > 0) {
            const lag = (ctx.currentTime - ts.contextTime) * 1000;
            playbackLagMs = lag >= 0 && lag < 5000 ? Math.round(lag * 10) / 10 : null;
          }
        } catch { playbackLagMs = null; }
      } catch { /* AudioContext nicht verfügbar */ }

      const perfMem = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
      const a = appRef.current;
      const activeSources: string[] = [];
      if (a.track && a.playing) activeSources.push("Studio-Player");
      if (a.dj.playing) activeSources.push("Live-DJ");
      if (a.playgroundRunning) activeSources.push("Playground");
      const loopCount = a.loopSlots.filter((s) => s.playing || s.recording).length;
      if (loopCount > 0) activeSources.push(`${loopCount}× Loop`);
      if (a.recording) activeSources.push("Session-REC");

      setData((prev) => ({
        ctxState, sampleRate, baseLatencyMs, outputLatencyMs, playbackLagMs,
        frameMs: avgFrame,
        fps: avgFrame > 0 ? 1000 / avgFrame : 0,
        heapUsedMb: perfMem ? perfMem.usedJSHeapSize / 1048576 : null,
        heapLimitMb: perfMem ? perfMem.jsHeapSizeLimit / 1048576 : null,
        activeSources,
        workletSupported: typeof AudioWorkletNode !== "undefined",
        recording: masterBus.isRecording(),
        swState: prev.swState,
        online: typeof navigator !== "undefined" ? navigator.onLine : true,
        usage: prev.usage, quota: prev.quota, storagePersisted: prev.storagePersisted,
      }));

      if (ts - lastStorage > 5000) {
        lastStorage = ts;
        void storageEstimate().then((e) => {
          if (disposed) return;
          setData((prev) => ({ ...prev, usage: e?.usage ?? null, quota: e?.quota ?? null }));
        }).catch(() => undefined);
      }
    };
    raf = requestAnimationFrame(tick);

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (disposed) return;
        setData((prev) => ({ ...prev, swState: reg ? (reg.active ? tr("aktiv (Offline-Shell)") : tr("registriert")) : tr("nicht registriert") }));
      }).catch(() => setData((prev) => ({ ...prev, swState: "nicht verfügbar" })));
    }
    if (typeof navigator !== "undefined" && navigator.storage?.persisted) {
      navigator.storage.persisted().then((p) => { if (!disposed) setData((prev) => ({ ...prev, storagePersisted: p })); }).catch(() => undefined);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const frameBudgetPct = Math.min(100, (data.frameMs / 16.667) * 100);
  const loadLabel = data.frameMs > 28 ? { text: tr("hoch"), cls: "text-rd" } : data.frameMs > 18 ? { text: tr("erhöht"), cls: "text-amber" } : { text: tr("flüssig"), cls: "text-grn" };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={tr("Studio Monitoring: Audio-Engine, Latenz, Frame-Zeit, Speicher & Renderstatus (echte Laufzeitwerte)")}
        className={`num inline-flex items-center gap-1.5 text-[9.5px] px-2 h-5 rounded border transition ${
          open ? "border-teal text-teal bg-teal/12" : "border-line text-dim hover:text-ink bg-panel2/70"
        }`}
      >
        <span className={`inline-block w-1.5 h-1.5 rounded-full ${data.ctxState === "running" || app.playing || app.dj.playing ? "bg-grn" : "bg-amber"}`} /> {tr("Studio Monitor")} </button>

      {open && (
        <div
          role="dialog"
          aria-label={tr("Studio Monitoring")}
          className="fixed bottom-16 left-4 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-line2 bg-panel/98 backdrop-blur-md shadow-2xl shadow-black/55 overflow-hidden toast-in text-left"
        >
          <header className="flex items-center justify-between px-3 h-9 border-b border-line bg-panel2">
            <span className="font-display text-[10.5px] font-bold uppercase tracking-[0.13em] text-teal flex items-center gap-1.5">
              <Icon name="activity" size={13} /> {tr("Studio Monitoring")} </span>
            <button type="button" onClick={() => setOpen(false)} className="text-mut hover:text-ink text-[12px] px-1" aria-label={tr("Monitor schließen")}>×</button>
          </header>

          <div className="p-3 grid gap-2.5 text-[10.5px]">
            {/* Audio Engine */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded border border-line bg-panel2 px-2 py-1.5">
                <div className="text-[9px] uppercase tracking-wider text-dim">{tr("Audio-Engine")}</div>
                <div className={`num font-semibold ${data.ctxState === "running" ? "text-grn" : "text-amber"}`}>{data.ctxState}</div>
              </div>
              <div className="rounded border border-line bg-panel2 px-2 py-1.5">
                <div className="text-[9px] uppercase tracking-wider text-dim">{tr("Sample-Rate")}</div>
                <div className="num text-ink font-semibold">{data.sampleRate ? `${(data.sampleRate / 1000).toFixed(1)} kHz` : "–"}</div>
              </div>
              <div className="rounded border border-line bg-panel2 px-2 py-1.5">
                <div className="text-[9px] uppercase tracking-wider text-dim">{tr("Latenz (base / output / Wiedergabe)")}</div>
                <div className="num text-ink font-semibold">
                  {data.baseLatencyMs !== null ? `${data.baseLatencyMs.toFixed(1)} ms` : "–"}
                  <span className="text-dim"> / {data.outputLatencyMs !== null ? `${data.outputLatencyMs.toFixed(1)} ms` : "–"}</span>
                  <span className="text-dim"> / {data.playbackLagMs !== null ? `${data.playbackLagMs.toFixed(1)} ms` : "– (Browser)"}</span>
                </div>
              </div>
              <div className="rounded border border-line bg-panel2 px-2 py-1.5">
                <div className="text-[9px] uppercase tracking-wider text-dim">{tr("AudioWorklet")}</div>
                <div className={`num font-semibold ${data.workletSupported ? "text-grn" : "text-amber"}`}>
                  {data.workletSupported ? tr("verfügbar") : tr("Fallback")}
                </div>
              </div>
            </div>

            {/* Main-Thread / Frame */}
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-mut">{tr("Main-Thread-Frame (rAF, Ø)")}</span>
                <span className="num text-ink">{data.frameMs.toFixed(1)} ms · {Math.round(data.fps)} fps</span>
              </div>
              <div className="h-2 rounded-full bg-panel3 overflow-hidden">
                <div className={`h-full rounded-full transition-[width] duration-300 ${frameBudgetPct > 100 ? "bg-rd" : frameBudgetPct > 70 ? "bg-amber" : "bg-teal"}`}
                  style={{ width: `${Math.min(100, Math.max(2, frameBudgetPct))}%` }} />
              </div>
              <div className="text-[9.5px] text-dim mt-0.5">
                Frame-Budget: {frameBudgetPct.toFixed(0)} % von 16,7 ms <span className={loadLabel.cls}>· {loadLabel.text}</span> (gemessene rAF-Zeit, keine OS-CPU-Auslastung)
              </div>
            </div>

            {/* Heap & Storage */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded border border-line bg-panel2 px-2 py-1.5">
                <div className="text-[9px] uppercase tracking-wider text-dim">{tr("JS-Heap")}</div>
                <div className="num text-ink">
                  {data.heapUsedMb !== null
                    ? `${data.heapUsedMb.toFixed(1)} MB${data.heapLimitMb ? ` / ${(data.heapLimitMb / 1024).toFixed(1)} GB` : ""}`
                    : "nicht verfügbar"}
                </div>
              </div>
              <div className="rounded border border-line bg-panel2 px-2 py-1.5">
                <div className="text-[9px] uppercase tracking-wider text-dim">{tr("Lokaler Speicher")}</div>
                <div className="num text-ink">
                  {data.usage !== null ? `${fmtBytes(data.usage)}${data.quota ? ` / ${fmtBytes(data.quota)}` : ""}` : "nicht verfügbar"}
                </div>
              </div>
            </div>

            {/* Echtzeit / Offline / SW */}
            <div className="rounded border border-line bg-panel2 px-2 py-1.5 grid gap-0.5">
              <div className="flex justify-between gap-2">
                <span className="text-mut">{tr("Echtzeit-Quellen")}</span>
                <span className="num text-ink text-right">{data.activeSources.length > 0 ? data.activeSources.join(" · ") : tr("keine")}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-mut">{tr("Session-Recorder")}</span>
                <span className={`num ${data.recording ? "text-rd font-semibold" : "text-dim"}`}>{data.recording ? tr("● nimmt auf") : "inaktiv (AudioWorklet bereit)"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-mut">{tr("Offline-Kette (Render)")}</span>
                <span className="num text-ink text-right">
                  {app.busy.active ? `${app.busy.label} ${Math.round(app.busy.fraction * 100)} %` : "idle · bereit"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-mut">{tr("Service Worker / Netz")}</span>
                <span className="num text-ink text-right">{data.swState} · {data.online ? "online" : "offline"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-mut">{tr("Analysen / MICA")}</span>
                <span className="num text-right text-ink">{app.analyzing ? tr("läuft …") : app.track?.music ? tr("Profil vorhanden") : tr("kein Profil")}</span>
              </div>
            </div>

            <p className="text-[9.5px] text-dim leading-snug"> {tr("Alle Werte werden live aus dem Browser gemessen. Wo eine Größe (z. B. JS-Heap außerhalb Chromium) nicht verfügbar ist, wird dies ausdrücklich angezeigt statt geschätzt.")} </p>
          </div>
        </div>
      )}
    </>
  );
}
