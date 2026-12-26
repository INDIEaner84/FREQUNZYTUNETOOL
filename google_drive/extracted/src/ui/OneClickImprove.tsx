/**
 * Ein-Klick-Workflow: „Mach den Sound besser“
 * Analyse → echte Probleme erkennen → regelbasierte DSP-Vorschau →
 * lautheitsangepasster A/B-Vergleich → Übernehmen / Im Pro-Modus prüfen / Verwerfen.
 */
import {
  acceptOneClickImprove, dismissOneClickImprove, openImproveInPro, player,
  setMatchLoudness, setVariant, togglePlay, useApp,
} from "@/lib/store";
import { Btn, Icon, Led, ProgressBar, Segmented, StatusBadge } from "./components";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

export function OneClickImproveModal() {
  const app = useApp();
  const flow = app.improveFlow;
  if (!flow || !flow.open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={tr("Mach den Sound besser")}>
      <div className="w-full max-w-xl rounded-xl border border-amber2/60 bg-panel shadow-2xl shadow-black/70 overflow-hidden toast-in">
        <header className="flex items-center justify-between px-4 h-11 border-b border-line bg-panel2">
          <div className="flex items-center gap-2">
            <Icon name="zap" size={15} className="text-amber" />
            <span className="font-display font-bold text-[13px] tracking-wide uppercase text-amber">
              <Term id="one_click_improve">{tr("Mach den Sound besser")}</Term>
            </span>
          </div>
          <button type="button" onClick={dismissOneClickImprove} className="text-mut hover:text-ink p-1" aria-label={tr("Schließen")}>
            <Icon name="x" size={15} />
          </button>
        </header>

        <div className="p-4 grid gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-mut">{tr("Track")}</div>
              <div className="text-[13.5px] font-semibold text-ink truncate max-w-sm">{flow.trackName}</div>
            </div>
            {!flow.running && <StatusBadge status={flow.qaStatus} />}
          </div>

          {flow.running ? (
            <div className="py-4 grid gap-3">
              <ProgressBar fraction={app.busy.fraction} label={app.busy.label || "Analysiere & berechne regelbasierte DSP-Vorschau …"} />
              <p className="text-[11.5px] text-mut"> {tr("Keine KI – deterministische Messung nach ITU-R BS.1770, Problemerkennung und konservative Mastering-Regeln laufen lokal im Browser.")} </p>
            </div>
          ) : (
            <>
              {/* Lautheitsangepasster A/B-Vergleich */}
              <div className="rounded-lg border border-line2 bg-bg p-3 flex flex-wrap items-center gap-3">
                <button type="button" onClick={togglePlay}
                  className="w-10 h-10 rounded-full bg-amber text-[#1a1206] flex items-center justify-center hover:brightness-110 transition shadow-[0_2px_12px_rgba(255,180,84,0.3)]"
                  aria-label={app.playing ? "Pause" : "Vorschau abspielen"}>
                  <Icon name={app.playing ? "pause" : "play"} size={17} />
                </button>
                <Segmented value={app.variant === "master" ? "master" : "original"}
                  onChange={(v) => setVariant(v)}
                  options={[
                    { id: "original", label: "Original" },
                    { id: "master", label: "Verbessert (Vorschau)" },
                  ]} />
                <button type="button" onClick={() => setMatchLoudness(!app.matchLoudness)}
                  className="ml-auto flex items-center gap-1.5 text-[11px] text-mut hover:text-ink">
                  <Led on={app.matchLoudness} color="amber" />
                  <Term id="loudness_match">{tr("Loudness-Match")}</Term>
                  {app.matchLoudness && app.variant === "master" && (
                    <span className="num text-[10px] text-amber">({player.trimDb("master").toFixed(1)} dB)</span>
                  )}
                </button>
              </div>

              {/* Messvergleich */}
              <div className="grid grid-cols-2 gap-2 num text-[11.5px]">
                <div className="rounded-md border border-line bg-panel2 px-3 py-2">
                  <div className="text-[10px] text-mut font-body"><Term id="integrated_lufs">{tr("Lautheit (LUFS)")}</Term></div>
                  <div className="mt-0.5">
                    <span className="text-mut">{flow.beforeLufs.toFixed(1)}</span>
                    <span className="mx-1.5 text-dim">→</span>
                    <span className="text-amber font-semibold">{flow.afterLufs.toFixed(1)} LUFS</span>
                  </div>
                </div>
                <div className="rounded-md border border-line bg-panel2 px-3 py-2">
                  <div className="text-[10px] text-mut font-body"><Term id="true_peak">{tr("True Peak (dBTP)")}</Term></div>
                  <div className="mt-0.5">
                    <span className="text-mut">{flow.beforeTp.toFixed(2)}</span>
                    <span className="mx-1.5 text-dim">→</span>
                    <span className="text-grn font-semibold">{flow.afterTp.toFixed(2)} dBTP</span>
                  </div>
                </div>
              </div>

              {/* Erkannte Befunde & durchgeführte Korrekturen */}
              <div className="grid sm:grid-cols-2 gap-3 text-[11.5px]">
                <div className="rounded-md border border-line bg-panel2/60 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-mut font-semibold mb-1.5">{tr("Erkannte Befunde")}</div>
                  <ul className="grid gap-1 text-ink/90">
                    {flow.findingsSummary.map((s, i) => <li key={i} className="leading-snug">• {s}</li>)}
                  </ul>
                </div>
                <div className="rounded-md border border-line bg-panel2/60 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-teal font-semibold mb-1.5">{tr("Vorgeschlagene Korrekturen")}</div>
                  <ul className="grid gap-1 text-ink/90">
                    {flow.actionsSummary.map((s, i) => <li key={i} className="leading-snug">• {s}</li>)}
                  </ul>
                </div>
              </div>

              {/* Aktionen */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                <Btn kind="primary" onClick={acceptOneClickImprove}>
                  <Icon name="check" size={14} /> {tr("Übernehmen")} </Btn>
                <Btn kind="blue" onClick={openImproveInPro}>
                  <Icon name="sliders" size={13} /> {tr("Im Pro-Modus feinjustieren")} </Btn>
                <Btn kind="ghost" onClick={dismissOneClickImprove} className="ml-auto">{tr("Verwerfen")}</Btn>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
