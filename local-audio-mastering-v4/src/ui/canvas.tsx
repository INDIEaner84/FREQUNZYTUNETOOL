/** Canvas-Visualisierungen – alle auf Basis realer Analysedaten. */
import { useEffect, useRef, useState } from "react";
import type { Section } from "@/lib/audio/music";
import { resolveCanvasColor, withAlpha } from "./canvasColor";

/**
 * Theme-abhängige Canvas-Farben: werden bei jedem Draw LIVE aus den CSS-Variablen gelesen,
 * damit Diagramme beim Theme-Wechsel sofort mitziehen (inkl. erneutem Draw über das Theme-Event).
 */
function cssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const root = document.getElementById("root");
  const v = (root ? getComputedStyle(root).getPropertyValue(name).trim() : "")
    || getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}
function themeColors() {
  const amber = cssVar("--color-amber", "#ffb454");
  const blu = cssVar("--color-blu", "#5aa7ff");
  const teal = cssVar("--color-teal", "#3bd6c6");
  const rd = cssVar("--color-rd", "#ff6161");
  // Wichtig: Canvas kann weder var(...) noch color-mix(...) parsen → hier zu rgba(...) auflösen.
  return {
    amber, amberDim: withAlpha(amber, 0.35), amberFill: withAlpha(amber, 0.14),
    blue: blu, blueDim: withAlpha(blu, 0.3),
    teal, grn: cssVar("--color-grn", "#46d68c"), rd,
    rdFill: withAlpha(rd, 0.28),
    amberFill2: withAlpha(amber, 0.3),
    mut: cssVar("--color-mut", "#8d99ab"), line: cssVar("--color-line", "#2a3342"),
    grid: cssVar("--color-line", "#2a3342"),
    bg: cssVar("--color-panel", "#151a22"), ink: cssVar("--color-ink", "#e8edf4"),
    panel3: cssVar("--color-panel3", "#212a37"),
  };
}
/** Mutable Proxy für Kompatibilität: C.amber etc. liefert immer den aktuellen Theme-Wert. */
const C: Record<string, string> = {};
const C_KEYS = ["amber","amberDim","amberFill","blue","blueDim","teal","grn","rd","rdFill","amberFill2","mut","line","grid","bg","ink","panel3"] as const;
{
  const refresh = () => { const t = themeColors(); for (const k of C_KEYS) C[k] = (t as unknown as Record<string, string>)[k]; };
  refresh();
  if (typeof window !== "undefined") {
    window.addEventListener("muscal:theme", refresh as EventListener);
  }
}
/** Liefert die aktuelle Token-Farbe als konkreten Canvas-Wert (nie "var(...)"). */
const cx = (key: string): string => resolveCanvasColor(`var(--color-${key})`);
function rgbaOf(hex: string, alpha: number): string {
  // "#rrggbb" → rgba(); andere Formate (z. B. color-mix) werden unverändert zurückgegeben
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}
const SECTION_KEYS = ["amber", "teal", "blue", "rd", "violet", "grn"] as const;
const SECTION_FALLBACK: Record<string, string> = { amber: "#ffb454", teal: "#3bd6c6", blue: "#5aa7ff", rd: "#ff6161", violet: "#c8a2ff", grn: "#46d68c" };
function sectionColor(i: number): string {
  const key = SECTION_KEYS[i % SECTION_KEYS.length];
  const v = cssVar(`--color-${key}`, SECTION_FALLBACK[key]);
  return v;
}

/** Zählt Theme-Wechsel, damit alle Canvas-Diagramme mit den neuen Theme-Farben neu zeichnen. */
function useThemeRevision(): number {
  const [rev, setRev] = useState(0);
  useEffect(() => {
    const onTheme = () => setRev((r) => r + 1);
    window.addEventListener("muscal:theme", onTheme);
    return () => window.removeEventListener("muscal:theme", onTheme);
  }, []);
  return rev;
}

function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rev = useThemeRevision();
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
  }, [...deps, rev]);
  return ref;
}

