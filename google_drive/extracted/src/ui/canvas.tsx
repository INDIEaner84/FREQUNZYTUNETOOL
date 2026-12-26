/**
 * Studio Generation 3 – Präzisions-Canvas-Visualisierungen.
 * Sämtliche Kurven basieren zu 100 % auf echten Signal- & Analysedaten.
 */
import { useEffect, useRef, useState } from "react";
import { BAND_DEFS } from "@/lib/audio/analysis";
import type { Section } from "@/lib/audio/music";
import { hzToNoteName } from "@/lib/audio/tuning";
import { tcolor } from "./theme";
import { tr } from "@/i18n";

function C() {
  const amber = tcolor("amber");
  return {
    amber, amberDim: `${amber}59`, blue: tcolor("blu"), blueDim: `${tcolor("blu")}4d`,
    teal: tcolor("teal"), grn: tcolor("grn"), rd: tcolor("rd"), mut: tcolor("mut"),
    dim: tcolor("dim"), line: tcolor("line"), line2: tcolor("line2"),
    bg: tcolor("bg"), panel: tcolor("panel"), ink: tcolor("ink"),
  };
}

function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const parent = cv.parentElement;
    const render = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = parent?.clientWidth ?? cv.clientWidth;
      const h = cv.clientHeight;
      if (w === 0 || h === 0) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      draw(ctx, w, h);
    };
    render();
    const ro = new ResizeObserver(render);
    if (parent) ro.observe(parent);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

