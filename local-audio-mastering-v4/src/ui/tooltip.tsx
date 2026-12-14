/**
 * Zugängliche Portal-Tooltips für alle Fachbegriffe (<Term>) und beliebige UI-Hinweise (<Tip>).
 * Rendert per Portal in document.body, sodass Tooltips nie von overflow:hidden abgeschnitten werden.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { GLOSSARY, type GlossaryId } from "@/lib/glossary";

interface Pos { x: number; y: number; above: boolean }

function computePos(el: HTMLElement): Pos {
  const r = el.getBoundingClientRect();
  const cx = Math.min(window.innerWidth - 170, Math.max(170, r.left + r.width / 2));
  const above = r.top > 180;
  return { x: cx, y: above ? r.top - 8 : r.bottom + 8, above };
}

export function Tip({
  title,
  short,
  detail,
  example,
  category,
  children,
  underline = true,
  className = "",
}: {
  title?: string;
  short: string;
  detail?: string;
  example?: string;
  category?: string;
  children: ReactNode;
  underline?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0, above: true });
  const ref = useRef<HTMLSpanElement>(null);
  const tipId = useId();
  const timer = useRef<number | null>(null);

  const show = () => {
    if (timer.current) window.clearTimeout(timer.current);
    if (ref.current) setPos(computePos(ref.current));
    setOpen(true);
  };
  const hide = () => {
    timer.current = window.setTimeout(() => setOpen(false), 90);
  };

  useEffect(() => {
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, []);

  return (
    <>
      <span
        ref={ref}
        tabIndex={0}
        aria-describedby={open ? tipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className={`inline-flex items-center gap-0.5 cursor-help ${
          underline ? "border-b border-dotted border-mut/65 hover:border-amber transition-colors" : ""
        } ${className}`}
      >
        {children}
      </span>
      {open && typeof document !== "undefined" && createPortal(
        <div
          id={tipId}
          role="tooltip"
          onMouseEnter={() => { if (timer.current) window.clearTimeout(timer.current); }}
          onMouseLeave={hide}
          className="fixed z-[9999] w-[310px] max-w-[92vw] pointer-events-auto rounded-lg border border-amber2/60 bg-panel/95 text-ink shadow-2xl shadow-black/70 px-3 py-2.5 text-left backdrop-blur-sm toast-in"
          style={{
            left: pos.x,
            top: pos.y,
            transform: pos.above ? "translate(-50%, -100%)" : "translate(-50%, 0)",
          }}
        >
          {(title || category) && (
            <div className="flex items-center justify-between gap-2 mb-1">
              {title && <span className="font-display font-semibold text-[11.5px] text-amber leading-tight">{title}</span>}
              {category && <span className="text-[9px] uppercase tracking-[0.12em] text-dim shrink-0">{category}</span>}
            </div>
          )}
          <p className="text-[11.5px] leading-snug text-ink">{short}</p>
          {detail && <p className="text-[10.5px] leading-relaxed text-mut mt-1.5 border-t border-line/70 pt-1.5">{detail}</p>}
          {example && <p className="text-[10px] leading-snug text-teal mt-1 num">{example}</p>}
        </div>,
        document.body
      )}
    </>
  );
}

/** Shortcut für Einträge aus dem zentralen Glossar. */
export function Term({
  id,
  children,
  underline = true,
  className = "",
}: {
  id: GlossaryId;
  children?: ReactNode;
  underline?: boolean;
  className?: string;
}) {
  const entry = GLOSSARY[id];
  return (
    <Tip
      title={entry.term}
      short={entry.short}
      detail={entry.detail}
      example={"example" in entry ? entry.example : undefined}
      category={entry.category}
      underline={underline}
      className={className}
    >
      {children ?? entry.term}
    </Tip>
  );
}
