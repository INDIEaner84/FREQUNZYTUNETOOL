/**
 * ThemePicker – Theme-Auswahl mit Live-Vorschau für das ganze Studio.
 * - Karten mit Mini-Mockup (Fenster, Sidebar, Fader, Spektrum-Balken, LED) in den echten Theme-Farben
 * - „Übernehmen“ legt das Theme sofort & persistent fest; „Vorschau“ zeigt es temporär beim Hovern
 * - Pfeiltasten/Enter für Tastaturbedienung, respektiert prefers-reduced-motion
 */
import { useEffect, useState } from "react";
import { applyTheme, resolveTheme, THEMES, THEME_LIST, type ThemeId } from "@/lib/themes";
import { setTheme, useApp } from "@/lib/store";
import { Icon } from "./components";

function MiniPreview({ id, swatch }: { id: ThemeId; swatch: [string, string, string, string] }) {
  const [bg, panel, a, b] = swatch;
  const fx = THEMES_FX[id];
  const bars = [38, 62, 46, 78, 54, 92, 44, 70, 58, 84, 36, 66];
  return (
    <div className="theme-mini relative w-full h-[92px] rounded-md overflow-hidden border border-white/10" style={{ background: bg }}>
      {/* Grid-Boden */}
      {fx.grid && (
        <div className="absolute inset-x-0 bottom-0 h-9 opacity-50"
          style={{
            background: `linear-gradient(to top, ${a}55, transparent), repeating-linear-gradient(to right, ${a}44 0 1px, transparent 1px 14px), repeating-linear-gradient(to bottom, ${a}33 0 1px, transparent 1px 9px)`,
            transform: "perspective(90px) rotateX(52deg) scale(1.5)", transformOrigin: "bottom",
          }} />
      )}
      {/* Glow */}
      {fx.neon && (
        <div className="absolute -top-6 -right-4 w-28 h-20 rounded-full blur-2xl opacity-45" style={{ background: a }} />
      )}
      {/* Fenster */}
      <div className="absolute left-1.5 top-1.5 right-1.5 bottom-1.5 rounded overflow-hidden flex flex-col"
        style={{ background: panel, border: `1px solid ${a}55`, boxShadow: fx.neon ? `0 0 14px ${a}40` : undefined }}>
        <div className="flex items-center gap-1 px-1.5 h-3.5 shrink-0" style={{ borderBottom: `1px solid ${a}30` }}>
          <span className="w-1 h-1 rounded-full" style={{ background: a }} />
          <span className="h-0.5 w-8 rounded" style={{ background: `${a}99` }} />
          <span className="ml-auto flex gap-1">
            <span className="w-1.5 h-1 rounded-full" style={{ background: `${b}cc` }} />
            <span className="w-1.5 h-1 rounded-full" style={{ background: `${a}cc` }} />
          </span>
        </div>
        <div className="flex flex-1 min-h-0">
          {/* Sidebar */}
          <div className="w-7 shrink-0 flex flex-col gap-1 p-1" style={{ borderRight: `1px solid ${a}25` }}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-1 rounded" style={{ background: i === 0 ? a : `${a}44`, width: i === 0 ? "100%" : "70%" }} />
            ))}
          </div>
          {/* Hauptfläche */}
          <div className="flex-1 min-w-0 p-1.5 flex flex-col gap-1.5">
            <div className="flex items-end gap-[2px] h-7">
              {bars.map((h, i) => (
                <span key={i} className="flex-1 rounded-t-[1px]"
                  style={{
                    height: `${h}%`,
                    background: i < 4 ? a : i < 8 ? b : `${a}88`,
                    boxShadow: fx.neon ? `0 0 4px ${i < 4 ? a : b}80` : undefined,
                    animation: fx.motion ? `theme-mini-bar 1.6s ease-in-out ${i * 0.09}s infinite alternate` : undefined,
                  }} />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <span className="flex-1 h-1 rounded-full" style={{ background: `${a}40` }}>
                <span className="block h-full w-2/3 rounded-full" style={{ background: `linear-gradient(90deg, ${a}, ${b})` }} />
              </span>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: b, boxShadow: `0 0 5px ${b}` }} />
            </div>
          </div>
        </div>
      </div>
      {/* Scanlines */}
      {fx.scanlines && (
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: "repeating-linear-gradient(to bottom, rgba(0,0,0,0.28) 0 1px, transparent 1px 3px)", mixBlendMode: "overlay" }} />
      )}
      {/* Vignette */}
      {fx.vignette && (
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 48%, rgba(0,0,0,0.6) 100%)" }} />
      )}
    </div>
  );
}

