/**
 * Universal Contextual Tooltip System – Studio Generation 3.
 *
 * Architektur:
 *  - Zentraler Singleton-Koordinator verhindert überlappende Tooltips zuverlässig.
 *  - 170-ms-Hover-Verzögerung (ruhiges Überfahren), sofortiger Tastaturfokus & Touch-Dialog.
 *  - Globale 3-Ebenen-Umschaltung (Beginner · Advanced · Engineering) direkt im Tooltip.
 *  - Ausklappbare Parameter-Metadaten (Einheit, Wertebereich, Wirkung, Risiken, Zusammenhänge).
 *  - Echte messwertbasierte Kontext-Empfehlung (nur aus real vorhandenen Analysis-Werten!).
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { GlossaryId } from "@/lib/glossary";
import {
  getContextualMeasurementHint, getHelpEntry, getUncertaintyHint, HELP_LEVEL_LABELS,
  type ParameterMetadata,
} from "@/lib/helpRegistry";
import { setHelpLevel, useApp } from "@/lib/store";
import type { HelpLevel } from "./theme";
import { tr } from "@/i18n";

interface Pos { x: number; y: number; above: boolean }

function computePos(el: HTMLElement): Pos {
  const r = el.getBoundingClientRect();
  const halfW = 175;
  const cx = Math.min(window.innerWidth - halfW - 8, Math.max(halfW + 8, r.left + r.width / 2));
  const above = r.top > 240;
  return { x: cx, y: above ? r.top - 8 : r.bottom + 8, above };
}

// Zentraler Koordinator: stellt sicher, dass niemals zwei Tooltips gleichzeitig offen sind
let closeActiveTooltip: (() => void) | null = null;

function claimTooltipSlot(closer: () => void): void {
  if (closeActiveTooltip && closeActiveTooltip !== closer) {
    closeActiveTooltip();
  }
  closeActiveTooltip = closer;
}

export function Tip({
  title,
  short,
  detail,
  engineering,
  meta,
  liveHint,
  uncertainty,
  example,
  category,
  children,
  underline = true,
  className = "",
}: {
  title?: string;
  short: string;
  detail?: string;
  engineering?: string;
  meta?: ParameterMetadata;
  liveHint?: string | null;
  uncertainty?: string | null;
  example?: string;
  category?: string;
  children: ReactNode;
  underline?: boolean;
  className?: string;
}) {
  const app = useApp();
  const level: HelpLevel = app.settings.helpLevel ?? "beginner";
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [deep, setDeep] = useState(false);
  const deepTimer = useRef<number | null>(null);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0, above: true });
  const ref = useRef<HTMLSpanElement>(null);
  const tipId = useId();
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);

  const clearTimers = () => {
    if (openTimer.current) { window.clearTimeout(openTimer.current); openTimer.current = null; }
    if (closeTimer.current) { window.clearTimeout(closeTimer.current); closeTimer.current = null; }
  };

  const forceClose = () => {
    clearTimers();
    if (deepTimer.current) { window.clearTimeout(deepTimer.current); deepTimer.current = null; }
    setOpen(false);
    setExpanded(false);
    setDeep(false);
  };

  const openNow = () => {
    clearTimers();
    claimTooltipSlot(forceClose);
    if (ref.current) setPos(computePos(ref.current));
    setOpen(true);
    // Progressive Enthüllung: nach längerem Verweilen erscheint zusätzliche Tiefe
    if (deepTimer.current) window.clearTimeout(deepTimer.current);
    deepTimer.current = window.setTimeout(() => setDeep(true), 850);
  };

  const scheduleOpen = (delayMs = 170) => {
    clearTimers();
    openTimer.current = window.setTimeout(openNow, delayMs);
  };

  const scheduleClose = (delayMs = 130) => {
    if (openTimer.current) { window.clearTimeout(openTimer.current); openTimer.current = null; }
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setExpanded(false);
      if (closeActiveTooltip === forceClose) closeActiveTooltip = null;
    }, delayMs);
  };

  useEffect(() => {
    if (!open) return;
    setDeep(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        forceClose();
      } else if (e.key === "i" || e.key === "I") {
        e.preventDefault();
        setDeep(true);
        setExpanded((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => clearTimers(), []);

  // Text je nach global gewählter Erklärungsebene
  const mainExplanation =
    level === "engineering" ? (engineering ?? detail ?? short)
    : level === "advanced" ? (detail ?? short)
    : short;

  const hasLevelVariants = Boolean(detail || engineering);

  return (
    <>
      <span
        ref={ref}
        tabIndex={0}
        aria-describedby={open ? tipId : undefined}
        onMouseEnter={() => scheduleOpen(170)}
        onMouseLeave={() => scheduleClose(130)}
        onFocus={() => scheduleOpen(40)}
        onBlur={() => scheduleClose(110)}
        onPointerDown={(e) => {
          if (e.pointerType === "touch") {
            e.stopPropagation();
            if (open) forceClose(); else openNow();
          }
        }}
        onKeyDown={(e) => {
          /* Nur reagieren, wenn der Term selbst fokussiert ist. Diese Hülle
           * umschließt teils echte Knöpfe (Workspace-Tabs): deren Leertaste
           * wurde vorher abgefangen und öffnete statt des Knopfes das Glossar. */
          if (e.target !== e.currentTarget) return;
          if (!open && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openNow();
          }
          if (open && (e.key === "i" || e.key === "I" || (e.key === "?" && e.shiftKey))) {
            e.preventDefault();
            setDeep(true);
            setExpanded((v) => !v);
          }
        }}
        className={`inline-flex items-center gap-0.5 cursor-help ${
          underline ? "border-b border-dotted border-mut/70 hover:border-amber focus-visible:border-amber transition-colors" : ""
        } ${className}`}
      >
        {children}
      </span>

      {open && typeof document !== "undefined" && createPortal(
        <div
          id={tipId}
          role="tooltip"
          onMouseEnter={clearTimers}
          onMouseLeave={() => scheduleClose(140)}
          className="fixed z-[9999] w-[345px] max-w-[94vw] pointer-events-auto rounded-xl border border-amber2/65 bg-panel/98 text-ink shadow-2xl shadow-black/60 px-3.5 py-3 text-left backdrop-blur-md toast-in"
          style={{
            left: pos.x,
            top: pos.y,
            transform: pos.above ? "translate(-50%, -100%)" : "translate(-50%, 0)",
          }}
        >
          {/* Kopfzeile + Kategorie + Schließen (Touch) */}
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="min-w-0">
              {title && <div className="font-display font-bold text-[12px] text-amber leading-snug">{title}</div>}
              {category && <div className="text-[9px] uppercase tracking-[0.14em] text-dim mt-0.5">{tr(category)}</div>}
            </div>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); forceClose(); }}
              aria-label={tr("Tooltip schließen")}
              className="text-dim hover:text-ink text-[12px] leading-none px-1 py-0.5 rounded hover:bg-panel2 shrink-0"
            >
              ×
            </button>
          </div>

          {/* 3-Ebenen-Umschalter (global wirksam) */}
          {hasLevelVariants && (
            <div className="flex items-center gap-1 mb-2 p-0.5 rounded-md bg-bg border border-line text-[9.5px]">
              {(["beginner", "advanced", "engineering"] as HelpLevel[]).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setHelpLevel(lv); }}
                  className={`flex-1 py-0.5 px-1.5 rounded font-medium transition ${
                    level === lv ? "bg-panel3 text-amber font-semibold shadow-xs" : "text-mut hover:text-ink"
                  }`}
                >
                  {tr(HELP_LEVEL_LABELS[lv].short)}
                </button>
              ))}
            </div>
          )}

          {/* Haupterklärung (Kernaussage je Erklärungsebene) */}
          <p className="text-[11.5px] leading-relaxed text-ink">{mainExplanation}</p>

          {/* Progressive Vertiefung nach längerem Hover: zusätzliche Praxis-/DSP-Ebene */}
          {deep && level === "beginner" && detail && detail !== short && (
            <p className="text-[11px] leading-relaxed text-mut mt-1.5 border-l-2 border-teal/50 pl-2">
              <span className="text-teal font-medium">{tr("Mehr Kontext:")}</span> {detail}
            </p>
          )}
          {deep && level === "advanced" && engineering && engineering !== detail && (
            <p className="text-[10.5px] leading-relaxed text-mut mt-1.5 border-l-2 border-amber/50 pl-2 num">
              <span className="text-amber font-medium">{tr("DSP-Detail:")}</span> {engineering}
            </p>
          )}
          {!deep && hasLevelVariants && (
            <div className="text-[9.5px] text-dim mt-1">{tr("Kurz weiter verweilen für vertiefte Erklärung · Taste")} <span className="num">i</span> {tr("für Parameterdetails")}</div>
          )}

          {/* Unsicherheits-Erklärung bei unsicheren MKA/Tuning-Schätzwerten */}
          {uncertainty && (
            <div className="mt-2 px-2 py-1.5 rounded-md border border-amber/45 bg-amber/10 text-[10.5px] leading-snug text-amber">
              ▲ {uncertainty}
            </div>
          )}

          {/* Kontextbezogener Echtzeit-Messhinweis (nur bei real geladenem Track!) */}
          {liveHint && (
            <div className="mt-2 px-2 py-1.5 rounded-md border border-teal/40 bg-panel2 text-[10.5px] text-teal num leading-snug">
              {liveHint}
            </div>
          )}

          {example && !expanded && (
            <p className="text-[10px] leading-snug text-mut mt-1.5 num">{example}</p>
          )}

          {/* Ausklappbare Parameter-Spezifikation */}
          {meta && (
            <div className="mt-2 pt-1.5 border-t border-line/80">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}
                className="w-full flex items-center justify-between text-[10px] text-mut hover:text-amber transition font-medium"
              >
                <span>{expanded ? "Technische Parameter ausblenden" : `Einheit (${meta.unit}) · Bereich & Risiken anzeigen`}</span>
                <span className="num">{expanded ? "−" : "+"}</span>
              </button>
              {expanded && (
                <dl className="mt-2 grid gap-1 text-[10px] leading-snug bg-bg/80 rounded-md p-2 border border-line">
                  <div className="flex justify-between gap-2">
                    <dt className="text-dim">{tr("Einheit / Bereich:")}</dt>
                    <dd className="num text-ink font-medium text-right">{meta.unit} · {meta.range}</dd>
                  </div>
                  <div><span className="text-dim">{tr("Wirkung:")}</span> <span className="text-ink/90">{meta.impact}</span></div>
                  <div><span className="text-dim">{tr("Praxis:")}</span> <span className="text-teal">{meta.useCase}</span></div>
                  <div><span className="text-dim">{tr("Risiken:")}</span> <span className="text-amber">{meta.risks}</span></div>
                  <div><span className="text-dim">{tr("Kette:")}</span> <span className="text-mut">{meta.relations}</span></div>
                </dl>
              )}
            </div>
          )}
        </div>,
        document.body
      )}
    </>
  );
}

/** Zentraler Registry-Baustein für alle Fachbegriffe, Parameter & Messwerte. */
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
  const app = useApp();
  const entry = getHelpEntry(id);
  const liveHint = getContextualMeasurementHint(id, app.track?.analysis, app.master?.analysis);
  const uncertainty = getUncertaintyHint(id, app.track?.music, app.track?.tuning?.confidence ?? null);

  return (
    <Tip
      title={entry.term}
      short={entry.levels.beginner}
      detail={entry.levels.advanced}
      engineering={entry.levels.engineering}
      meta={entry.meta}
      liveHint={liveHint}
      uncertainty={uncertainty}
      example={entry.example}
      category={entry.category}
      underline={underline}
      className={className}
    >
      {children ?? entry.term}
    </Tip>
  );
}

/** Fokussierbares kleines „?“-Hilfesymbol für Icons, Buttons oder kompakte Regler. */
export function HelpBadge({ id }: { id: GlossaryId }) {
  return (
    <Term id={id} underline={false}>
      <span
        aria-label={`Hilfe zu ${getHelpEntry(id).term}`}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-line2 bg-panel2 text-[9.5px] num font-bold text-mut hover:text-amber hover:border-amber transition"
      >
        ?
      </span>
    </Term>
  );
}
