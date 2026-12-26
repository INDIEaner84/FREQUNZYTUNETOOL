/**
 * Intelligent A/B Comparison – Original · Master · Referenz.
 * Lautheitsangepasst (gleiche Abhörlautheit, ohne die Masterdatei zu verändern),
 * positionssynchron beim Umschalten (Player.setVariant erhält die Zeit) und mit
 * realen Messwerten aller drei Varianten.
 */
import type { Analysis } from "@/lib/audio/analysis";
import type { GlossaryId } from "@/lib/glossary";
import { fmtTimeShort, player, setMatchLoudness, setVariant, togglePlay, useApp } from "@/lib/store";
import { Btn, Icon, Led, Panel } from "./components";
import { Term } from "./tooltip";
import { usePlayhead } from "./transport";
import { tr } from "@/i18n";

interface CardDef {
  id: "original" | "master" | "reference";
  label: string;
  sub: string;
  exists: boolean;
}

export function ABComparePanel() {
  const app = useApp();
  const time = usePlayhead(8);
  const hasMaster = !!app.master;
  const hasRef = !!app.reference;
  const playing = app.playing;

  const cards: CardDef[] = [
    { id: "original", label: "Original", sub: tr("Unveränderte Quelle"), exists: !!app.track },
    { id: "master", label: "Master", sub: tr("Bearbeitete Version"), exists: hasMaster },
    { id: "reference", label: "Referenz", sub: "Klangvergleich", exists: hasRef },
  ];

  const activeVariant = app.variant;
  const anyTwo = [app.track, app.master, app.reference].filter(Boolean).length >= 2;

  const select = (id: "original" | "master" | "reference") => {
    if (id === "master" && !hasMaster) return;
    if (id === "reference" && !hasRef) return;
    setVariant(id);
  };

  return (
    <Panel
      title={tr("Intelligent A/B – Original · Master · Referenz (lautheitsangepasst & positionssynchron)")}
      icon="ab"
      tone="text-amber"
      term="loudness_match"
      right={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMatchLoudness(!app.matchLoudness)}
            className={`num text-[10px] px-2 h-6 rounded border flex items-center gap-1.5 transition ${
              app.matchLoudness ? "border-amber text-amber bg-amber/15 font-semibold" : "border-line text-mut hover:text-ink"
            }`}
            title={tr("Lautheits-Matching ein/aus – gleicht nur die Abhörlautstärke an, niemals die Exportdatei")}
          >
            <Led on={app.matchLoudness} color="amber" />
            <Term id="loudness_match" underline={false}>Loudness-Match {app.matchLoudness ? tr("AN") : tr("AUS")}</Term>
          </button>
          <Btn kind={playing ? "ghost" : "primary"} onClick={togglePlay} disabled={!anyTwo} className="h-6 text-[10.5px] px-2">
            <Icon name={playing ? "pause" : "play"} size={11} /> {playing ? tr("Pause") : tr("Vergleich abspielen")}
          </Btn>
        </div>
      }
    >
      <div className="p-3 grid gap-3">
        {/* Drei Umschaltkarten */}
        <div className="grid sm:grid-cols-3 gap-2">
          {cards.map((c) => {
            const active = activeVariant === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={!c.exists}
                onClick={() => select(c.id)}
                aria-pressed={active}
                className={`text-left rounded-lg border px-3 py-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:-translate-y-0.5 ${
                  active
                    ? c.id === "master" ? "border-grn bg-grn/12 shadow-[0_0_16px_-6px_var(--color-grn)]"
                      : c.id === "reference" ? "border-blu bg-blu/12 shadow-[0_0_16px_-6px_var(--color-blu)]"
                      : "border-amber bg-amber/12 shadow-[0_0_16px_-6px_var(--color-amber)]"
                    : "border-line bg-panel2/80 hover:border-line2"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-display text-[11.5px] font-bold tracking-wide ${active ? "text-ink" : "text-mut"}`}>{c.label}</span>
                  {active && <Led on={true} color={c.id === "master" ? "" : c.id === "reference" ? "blue" : "amber"} />}
                </div>
                <div className="text-[10px] text-dim mt-0.5">{c.sub}</div>
                <div className="num text-[10px] mt-1 text-mut">
                  {c.exists
                    ? `Trim ${player.trimDb(c.id) >= 0 ? "+" : ""}${player.trimDb(c.id).toFixed(2)} dB`
                    : "nicht geladen"}
                </div>
              </button>
            );
          })}
        </div>

        {/* Vergleichstabelle: echte Messwerte */}
        {hasMaster && (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] num">
              <thead>
                <tr className="text-mut text-[9.5px] uppercase tracking-[0.12em]">
                  <th className="text-left font-medium px-2.5 py-1.5">{tr("Messwert")}</th>
                  <th className={`text-right px-2 py-1.5 ${activeVariant === "original" ? "text-amber" : "text-mut"}`}>{tr("Original")}</th>
                  <th className={`text-right px-2 py-1.5 ${activeVariant === "master" ? "text-grn" : "text-mut"}`}>{tr("Master")}</th>
                  <th className={`text-right px-2 py-1.5 ${activeVariant === "reference" ? "text-blu" : "text-mut"}`}>{tr("Referenz")}</th>
                </tr>
              </thead>
              <tbody>
                {([
                  ["Integrated", "integrated_lufs", (a: Analysis) => a.integratedLufs.toFixed(2), " LUFS"],
                  ["True Peak", "true_peak", (a: Analysis) => a.truePeakDb.toFixed(2), " dBTP"],
                  ["LRA", "lra", (a: Analysis) => a.lra.toFixed(1), " LU"],
                  ["Crest", "crest", (a: Analysis) => a.crestDb.toFixed(1), " dB"],
                  ["Korrelation Ø", "correlation", (a: Analysis) => (a.channelCount > 1 ? a.corrMean.toFixed(2) : "Mono"), ""],
                  ["S/M-Energie", "mid_side", (a: Analysis) => (a.channelCount > 1 && a.msRatioDb > -90 ? a.msRatioDb.toFixed(1) : "–"), " dB"],
                ] as [string, GlossaryId, (a: Analysis) => string, string][]).map(([label, term, fn, unit]) => (
                  <tr key={label} className="border-t border-line/60">
                    <td className="px-2.5 py-1.5 text-mut font-body"><Term id={term}>{label}</Term></td>
                    <td className="text-right px-2 py-1.5">{app.track?.analysis ? fn(app.track.analysis) + unit : "–"}</td>
                    <td className="text-right px-2 py-1.5 text-grn">{app.master ? fn(app.master.analysis) + unit : "–"}</td>
                    <td className="text-right px-2 py-1.5 text-blu">{app.reference ? fn(app.reference.analysis) + unit : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-dim border-t border-line pt-2">
          <span>
            {playing
              ? <>{tr("Wiedergabe läuft")} <span className="num text-ink">{fmtTimeShort(time)}</span> {tr("– Variantenwechsel behält exakt die Position bei (kein Neustart).")}</>
              : anyTwo ? "Variantenwechsel über die Karten oder Taste B – beim Abspielen wird die Position nahtlos beibehalten." : "Lade einen Track bzw. mastere ihn, um Original/Master/Referenz zu vergleichen."}
          </span>
          <span className="num text-dim hidden md:inline">{tr("Trim = Ziel-Lautheit Original − Varianten-LUFS (max. ±18 dB)")}</span>
        </div>
      </div>
    </Panel>
  );
}