// FX-Flags kompakt für die Mini-Vorschau
const THEMES_FX: Record<string, { grid: boolean; neon: boolean; scanlines: boolean; vignette: boolean; motion: boolean }> = Object.fromEntries(
  THEME_LIST.map((t) => [t.id, { grid: t.fx.grid, neon: t.fx.neon, scanlines: t.fx.scanlines, vignette: t.fx.vignette, motion: t.fx.motion }])
);

export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const app = useApp();
  const current = resolveTheme(app.settings.theme);
  const [hover, setHover] = useState<ThemeId | null>(null);

  // Beim Verlassen der Karten den echten Zustand wiederherstellen
  useEffect(() => {
    if (hover && hover !== current) applyTheme(hover);
    else applyTheme(current);
  }, [hover, current]);
  // Beim Unmount sicher das gespeicherte Theme setzen
  useEffect(() => () => applyTheme(resolveTheme(app.settings.theme)), [app.settings.theme]);

  const pick = (id: ThemeId) => {
    setTheme(id);
    applyTheme(id);
    setHover(null);
  };

  return (
    <div className="grid gap-3">
      <div className={`grid gap-2.5 ${compact ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}`}>
        {THEME_LIST.map((t) => {
          const active = current === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-active={active}
              aria-pressed={active}
              onClick={() => pick(t.id)}
              onMouseEnter={() => setHover(t.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(t.id)}
              onBlur={() => setHover(null)}
              className={`theme-card group text-left rounded-lg border p-2 transition-all duration-200 cursor-pointer
                ${active ? "border-amber bg-panel2" : "border-line bg-panel hover:border-line2 hover:-translate-y-0.5"}`}
            >
              <MiniPreview id={t.id} swatch={t.swatch} />
              <div className="mt-2 flex items-start justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="font-display text-[12px] font-bold tracking-[0.06em] text-ink truncate">{t.name}</div>
                  <div className="text-[10px] text-mut leading-snug mt-0.5">{t.tagline}</div>
                </div>
                <span className={`shrink-0 w-5 h-5 rounded-full border flex items-center justify-center transition ${active ? "bg-amber border-amber2 text-bg" : "border-line2 text-transparent group-hover:text-mut"}`}>
                  <Icon name="check" size={11} />
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                {t.swatch.map((c, i) => (
                  <span key={i} className="w-3 h-3 rounded-sm border border-white/15" style={{ background: c }} />
                ))}
                <span className="ml-auto num text-[9px] text-dim uppercase tracking-wider">{t.vibe.split("·")[0].trim()}</span>
              </div>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-mut">
        <span className="inline-flex items-center gap-1">
          <Icon name="info" size={12} className="text-teal" />
          Hovern zeigt das Theme als Live-Vorschau, Klick übernimmt es dauerhaft.
        </span>
        <span className="hidden sm:inline text-dim">·</span>
        <span className="text-dim">Animationen werden bei „reduzierte Bewegung“ im System automatisch abgeschaltet.</span>
        {hover && hover !== current && (
          <span className="num ml-auto px-1.5 py-0.5 rounded border border-teal/50 text-teal">Vorschau: {THEMES[hover].name}</span>
        )}
      </div>
    </div>
  );
}

/** Kleine Demo-Karte für den Welcome-Assistenten: zeigt das aktuelle Theme und öffnet die Auswahl. */
export function ThemeQuickCard() {
  const app = useApp();
  const current = resolveTheme(app.settings.theme);
  const [flash, setFlash] = useState(false);
  const pick = (id: ThemeId) => {
    setTheme(id);
    applyTheme(id);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 420);
  };
  const order: ThemeId[] = ["cyberpunk", "ghost", "akira", "djbooth"];
  return (
    <div className={`rounded-lg border p-2.5 transition ${flash ? "border-amber shadow-[0_0_18px_-4px_var(--fx)]" : "border-line"} bg-panel`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[10px] uppercase tracking-[0.16em] text-dim font-display font-semibold">Look &amp; Theme</span>
        <span className="num text-[10px] text-mut">{THEMES[current].name}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {order.map((id) => {
          const t = THEMES[id];
          return (
            <button key={id} type="button" title={t.name} onClick={() => pick(id)}
              className={`group relative rounded-md overflow-hidden border transition ${current === id ? "border-amber" : "border-line hover:border-line2"}`}>
              <span className="block h-8" style={{ background: `linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[1]} 55%, ${t.swatch[2]})` }} />
              <span className="absolute right-1 top-1 w-2 h-2 rounded-full border border-black/40" style={{ background: t.swatch[3] }} />
              <span className="block px-1 py-0.5 text-[8.5px] text-mut truncate bg-panel2">{t.name.split(" ")[0]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Kompakte Theme-Schaltfläche für die Kopfzeile: öffnet ein Popover mit allen Themes. */
export function ThemeMenu() {
  const app = useApp();
  const current = resolveTheme(app.settings.theme);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<ThemeId | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); setHover(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open) applyTheme(hover ?? current);
  }, [open, hover, current]);
  // Schließen ohne Auswahl: gespeichertes Theme wiederherstellen
  useEffect(() => {
    if (!open) { applyTheme(current); setHover(null); }
  }, [open, current]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={`Theme wechseln (aktuell: ${THEMES[current].name})`}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex items-center gap-1.5 h-7 px-2 rounded-md border border-line2 bg-panel2 text-[11px] text-mut hover:text-ink hover:border-line transition"
      >
        <span className="flex -space-x-0.5">
          {THEMES[current].swatch.slice(2).map((c, i) => (
            <span key={i} className="w-2.5 h-2.5 rounded-full border border-black/40" style={{ background: c }} />
          ))}
        </span>
        <span className="hidden lg:inline font-medium">{THEMES[current].name}</span>
        <Icon name="chevron" size={11} className={`transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => { setOpen(false); setHover(null); }} aria-hidden="true" />
          <div className="absolute right-0 top-8 z-50 w-[340px] max-w-[90vw] rounded-lg border border-line bg-panel shadow-2xl shadow-black/60 p-2 toast-in">
            <div className="text-[9.5px] uppercase tracking-[0.16em] text-dim font-display font-semibold px-1 pb-1.5">Theme wählen</div>
            <div className="grid grid-cols-2 gap-1.5 max-h-[62vh] overflow-y-auto pr-0.5">
              {THEME_LIST.map((t) => {
                const active = current === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-active={active}
                    onMouseEnter={() => setHover(t.id)}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => { setTheme(t.id); applyTheme(t.id); setOpen(false); setHover(null); }}
                    className={`theme-card text-left rounded-md border p-1.5 transition ${active ? "border-amber bg-panel2" : "border-line bg-bg hover:border-line2"}`}
                  >
                    <MiniPreview id={t.id} swatch={t.swatch} />
                    <div className="mt-1.5 font-display text-[10.5px] font-bold text-ink truncate">{t.name}</div>
                    <div className="text-[9px] text-mut truncate">{t.tagline}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
