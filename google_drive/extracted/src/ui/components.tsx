/** Gemeinsam genutzte UI-Bausteine – Studio Generation 3. */
import { useState, type ReactNode } from "react";
import type { GlossaryId } from "@/lib/glossary";
import { PRO_PRICE_HINT, STRIPE_PAYMENT_LINK } from "@/lib/licensing";
import { useApp, type Toast } from "@/lib/store";
import type { QaStatus } from "@/lib/audio/rules";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

/* ---------------- Icons (inline SVG, keine Abhängigkeiten) ---------------- */

const PATHS: Record<string, ReactNode> = {
  play: <path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none" />,
  pause: <><rect x="6" y="4.5" width="4" height="15" fill="currentColor" stroke="none" /><rect x="14" y="4.5" width="4" height="15" fill="currentColor" stroke="none" /></>,
  stop: <rect x="6" y="6" width="12" height="12" fill="currentColor" stroke="none" />,
  upload: <><path d="M12 16V4m0 0 5 5m-5-5L7 9" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></>,
  download: <><path d="M12 4v12m0 0 5-5m-5 5-5-5" /><path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" /></>,
  wave: <path d="M2 12h2l2-7 3 14 3-11 2 7 2-4 2 2h4" />,
  sliders: <><path d="M4 8h10m4 0h2M4 16h4m4 0h8" /><circle cx="16" cy="8" r="2" /><circle cx="10" cy="16" r="2" /></>,
  target: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="0.8" fill="currentColor" /></>,
  note: <><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>,
  zap: <path d="M13 2 4 14h6l-1 8 9-12h-6z" />,
  layers: <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8 13.6 5l2.7-.6 1 2.5 2.6 1-.6 2.7 2 2-2 2 .6 2.7-2.6 1-1 2.5-2.7-.6-1.6 2.2-1.6-2.2-2.7.6-1-2.5-2.6-1 .6-2.7-2-2 2-2-.6-2.7 2.6-1 1-2.5 2.7.6z" /></>,
  check: <path d="m4.5 12.5 5 5 10-11" />,
  warn: <><path d="M12 3 2.5 20h19z" /><path d="M12 9.5v5" /><circle cx="12" cy="17.2" r="0.7" fill="currentColor" stroke="none" /></>,
  x: <path d="m5 5 14 14M19 5 5 19" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><circle cx="12" cy="8" r="0.7" fill="currentColor" stroke="none" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.4 9a2.7 2.7 0 1 1 3.9 2.4c-.8.4-1.3 1-1.3 1.9" /><circle cx="12" cy="16.8" r="0.8" fill="currentColor" stroke="none" /></>,
  compass: <><circle cx="12" cy="12" r="9" /><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" /></>,
  eye: <><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z" /><circle cx="12" cy="12" r="2.8" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13" /></>,
  save: <><path d="M5 3h11l3 3v15H5z" /><path d="M8 3v5h7V3M8 21v-7h8v7" /></>,
  refresh: <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" />,
  disc: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" /></>,
  activity: <path d="M2 12h4l3-8 4 16 3-8h6" />,
  split: <><path d="M12 3v7m0 0-6 5v6m6-11 6 5v6" /></>,
  ab: <><path d="M4 5h6a3 3 0 0 1 0 6H4zM4 11h7a3 3 0 0 1 0 6H4z" transform="translate(1.5,1)" /></>,
  chevron: <path d="m9 5 7 7-7 7" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  tune: <><path d="M9 3v9a3 3 0 0 0 6 0V3" /><path d="M12 15v6M9 21h6" /></>,
  brain: <><path d="M9.5 4a3.5 3.5 0 0 0-3.3 4.7A3 3 0 0 0 5 14a3 3 0 0 0 2.5 3 3 3 0 0 0 4.5 2V4a3 3 0 0 0-2.5 0Z" /><path d="M14.5 4a3.5 3.5 0 0 1 3.3 4.7A3 3 0 0 1 19 14a3 3 0 0 1-2.5 3 3 3 0 0 1-4.5 2V4a3 3 0 0 1 2.5 0Z" /></>,
  shuffle: <><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" /></>,
  list: <><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v17H6a2 2 0 0 0-2 2z" /><path d="M4 19a2 2 0 0 1 2-2h13" /></>,
  up: <path d="m18 15-6-6-6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  prev: <><path d="M6 5v14" /><path d="M18 5 8 12l10 7z" fill="currentColor" stroke="none" /></>,
  next: <><path d="M18 5v14" /><path d="M6 5l10 7-10 7z" fill="currentColor" stroke="none" /></>,
  repeat: <><path d="m17 2 4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><path d="m7 22-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></>,
  volume: <><path d="M11 5 6 9H2v6h4l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M19 5a10 10 0 0 1 0 14" /></>,
  star: <path d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" />,
  headphones: <><path d="M3 18v-6a9 9 0 0 1 18 0v6" /><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" /></>,
};

