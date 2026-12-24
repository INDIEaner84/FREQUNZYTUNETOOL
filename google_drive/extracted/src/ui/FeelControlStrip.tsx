/**
 * Feel-Based Control Strip – musikalische Wirkung statt kryptischer Zahlen.
 * Zeigt aktive Additions-Zähler (z. B. „Wärmer ×2“) für sofortige Transparenz.
 */
import { FEEL_CONTROLS } from "@/lib/audio/intelligence";
import { applyFeelControl, applySoundScene, toggleSceneBypass, useApp } from "@/lib/store";
import { Term, Tip } from "./tooltip";
import { tr } from "@/i18n";

export function FeelControlStrip() {
  const app = useApp();
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-panel/92 px-3 py-2">
      <span className="text-[10px] font-display font-semibold uppercase tracking-[0.14em] text-teal mr-1">
        <Term id="feel_control">{tr("Feel-Control")}</Term>
      </span>
      {FEEL_CONTROLS.map((f) => {
        const cnt = app.feelCounts[f.id] ?? 0;
        return (
          <Tip key={f.id} title={`Feel: ${f.label}`} short={f.explanation} detail={tr("Additiver, nachvollziehbarer DSP-Schritt auf dem gemeinsamen Master Bus. Jederzeit über Bypass oder Reset rücksetzbar.")} underline={false}>
            <button type="button" onClick={() => applyFeelControl(f.id)}
              className={`inline-flex items-center gap-1 text-[11px] px-2.5 h-6.5 rounded-full border transition active:scale-95 ${
                cnt > 0
                  ? "border-teal bg-teal/15 text-teal font-semibold"
                  : "border-line2 bg-panel2 text-ink/90 hover:border-teal hover:text-teal"
              }`}>
              <span>+ {f.label}</span>
              {cnt > 0 && <span className="num text-[9.5px] px-1 rounded-full bg-teal/25">×{cnt}</span>}
            </button>
          </Tip>
        );
      })}
      <div className="ml-auto flex items-center gap-1">
        <button type="button" onClick={toggleSceneBypass}
          className={`num text-[9.5px] px-2 h-6 rounded border transition ${app.partySafe.fxBypass ? "border-amber text-amber bg-amber/15 font-semibold" : "border-line text-dim hover:text-ink"}`}> {tr("Bypass")} </button>
        <button type="button" onClick={() => applySoundScene("neutral")}
          className="num text-[9.5px] px-2 h-6 rounded border border-line text-dim hover:text-ink transition"> {tr("Reset")} </button>
      </div>
    </div>
  );
}
