/**
 * Visuelle Musikreaktion – 100 % echte Audio-Daten aus dem Unified Master Bus:
 *  - Echtzeit-FFT-Frequenzspektrum
 *  - Bass / Mitten / Höhen Aktivitätsanzeigen (25–250 Hz, 250–2500 Hz, 2,5–16 kHz)
 *  - Party-Safe Limiter-Aktivität & Clip-Warnung
 *  - Deck-Wellenform mit synchronisiertem Playhead, Beat-Grid & Loop-Bereich
 */
import { useEffect, useRef } from "react";
import { masterBus } from "@/lib/audio/masterBus";
import { Term } from "./tooltip";

function cssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
/** "#rrggbb" + Alpha → rgba(); andere Formate bleiben unverändert. */
function colorAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})` : hex;
}

export function LiveReactionPanel({ compact = false }: { compact?: boolean }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const bassBarRef = useRef<HTMLDivElement>(null);
  const midBarRef = useRef<HTMLDivElement>(null);
  const highBarRef = useRef<HTMLDivElement>(null);
  const limTextRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    let smoothBass = 0, smoothMid = 0, smoothHigh = 0;

    const render = () => {
      raf = requestAnimationFrame(render);
      const frame = masterBus.getVisualFrame();
      smoothBass = frame.bass > smoothBass ? frame.bass : smoothBass * 0.88;
      smoothMid = frame.mid > smoothMid ? frame.mid : smoothMid * 0.88;
      smoothHigh = frame.high > smoothHigh ? frame.high : smoothHigh * 0.88;

      if (bassBarRef.current) bassBarRef.current.style.width = `${Math.round(smoothBass * 100)}%`;
      if (midBarRef.current) midBarRef.current.style.width = `${Math.round(smoothMid * 100)}%`;
      if (highBarRef.current) highBarRef.current.style.width = `${Math.round(smoothHigh * 100)}%`;
      if (limTextRef.current) {
        limTextRef.current.textContent = frame.limitingDb > 0.2
          ? `Limiter −${frame.limitingDb.toFixed(1)} dB`
          : frame.clip ? "PEAK!" : "Safe";
      }

      const cv = cvRef.current;
      if (!cv) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = cv.parentElement?.clientWidth ?? 320;
      const h = compact ? 54 : 84;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = cssVar("--color-panel", "#151a22");
      ctx.fillRect(0, 0, w, h);

      // Dezente Rasterlinien
      ctx.strokeStyle = cssVar("--color-line", "#2a3342");
      ctx.lineWidth = 1;
      for (let g = 1; g < 4; g++) {
        const y = (h / 4) * g;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      // Logarithmisch gruppierte Echtzeit-Spektrumbalken (48 Bänder)
      const bars = 48;
      const bins = frame.spectrum;
      const gap = 2;
      const bw = Math.max(2, (w - gap * (bars + 1)) / bars);
      for (let i = 0; i < bars; i++) {
        const t0 = Math.pow(bins.length - 1, i / bars);
        const t1 = Math.pow(bins.length - 1, (i + 1) / bars);
        const b0 = Math.max(1, Math.floor(t0));
        const b1 = Math.min(bins.length - 1, Math.max(b0, Math.ceil(t1)));
        let peak = 0;
        for (let b = b0; b <= b1; b++) if (bins[b] > peak) peak = bins[b];
        const norm = peak / 255;
        const bh = Math.max(2, norm * (h - 6));
        const x = gap + i * (bw + gap);
        const y = h - bh;
        // Farbcodierung nach echtem Frequenzband: Bass amber, Mid teal, High blue
        const color = i < 14 ? cssVar("--color-amber", "#ffb454") : i < 32 ? cssVar("--color-teal", "#3bd6c6") : cssVar("--color-blu", "#5aa7ff");
        ctx.fillStyle = norm > 0.02 ? color : cssVar("--color-panel3", "#212a37");
        ctx.fillRect(x, y, bw, bh);
      }
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [compact]);

  return (
    <div className="rounded-lg border border-line bg-panel overflow-hidden">
      <div className="flex items-center justify-between px-3 h-7 border-b border-line text-[10px]">
        <span className="font-display font-semibold uppercase tracking-[0.14em] text-mut">
          <Term id="fft">Live-Spektrum & Band-Aktivität</Term>
        </span>
        <span ref={limTextRef} className="num text-[10px] text-grn">Safe</span>
      </div>
      <div className="p-2.5 grid gap-2">
        <div className="w-full rounded overflow-hidden border border-line/70" style={{ height: compact ? 54 : 84 }}>
          <canvas ref={cvRef} className="w-full h-full" aria-label="Echtzeit-Frequenzspektrum" />
        </div>
        <div className="grid grid-cols-3 gap-2 text-[10px]">
          <div className="grid gap-1">
            <div className="flex justify-between text-mut"><span><Term id="bass">Bass</Term></span><span className="num text-[9px] text-dim">25–250 Hz</span></div>
            <div className="h-1.5 rounded-full bg-panel3 overflow-hidden">
              <div ref={bassBarRef} className="h-full rounded-full bg-amber transition-[width] duration-75" style={{ width: "0%" }} />
            </div>
          </div>
          <div className="grid gap-1">
            <div className="flex justify-between text-mut"><span><Term id="mids">Mitten</Term></span><span className="num text-[9px] text-dim">250–2,5k</span></div>
            <div className="h-1.5 rounded-full bg-panel3 overflow-hidden">
              <div ref={midBarRef} className="h-full rounded-full bg-teal transition-[width] duration-75" style={{ width: "0%" }} />
            </div>
          </div>
          <div className="grid gap-1">
            <div className="flex justify-between text-mut"><span><Term id="treble">Höhen</Term></span><span className="num text-[9px] text-dim">2,5–16k</span></div>
            <div className="h-1.5 rounded-full bg-panel3 overflow-hidden">
              <div ref={highBarRef} className="h-full rounded-full bg-blu transition-[width] duration-75" style={{ width: "0%" }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Kompakte Deck-Wellenform mit Playhead, Loop-Zone und Klick-Sprung. */
export function DeckWaveform({
  peaks,
  duration,
  position,
  loopStart,
  loopEnd,
  color,
  onSeek,
}: {
  peaks: { min: Float32Array; max: Float32Array } | null;
  duration: number;
  position: number;
  loopStart: number;
  loopEnd: number;
  color: string;
  onSeek: (sec: number) => void;
}) {
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.parentElement?.clientWidth ?? 280;
    const h = 58;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = cssVar("--color-panel", "#151a22");
    ctx.fillRect(0, 0, w, h);

    const mid = h / 2;
    ctx.strokeStyle = cssVar("--color-line", "#2a3342");
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

    // Aktiver Loop-Bereich hervorgehoben
    if (duration > 0 && loopEnd > loopStart) {
      const lx0 = (loopStart / duration) * w;
      const lx1 = (loopEnd / duration) * w;
      ctx.fillStyle = colorAlpha(cssVar("--color-teal", "#3bd6c6"), 0.18);
      ctx.fillRect(lx0, 0, Math.max(2, lx1 - lx0), h);
      ctx.strokeStyle = cssVar("--color-teal", "#3bd6c6");
      ctx.strokeRect(lx0, 0.5, Math.max(2, lx1 - lx0), h - 1);
    }

    if (peaks && peaks.min.length > 0) {
      const n = peaks.min.length;
      const colW = w / n;
      const playFrac = duration > 0 ? position / duration : 0;
      for (let i = 0; i < n; i++) {
        const played = i / n <= playFrac;
        ctx.fillStyle = played ? color : colorAlpha(color, 0.4);
        const y1 = mid - peaks.max[i] * (mid - 3);
        const y2 = mid - peaks.min[i] * (mid - 3);
        ctx.fillRect(i * colW, y1, Math.max(0.7, colW - 0.25), Math.max(1.2, y2 - y1));
      }
    } else {
      ctx.fillStyle = cssVar("--color-dim", "#5c6778");
      ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillText("Kein Track geladen", 10, mid + 3);
    }

    if (duration > 0) {
      const px = Math.min(1, Math.max(0, position / duration)) * w;
      ctx.strokeStyle = cssVar("--color-ink", "#e8edf4");
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    }
  }, [peaks, duration, position, loopStart, loopEnd, color]);

  return (
    <div className="w-full rounded-md overflow-hidden border border-line cursor-crosshair" style={{ height: 58 }}
      onPointerDown={(e) => {
        if (duration <= 0) return;
        const r = e.currentTarget.getBoundingClientRect();
        onSeek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * duration);
      }}>
      <canvas ref={cvRef} className="w-full h-full" aria-label="Deck-Wellenform" />
    </div>
  );
}