export function Icon({ name, size = 16, className = "" }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {PATHS[name] ?? null}
    </svg>
  );
}

/* ---------------- Grundbausteine ---------------- */

export function Panel({ title, icon, right, children, className = "", tone = "", term }: {
  title?: string; icon?: string; right?: ReactNode; children: ReactNode; className?: string; tone?: string; term?: GlossaryId;
}) {
  return (
    <section className={`panel-in panel-sheen bg-panel/92 backdrop-blur-[2px] border border-line rounded-lg overflow-hidden transition-colors duration-200 hover:border-line2 ${className}`}>
      {title && (
        <header className={`flex items-center gap-2 px-3.5 min-h-9 py-1.5 border-b border-line text-[11px] font-semibold tracking-[0.13em] uppercase ${tone || "text-mut"}`}>
          {icon && <Icon name={icon} size={13} className="shrink-0" />}
          <span className="font-display truncate">
            {term ? <Term id={term}>{title}</Term> : title}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2 normal-case tracking-normal">{right}</div>
        </header>
      )}
      {children}
    </section>
  );
}

export function Btn({ children, onClick, kind = "default", disabled, className = "", title }: {
  children: ReactNode; onClick?: () => void; kind?: "default" | "primary" | "ghost" | "danger" | "blue";
  disabled?: boolean; className?: string; title?: string;
}) {
  const base = "inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[12.5px] font-medium border transition-all duration-150 select-none disabled:opacity-40 disabled:pointer-events-none hover:-translate-y-px active:translate-y-px active:scale-[0.98]";
  const kinds = {
    default: "bg-panel2 border-line2 text-ink hover:bg-panel3 hover:border-line2 hover:shadow-[0_4px_14px_-6px_rgba(0,0,0,0.45)]",
    primary: "bg-gradient-to-b from-amber to-amber2 border-amber2 text-[#1a1206] font-semibold hover:brightness-108 shadow-[0_2px_16px_-4px_var(--color-amber)]",
    blue: "bg-blu/14 border-blu/45 text-blu hover:bg-blu/22",
    ghost: "bg-transparent border-transparent text-mut hover:text-ink hover:bg-panel2",
    danger: "bg-rd/14 border-rd/45 text-rd hover:bg-rd/22",
  };
  return (
    <button type="button" title={title} onClick={onClick} disabled={disabled} className={`${base} ${kinds[kind]} ${className}`}>
      {children}
    </button>
  );
}

/** Barrierefreies StatusBadge: kombiniert Farbe + eindeutiges Symbol + Text (WCAG-konform). */
export function StatusBadge({ status }: { status: QaStatus }) {
  const map = {
    PASS: { cls: "bg-grn/14 border-grn/50 text-grn", sym: "✓" },
    WARNUNG: { cls: "bg-amber/15 border-amber/55 text-amber", sym: "▲" },
    FAIL: { cls: "bg-rd/15 border-rd/55 text-rd", sym: "✕" },
  } as const;
  const item = map[status];
  return (
    <span className={`num inline-flex items-center gap-1 px-1.5 py-px rounded text-[10px] font-semibold border ${item.cls}`}>
      <span aria-hidden="true">{item.sym}</span>
      <span>{status}</span>
    </span>
  );
}

