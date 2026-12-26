/**
 * CoverArt – generiert für jeden Track ein einzigartiges, deterministisches Cover
 * aus echten Audio-Eigenschaften: Farbpalette aus Helligkeit/Energie/Dur-Moll,
 * Spektral-Ring aus den 7 Bandenergien, Vinyl-Rille. Keine Zufallsbilder, keine KI.
 * Bei Wiedergabe rotiert die Scheibe und pulst auf echte Beat-/Energieereignisse.
 */
import { useEffect, useRef, useState } from "react";
import { BAND_DEFS } from "@/lib/audio/analysis";
import type { PlaylistTrack } from "@/lib/audio/djmix";
import { coverPalette } from "@/lib/audio/home";
import { masterBus } from "@/lib/audio/masterBus";
import { useApp } from "@/lib/store";
import { isReducedMotionPreferred } from "./theme";

/** Deterministischer 32-Bit-Hash für wiedererkennbare, track-individuelle Muster. */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function CoverArt({ track, size = 160, spinning = false, className = "", rounded = "rounded-xl" }: {
  track: PlaylistTrack;
  size?: number;
  spinning?: boolean;
  className?: string;
  rounded?: string;
}) {
  const app = useApp();
  const ref = useRef<HTMLCanvasElement>(null);
  /** Cover aus dem ID3-Tag (falls vorhanden) – wird nach dem Laden gezeichnet. */
  const [tagCover, setTagCover] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    setTagCover(null);
    const url = track.coverUrl;
    if (!url || typeof Image === "undefined") return;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => setTagCover(img);
    img.src = url;
    return () => { img.onload = null; };
  }, [track.coverUrl]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(size * dpr);
    if (cv.width !== px) { cv.width = px; cv.height = px; }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const pal = coverPalette(track);

    // Echtes Cover aus dem ID3-Tag: bildfüllend, mit dezentem Vinyl-Ring.
    if (tagCover && tagCover.width > 0 && tagCover.height > 0) {
      const scale = Math.max(size / tagCover.width, size / tagCover.height);
      const w = tagCover.width * scale, h = tagCover.height * scale;
      ctx.drawImage(tagCover, (size - w) / 2, (size - h) / 2, w, h);
      const shade = ctx.createLinearGradient(0, 0, 0, size);
      shade.addColorStop(0, "rgba(0,0,0,0.10)");
      shade.addColorStop(1, "rgba(0,0,0,0.42)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = Math.max(1, size * 0.006);
      ctx.beginPath(); ctx.arc(size / 2, size / 2, size * 0.47, 0, Math.PI * 2); ctx.stroke();
      return;
    }
    const cx = size / 2, cy = size / 2;
    const seed = hashStr(String(track.id ?? "") + String(track.name ?? ""));
    const rand = (k: number) => ((seed >>> (k % 24)) & 255) / 255;

    // Hintergrundverlauf
    const g = ctx.createLinearGradient(0, 0, size, size);
    const m = pal.bg.match(/hsl\([^)]+\)/g) ?? [];
    if (m.length >= 2 && m[0] && m[1]) { g.addColorStop(0, m[0]); g.addColorStop(1, m[1]); }
    else { g.addColorStop(0, "#1a2230"); g.addColorStop(1, "#0d1117"); }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Weiche Farbflächen (zwei überlagerte Ellipsen, track-individuell positioniert)
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = pal.a;
    ctx.beginPath();
    ctx.ellipse(cx + (rand(1) - 0.5) * size * 0.5, cy + (rand(2) - 0.5) * size * 0.5, size * 0.42, size * (0.26 + rand(3) * 0.2), rand(4) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = pal.b;
    ctx.beginPath();
    ctx.ellipse(cx + (rand(5) - 0.5) * size * 0.6, cy + (rand(6) - 0.5) * size * 0.6, size * 0.3, size * (0.18 + rand(7) * 0.18), rand(8) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Spektral-Ring: 7 Segmente proportional zu den echten Bandenergien
    const bands = track.spectrumBands;
    if (bands && bands.length === 7) {
      const r0 = size * 0.27;
      const seg = (Math.PI * 2) / 7;
      for (let i = 0; i < 7; i++) {
        const norm = Math.max(0.08, Math.min(1, bands[i]));
        const a0 = -Math.PI / 2 + i * seg + 0.04;
        const a1 = a0 + seg - 0.08;
        ctx.beginPath();
        ctx.arc(cx, cy, r0 + norm * size * 0.11, a0, a1);
        ctx.arc(cx, cy, r0, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? pal.a : pal.b;
        ctx.globalAlpha = 0.85;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Vinyl-Rille (konzentrische Kreise)
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    for (let r = size * 0.43; r < size * 0.7; r += size * 0.045) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }

    // Label (Mitte)
    ctx.fillStyle = "rgba(10,12,18,0.78)";
    ctx.beginPath(); ctx.arc(cx, cy, size * 0.19, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = pal.a; ctx.lineWidth = 2; ctx.stroke();
    // Tonart als Buchstabe im Label
    ctx.fillStyle = pal.ink;
    ctx.font = `700 ${Math.round(size * 0.15)}px Unbounded, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(track.keyName, cx, cy + size * 0.01);
  }, [track, size, tagCover]);

  // Live-Puls bei Wiedergabe: sanfte Skalierung auf echte Bass-Energie
  useEffect(() => {
    if (!spinning) return;
    const el = ref.current;
    if (!el) return;
    if (isReducedMotionPreferred(app.settings.motionMode)) return;
    let raf = 0;
    let scale = 1;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const f = masterBus.getVisualFrame();
      const target = 1 + Math.min(0.06, f.bass * 0.09);
      scale += (target - scale) * 0.18;
      el.style.setProperty("--pulse", scale.toFixed(4));
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.style.setProperty("--pulse", "1"); };
  }, [spinning, app.settings.motionMode]);

  return (
    <div
      className={`relative shrink-0 ${rounded} overflow-hidden shadow-[0_10px_30px_-12px_rgba(0,0,0,0.8)] ${className}`}
      style={{ width: size, height: size }}
      aria-label={`Cover von ${track.name}`}
      role="img"
    >
      <canvas
        ref={ref}
        className="w-full h-full"
        style={{
          transform: spinning ? "scale(var(--pulse, 1))" : undefined,
          transition: "transform 90ms linear",
        }}
      />
      {spinning && (
        <div className="absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/10 pointer-events-none" />
      )}
    </div>
  );
}

/** Kleine, runde Vinyl-Scheibe für Listen (rotiert bei Wiedergabe). */
export function MiniDisc({ track, playing, size = 40 }: { track: PlaylistTrack; playing: boolean; size?: number }) {
  const pal = coverPalette(track);
  return (
    <div
      className={`rounded-full shrink-0 flex items-center justify-center overflow-hidden ${playing ? "animate-[spin_6s_linear_infinite]" : ""}`}
      style={{
        width: size, height: size,
        background: track.coverUrl ? `center / cover no-repeat url(${track.coverUrl})` : pal.bg,
        boxShadow: `inset 0 0 0 ${Math.max(1, size * 0.04)}px rgba(0,0,0,0.5)`,
      }}
      aria-hidden
    >
      <div className="rounded-full flex items-center justify-center" style={{ width: size * 0.42, height: size * 0.42, background: "rgba(10,12,18,0.8)", border: `2px solid ${pal.a}` }}>
        <span className="font-display font-bold text-white" style={{ fontSize: size * 0.22 }}>{track.keyName}</span>
      </div>
    </div>
  );
}

/** Hilfsfunktion: Bandenergien aus Analysis → normierte 7er-Liste für Cover-Art. */
export function bandsFromAnalysis(bands: { db: number }[] | undefined): number[] | undefined {
  if (!bands || bands.length !== 7) return undefined;
  const max = Math.max(...bands.map((b) => b.db), -40);
  const min = Math.min(...bands.map((b) => b.db), -80);
  return bands.map((b) => (b.db - min) / Math.max(1e-6, max - min));
}

export { BAND_DEFS };