const fmtClock = (s: number) => {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, "0")}`;
};

/* ---------------- Wellenform ---------------- */

export function WaveformCanvas({ peaks, playhead, height = 120, color = C.amber, sections, onSeek, duration, markers }: {
  peaks: { min: Float32Array; max: Float32Array };
  playhead: number; // 0..1
  height?: number;
  color?: string;
  sections?: Section[];
  duration?: number;
  markers?: number[];
  onSeek?: (frac: number) => void;
}) {
  const ref = useCanvas((ctx, w, h) => {
    const fillColor = resolveCanvasColor(color, cx("amber"));
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const mid = h / 2;
    // Abschnitts-Hintergründe
    if (sections && duration) {
      const palette = ["rgba(255,180,84,0.06)", "rgba(59,214,198,0.06)", "rgba(90,167,255,0.07)", "rgba(255,97,97,0.05)"];
      sections.forEach((s) => {
        ctx.fillStyle = palette[s.cluster % palette.length];
        ctx.fillRect((s.start / duration) * w, 0, ((s.end - s.start) / duration) * w, h);
      });
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 1;
      sections.forEach((s) => {
        ctx.beginPath();
        ctx.moveTo((s.start / duration) * w, 0);
        ctx.lineTo((s.start / duration) * w, h);
        ctx.stroke();
      });
    }
    // Mittellinie
    ctx.strokeStyle = C.line;
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
    // Peaks
    const n = peaks.min.length;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, fillColor);
    grad.addColorStop(0.5, withAlpha(fillColor, 0.85));
    grad.addColorStop(1, fillColor);
    ctx.fillStyle = grad;
    const colW = w / n;
    for (let i = 0; i < n; i++) {
      const y1 = mid - peaks.max[i] * (mid - 2);
      const y2 = mid - peaks.min[i] * (mid - 2);
      ctx.fillRect(i * colW, y1, Math.max(0.6, colW - 0.35), Math.max(1, y2 - y1));
    }
    // Marker (z. B. Onsets/Befunde)
    if (markers && duration) {
      ctx.fillStyle = "rgba(90,167,255,0.8)";
      for (const m of markers) ctx.fillRect((m / duration) * w - 0.5, 0, 1, 5);
    }
    // Playhead
    const px = Math.min(1, Math.max(0, playhead)) * w;
    ctx.strokeStyle = C.amber;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    ctx.fillStyle = C.amber;
    ctx.beginPath(); ctx.moveTo(px - 4, 0); ctx.lineTo(px + 4, 0); ctx.lineTo(px, 6); ctx.closePath(); ctx.fill();
  }, [peaks, playhead, sections, duration, markers, color]);

  const handle = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onSeek) return;
    const rect = e.currentTarget.getBoundingClientRect();
    onSeek(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)));
  };
  const dragging = useRef(false);
  return (
    <div className="relative w-full" style={{ height }}>
      <canvas ref={ref} className={`w-full h-full ${onSeek ? "cursor-crosshair" : ""}`}
        onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); handle(e); }}
        onPointerMove={(e) => { if (dragging.current) handle(e); }}
        onPointerUp={() => { dragging.current = false; }}
        aria-label="Wellenform – klicken zum Positionieren" role="slider" aria-valuenow={Math.round(playhead * 100)} />
      {duration !== undefined && (
        <div className="absolute bottom-1 right-2 num text-[10px] text-mut bg-bg/70 px-1 rounded">{fmtClock(playhead * duration)}</div>
      )}
    </div>
  );
}

/* ---------------- Spektrum (logarithmische Frequenzachse) ---------------- */

const FREQS = [30, 60, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export function SpectrumCanvas({ spectrumDb, nyquist, compareDb, height = 170 }: {
  spectrumDb: Float32Array; nyquist: number; compareDb?: Float32Array | null; height?: number;
}) {
  const ref = useCanvas((ctx, w, h) => {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
    const yMin = -90, yMax = 0;
    const fMin = 20, fMax = Math.min(20000, nyquist);
    const xOf = (f: number) => (Math.log10(f / fMin) / Math.log10(fMax / fMin)) * w;
    const yOf = (db: number) => h - ((Math.max(yMin, Math.min(yMax, db)) - yMin) / (yMax - yMin)) * h;
    // Gitter
    ctx.strokeStyle = C.line; ctx.fillStyle = C.mut; ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"; ctx.lineWidth = 1;
    for (const f of FREQS) {
      if (f > fMax) continue;
      const x = xOf(f);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x + 3, h - 4);
    }
    for (let db = 0; db >= -90; db -= 15) {
      const y = yOf(db);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.fillText(`${db}`, 3, y - 3);
    }
    const drawCurve = (data: Float32Array, stroke: string, fill: string | null) => {
      ctx.beginPath();
      let started = false;
      for (let px = 0; px <= w; px += 1) {
        const f = fMin * Math.pow(fMax / fMin, px / w);
        const bin = Math.min(data.length - 1, Math.round((f / nyquist) * (data.length - 1)));
        // Glättung über Nachbar-Bins
        let v = data[bin], cnt = 1;
        for (let k = 1; k <= 3; k++) {
          if (bin + k < data.length) { v += data[bin + k]; cnt++; }
          if (bin - k >= 0) { v += data[bin - k]; cnt++; }
        }
        const db = v / cnt;
        const y = yOf(db);
        if (!started) { ctx.moveTo(px, y); started = true; } else ctx.lineTo(px, y);
      }
      if (fill) {
        ctx.save();
        ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        ctx.restore();
        ctx.beginPath();
        started = false;
        for (let px = 0; px <= w; px += 1) {
          const f = fMin * Math.pow(fMax / fMin, px / w);
          const bin = Math.min(data.length - 1, Math.round((f / nyquist) * (data.length - 1)));
          const y = yOf(data[bin]);
          if (!started) { ctx.moveTo(px, y); started = true; } else ctx.lineTo(px, y);
        }
      }
      ctx.strokeStyle = stroke; ctx.lineWidth = 1.4; ctx.stroke();
    };
    if (compareDb && compareDb.length) drawCurve(compareDb, C.blue, null);
    if (spectrumDb.length) drawCurve(spectrumDb, C.amber, C.amberFill);
  }, [spectrumDb, nyquist, compareDb]);
  return <div className="w-full" style={{ height }}><canvas ref={ref} className="w-full h-full" aria-label="Frequenzspektrum" /></div>;
}

/* ---------------- Zeitreihen (Loudness, Energie) ---------------- */

export interface SeriesDef { data: Float32Array; step: number; color: string; label: string; fill?: boolean }

export function SeriesCanvas({ series, yMin, yMax, duration, lines, height = 150, playhead, onSeek }: {
  series: SeriesDef[]; yMin: number; yMax: number; duration: number;
  lines?: { y: number; label: string; color?: string }[];
  height?: number; playhead?: number; onSeek?: (t: number) => void;
}) {
  const ref = useCanvas((ctx, w, h) => {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
    const yOf = (v: number) => h - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * h;
    ctx.strokeStyle = C.line; ctx.fillStyle = C.mut; ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"; ctx.lineWidth = 1;
    const stepY = (yMax - yMin) / 4;
    for (let v = yMin; v <= yMax + 0.001; v += stepY) {
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.fillText(v.toFixed(0), 3, y - 3);
    }
    if (duration > 0) {
      const tick = duration > 240 ? 60 : duration > 60 ? 15 : 5;
      for (let t = tick; t < duration; t += tick) {
        const x = (t / duration) * w;
        ctx.strokeStyle = rgbaOf(C.grid, 0.6);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        ctx.fillText(fmtClock(t), x + 3, h - 4);
      }
    }
    for (const l of lines ?? []) {
      const lc = l.color ? resolveCanvasColor(l.color) : withAlpha(cx("amber"), 0.5);
      ctx.strokeStyle = lc;
      ctx.setLineDash([4, 4]);
      const y = yOf(l.y);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = lc;
      ctx.fillText(l.label, w - ctx.measureText(l.label).width - 4, y - 3);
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
        ctx.fillStyle = withAlpha(resolveCanvasColor(s.color), 0.12);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        for (let i = 0; i < s.data.length; i++) {
          const x = duration > 0 ? ((i * s.step) / duration) * w : (i / s.data.length) * w;
          const y = yOf(s.data[i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = resolveCanvasColor(s.color); ctx.lineWidth = 1.3; ctx.stroke();
    }
    if (playhead !== undefined && duration > 0) {
      const px = (playhead / duration) * w;
      ctx.strokeStyle = C.amber; ctx.lineWidth = 1.5;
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
        aria-label="Zeitdiagramm" />
    </div>
  );
}

/* ---------------- Gain Reduction ---------------- */

export function GrCanvas({ comp, lim, step, height = 90 }: { comp: Float32Array; lim: Float32Array; step: number; height?: number }) {
  const ref = useCanvas((ctx, w, h) => {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
    const yMax = 0, yMin = -24;
    const yOf = (v: number) => h - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * h;
    ctx.strokeStyle = C.line; ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"; ctx.fillStyle = C.mut;
    for (let db = 0; db >= -24; db -= 6) {
      const y = yOf(db);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.fillText(`${db}`, 3, y - 2);
    }
    const drawGr = (data: Float32Array, color: string) => {
      if (!data.length) return;
      ctx.beginPath();
      ctx.moveTo(0, yOf(0));
      for (let i = 0; i < data.length; i++) {
        const x = (i / (data.length - 1)) * w;
        ctx.lineTo(x, yOf(-Math.abs(data[i])));
      }
      ctx.lineTo(w, yOf(0));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    drawGr(lim, C.rdFill);
    drawGr(comp, C.amberFill2);
    ctx.strokeStyle = C.amber; ctx.lineWidth = 1;
    if (comp.length) {
      ctx.beginPath();
      for (let i = 0; i < comp.length; i++) {
        const x = (i / (comp.length - 1)) * w;
        const y = yOf(-Math.abs(comp[i]));
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    void step;
  }, [comp, lim, step]);
  return <div className="w-full" style={{ height }}><canvas ref={ref} className="w-full h-full" aria-label="Gain-Reduction-Verlauf" /></div>;
}

/* ---------------- Songstruktur-Timeline ---------------- */

const SEC_COLORS = [0, 1, 2, 3, 4, 5].map(sectionColor);

export function StructureTimeline({ sections, duration, playhead, onSelect, selected }: {
  sections: Section[]; duration: number; playhead: number;
  onSelect: (idx: number, time: number) => void; selected: number;
}) {
  const ref = useCanvas((ctx, w, h) => {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
    sections.forEach((s, i) => {
      const x0 = (s.start / duration) * w;
      const x1 = (s.end / duration) * w;
      const col = SEC_COLORS[s.cluster % SEC_COLORS.length];
      ctx.fillStyle = i === selected ? col : `${col}55`;
      ctx.fillRect(x0 + 1, 4, Math.max(2, x1 - x0 - 2), h - 8);
      ctx.strokeStyle = i === selected ? "#e8edf4" : col;
      ctx.lineWidth = i === selected ? 1.5 : 1;
      ctx.strokeRect(x0 + 1, 4, Math.max(2, x1 - x0 - 2), h - 8);
      const label = s.label.replace("Abschnitt ", "");
      ctx.fillStyle = i === selected ? "#12161d" : col;
      ctx.font = "bold 11px Space Grotesk, sans-serif";
      const tw = ctx.measureText(label).width;
      if (x1 - x0 > tw + 8) ctx.fillText(label, x0 + (x1 - x0 - tw) / 2, h / 2 + 4);
    });
    const px = (playhead / duration) * w;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
  }, [sections, duration, playhead, selected]);
  return (
    <div className="w-full relative" style={{ height: 44 }}>
      <canvas ref={ref} className="w-full h-full cursor-pointer"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const t = ((e.clientX - rect.left) / rect.width) * duration;
          const idx = sections.findIndex((s) => t >= s.start && t < s.end);
          onSelect(idx, t);
        }}
        aria-label="Songstruktur-Timeline – Abschnitt anklicken" />
    </div>
  );
}

/* ---------------- Chroma-Anzeige ---------------- */

export function ChromaBars({ chroma, keyPc }: { chroma: number[]; keyPc: number }) {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const max = Math.max(...chroma, 1e-9);
  return (
    <div className="flex items-end gap-1 h-20">
      {chroma.map((v, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div className="w-full bg-panel3 rounded-sm relative" style={{ height: 56 }}>
            <div className={`absolute bottom-0 left-0 right-0 rounded-sm ${i === keyPc ? "bg-amber" : "bg-teal/70"}`}
              style={{ height: `${(v / max) * 100}%` }} />
          </div>
          <span className={`num text-[9px] ${i === keyPc ? "text-amber font-bold" : "text-mut"}`}>{names[i]}</span>
        </div>
      ))}
    </div>
  );
}