export function SevDot({ sev }: { sev: "info" | "warnung" | "kritisch" }) {
  const cfg = sev === "kritisch"
    ? { cls: "bg-rd/20 border-rd text-rd", sym: "!" }
    : sev === "warnung"
      ? { cls: "bg-amber/20 border-amber text-amber", sym: "▲" }
      : { cls: "bg-blu/20 border-blu text-blu", sym: "i" };
  return (
    <span aria-label={`Schweregrad: ${sev}`}
      className={`num inline-flex items-center justify-center w-4 h-4 rounded-full border text-[9px] font-bold shrink-0 mt-0.5 ${cfg.cls}`}>
      {cfg.sym}
    </span>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label ?? "Umschalten"}
      onClick={() => onChange(!on)}
      className={`relative w-9 h-5 rounded-full border transition-colors duration-150 shrink-0 ${on ? "bg-amber/22 border-amber" : "bg-panel3 border-line2"}`}>
      <span className={`absolute top-0.5 w-3.5 h-3.5 rounded-full transition-all duration-150 ${on ? "left-[18px] bg-amber" : "left-0.5 bg-mut"}`} />
    </button>
  );
}

export function Led({ on, color = "" }: { on: boolean; color?: "" | "amber" | "red" | "blue" }) {
  return <span className={`led ${on ? `on ${color}` : ""}`} aria-hidden="true" />;
}

/**
 * Präzisions-Fader mit:
 *  - Klick auf Zahlenanzeige = direkte numerische Eingabe (Enter/Blur)
 *  - Doppelklick auf Fader = Reset auf Standardwert (0 bei bipolar, sonst defaultValue)
 */
export function Fader({ label, value, min, max, step, unit = "", onChange, disabled, bipolar, accent, term, defaultValue }: {
  label: string; value: number; min: number; max: number; step: number; unit?: string;
  onChange: (v: number) => void; disabled?: boolean; bipolar?: boolean; accent?: boolean;
  term?: GlossaryId; defaultValue?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const pct = Math.min(100, Math.max(0, ((value - min) / Math.max(1e-6, max - min)) * 100));
  const resetVal = defaultValue !== undefined ? defaultValue : bipolar ? 0 : value;
  const formattedNumber = step < 0.1 ? value.toFixed(2) : step < 1 ? value.toFixed(1) : `${Math.round(value)}`;

  const commit = () => {
    const parsed = parseFloat(draft.replace(",", "."));
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      onChange(Number(clamped.toFixed(4)));
    }
    setEditing(false);
  };

  return (
    <div className={`block ${disabled ? "opacity-45" : ""}`}>
      <div className="flex items-baseline justify-between mb-0.5 gap-2">
        <span className="text-[11px] text-mut">{term ? <Term id={term}>{label}</Term> : label}</span>
        {editing && !disabled ? (
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              else if (e.key === "Escape") setEditing(false);
            }}
            aria-label={`${label} numerisch eingeben`}
            className="num w-16 h-5 text-right text-[11px] rounded border border-amber bg-bg text-ink px-1"
          />
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => { setDraft(formattedNumber); setEditing(true); }}
            title={tr("Klicken für direkte Zahleneingabe · Doppelklick auf Regler = Reset")}
            className={`num text-[11px] hover:underline px-0.5 rounded ${bipolar && value > 0 ? "text-amber" : bipolar && value < 0 ? "text-teal" : "text-ink"}`}
          >
            {value > 0 && bipolar ? "+" : ""}{formattedNumber}{unit}
          </button>
        )}
      </div>
      <div className="relative" onDoubleClick={() => { if (!disabled && defaultValue !== undefined) onChange(resetVal); else if (!disabled && bipolar) onChange(0); }}>
        <div className="absolute top-1/2 -translate-y-1/2 left-0 right-0 h-1 rounded bg-panel3 pointer-events-none">
          {bipolar ? (
            <div className="absolute top-0 h-1 rounded bg-amber2/75"
              style={value >= 0
                ? { left: `${((0 - min) / (max - min)) * 100}%`, width: `${pct - ((0 - min) / (max - min)) * 100}%` }
                : { left: `${pct}%`, width: `${((0 - min) / (max - min)) * 100 - pct}%` }} />
          ) : (
            <div className="absolute top-0 left-0 h-1 rounded bg-amber2/75" style={{ width: `${pct}%` }} />
          )}
        </div>
        <input type="range" className={`fader relative ${accent ? "amber" : ""}`} min={min} max={max} step={step} value={value}
          disabled={disabled} aria-label={label}
          onChange={(e) => onChange(parseFloat(e.target.value))} />
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, small }: {
  options: { id: T; label: string; hint?: string }[]; value: T; onChange: (v: T) => void; small?: boolean;
}) {
  return (
    <div className="inline-flex flex-wrap rounded-md border border-line2 bg-bg p-0.5 gap-0.5" role="tablist">
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} title={o.hint}
          onClick={() => onChange(o.id)}
          className={`rounded px-2.5 ${small ? "h-6 text-[11px]" : "h-7 text-[12px]"} font-medium transition-colors duration-120 ${value === o.id ? "bg-panel3 text-amber font-semibold shadow-inner" : "text-mut hover:text-ink"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Metric({ label, value, unit, tone = "", sub, term }: {
  label: string; value: string; unit?: string; tone?: string; sub?: string; term?: GlossaryId;
}) {
  return (
    <div className="px-3 py-2 bg-panel2/90 border border-line rounded-md transition-all duration-150 hover:border-line2 hover:-translate-y-px">
      <div className="text-[10.5px] uppercase tracking-[0.11em] text-mut">
        {term ? <Term id={term}>{label}</Term> : label}
      </div>
      <div className={`num text-[17px] leading-6 font-bold tracking-tight ${tone || "text-ink"}`}>
        {value}{unit && <span className="text-[10.5px] text-mut ml-1 font-normal">{unit}</span>}
      </div>
      {sub && <div className="text-[10px] text-dim mt-0.5">{sub}</div>}
    </div>
  );
}

export function ProgressBar({ fraction, label }: { fraction: number; label: string }) {
  return (
    <div className="w-full" role="progressbar" aria-valuenow={Math.round(fraction * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="flex justify-between text-[10.5px] text-mut mb-1">
        <span>{label}</span>
        <span className="num">{Math.round(fraction * 100)} %</span>
      </div>
      <div className="h-1.5 bg-panel3 rounded overflow-hidden">
        <div className="h-full busy-stripes rounded transition-[width] duration-150" style={{ width: `${Math.max(3, fraction * 100)}%` }} />
      </div>
    </div>
  );
}

export function Toasts() {
  const { toasts } = useApp();
  const icons: Record<Toast["kind"], { n: string; c: string }> = {
    ok: { n: "check", c: "text-grn border-grn/50" },
    warn: { n: "warn", c: "text-amber border-amber/55" },
    err: { n: "x", c: "text-rd border-rd/55" },
  };
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast-in flex items-start gap-2 bg-panel border rounded-md px-3 py-2 shadow-xl shadow-black/35 ${icons[t.kind].c}`}>
          <Icon name={icons[t.kind].n} size={14} className={`mt-0.5 shrink-0 ${t.kind === "ok" ? "text-grn" : t.kind === "warn" ? "text-amber" : "text-rd"}`} />
          <span className="text-[12px] leading-snug text-ink">{tr(t.msg)}</span>
        </div>
      ))}
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-[11.5px] text-mut bg-panel2/65 border border-line rounded-md px-3 py-2">
      <Icon name="info" size={13} className="mt-0.5 shrink-0 text-blu" />
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}

