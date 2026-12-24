/**
 * Studio-Drehregler (Rotary Knob) – Studio Generation 3.
 * Bedienung:
 *  - Vertikal ziehen (mit Shift = 10× Feinjustierung!)
 *  - Mausrad (mit Shift = fein) & Pfeiltasten / Home
 *  - Doppelklick auf Knopf = Reset auf Standardwert
 *  - Klick auf Zahlenwert = direkte numerische Tastatureingabe (Enter = Übernehmen, Esc = Abbrechen)
 */
import { useRef, useState } from "react";
import type { GlossaryId } from "@/lib/glossary";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

export function RotaryKnob({
  label,
  value,
  min,
  max,
  step = 0.5,
  defaultValue = 0,
  unit = "",
  bipolar = false,
  color = "var(--color-amber)",
  size = 54,
  disabled = false,
  term,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  unit?: string;
  bipolar?: boolean;
  color?: string;
  size?: number;
  disabled?: boolean;
  term?: GlossaryId;
  onChange: (v: number) => void;
}) {
  const dragRef = useRef<{ lastY: number; curVal: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const clamp = (v: number, fine = false) => {
    const s = fine ? step * 0.1 : step;
    const snapped = Math.round(v / s) * s;
    return Math.min(max, Math.max(min, Number(snapped.toFixed(4))));
  };

  const norm = (value - min) / Math.max(1e-6, max - min);
  const startDeg = -135;
  const endDeg = 135;
  const angle = startDeg + norm * (endDeg - startDeg);
  const zeroNorm = bipolar ? (0 - min) / (max - min) : 0;
  const zeroAngle = startDeg + zeroNorm * (endDeg - startDeg);

  const cx = 32, cy = 32, r = 24;
  const polar = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arcPath = (a0: number, a1: number) => {
    if (Math.abs(a1 - a0) < 0.5) return "";
    const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    const p0 = polar(lo), p1 = polar(hi);
    const large = hi - lo > 180 ? 1 : 0;
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  };

  const formattedNumber = step < 0.1 ? value.toFixed(2) : step < 1 ? value.toFixed(1) : `${Math.round(value)}`;
  const formatted = `${bipolar && value > 0 ? "+" : ""}${formattedNumber}${unit}`;

  const commitDraft = () => {
    const parsed = parseFloat(draft.replace(",", "."));
    if (Number.isFinite(parsed)) onChange(clamp(parsed, true));
    setEditing(false);
  };

  return (
    <div className={`flex flex-col items-center gap-1 select-none ${disabled ? "opacity-40 pointer-events-none" : ""}`}>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={formatted}
        title={`${label}: ${formatted} · Ziehen (Shift = Fein) · Doppelklick = Reset`}
        style={{ width: size, height: size }}
        className="relative cursor-ns-resize touch-none rounded-full transition-transform duration-100 hover:scale-[1.04] focus-visible:outline-amber"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = { lastY: e.clientY, curVal: value };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const dy = dragRef.current.lastY - e.clientY;
          dragRef.current.lastY = e.clientY;
          const sensitivity = e.shiftKey ? 950 : 125;
          const next = dragRef.current.curVal + (dy / sensitivity) * (max - min);
          dragRef.current.curVal = Math.min(max, Math.max(min, next));
          onChange(clamp(dragRef.current.curVal, e.shiftKey));
        }}
        onPointerUp={() => { dragRef.current = null; }}
        onDoubleClick={() => onChange(defaultValue)}
        onWheel={(e) => {
          e.preventDefault();
          const dir = e.deltaY < 0 ? 1 : -1;
          const mult = e.shiftKey ? 0.25 : 2;
          onChange(clamp(value + dir * step * mult, e.shiftKey));
        }}
        onKeyDown={(e) => {
          const mult = e.shiftKey ? 0.2 : 1;
          if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); onChange(clamp(value + step * mult, e.shiftKey)); }
          else if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); onChange(clamp(value - step * mult, e.shiftKey)); }
          else if (e.key === "Home") { e.preventDefault(); onChange(defaultValue); }
          else if (e.key === "Enter") { e.preventDefault(); setDraft(formattedNumber); setEditing(true); }
        }}
      >
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <path d={arcPath(startDeg, endDeg)} fill="none" stroke="var(--color-line2)" strokeOpacity="0.55" strokeWidth="4.2" strokeLinecap="round" />
          <path d={arcPath(zeroAngle, angle)} fill="none" stroke={color} strokeWidth="4.5" strokeLinecap="round" />
          <circle cx={cx} cy={cy} r="17.5" fill="var(--color-panel3)" stroke="var(--color-line2)" strokeWidth="1.4" />
          <circle cx={cx} cy={cy} r="14.8" fill="var(--color-panel)" stroke="var(--color-line)" strokeWidth="0.8" />
          <g transform={`rotate(${angle} ${cx} ${cy})`}>
            <line x1={cx} y1={cy - 4} x2={cx} y2={cy - 14.2} stroke={color} strokeWidth="2.5" strokeLinecap="round" />
          </g>
        </svg>
      </div>

      <div className="text-center leading-tight min-w-[52px]">
        <div className="text-[10px] uppercase tracking-[0.1em] text-mut font-medium">
          {term ? <Term id={term}>{label}</Term> : label}
        </div>
        {editing ? (
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitDraft();
              else if (e.key === "Escape") setEditing(false);
            }}
            aria-label={`${label} Wert direkt eingeben`}
            className="num w-14 h-5 text-center text-[10.5px] rounded border border-amber bg-bg text-ink px-1"
          />
        ) : (
          <button
            type="button"
            onClick={() => { setDraft(formattedNumber); setEditing(true); }}
            title={tr("Klicken für direkte Zahleneingabe")}
            className="num text-[10.5px] text-ink hover:text-amber transition px-1 rounded"
          >
            {formatted}
          </button>
        )}
      </div>
    </div>
  );
}
