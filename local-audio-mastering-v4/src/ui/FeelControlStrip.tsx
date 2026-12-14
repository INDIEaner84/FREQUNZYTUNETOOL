/**
 * Feel-Based Control Strip – musikalische Wirkung statt kryptischer Zahlen.
 * Jeder Klick führt eine dokumentierte, reversible Delta-Anpassung auf dem gemeinsamen Master Bus aus.
 */
import { FEEL_CONTROLS } from "@/lib/audio/intelligence";
import { applyFeelControl, applySoundScene, toggleSceneBypass, useApp } from "@/lib/store";
import { Term, Tip } from "./tooltip";

export function FeelControlStrip() {
  const app = useApp();
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-2">
      <span className="text-[10px] font-display font-semibold uppercase tracking-[0.14em] text-teal mr-1">
        <Term id="feel_control">Feel-Control</Term>
      </span>
      {FEEL_CONTROLS.map((f) => (
        <Tip key={f.id} title={`Feel: ${f.label}`} short={f.explanation} detail="Additiver, nachvollziehbarer DSP-Schritt auf dem gemeinsamen Master Bus. Jederzeit über Bypass oder Reset rücksetzbar." underline={false}>
          <button type="button" onClick={() => applyFeelControl(f.id)}
            className="text-[11px] px-2.5 h-6 rounded-full border border-line2 bg-panel2 text-ink/90 hover:border-teal hover:text-teal active:scale-95 transition">
            + {f.label}
          </button>
        </Tip>
      ))}
      <div className="ml-auto flex items-center gap-1">
        <button type="button" onClick={toggleSceneBypass}
          className={`num text-[9.5px] px-2 h-6 rounded border ${app.partySafe.fxBypass ? "border-amber text-amber bg-amber/10" : "border-line text-dim hover:text-ink"}`}>
          Bypass
        </button>
        <button type="button" onClick={() => applySoundScene("neutral")}
          className="num text-[9.5px] px-2 h-6 rounded border border-line text-dim hover:text-ink">
          Reset
        </button>
      </div>
    </div>
  );
}
