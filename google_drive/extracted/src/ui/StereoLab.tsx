/**
 * Stereo Lab (Goniometer, Phasenkorrelation, Mid/Side, Balance) &
 * Spectral Waterfall (echtes STFT-Zeit-Frequenz-Spektrogramm mit Zoom & Seek).
 *
 * Alle Berechnungen erfolgen deterministisch aus den tatsächlichen Float32Array-Kanälen
 * (keine Zufalls- oder Simulationsdaten!).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Analysis } from "@/lib/audio/analysis";
import { fft, hannWindow } from "@/lib/audio/dsp";
import { setGlobalMono, useApp } from "@/lib/store";
import { Panel } from "./components";
import { tcolor } from "./theme";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

/* ============================================================================
 * REINE BERECHNUNGSFUNKTIONEN (unabhängig testbar in Vitest!)
 * ============================================================================ */

export interface WaterfallData {
  cols: number;
  rows: number;
  /** Normierte Intensitäten 0..1 der Größe cols * rows (Spalte c, Frequenzzeile r von tief→hoch) */
  grid: Float32Array;
  nyquist: number;
}

/**
 * Berechnet ein echtes STFT-Spektrogramm auf logarithmischer Frequenzachse (30 Hz .. min(18 kHz, Nyquist)).
 */
export function computeWaterfallGrid(
  channels: Float32Array[],
  sampleRate: number,
  cols = 180,
  rows = 64
): WaterfallData {
  const n = channels[0]?.length ?? 0;
  const chCount = Math.max(1, channels.length);
  const nyquist = sampleRate / 2;
  const nfft = 1024;
  if (n < nfft) {
    return { cols: 1, rows, grid: new Float32Array(rows), nyquist };
  }

  const actualCols = Math.max(8, Math.min(cols, Math.floor(n / 256)));
  const win = hannWindow(nfft);
  const re = new Float32Array(nfft);
  const im = new Float32Array(nfft);
  const grid = new Float32Array(actualCols * rows);

  const fMin = 30;
  const fMax = Math.max(1000, Math.min(18000, nyquist - 50));
  const rowBins: [number, number][] = Array.from({ length: rows }, (_, r) => {
    const f0 = fMin * Math.pow(fMax / fMin, r / rows);
    const f1 = fMin * Math.pow(fMax / fMin, (r + 1) / rows);
    const b0 = Math.max(1, Math.floor((f0 / sampleRate) * nfft));
    const b1 = Math.min(nfft / 2, Math.max(b0, Math.ceil((f1 / sampleRate) * nfft)));
    return [b0, b1];
  });

  const dbMin = -82;
  const dbMax = -8;

  for (let c = 0; c < actualCols; c++) {
    const off = Math.min(n - nfft, Math.floor((c / Math.max(1, actualCols - 1)) * (n - nfft)));
    re.fill(0); im.fill(0);
    for (let ch = 0; ch < chCount; ch++) {
      const src = channels[ch];
      for (let i = 0; i < nfft; i++) re[i] += (src[off + i] * win[i]) / chCount;
    }
    fft(re, im);

    for (let r = 0; r < rows; r++) {
      const [b0, b1] = rowBins[r];
      let peakMag = 0;
      for (let b = b0; b <= b1; b++) {
        const m = Math.hypot(re[b], im[b]) / (nfft * 0.25);
        if (m > peakMag) peakMag = m;
      }
      const db = peakMag > 1e-9 ? 20 * Math.log10(peakMag) : -120;
      const norm = Math.min(1, Math.max(0, (db - dbMin) / (dbMax - dbMin)));
      grid[c * rows + r] = norm;
    }
  }

  return { cols: actualCols, rows, grid, nyquist };
}

/**
 * Berechnet normierte Goniometer-Punkte (s = Side horizontal, m = Mid vertikal) ∈ [-1, +1].
 */
