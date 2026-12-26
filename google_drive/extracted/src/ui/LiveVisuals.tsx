/**
 * Visuelle Musikreaktion – 100 % echte Audio-Daten aus dem Unified Master Bus:
 *  - Echtzeit-FFT-Frequenzspektrum mit Peak-Hold-Caps
 *  - Bass / Mitten / Höhen Aktivitätsanzeigen (25–250 Hz, 250–2500 Hz, 2,5–16 kHz)
 *  - Party-Safe Limiter-Aktivität mit sanftem Glow bei Eingriff
 *  - Deck-Wellenform mit synchronisiertem Playhead & Loop-Bereich
 */
import { useCallback, useEffect, useRef } from "react";
import { waveformView, viewSeekSec } from "@/lib/audio/deckFeatures";
import { masterBus } from "@/lib/audio/masterBus";
import { useApp } from "@/lib/store";
import { isReducedMotionPreferred, tcolor } from "./theme";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

export function LiveReactionPanel({ compact = false }: { compact?: boolean }) {
  const app = useApp();
  const cvRef = useRef<HTMLCanvasElement>(null);
  const bassBarRef = useRef<HTMLDivElement>(null);
  const midBarRef = useRef<HTMLDivElement>(null);
  const highBarRef = useRef<HTMLDivElement>(null);
  const limBadgeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    let smoothBass = 0, smoothMid = 0, smoothHigh = 0;
    const bars = 48;
    const peakHold = new Float32Array(bars);
    const reduced = isReducedMotionPreferred(app.settings.motionMode);

    const render = () => {
      raf = requestAnimationFrame(render);
      const frame = masterBus.getVisualFrame();
      smoothBass = frame.bass > smoothBass ? frame.bass : smoothBass * 0.88;
      smoothMid = frame.mid > smoothMid ? frame.mid : smoothMid * 0.88;
      smoothHigh = frame.high > smoothHigh ? frame.high : smoothHigh * 0.88;

      if (bassBarRef.current) bassBarRef.current.style.width = `${Math.round(smoothBass * 100)}%`;
      if (midBarRef.current) midBarRef.current.style.width = `${Math.round(smoothMid * 100)}%`;
      if (highBarRef.current) highBarRef.current.style.width = `${Math.round(smoothHigh * 100)}%`;

      if (limBadgeRef.current) {
        if (frame.clip) {
          limBadgeRef.current.textContent = "▲ PEAK";
          limBadgeRef.current.className = "num text-[10px] px-1.5 py-px rounded border border-rd bg-rd/20 text-rd font-bold";
        } else if (frame.limitingDb > 0.2) {
          limBadgeRef.current.textContent = `Limiter −${frame.limitingDb.toFixed(1)} dB`;
          limBadgeRef.current.className = "num text-[10px] px-1.5 py-px rounded border border-amber bg-amber/20 text-amber font-semibold";
        } else {
          limBadgeRef.current.textContent = "✓ Safe";
          limBadgeRef.current.className = "num text-[10px] px-1.5 py-px rounded border border-grn/40 bg-grn/10 text-grn";
        }
      }

      const cv = cvRef.current;
      if (!cv) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = cv.parentElement?.clientWidth ?? 320;
      const h = compact ? 56 : 88;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = tcolor("bg");
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = tcolor("line");
      ctx.lineWidth = 1;
      for (let g = 1; g < 4; g++) {
        const y = (h / 4) * g;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      const bins = frame.spectrum;
      const gap = 2;
      const bw = Math.max(2, (w - gap * (bars + 1)) / bars);
      const inkCol = tcolor("ink");

      for (let i = 0; i < bars; i++) {
        const t0 = Math.pow(bins.length - 1, i / bars);
        const t1 = Math.pow(bins.length - 1, (i + 1) / bars);
        const b0 = Math.max(1, Math.floor(t0));
        const b1 = Math.min(bins.length - 1, Math.max(b0, Math.ceil(t1)));
        let peak = 0;
        for (let b = b0; b <= b1; b++) if (bins[b] > peak) peak = bins[b];
        const norm = peak / 255;

        if (norm >= peakHold[i]) peakHold[i] = norm;
        else peakHold[i] = Math.max(0, peakHold[i] - (reduced ? 0.04 : 0.008));

        const bh = Math.max(2, norm * (h - 8));
        const x = gap + i * (bw + gap);
        const y = h - bh;
        const color = i < 14 ? tcolor("amber") : i < 32 ? tcolor("teal") : tcolor("blu");
        ctx.fillStyle = norm > 0.02 ? color : tcolor("panel3");
        ctx.fillRect(x, y, bw, bh);

        // Peak-Hold-Cap (wie bei professionellen Hardware-Analyzern)
        if (peakHold[i] > 0.04) {
          const py = Math.max(1, h - peakHold[i] * (h - 8) - 2);
          ctx.fillStyle = inkCol;
          ctx.fillRect(x, py, bw, 1.5);
        }
      }
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [compact, app.settings.motionMode, app.settings.theme]);

  return (
    <div className="rounded-lg border border-line bg-panel/92 overflow-hidden">
      <div className="flex items-center justify-between px-3 h-8 border-b border-line text-[10px]">
        <span className="font-display font-semibold uppercase tracking-[0.13em] text-mut">
          <Term id="fft">{tr("Live-Spektrum & Peak-Hold")}</Term>
        </span>
        <span ref={limBadgeRef} className="num text-[10px] px-1.5 py-px rounded border border-grn/40 bg-grn/10 text-grn">{tr("✓ Safe")}</span>
      </div>
      <div className="p-2.5 grid gap-2">
        <div className="w-full rounded overflow-hidden border border-line/70" style={{ height: compact ? 56 : 88 }}>
          <canvas ref={cvRef} className="w-full h-full" aria-label={tr("Echtzeit-Frequenzspektrum mit Peak-Hold")} />
        </div>
        <div className="grid grid-cols-3 gap-2 text-[10.5px]">
          <div className="grid gap-1">
            <div className="flex justify-between text-mut"><span><Term id="bass">{tr("Bass")}</Term></span><span className="num text-[9.5px] text-dim">{tr("25–250 Hz")}</span></div>
            <div className="h-1.5 rounded-full bg-panel3 overflow-hidden">
              <div ref={bassBarRef} className="h-full rounded-full bg-amber transition-[width] duration-75" style={{ width: "0%" }} />
            </div>
          </div>
          <div className="grid gap-1">
            <div className="flex justify-between text-mut"><span><Term id="mids">{tr("Mitten")}</Term></span><span className="num text-[9.5px] text-dim">{tr("250–2,5k")}</span></div>
            <div className="h-1.5 rounded-full bg-panel3 overflow-hidden">
              <div ref={midBarRef} className="h-full rounded-full bg-teal transition-[width] duration-75" style={{ width: "0%" }} />
            </div>
          </div>
          <div className="grid gap-1">
            <div className="flex justify-between text-mut"><span><Term id="treble">{tr("Höhen")}</Term></span><span className="num text-[9.5px] text-dim">{tr("2,5–16k")}</span></div>
            <div className="h-1.5 rounded-full bg-panel3 overflow-hidden">
              <div ref={highBarRef} className="h-full rounded-full bg-blu transition-[width] duration-75" style={{ width: "0%" }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Kompakte Deck-Wellenform mit Playhead, Loop-Zone und Klick-Sprung.
 *
 * Der Playhead läuft über `getPosition()` in einem rAF-Loop direkt aufs Canvas,
 * damit die Bewegung nicht an React-Re-Renders (Store-Ticks) hängt. Der
 * `position`-Prop bleibt als Fallback für Aufrufer ohne Live-Getter.
 */
export function DeckWaveform({
  peaks,
  duration,
  position,
  loopStart,
  loopEnd,
  color,
  onSeek,
  getPosition,
  zoom = 1,
}: {
  peaks: { min: Float32Array; max: Float32Array } | null;
  duration: number;
  position: number;
  loopStart: number;
  loopEnd: number;
  color: string;
  onSeek: (sec: number) => void;
  /** Live-Position in Sekunden (rAF-Playhead, löst kein Re-Render aus). */
  getPosition?: () => number;
  /** Zoomstufe 1–16 (playhead-zentriert, präzises Seeking in der Ansicht). */
  zoom?: number;
}) {
  const cvRef = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(
    (pos: number) => {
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
      ctx.fillStyle = tcolor("bg");
      ctx.fillRect(0, 0, w, h);

      const mid = h / 2;
      ctx.strokeStyle = tcolor("line");
      ctx.beginPath();
      ctx.moveTo(0, mid);
      ctx.lineTo(w, mid);
      ctx.stroke();

      // View-Fenster: zoom 1 = ganze Wellenform, > 1 playhead-zentriert.
      const view = waveformView(duration, pos, zoom);
      const span = Math.max(1e-6, view.endSec - view.startSec);
      const xOf = (sec: number) => Math.max(-4, Math.min(w + 4, ((sec - view.startSec) / span) * w));
      const viewFrac = duration > 0 ? span / duration : 1;

      if (duration > 0 && loopEnd > loopStart) {
        const x0 = Math.max(0, Math.min(w, xOf(loopStart)));
        const x1 = Math.max(0, Math.min(w, xOf(loopEnd)));
        ctx.fillStyle = `${tcolor("teal")}2e`;
        ctx.fillRect(x0, 0, Math.max(2, x1 - x0), h);
        ctx.strokeStyle = tcolor("teal");
        ctx.strokeRect(x0, 0.5, Math.max(2, x1 - x0), h - 1);
      }

      if (peaks && peaks.min.length > 0) {
        const n = peaks.min.length;
        const colW = w / (n * Math.max(viewFrac, 1e-6));
        for (let i = 0; i < n; i++) {
          const sec = ((i + 0.5) / n) * duration;
          if (sec < view.startSec || sec > view.endSec) continue;
          const played = sec <= pos;
          ctx.fillStyle = played ? color : `${color}66`;
          const y1 = mid - peaks.max[i] * (mid - 3);
          const y2 = mid - peaks.min[i] * (mid - 3);
          ctx.fillRect(xOf(sec) - colW / 2, y1, Math.max(0.7, colW - 0.25), Math.max(1.2, y2 - y1));
        }
      } else {
        ctx.fillStyle = tcolor("dim");
        ctx.font = "10.5px JetBrains Mono, monospace";
        ctx.fillText(tr("Kein Track geladen"), 10, mid + 3);
      }

      if (duration > 0) {
        const px = Math.max(0, Math.min(w, xOf(pos)));
        ctx.strokeStyle = tcolor("ink");
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.stroke();
      }
    },
    [peaks, duration, loopStart, loopEnd, color, zoom],
  );

  // Statischer Fallback: Zeichnen bei Prop-Änderungen.
  useEffect(() => {
    draw(position);
  }, [draw, position]);

  // Live: ~30 fps direkt aufs Canvas, ohne React-State.
  useEffect(() => {
    if (!getPosition) return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 33) return;
      last = t;
      draw(getPosition());
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw, getPosition]);

  return (
    <div
      className="w-full rounded-md overflow-hidden border border-line cursor-crosshair"
      style={{ height: 58 }}
      onPointerDown={(e) => {
        if (duration <= 0) return;
        const r = e.currentTarget.getBoundingClientRect();
        const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        onSeek(viewSeekSec(waveformView(duration, position, zoom), frac));
      }}
    >
      <canvas ref={cvRef} className="w-full h-full" aria-label={tr("Deck-Wellenform")} />
    </div>
  );
}
