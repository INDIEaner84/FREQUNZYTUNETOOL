/**
 * Modular Processing Rack – Studio Evolution 3.0.
 * Verarbeitungsstufen lassen sich in der ECHTEN Render-Reihenfolge verschieben,
 * einzeln aktivieren/deaktivieren und auf den Standard zurücksetzen.
 * Die Reihenfolge wird direkt von runMastering() ausgeführt (keine UI-Attrappe).
 */
import {
  DEFAULT_RACK_ORDER, isLimiterLast, normalizeRackOrder, RACK_STAGE_LABELS,
  type ChainSettings, type RackStageId,
} from "@/lib/audio/rules";
import { getState, moveRackStage, patchChain, resetRackOrder, useApp } from "@/lib/store";
import { Icon, Led, Panel, Toggle } from "./components";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

function stageOn(c: ChainSettings, id: RackStageId): boolean {
  if (id === "eq") return c.highpass.on || c.lowShelf.on || c.highShelf.on || c.bands.some((b) => b.on);
  if (id === "comp") return c.comp.on;
  if (id === "transient") return c.transient.on;
  if (id === "stereo") return c.stereo.on;
  return c.limiter.on;
}

function toggleStage(id: RackStageId, on: boolean): void {
  const c = getState().chain;
  if (id === "eq") {
    patchChain({
      highpass: { ...c.highpass, on },
      lowShelf: { ...c.lowShelf, on },
      highShelf: { ...c.highShelf, on },
      bands: c.bands.map((b) => ({ ...b, on })),
    }, true);
  } else if (id === "comp") patchChain({ comp: { ...c.comp, on } }, true);
  else if (id === "transient") patchChain({ transient: { ...c.transient, on } }, true);
  else if (id === "stereo") patchChain({ stereo: { ...c.stereo, on } }, true);
  else patchChain({ limiter: { ...c.limiter, on } }, true);
}

export function RackPanel() {
  const app = useApp();
  const order = normalizeRackOrder(app.chain.rackOrder);
  const limiterLast = isLimiterLast(app.chain.rackOrder);
  const isDefault = order.every((id, i) => id === DEFAULT_RACK_ORDER[i]);

  return (
    <Panel
      title={tr("Modular Processing Rack – reale Verarbeitungsreihenfolge")}
      icon="layers"
      tone="text-amber"
      term="signal_flow"
      right={
        <div className="flex items-center gap-2">
          {!isDefault && (
            <button type="button" onClick={resetRackOrder} className="text-[10.5px] text-amber hover:underline flex items-center gap-1">
              <Icon name="refresh" size={11} /> {tr("Standard")} </button>
          )}
          <span className="num text-[10px] text-dim hidden sm:inline">Input → {order.length} Stufen → Output</span>
        </div>
      }
    >
      <div className="p-3 grid gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {order.map((id, idx) => {
            const on = stageOn(app.chain, id);
            return (
              <div key={id} className="flex items-center gap-1">
                <div className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                  on ? "border-line2 bg-panel2" : "border-line bg-bg/60 opacity-70"
                }`}>
                  <span className="num text-[9.5px] text-dim w-3">{idx + 1}</span>
                  <Led on={on} color={id === "limiter" ? "red" : "amber"} />
                  <span className={`font-display text-[10.5px] font-semibold tracking-tight ${on ? "text-ink" : "text-dim line-through"}`}>
                    {tr(RACK_STAGE_LABELS[id])}
                  </span>
                  <div className="flex flex-col">
                    <button type="button" aria-label={tr("{stage} nach vorne schieben", { stage: RACK_STAGE_LABELS[id] })} disabled={idx === 0}
                      onClick={() => moveRackStage(id, -1)}
                      className="text-dim hover:text-ink disabled:opacity-25 leading-none px-0.5">
                      <Icon name="up" size={11} />
                    </button>
                    <button type="button" aria-label={tr("{stage} nach hinten schieben", { stage: RACK_STAGE_LABELS[id] })} disabled={idx === order.length - 1}
                      onClick={() => moveRackStage(id, 1)}
                      className="text-dim hover:text-ink disabled:opacity-25 leading-none px-0.5">
                      <Icon name="down" size={11} />
                    </button>
                  </div>
                  <Toggle on={on} onChange={(v) => toggleStage(id, v)} label={`${RACK_STAGE_LABELS[id]} aktivieren`} />
                </div>
                {idx < order.length - 1 && <Icon name="chevron" size={11} className="text-dim shrink-0" />}
              </div>
            );
          })}
        </div>

        {!limiterLast ? (
          <div className="rounded-md border border-amber/60 bg-amber/12 px-3 py-2 text-[11px] text-amber leading-snug">
            ▲ <strong>{tr("Achtung:")}</strong> {tr("Der Brickwall-Limiter ist nicht die letzte Stufe. Nachfolgende Verstärkung (z. B. Makeup Gain) kann das True-Peak-Ceiling wieder überschreiten – die Post-Render-QA misst dies und meldet ggf. FAIL.")} </div>
        ) : (
          <div className="text-[10.5px] text-dim leading-snug"> {tr("✓ Standard-sicher: Der Limiter begrenzt als letzte Stufe vor Output Gain das True-Peak-Ceiling. Die Reihenfolge wird beim Klick auf „Mastering starten“ tatsächlich in der DSP-Engine ausgeführt und in Presets gespeichert.")} </div>
        )}
      </div>
    </Panel>
  );
}

// Kleiner Wrapper, damit der Rack-Zustand im Mastering Desk mit einer Zeile eingebunden werden kann.
export function RackSummaryPill() {
  const app = useApp();
  const order = normalizeRackOrder(app.chain.rackOrder);
  const deviates = !isLimiterLast(app.chain.rackOrder);
  return (
    <span className={`num text-[9.5px] px-1.5 py-0.5 rounded border ${deviates ? "border-amber text-amber bg-amber/12" : "border-line text-dim bg-panel2"}`}> {tr("Rack:")} <Term id="signal_flow">{order[0] === "comp" ? "Comp → …" : order.map((id) => RACK_STAGE_LABELS[id].split(" ")[0]).join(" → ")}</Term>
    </span>
  );
}

export { stageOn, toggleStage };