/* ---------------- Pro-Gate (Lizenz-Verkauf, offline verifiziert) ---------------- */

export function ProGate({ feature, hint }: { feature: string; hint?: string }) {
  return (
    <div className="p-3.5 grid gap-2.5 text-[11.5px]">
      <div className="flex items-center gap-2">
        <span className="font-display font-bold text-[10px] tracking-[0.14em] uppercase text-amber px-1.5 py-0.5 border border-amber/50 rounded bg-amber/12">{tr("Pro")}</span>
        <span className="text-ink font-semibold">{feature}</span>
      </div>
      <div className="text-mut leading-relaxed">
        {hint ?? "Pro-Feature. Free nutzt alle lokalen Kernfunktionen: Jams, Mikrofon-Pitch, Step-Composer, Loop-Station, JSON-Export."}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {STRIPE_PAYMENT_LINK ? (
          <a href={STRIPE_PAYMENT_LINK} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-amber bg-amber/16 text-amber text-[12.5px] font-semibold hover:bg-amber/26 transition active:scale-[0.98]">
            <Icon name="zap" size={13} /> Pro kaufen · {PRO_PRICE_HINT}
          </a>
        ) : (
          <span className="text-[10.5px] text-dim">{tr("Verkauf vorbereitet – Stripe-Link in")} <code className="num">src/lib/licensing.ts</code> eintragen.</span>
        )}
        <span className="text-[10.5px] text-dim">{tr("oder Lizenzcode in den Einstellungen aktivieren")}</span>
      </div>
    </div>
  );
}
