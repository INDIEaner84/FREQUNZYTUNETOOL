/**
 * Lebendige Umgebungs-Komponenten mit voller Reduced-Motion-Berücksichtigung:
 *  - AmbientBackdrop: dezente Theme-Glows, Filmkorn & Vignette
 *  - AudioHorizon: echtzeit-reaktives Spektrum-Band unter dem Header
 *  - EqBars: Logo-Equalizer, der ausschließlich bei aktiver Wiedergabe tanzt
 */
import { useEffect, useRef } from "react";
import { masterBus } from "@/lib/audio/masterBus";
import { useApp } from "@/lib/store";
import { isReducedMotionPreferred, tcolor } from "./theme";

export function AmbientBackdrop() {
  return (
    <div aria-hidden className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      <div className="orb orb-a" />
      <div className="orb orb-b" />
      <div className="orb orb-c" />
      <div className="noise-layer" />
      <div className="vignette" />
    </div>
  );
}

export function AudioHorizon({ height = 16 }: { height?: number }) {
  const app = useApp();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    let phase = 0;
    const reduced = isReducedMotionPreferred(app.settings.motionMode);

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const cv = ref.current;
      if (!cv) return;
      const parent = cv.parentElement;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = parent?.clientWidth ?? window.innerWidth;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(height * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(height * dpr);
      }
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, height);

      const frame = masterBus.getVisualFrame();
      const bins = frame.spectrum;
      const bars = 88;
      const gap = 2;
      const bw = Math.max(1.5, (w - gap * (bars + 1)) / bars);
      const mid = height / 2;
      if (!reduced) phase += frame.active ? 0.03 : 0.012;

      const cAmber = tcolor("amber");
      const cTeal = tcolor("teal");

      for (let i = 0; i < bars; i++) {
        const t = i / (bars - 1);
        const b0 = Math.max(1, Math.floor(Math.pow(bins.length - 1, t)));
        const b1 = Math.min(bins.length - 1, Math.max(b0, Math.ceil(Math.pow(bins.length - 1, (i + 1) / (bars - 1)))));
        let peak = 0;
        for (let b = b0; b <= b1; b++) if (bins[b] > peak) peak = bins[b];
        const level = peak / 255;

        const breath = frame.active || reduced ? 0 : (0.5 + 0.5 * Math.sin(phase * 2 + i * 0.22)) * 0.12;
        const h = Math.max(1, Math.max(level, breath) * (height - 3));
        const x = gap + i * (bw + gap);
        const grad = ctx.createLinearGradient(0, mid - h, 0, mid + h);
        grad.addColorStop(0, cAmber);
        grad.addColorStop(1, cTeal);
        ctx.globalAlpha = frame.active ? 0.3 + level * 0.7 : reduced ? 0.14 : 0.16 + breath;
        ctx.fillStyle = grad;
        ctx.fillRect(x, mid - h, bw, h * 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = tcolor("line2");
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, mid - 0.5, w, 1);
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [height, app.settings.motionMode, app.settings.theme]);

  return (
    <div className="w-full shrink-0 bg-transparent" style={{ height }} aria-hidden>
      <canvas ref={ref} className="w-full h-full opacity-90" />
    </div>
  );
}

export function EqBars({ playing, className = "" }: { playing: boolean; className?: string }) {
  return (
    <div className={`flex items-end gap-[2.5px] h-3.5 ${playing ? "" : "eq-paused"} ${className}`} aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="eq-bar h-full" style={{ animationDelay: `${i * 0.13}s`, animationDuration: `${0.75 + i * 0.12}s` }} />
      ))}
    </div>
  );
}