const fmtClock = (s: number) => {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, "0")}`;
};

/* ---------------- Wellenform (inkl. Zoom, Scroll & Vergleichsansicht) ---------------- */

export function WaveformCanvas({
  peaks,
  comparePeaks,
  playhead,
  height = 128,
  color,
  sections,
  onSeek,
  duration,
  markers,
  enableZoom = false,
}: {
  peaks: { min: Float32Array; max: Float32Array };
  comparePeaks?: { min: Float32Array; max: Float32Array } | null;
  playhead: number; // 0..1
  height?: number;
  color?: string;
  sections?: Section[];
  duration?: number;
  markers?: number[];
  onSeek?: (frac: number) => void;
  enableZoom?: boolean;
}) {
  const [zoom, setZoom] = useState<1 | 2 | 4 | 8>(1);
  const [scrollFrac, setScrollFrac] = useState(0); // 0 .. (1 - 1/zoom)
  const [showCompare, setShowCompare] = useState(true);

  const viewSpan = 1 / zoom;
  const maxStart = Math.max(0, 1 - viewSpan);
  const viewStart = Math.min(maxStart, Math.max(0, scrollFrac));
  const viewEnd = viewStart + viewSpan;

  const ref = useCanvas((ctx, w, h) => {
    const col = C();
    const waveColor = color ?? col.amber;
    ctx.fillStyle = col.bg;
    ctx.fillRect(0, 0, w, h);
    const mid = h / 2;

    const toX = (frac: number) => ((frac - viewStart) / viewSpan) * w;

    // Abschnitts-Hintergründe
    if (sections && duration) {
      const palette = [`${col.amber}12`, `${col.teal}12`, `${col.blue}14`, `${col.rd}10`];
      sections.forEach((s) => {
        const f0 = s.start / duration, f1 = s.end / duration;
        if (f1 < viewStart || f0 > viewEnd) return;
        const x0 = Math.max(0, toX(f0));
        const x1 = Math.min(w, toX(f1));
        ctx.fillStyle = palette[s.cluster % palette.length];
        ctx.fillRect(x0, 0, Math.max(1, x1 - x0), h);
        ctx.strokeStyle = col.line;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0, h); ctx.stroke();
      });
    }

    // Mittellinie & ±6-dB-Referenzlinien
    ctx.strokeStyle = col.line;
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

    // Optionales Original-Vergleichs-Overlay im Hintergrund
    if (comparePeaks && showCompare && comparePeaks.min.length > 0) {
      const cn = comparePeaks.min.length;
      const i0 = Math.floor(viewStart * cn);
      const i1 = Math.max(i0 + 1, Math.ceil(viewEnd * cn));
      const count = i1 - i0;
      const colW = w / count;
      ctx.fillStyle = `${col.mut}42`;
      for (let k = 0; k < count; k++) {
        const idx = Math.min(cn - 1, i0 + k);
        const y1 = mid - comparePeaks.max[idx] * (mid - 3);
        const y2 = mid - comparePeaks.min[idx] * (mid - 3);
        ctx.fillRect(k * colW, y1, Math.max(0.8, colW), Math.max(1, y2 - y1));
      }
    }

    // Haupt-Peaks im sichtbaren Zoom-Ausschnitt
    const n = peaks.min.length;
    if (n > 0) {
      const i0 = Math.floor(viewStart * n);
      const i1 = Math.max(i0 + 1, Math.ceil(viewEnd * n));
      const count = i1 - i0;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, waveColor);
      grad.addColorStop(0.5, `${waveColor}d9`);
      grad.addColorStop(1, waveColor);
      ctx.fillStyle = grad;
      const colW = w / count;
      for (let k = 0; k < count; k++) {
        const idx = Math.min(n - 1, i0 + k);
        const y1 = mid - peaks.max[idx] * (mid - 3);
        const y2 = mid - peaks.min[idx] * (mid - 3);
        ctx.fillRect(k * colW, y1, Math.max(0.7, colW - 0.3), Math.max(1, y2 - y1));
      }
    }

    // Takt-/Beat-Marker
    if (markers && duration) {
      ctx.fillStyle = `${col.blue}cc`;
      for (const m of markers) {
        const f = m / duration;
        if (f >= viewStart && f <= viewEnd) {
          ctx.fillRect(toX(f) - 0.5, 0, 1.2, 6);
        }
      }
    }

    // Playhead
    if (playhead >= viewStart && playhead <= viewEnd) {
      const px = toX(playhead);
      ctx.strokeStyle = col.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
      ctx.fillStyle = col.amber;
      ctx.beginPath(); ctx.moveTo(px - 4.5, 0); ctx.lineTo(px + 4.5, 0); ctx.lineTo(px, 6.5); ctx.closePath(); ctx.fill();
    }
  }, [peaks, comparePeaks, showCompare, playhead, sections, duration, markers, color, viewStart, viewSpan]);

  const handle = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onSeek) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const localFrac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeek(Math.min(1, Math.max(0, viewStart + localFrac * viewSpan)));
  };
  const dragging = useRef(false);

  return (
    <div className="grid">
      {(enableZoom || comparePeaks) && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-1 bg-panel2/75 border-b border-line text-[10px]">
          <span className="text-dim uppercase tracking-wider mr-1">{tr("Zoom:")}</span>
          {([1, 2, 4, 8] as const).map((z) => (
            <button key={z} type="button" onClick={() => {
              setZoom(z);
              const span = 1 / z;
              setScrollFrac(Math.max(0, Math.min(1 - span, playhead - span / 2)));
            }}
              className={`num px-1.5 py-0.5 rounded border transition ${zoom === z ? "border-amber text-amber bg-panel3 font-semibold" : "border-line text-mut hover:text-ink"}`}>
              {z}×
            </button>
          ))}
          {zoom > 1 && (
            <input
              type="range"
              min={0}
              max={maxStart}
              step={0.005}
              value={viewStart}
              onChange={(e) => setScrollFrac(parseFloat(e.target.value))}
              aria-label={tr("Wellenform-Ausschnitt scrollen")}
              className="w-28 accent-[var(--color-amber)] ml-2"
            />
          )}
          {comparePeaks && (
            <button type="button" onClick={() => setShowCompare((v) => !v)}
              className={`ml-auto num px-2 py-0.5 rounded border transition ${showCompare ? "border-teal text-teal bg-teal/12" : "border-line text-dim"}`}>
              Overlay Original {showCompare ? tr("AN") : tr("AUS")}
            </button>
          )}
        </div>
      )}
      <div className="relative w-full" style={{ height }}>
        <canvas ref={ref} className={`w-full h-full ${onSeek ? "cursor-crosshair" : ""}`}
          onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); handle(e); }}
          onPointerMove={(e) => { if (dragging.current) handle(e); }}
          onPointerUp={() => { dragging.current = false; }}
          aria-label={tr("Wellenform – klicken zum Positionieren")} role="slider" aria-valuenow={Math.round(playhead * 100)} />
        {duration !== undefined && (
          <div className="absolute bottom-1.5 right-2 num text-[10.5px] text-ink bg-panel/85 border border-line px-1.5 py-px rounded">
            {fmtClock(playhead * duration)}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Spektrum (log. Achse, Band-Auswahl & Cursor-Inspektor) ---------------- */

const FREQS = [30, 60, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export function SpectrumCanvas({
  spectrumDb,
  nyquist,
  compareDb,
  compareLabel = tr("Vergleich"),
  mainLabel = tr("Signal"),
  height = 185,
  interactiveBands = false,
}: {
  spectrumDb: Float32Array;
  nyquist: number;
  compareDb?: Float32Array | null;
  compareLabel?: string;
  mainLabel?: string;
  height?: number;
  interactiveBands?: boolean;
}) {
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ x: number; hz: number; note: string; db: number; cmpDb: number | null } | null>(null);

  const fMin = 20;
  const fMax = Math.max(2000, Math.min(20000, nyquist));

  const ref = useCanvas((ctx, w, h) => {
    const col = C();
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, w, h);
    const yMin = -90, yMax = 0;
    const xOf = (f: number) => (Math.log10(f / fMin) / Math.log10(fMax / fMin)) * w;
    const yOf = (db: number) => h - ((Math.max(yMin, Math.min(yMax, db)) - yMin) / (yMax - yMin)) * h;

    // Optionale Frequenzband-Markierung
    if (selectedBand) {
      const b = BAND_DEFS.find((d) => d.id === selectedBand);
      if (b && b.f0 < fMax) {
        const x0 = Math.max(0, xOf(Math.max(fMin, b.f0)));
        const x1 = Math.min(w, xOf(Math.min(fMax, b.f1)));
        ctx.fillStyle = `${col.teal}22`;
        ctx.fillRect(x0, 0, Math.max(2, x1 - x0), h);
        ctx.strokeStyle = col.teal;
        ctx.lineWidth = 1;
        ctx.strokeRect(x0 + 0.5, 0.5, Math.max(2, x1 - x0 - 1), h - 1);
      }
    }

    // Gitter + gut lesbare 10.5px Beschriftung
    ctx.strokeStyle = col.line;
    ctx.fillStyle = col.mut;
    ctx.font = "500 10.5px JetBrains Mono, monospace";
    ctx.lineWidth = 1;
    for (const f of FREQS) {
      if (f > fMax) continue;
      const x = xOf(f);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x + 3, h - 5);
    }
    for (let db = 0; db >= -90; db -= 18) {
      const y = yOf(db);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      if (db < 0) ctx.fillText(`${db} dB`, 4, y - 3);
    }

    const sampleAtPx = (data: Float32Array, px: number) => {
      const f = fMin * Math.pow(fMax / fMin, px / Math.max(1, w));
      const bin = Math.min(data.length - 1, Math.round((f / nyquist) * (data.length - 1)));
      let v = data[bin], cnt = 1;
      for (let k = 1; k <= 2; k++) {
        if (bin + k < data.length) { v += data[bin + k]; cnt++; }
        if (bin - k >= 0) { v += data[bin - k]; cnt++; }
      }
      return v / cnt;
    };

    const drawCurve = (data: Float32Array, stroke: string, fill: string | null, dashed = false) => {
      if (!data.length) return;
      ctx.beginPath();
      for (let px = 0; px <= w; px += 1) {
        const y = yOf(sampleAtPx(data, px));
        if (px === 0) ctx.moveTo(px, y); else ctx.lineTo(px, y);
      }
      if (fill) {
        ctx.save();
        ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        ctx.restore();
        ctx.beginPath();
        for (let px = 0; px <= w; px += 1) {
          const y = yOf(sampleAtPx(data, px));
          if (px === 0) ctx.moveTo(px, y); else ctx.lineTo(px, y);
        }
      }
      if (dashed) ctx.setLineDash([5, 3]);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = dashed ? 1.3 : 1.7;
      ctx.stroke();
      ctx.setLineDash([]);
    };

    if (compareDb && compareDb.length) drawCurve(compareDb, col.blue, null, true);
    if (spectrumDb.length) drawCurve(spectrumDb, col.amber, `${col.amber}24`, false);

    // Fadenkreuz bei Maus-Inspektion
    if (hoverInfo) {
      ctx.strokeStyle = `${col.ink}88`;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(hoverInfo.x, 0); ctx.lineTo(hoverInfo.x, h); ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [spectrumDb, nyquist, compareDb, selectedBand, hoverInfo, fMax]);

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!spectrumDb.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(r.width, Math.max(0, e.clientX - r.left));
    const hz = fMin * Math.pow(fMax / fMin, x / Math.max(1, r.width));
    const bin = Math.min(spectrumDb.length - 1, Math.max(0, Math.round((hz / nyquist) * (spectrumDb.length - 1))));
    const db = spectrumDb[bin];
    const cmpDb = compareDb && compareDb.length ? compareDb[Math.min(compareDb.length - 1, bin)] : null;
    const { note } = hzToNoteName(hz, 440);
    setHoverInfo({ x, hz, note, db, cmpDb });
  };

  return (
    <div className="grid">
      {(interactiveBands || compareDb) && (
        <div className="flex flex-wrap items-center gap-1 px-3 py-1.5 bg-panel2/70 border-b border-line text-[10px]">
          {interactiveBands && (
            <>
              <span className="text-dim uppercase tracking-wider mr-1">{tr("Band:")}</span>
              <button type="button" onClick={() => setSelectedBand(null)}
                className={`px-1.5 py-0.5 rounded border ${selectedBand === null ? "border-amber text-amber bg-panel3 font-semibold" : "border-line text-mut hover:text-ink"}`}> {tr("Alle")} </button>
              {BAND_DEFS.map((b) => (
                <button key={b.id} type="button" onClick={() => setSelectedBand(selectedBand === b.id ? null : b.id)}
                  className={`px-1.5 py-0.5 rounded border transition ${selectedBand === b.id ? "border-teal text-teal bg-teal/15 font-semibold" : "border-line text-mut hover:text-ink"}`}>
                  {b.label}
                </button>
              ))}
            </>
          )}
          {compareDb && (
            <div className="ml-auto flex items-center gap-3 num">
              <span className="flex items-center gap-1 text-amber"><span className="w-3 h-0.5 bg-amber inline-block" /> {mainLabel}</span>
              <span className="flex items-center gap-1 text-blu"><span className="w-3 h-0.5 border-t border-dashed border-blu inline-block" /> {compareLabel}</span>
            </div>
          )}
        </div>
      )}
      <div className="w-full relative" style={{ height }}>
        <canvas
          ref={ref}
          className="w-full h-full cursor-crosshair"
          onPointerMove={handleMove}
          onPointerLeave={() => setHoverInfo(null)}
          aria-label={tr("Frequenzspektrum")}
        />
        {hoverInfo && (
          <div className="pointer-events-none absolute top-2 right-2 num text-[10.5px] bg-panel/92 border border-line2 rounded px-2 py-1 text-ink shadow-md">
            <span className="text-amber font-semibold">{hoverInfo.hz >= 1000 ? `${(hoverInfo.hz / 1000).toFixed(2)} kHz` : `${hoverInfo.hz.toFixed(0)} Hz`}</span>
            {" · "}
            <span className="text-teal">{hoverInfo.note}</span>
            {" · "}
            <span>{hoverInfo.db.toFixed(1)} dB</span>
            {hoverInfo.cmpDb !== null && (
              <span className="text-blu"> (Vgl. {hoverInfo.cmpDb.toFixed(1)} dB)</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Zeitreihen (Loudness, Energie, Korrelation) ---------------- */

export interface SeriesDef { data: Float32Array; step: number; color: string; label: string; fill?: boolean }

export function SeriesCanvas({ series, yMin, yMax, duration, lines, height = 155, playhead, onSeek }: {
  series: SeriesDef[]; yMin: number; yMax: number; duration: number;
  lines?: { y: number; label: string; color?: string }[];
  height?: number; playhead?: number; onSeek?: (t: number) => void;
}) {
  const ref = useCanvas((ctx, w, h) => {
    const col = C();
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, w, h);
    const yOf = (v: number) => h - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * h;
    ctx.strokeStyle = col.line;
    ctx.fillStyle = col.mut;
    ctx.font = "500 10.5px JetBrains Mono, monospace";
    ctx.lineWidth = 1;
    const stepY = (yMax - yMin) / 4;
    for (let v = yMin; v <= yMax + 0.001; v += stepY) {
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.fillText(v.toFixed(yMax - yMin <= 4 ? 1 : 0), 4, Math.max(11, y - 3));
    }
    if (duration > 0) {
      const tick = duration > 240 ? 60 : duration > 60 ? 15 : 5;
      for (let t = tick; t < duration; t += tick) {
        const x = (t / duration) * w;
        ctx.strokeStyle = `${col.line}99`;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        ctx.fillText(fmtClock(t), x + 3, h - 5);
      }
    }
    for (const l of lines ?? []) {
      ctx.strokeStyle = l.color ?? `${col.amber}88`;
      ctx.setLineDash([4, 4]);
      const y = yOf(l.y);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = l.color ?? col.amber;
      ctx.fillText(l.label, Math.max(40, w - ctx.measureText(l.label).width - 6), Math.max(11, y - 4));
    }
    for (const s of series) {
      if (!s.data.length) continue;
      ctx.beginPath();
      for (let i = 0; i < s.data.length; i++) {
        const x = duration > 0 ? ((i * s.step) / duration) * w : (i / s.data.length) * w;
        const y = yOf(s.data[i]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      if (s.fill) {
        ctx.save();
        const lastX = duration > 0 ? (((s.data.length - 1) * s.step) / duration) * w : w;
        ctx.lineTo(lastX, h); ctx.lineTo(0, h); ctx.closePath();
        ctx.fillStyle = s.color.startsWith("#") ? `${s.color}22` : s.color;
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        for (let i = 0; i < s.data.length; i++) {
          const x = duration > 0 ? ((i * s.step) / duration) * w : (i / s.data.length) * w;
          const y = yOf(s.data[i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = s.color; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (playhead !== undefined && duration > 0) {
      const px = (playhead / duration) * w;
      ctx.strokeStyle = col.ink; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    }
  }, [series, yMin, yMax, duration, lines, playhead]);
  return (
    <div className="w-full relative" style={{ height }}>
      <canvas ref={ref} className={`w-full h-full ${onSeek ? "cursor-crosshair" : ""}`}
        onPointerDown={(e) => {
          if (!onSeek || duration <= 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          onSeek(((e.clientX - rect.left) / rect.width) * duration);
        }}
        aria-label={tr("Zeitdiagramm")} />
    </div>
  );
}

/* ---------------- Gain Reduction ---------------- */

export function GrCanvas({ comp, lim, step, height = 94 }: { comp: Float32Array; lim: Float32Array; step: number; height?: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const col = C();
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, w, h);
    const yMax = 0, yMin = -24;
    const yOf = (v: number) => h - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * h;
    ctx.strokeStyle = col.line;
    ctx.font = "500 10.5px JetBrains Mono, monospace";
    ctx.fillStyle = col.mut;
    for (let db = 0; db >= -24; db -= 6) {
      const y = yOf(db);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.fillText(`${db} dB`, 4, Math.max(11, y - 3));
    }
    const drawGr = (data: Float32Array, color: string) => {
      if (!data.length) return;
      ctx.beginPath();
      ctx.moveTo(0, yOf(0));
      for (let i = 0; i < data.length; i++) {
        const x = (i / Math.max(1, data.length - 1)) * w;
        ctx.lineTo(x, yOf(-Math.abs(data[i])));
      }
      ctx.lineTo(w, yOf(0));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    drawGr(lim, `${col.rd}45`);
    drawGr(comp, `${col.amber}48`);
    ctx.strokeStyle = col.amber; ctx.lineWidth = 1.2;
    if (comp.length) {
      ctx.beginPath();
      for (let i = 0; i < comp.length; i++) {
        const x = (i / Math.max(1, comp.length - 1)) * w;
        const y = yOf(-Math.abs(comp[i]));
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    void step;
  }, [comp, lim, step]);
  return <div className="w-full" style={{ height }}><canvas ref={ref} className="w-full h-full" aria-label={tr("Gain-Reduction-Verlauf")} /></div>;
}

/* ---------------- Songstruktur-Timeline ---------------- */

const SEC_COLORS = ["#ffb454", "#3bd6c6", "#5aa7ff", "#ff6161", "#c8a2ff", "#46d68c"];

export function StructureTimeline({ sections, duration, playhead, onSelect, selected }: {
  sections: Section[]; duration: number; playhead: number;
  onSelect: (idx: number, time: number) => void; selected: number;
}) {
  const ref = useCanvas((ctx, w, h) => {
    const col = C();
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, w, h);
    sections.forEach((s, i) => {
      const x0 = (s.start / duration) * w;
      const x1 = (s.end / duration) * w;
      const c = SEC_COLORS[s.cluster % SEC_COLORS.length];
      ctx.fillStyle = i === selected ? c : `${c}48`;
      ctx.fillRect(x0 + 1, 4, Math.max(2, x1 - x0 - 2), h - 8);
      ctx.strokeStyle = i === selected ? col.ink : c;
      ctx.lineWidth = i === selected ? 1.6 : 1;
      ctx.strokeRect(x0 + 1, 4, Math.max(2, x1 - x0 - 2), h - 8);
      const label = s.label.replace("Abschnitt ", "");
      ctx.fillStyle = i === selected ? "#12161d" : col.ink;
      ctx.font = "bold 11px Instrument Sans, sans-serif";
      const tw = ctx.measureText(label).width;
      if (x1 - x0 > tw + 8) ctx.fillText(label, x0 + (x1 - x0 - tw) / 2, h / 2 + 4);
    });
    const px = playhead * w;
    ctx.strokeStyle = col.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
  }, [sections, duration, playhead, selected]);
  return (
    <div className="w-full relative" style={{ height: 46 }}>
      <canvas ref={ref} className="w-full h-full cursor-pointer"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const t = ((e.clientX - rect.left) / rect.width) * duration;
          const idx = sections.findIndex((s) => t >= s.start && t < s.end);
          onSelect(idx, t);
        }}
        aria-label={tr("Songstruktur-Timeline – Abschnitt anklicken")} />
    </div>
  );
}

/* ---------------- Chroma-Anzeige ---------------- */

export function ChromaBars({ chroma, keyPc }: { chroma: number[]; keyPc: number }) {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const max = Math.max(...chroma, 1e-9);
  return (
    <div className="flex items-end gap-1 h-22">
      {chroma.map((v, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div className="w-full bg-panel3 rounded-sm relative" style={{ height: 60 }}>
            <div className={`absolute bottom-0 left-0 right-0 rounded-sm transition-all ${i === keyPc ? "bg-amber" : "bg-teal/75"}`}
              style={{ height: `${(v / max) * 100}%` }} />
          </div>
          <span className={`num text-[10px] ${i === keyPc ? "text-amber font-bold" : "text-mut"}`}>{names[i]}</span>
        </div>
      ))}
    </div>
  );
}
