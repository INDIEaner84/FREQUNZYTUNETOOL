/**
 * ThemeParticles – dezent animierter Hintergrund-Layer für Themes (Canvas, 0 externe Assets).
 * Varianten: "dust" (schwebende Staubpartikel), "rain" (fallende Glyphen wie Datenregen),
 *            "hex" (driftende Hexagon-Strukturen), "stars" (funkelnde Sterne mit Sternschnuppe).
 * Respektiert prefers-reduced-motion und pausiert, wenn der Tab nicht sichtbar ist.
 */
import { useEffect, useRef } from "react";

export type ParticleKind = "none" | "dust" | "rain" | "hex" | "stars";

const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉ0123456789ABCDEF<>[]{}/*+-".split("");

type P = { x: number; y: number; vx: number; vy: number; r: number; a: number; p: number; g?: string; len?: number };

export function ThemeParticles({ kind }: { kind: ParticleKind }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (kind === "none") return;
    const cv = ref.current;
    if (!cv) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = cv.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0, h = 0, dpr = 1;
    let colorA = "#ffb454", colorB = "#3bd6c6";
    let tick = 0;
    let running = true;
    let burst: { x: number; y: number; t0: number; life: number } | null = null;

    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      const fx = cs.getPropertyValue("--fx").trim();
      const fx2 = cs.getPropertyValue("--fx2").trim();
      if (fx) colorA = fx;
      if (fx2) colorB = fx2;
    };

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    /* ---- Partikel-Pools je Variante ---- */
    let particles: P[] = [];
    let glyphs: { col: number; y: number; speed: number; len: number; head: number }[] = [];
    let colW = 16;

    const initParticles = () => {
      particles = [];
      if (kind === "dust") {
        const n = Math.min(90, Math.max(36, Math.round((w * h) / 26000)));
        for (let i = 0; i < n; i++) particles.push({
          x: rand(0, w), y: rand(0, h), vx: rand(-0.08, 0.08), vy: rand(-0.22, -0.04),
          r: rand(0.7, 2.1), a: rand(0.12, 0.5), p: rand(0, Math.PI * 2),
        });
      } else if (kind === "hex") {
        const n = Math.min(34, Math.max(14, Math.round((w * h) / 60000)));
        for (let i = 0; i < n; i++) particles.push({
          x: rand(0, w), y: rand(0, h), vx: rand(-0.12, 0.12), vy: rand(-0.1, 0.1),
          r: rand(8, 26), a: rand(0.05, 0.16), p: rand(0, Math.PI * 2),
        });
      } else if (kind === "stars") {
        const n = Math.min(160, Math.max(60, Math.round((w * h) / 14000)));
        for (let i = 0; i < n; i++) particles.push({
          x: rand(0, w), y: rand(0, h * 0.86), vx: 0, vy: 0,
          r: rand(0.4, 1.5), a: rand(0.2, 0.9), p: rand(0, Math.PI * 2),
        });
      }
    };

    const initRain = () => {
      colW = Math.max(12, Math.min(20, Math.round(w / 90)));
      const cols = Math.ceil(w / colW);
      glyphs = [];
      for (let c = 0; c < cols; c++) {
        if (Math.random() < 0.42) glyphs.push({
          col: c, y: rand(-h, 0), speed: rand(1.1, 3.4), len: Math.round(rand(6, 18)), head: 0,
        });
      }
    };

    resize();
    readColors();
    initParticles();
    initRain();

    const drawDust = () => {
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy; p.p += 0.01;
        if (p.y < -8) { p.y = h + 8; p.x = rand(0, w); }
        if (p.x < -8) p.x = w + 8; else if (p.x > w + 8) p.x = -8;
        const tw = 0.65 + 0.35 * Math.sin(p.p * 1.7);
        ctx.beginPath();
        ctx.fillStyle = colorA;
        ctx.globalAlpha = p.a * tw;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const drawHex = () => {
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy; p.p += 0.004;
        if (p.x < -40) p.x = w + 40; else if (p.x > w + 40) p.x = -40;
        if (p.y < -40) p.y = h + 40; else if (p.y > h + 40) p.y = -40;
        ctx.strokeStyle = colorA;
        ctx.globalAlpha = p.a;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let z = 0; z < 6; z++) {
          const ang = (Math.PI / 3) * z + p.p;
          const px = p.x + p.r * Math.cos(ang), py = p.y + p.r * Math.sin(ang);
          if (z === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const drawStars = (now: number) => {
      for (const p of particles) {
        p.p += 0.02;
        const tw = 0.55 + 0.45 * Math.sin(p.p);
        ctx.fillStyle = p.r > 1.1 ? colorB : colorA;
        ctx.globalAlpha = Math.min(1, p.a * tw);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        if (p.r > 1.3 && tw > 0.85) {
          ctx.globalAlpha *= 0.35;
          ctx.fillRect(p.x - p.r * 3, p.y - 0.4, p.r * 6, 0.8);
          ctx.fillRect(p.x - 0.4, p.y - p.r * 3, 0.8, p.r *6);
        }
      }
      ctx.globalAlpha = 1;
      // sporadische Sternschnuppe
      if (!burst && Math.random() < 0.004) {
        burst = { x: rand(w * 0.1, w * 0.9), y: rand(0, h * 0.4), t0: now, life: 900 };
      }
      if (burst) {
        const t = (now - burst.t0) / burst.life;
        if (t >= 1) burst = null;
        else {
          const x = burst.x + t * 260, y = burst.y + t * 140;
          const grad = ctx.createLinearGradient(x - 70, y - 38, x, y);
          grad.addColorStop(0, "transparent");
          grad.addColorStop(1, colorB);
          ctx.strokeStyle = grad;
          ctx.globalAlpha = 0.8 * (1 - t);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - 70, y - 38);
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    };

    const drawRain = (dt: number) => {
      ctx.font = `${colW - 4}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textBaseline = "top";
      for (const g of glyphs) {
        g.y += g.speed * dt * 0.06;
        if (g.y - g.len * colW > h + 40) {
          g.y = rand(-h * 0.9, -colW * 2);
          g.speed = rand(1.1, 3.4);
          g.len = Math.round(rand(6, 18));
        }
        for (let i = 0; i < g.len; i++) {
          const gy = g.y - i * colW;
          if (gy < -colW || gy > h + colW) continue;
          const fade = 1 - i / g.len;
          ctx.globalAlpha = i === 0 ? 0.95 : 0.12 + 0.42 * fade;
          ctx.fillStyle = i === 0 ? "#ffffff" : (i % 5 === 0 ? colorB : colorA);
          const ch = GLYPHS[Math.floor((g.col * 31 + Math.floor((gy + tick * 0.5) / colW) * 17) % GLYPHS.length)];
          ctx.fillText(ch, g.col * colW, gy);
        }
      }
      ctx.globalAlpha = 1;
    };

    let last = performance.now();
    const frame = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(64, now - last);
      last = now;
      tick++;
      if (tick % 90 === 0) readColors();
      ctx.clearRect(0, 0, w, h);
      if (kind === "dust") drawDust();
      else if (kind === "hex") drawHex();
      else if (kind === "stars") drawStars(now);
      else if (kind === "rain") drawRain(dt);
    };

    const onResize = () => { resize(); initParticles(); initRain(); };
    const onVis = () => {
      if (document.hidden) { running = false; cancelAnimationFrame(raf); }
      else if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    };

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(frame);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [kind]);

  if (kind === "none") return null;
  return <canvas ref={ref} className="theme-particles" aria-hidden="true" />;
}