export function computeGoniometerPoints(
  channels: Float32Array[],
  maxPoints = 1800
): Float32Array {
  const n = channels[0]?.length ?? 0;
  if (n === 0) return new Float32Array(0);
  const L = channels[0];
  const R = channels.length >= 2 ? channels[1] : channels[0];
  const count = Math.min(maxPoints, n);
  const stride = Math.max(1, Math.floor(n / count));

  // Maximalamplitude bestimmen für saubere Skalierung im Vektorskop
  let peak = 1e-6;
  for (let i = 0; i < count; i++) {
    const idx = i * stride;
    const a = Math.max(Math.abs(L[idx]), Math.abs(R[idx]));
    if (a > peak) peak = a;
  }
  const inv = 1 / (peak * Math.SQRT2);
  const pts = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const idx = i * stride;
    const l = L[idx], r = R[idx];
    pts[i * 2] = Math.max(-1, Math.min(1, (l - r) * inv));     // Side (X)
    pts[i * 2 + 1] = Math.max(-1, Math.min(1, (l + r) * inv)); // Mid  (Y)
  }
  return pts;
}

/* ============================================================================
 * UI-KOMPONENTEN
 * ============================================================================ */

function waterfallColor(v: number): string {
  // Studio-Thermalskala: Tiefblau -> Teal -> Amber -> Weißgelb
  if (v <= 0.03) return "rgba(18,26,40,0.35)";
  if (v < 0.35) {
    const t = v / 0.35;
    return `rgb(${Math.round(16 + t * 28)}, ${Math.round(36 + t * 130)}, ${Math.round(78 + t * 115)})`;
  }
  if (v < 0.72) {
    const t = (v - 0.35) / 0.37;
    return `rgb(${Math.round(44 + t * 211)}, ${Math.round(166 + t * 14)}, ${Math.round(193 - t * 115)})`;
  }
  const t = (v - 0.72) / 0.28;
  return `rgb(255, ${Math.round(180 + t * 65)}, ${Math.round(78 + t * 150)})`;
}

