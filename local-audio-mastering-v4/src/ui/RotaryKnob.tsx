/**
 * Studio-Drehregler (Rotary Knob) für Party Mode & DJ-Pult.
 * Bedienung: vertikal ziehen, Mausrad, Pfeiltasten; Doppelklick setzt auf Standardwert zurück.
 */
import { useRef } from "react";
import type { GlossaryId } from "@/lib/glossary";
import { Term } from "./tooltip";

export function RotaryKnob({
  label,
  value,
  min,
  max,
  step = 0.5,
  defaultValue = 0,
  unit = "",
  bipolar = false,
  color = "#ffb454",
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
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);
  const clamp = (v: number) => {
    const snapped = Math.round(v / step) * step;
    return Math.min(max, Math.max(min, Number(snapped.toFixed(4))));
  };

  const norm = (value - min) / Math.max(1e-6, max - min); // 0..1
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

  const formatted = `${bipolar && value > 0 ? "+" : ""}${step < 0.1 ? value.toFixed(2) : step < 1 ? value.toFixed(1) : Math.round(value)}${unit}`;

  return (
    <div className={`flex flex-col items-center gap-1 select-none ${disabled ? "opacity-40 pointer-events-none" : ""}`}>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        title={`${label}: ${formatted} (ziehen oder Doppelklick = Reset)`}
        style={{ width: size, height: size }}
        className="relative cursor-ns-resize touch-none rounded-full focus-visible:outline-amber"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = { startY: e.clientY, startVal: value };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const dy = dragRef.current.startY - e.clientY;
          const range = max - min;
          onChange(clamp(dragRef.current.startVal + (dy / 115) * range));
        }}
        onPointerUp={() => { dragRef.current = null; }}
        onDoubleClick={() => onChange(defaultValue)}
        onWheel={(e) => {
          e.preventDefault();
          const dir = e.deltaY < 0 ? 1 : -1;
          onChange(clamp(value + dir * step * 2));
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); onChange(clamp(value + step)); }
          else if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); onChange(clamp(value - step)); }
          else if (e.key === "Home") { e.preventDefault(); onChange(defaultValue); }
        }}
      >
        <svg viewBox="0 0 64 64" className="w-full h-full">
          {/* Hintergrund-Skala */}
          <path d={arcPath(startDeg, endDeg)} fill="none" stroke="#252f3d" strokeWidth="4.2" strokeLinecap="round" />
          {/* Aktiver LED-Bogen */}
          <path d={arcPath(zeroAngle, angle)} fill="none" stroke={color} strokeWidth="4.4" strokeLinecap="round" />
          {/* Drehknopf-Körper */}
          <circle cx={cx} cy={cy} r="17.5" fill="url(#knobGrad)" stroke="#0d1117" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r="15.5" fill="none" stroke="#394659" strokeWidth="0.7" />
          {/* Zeiger */}
          <g transform={`rotate(${angle} ${cx} ${cy})`}>
            <line x1={cx} y1={cy - 4} x2={cx} y2={cy - 14.5} stroke={color} strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <defs>
            <linearGradient id="knobGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2c3747" />
              <stop offset="100%" stopColor="#141a22" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div className="text-center leading-tight">
        <div className="text-[10px] uppercase tracking-[0.1em] text-mut font-medium">
          {term ? <Term id={term}>{label}</Term> : label}
        </div>
        <div className="num text-[10.5px] text-ink">{formatted}</div>
      </div>
    </div>
  );
}