export function SpectralWaterfall({
  channels,
  sampleRate,
  duration,
  playheadSec,
  onSeek,
}: {
  channels: Float32Array[];
  sampleRate: number;
  duration: number;
  playheadSec?: number;
  onSeek?: (sec: number) => void;
}) {
  const [zoom, setZoom] = useState<1 | 2 | 4 | 8>(1);
  const [scrollFrac, setScrollFrac] = useState(0);
  const [view3d, setView3d] = useState(false);
  const cvRef = useRef<HTMLCanvasElement>(null);

  const data = useMemo(
    () => computeWaterfallGrid(channels, sampleRate, 200, 64),
    [channels, sampleRate]
  );

  const viewSpan = 1 / zoom;
  const maxStart = Math.max(0, 1 - viewSpan);
  const viewStart = Math.min(maxStart, Math.max(0, scrollFrac));
  const viewEnd = viewStart + viewSpan;

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const render = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = cv.parentElement?.clientWidth ?? 420;
      const h = 175;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = tcolor("bg");
      ctx.fillRect(0, 0, w, h);

      // 3D-Perspektivdarstellung (Ridge-Wasserfall) aus exakt denselben echten STFT-Daten
      if (view3d) {
        const nCols = data.cols;
        const sliceW = w * 0.6;
        const depthSpan = w - sliceW - 44;
        const stepC = Math.max(1, Math.floor(nCols / 72));
        for (let c = nCols - 1; c >= 0; c -= stepC) {
          const t = nCols > 1 ? c / (nCols - 1) : 0;
          const ox = 18 + t * depthSpan;
          const oy = h * 0.82 - t * h * 0.36;
          const amp = h * 0.36 * (1 - 0.35 * t);
          ctx.beginPath();
          let maxV = 0, sumV = 0;
          for (let r = 0; r < data.rows; r++) {
            const val = data.grid[c * data.rows + r];
            if (val > maxV) maxV = val;
            sumV += val;
            const x = ox + (r / (data.rows - 1)) * sliceW;
            const y = oy - val * amp;
            if (r === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = waterfallColor(Math.max(0.08, maxV));
          ctx.globalAlpha = 0.55 + 0.4 * (1 - t);
          ctx.lineWidth = 1.1;
          ctx.stroke();
          // dezente Grundlinie der Zeitachse
          ctx.strokeStyle = tcolor("line");
          ctx.globalAlpha = 0.35;
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + sliceW, oy); ctx.stroke();
          ctx.globalAlpha = 1;
          void sumV;
        }
        // Achsenbeschriftung
        ctx.fillStyle = tcolor("mut");
        ctx.font = "600 10px JetBrains Mono, monospace";
        ctx.fillText("tief", 20, h - 6);
        ctx.fillText("30 Hz", 20, h - 19);
        ctx.fillText("18 kHz", 52, 14);
        ctx.fillStyle = tcolor("ink");
        ctx.font = "600 10px JetBrains Mono, monospace";
        ctx.fillText("◀ Zeit (alt → neu)", w - 148, h - 6);
        return;
      }

      const c0 = Math.floor(viewStart * data.cols);
      const c1 = Math.max(c0 + 1, Math.ceil(viewEnd * data.cols));
      const visCols = c1 - c0;
      const cellW = w / visCols;
      const cellH = h / data.rows;

      for (let vc = 0; vc < visCols; vc++) {
        const colIdx = Math.min(data.cols - 1, c0 + vc);
        const x = vc * cellW;
        for (let r = 0; r < data.rows; r++) {
          const val = data.grid[colIdx * data.rows + r];
          if (val <= 0.02) continue;
          ctx.fillStyle = waterfallColor(val);
          // r=0 ist tief (unten), r=rows-1 ist hoch (oben)
          const y = h - (r + 1) * cellH;
          ctx.fillRect(x, y, cellW + 0.6, cellH + 0.6);
        }
      }

      // Frequenz-Skala links
      ctx.fillStyle = tcolor("ink");
      ctx.font = "600 10px JetBrains Mono, monospace";
      const fMin = 30, fMax = Math.min(18000, data.nyquist - 50);
      for (const f of [60, 250, 1000, 4000, 12000]) {
        if (f >= fMax) continue;
        const frac = Math.log10(f / fMin) / Math.log10(fMax / fMin);
        const y = h - frac * h;
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}Hz`, 5, Math.max(11, y - 3));
      }

      // Playhead
      if (playheadSec !== undefined && duration > 0) {
        const pf = playheadSec / duration;
        if (pf >= viewStart && pf <= viewEnd) {
          const px = ((pf - viewStart) / viewSpan) * w;
          ctx.strokeStyle = tcolor("ink");
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
        }
      }
    };
    render();
    const ro = new ResizeObserver(render);
    if (cv.parentElement) ro.observe(cv.parentElement);
    return () => ro.disconnect();
  }, [data, viewStart, viewEnd, viewSpan, playheadSec, duration, view3d]);

  return (
    <Panel
      title={tr("Spektral-Wasserfall (STFT Zeit-Frequenz-Analyse)")}
      icon="layers"
      term="spectral_waterfall"
      right={
        <div className="flex items-center gap-1 text-[10px]">
          <button type="button" onClick={() => setView3d((v) => !v)}
            className={`text-[10px] px-1.5 py-0.5 rounded border transition ${view3d ? "border-teal text-teal bg-teal/12 font-semibold" : "border-line text-mut hover:text-ink"}`}>
            {view3d ? "3D-Perspektive" : "2D-Karte"}
          </button>
          <span className="text-dim mr-0.5 ml-1">{tr("Zoom:")}</span>
          {([1, 2, 4, 8] as const).map((z) => (
            <button key={z} type="button" onClick={() => setZoom(z)} disabled={view3d}
              className={`num px-1.5 py-0.5 rounded border disabled:opacity-35 ${zoom === z ? "border-amber text-amber bg-panel3 font-semibold" : "border-line text-mut hover:text-ink"}`}>
              {z}×
            </button>
          ))}
        </div>
      }
    >
      {zoom > 1 && !view3d && (
        <div className="px-3.5 py-1.5 bg-panel2/60 border-b border-line flex items-center gap-2 text-[10px]">
          <span className="text-mut">{tr("Zeitfenster:")}</span>
          <input type="range" min={0} max={maxStart} step={0.005} value={viewStart}
            onChange={(e) => setScrollFrac(parseFloat(e.target.value))}
            aria-label={tr("Spektrogramm-Zeitfenster verschieben")}
            className="flex-1 accent-[var(--color-amber)]" />
          <span className="num text-ink">
            {(viewStart * duration).toFixed(1)}s – {(viewEnd * duration).toFixed(1)}s
          </span>
        </div>
      )}
      <div className="w-full relative" style={{ height: 175 }}>
        <canvas
          ref={cvRef}
          className="w-full h-full cursor-crosshair"
          onPointerDown={(e) => {
            if (!onSeek || duration <= 0) return;
            const r = e.currentTarget.getBoundingClientRect();
            const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
            onSeek((viewStart + frac * viewSpan) * duration);
          }}
          aria-label={tr("Spektral-Wasserfall – klicken zum Springen")}
        />
      </div>
      <div className="px-3.5 py-2 border-t border-line text-[10.5px] text-dim flex flex-wrap justify-between gap-2">
        <span>{tr("Farbskala: dunkel = leise (−82 dBFS) · türkis = mittel · amber/hell = energiereich")}</span>
        <span>{tr("Klick ins Spektrogramm springt zur Zeitposition")}</span>
      </div>
    </Panel>
  );
}

export function StereoLabPanel({
  channels,
  analysis,
}: {
  channels: Float32Array[];
  analysis: Analysis;
}) {
  const app = useApp();
  const cvRef = useRef<HTMLCanvasElement>(null);
  const points = useMemo(() => computeGoniometerPoints(channels, 2000), [channels]);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const render = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = Math.min(cv.parentElement?.clientWidth ?? 210, 210);
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
      cv.style.width = `${size}px`;
      cv.style.height = `${size}px`;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cx = size / 2, cy = size / 2, rad = size * 0.43;

      ctx.fillStyle = tcolor("bg");
      ctx.fillRect(0, 0, size, size);

      // Äußerer Kreis + M/S- und L/R-Achsen (±45° Mono-Sicherheitskegel)
      ctx.strokeStyle = tcolor("line2");
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy + rad); ctx.stroke(); // Mid
      ctx.beginPath(); ctx.moveTo(cx - rad, cy); ctx.lineTo(cx + rad, cy); ctx.stroke(); // Side

      const d45 = rad * Math.SQRT1_2;
      ctx.strokeStyle = `${tcolor("line2")}88`;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(cx - d45, cy - d45); ctx.lineTo(cx + d45, cy + d45); ctx.stroke(); // L
      ctx.beginPath(); ctx.moveTo(cx + d45, cy - d45); ctx.lineTo(cx - d45, cy + d45); ctx.stroke(); // R
      ctx.setLineDash([]);

      // Beschriftungen M, S, L, R
      ctx.fillStyle = tcolor("mut");
      ctx.font = "600 10px JetBrains Mono, monospace";
      ctx.fillText("M", cx - 4, 12);
      ctx.fillText("+S", size - 18, cy - 4);
      ctx.fillText("-S", 4, cy - 4);
      ctx.fillText("L", cx - d45 - 9, cy - d45 + 3);
      ctx.fillText("R", cx + d45 + 3, cy - d45 + 3);

      // Echte Lissajous-Punktwolke
      ctx.fillStyle = `${tcolor("teal")}66`;
      for (let i = 0; i < points.length; i += 2) {
        const sx = cx + points[i] * rad;
        const my = cy - points[i + 1] * rad;
        ctx.fillRect(sx - 0.8, my - 0.8, 1.8, 1.8);
      }
    };
    render();
  }, [points, app.settings.theme]);

  const corr = analysis.channelCount >= 2 ? analysis.corrMean : 1;
  const corrPct = ((corr + 1) / 2) * 100; // -1..+1 -> 0..100%
  const corrStatus = corr >= 0.3
    ? { text: "✓ Mono-kompatibel", cls: "text-grn border-grn/50 bg-grn/12" }
    : corr >= 0
      ? { text: tr("▲ Breite prüfen"), cls: "text-amber border-amber/50 bg-amber/12" }
      : { text: "✕ Gegenphasig!", cls: "text-rd border-rd/50 bg-rd/12" };

  const sideSharePct = analysis.channelCount < 2
    ? 0
    : Math.min(100, Math.max(0, (analysis.widthEstimate / (1 + analysis.widthEstimate)) * 100));

  const balClamped = Math.max(-6, Math.min(6, analysis.balanceDb));
  const balPct = ((balClamped + 6) / 12) * 100; // -6..+6 dB (negativ = R lauter, positiv = L lauter -> wir spiegeln auf L links, R rechts)
  const lrMarkerPct = 100 - balPct;

  return (
    <Panel
      title={tr("Stereo Lab (Goniometer · Phase · Mid/Side)")}
      icon="split"
      term="goniometer"
      right={
        <button
          type="button"
          onClick={() => setGlobalMono(!app.monoMonitor)}
          className={`num text-[10px] px-2.5 h-6 rounded border font-semibold transition ${
            app.monoMonitor ? "border-rd bg-rd/15 text-rd" : "border-line2 bg-panel2 text-mut hover:text-ink"
          }`}
        >
          {app.monoMonitor ? "● MONO-CHECK AKTIV" : "Mono-Check testen"}
        </button>
      }
    >
      <div className="p-3.5 grid sm:grid-cols-[auto_1fr] gap-4 items-center">
        <div className="flex justify-center">
          <canvas ref={cvRef} className="rounded-lg border border-line" aria-label={tr("Goniometer Stereo-Vektorskop")} />
        </div>

        <div className="grid gap-3.5 min-w-0">
          {/* Phasenkorrelation */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-1">
              <span className="text-mut"><Term id="correlation">{tr("Phasenkorrelation (−1 … +1)")}</Term></span>
              <span className={`num text-[10px] px-1.5 py-0.5 rounded border font-semibold ${corrStatus.cls}`}>
                {corrStatus.text} · Ø {corr.toFixed(2)}
              </span>
            </div>
            <div className="relative h-3 rounded-full bg-panel3 border border-line overflow-hidden">
              <div className="absolute inset-y-0 left-0 w-1/2 bg-rd/18 border-r border-line2" />
              <div className="absolute top-0 bottom-0 w-2 rounded-full bg-teal shadow-sm -translate-x-1/2" style={{ left: `${corrPct}%` }} />
            </div>
            <div className="flex justify-between num text-[9.5px] text-dim mt-0.5">
              <span>{tr("−1,0 (Auslöschung)")}</span><span>0,0</span><span>{tr("+1,0 (Mono)")}</span>
            </div>
          </div>

          {/* Mid / Side Verteilung */}
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-mut"><Term id="mid_side">{tr("Mid / Side Energieanteil")}</Term></span>
              <span className="num text-ink">
                Mid {(100 - sideSharePct).toFixed(0)} % · Side {sideSharePct.toFixed(0)} %
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-panel3 overflow-hidden flex border border-line">
              <div className="h-full bg-amber" style={{ width: `${100 - sideSharePct}%` }} />
              <div className="h-full bg-blu" style={{ width: `${sideSharePct}%` }} />
            </div>
          </div>

          {/* L / R Balance */}
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-mut"><Term id="balance">{tr("Links / Rechts Balance")}</Term></span>
              <span className="num text-ink">
                {analysis.channelCount < 2
                  ? "Mono"
                  : Math.abs(analysis.balanceDb) < 0.08
                    ? "0,00 dB (Zentriert)"
                    : `${analysis.balanceDb > 0 ? "L" : "R"} +${Math.abs(analysis.balanceDb).toFixed(2)} dB`}
              </span>
            </div>
            <div className="relative h-2.5 rounded-full bg-panel3 border border-line">
              <div className="absolute inset-y-0 left-1/2 w-px bg-line2" />
              <div className="absolute top-0 bottom-0 w-2 rounded-full bg-amber -translate-x-1/2" style={{ left: `${lrMarkerPct}%` }} />
            </div>
            <div className="flex justify-between num text-[9.5px] text-dim mt-0.5">
              <span>{tr("Links (+6 dB)")}</span><span>{tr("Mitte")}</span><span>{tr("Rechts (+6 dB)")}</span>
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}
