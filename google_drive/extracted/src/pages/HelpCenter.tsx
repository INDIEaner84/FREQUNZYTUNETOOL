/**
 * Central Help Center & Studio Knowledge Base – Studio Generation 3.
 * Vollständige Such- und Referenzseite über sämtliche DSP-Parameter, Analysen,
 * 3 Erklärungsebenen (Beginner · Advanced · Engineering), interaktive Lektionen
 * und den automatisierten Parameter-Coverage-Nachweis.
 */
import { useMemo, useState } from "react";
import type { GlossaryCategory } from "@/lib/glossary";
import { downloadText } from "@/lib/audio/render";
import {
  generateHandbookMarkdown, getAllHelpEntries, getContextualMeasurementHint, HELP_LEVEL_LABELS,
  STUDIO_PARAMETER_COVERAGE, STUDIO_PARAMETER_SCHEMA,
} from "@/lib/helpRegistry";
import { setExperienceMode, setHelpLevel, setLearningTourStep, setPage, useApp } from "@/lib/store";
import { Btn, Hint, Icon, Metric, Panel, Segmented } from "@/ui/components";
import { LEARNING_LESSONS } from "@/ui/LearningMode";
import type { HelpLevel } from "@/ui/theme";
import { tr } from "@/i18n";

export default function HelpCenter() {
  const app = useApp();
  const level: HelpLevel = app.settings.helpLevel ?? "beginner";
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<GlossaryCategory | "Alle">("Alle");

  const allEntries = useMemo(() => getAllHelpEntries(), []);
  const categories = useMemo(
    () => ["Alle", ...Array.from(new Set(allEntries.map((e) => e.category)))] as (GlossaryCategory | "Alle")[],
    [allEntries]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((e) => {
      if (cat !== "Alle" && e.category !== cat) return false;
      if (!q) return true;
      return (
        e.term.toLowerCase().includes(q) ||
        e.levels.beginner.toLowerCase().includes(q) ||
        e.levels.advanced.toLowerCase().includes(q) ||
        e.levels.engineering.toLowerCase().includes(q) ||
        e.meta.unit.toLowerCase().includes(q) ||
        e.meta.useCase.toLowerCase().includes(q)
      );
    });
  }, [allEntries, cat, query]);

  const registeredCount = STUDIO_PARAMETER_COVERAGE.filter((c) => c.status === "registered").length;
  const exemptCount = STUDIO_PARAMETER_COVERAGE.filter((c) => c.status === "exempt").length;

  return (
    <div className="grid gap-4 max-w-6xl">
      {/* Kopf-Kennzahlen & Globaler Ebenen-Umschalter */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <Metric label={tr("Erklärte Begriffe")} value={`${allEntries.length}`} unit={tr("Einträge")} tone="text-amber" sub={tr("100 % mit 3 Tiefenebenen")} />
        <Metric label={tr("Parameter-Coverage")} value={`${STUDIO_PARAMETER_COVERAGE.length}`} unit={tr("geprüft")} tone="text-teal" sub={`${registeredCount} Hilfe · ${exemptCount} dokumentiert frei`} />
        <Metric label={tr("Aktive Tiefe")} value={tr(HELP_LEVEL_LABELS[level].short)} tone="text-blu" sub={tr(HELP_LEVEL_LABELS[level].desc)} />
        <Metric label={tr("Geführte Lektionen")} value={`${LEARNING_LESSONS.length}`} unit={tr("Touren")} sub={tr("Nicht-destruktiver Lernmodus")} />
      </div>

      {/* Interaktiver Lernmodus – Lektionen direkt starten */}
      <Panel
        title={tr("Interaktiver Lernmodus – Geführte Studio-Lektionen")}
        icon="compass"
        tone="text-teal"
        term="learning_mode"
        right={
          <Btn kind="primary" onClick={() => {
            setLearningTourStep(0);
            setExperienceMode("pro");
            setPage(LEARNING_LESSONS[0].targetPage);
          }}>
            <Icon name="play" size={12} /> {tr("Komplette Tour starten")} </Btn>
        }
      >
        <div className="p-3.5 grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {LEARNING_LESSONS.map((les, idx) => (
            <button
              key={les.id}
              type="button"
              onClick={() => {
                setLearningTourStep(idx);
                setExperienceMode("pro");
                setPage(les.targetPage);
              }}
              className="text-left rounded-lg border border-line bg-panel2/85 hover:border-teal p-3 transition-all hover:-translate-y-0.5 group"
            >
              <div className="flex items-center justify-between text-[10px] text-teal num mb-1">
                <span>Lektion {idx + 1}</span>
                <span className="group-hover:translate-x-0.5 transition-transform">{tr("Starten →")}</span>
              </div>
              <div className="font-display font-bold text-[12px] text-ink">{les.title}</div>
              <div className="text-[11px] text-mut mt-0.5">{les.question}</div>
            </button>
          ))}
        </div>
      </Panel>

      {/* Zentrale Wissensdatenbank & Parameter-Suche */}
      <Panel
        title={`Zentrales Studio-Lexikon & Parameter-Referenz (${filtered.length} Treffer)`}
        icon="book"
        tone="text-amber"
        term="help_level"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => { downloadText("MUSCAL_Handbuch_Parameterreferenz.md", generateHandbookMarkdown()); }}
              title={tr("Vollständiges Handbuch & Parameterreferenz automatisch aus der zentralen Registry erzeugen")}
              className="text-[10.5px] px-2.5 h-6 rounded border border-teal/50 bg-teal/12 text-teal hover:brightness-110 transition inline-flex items-center gap-1"
            >
              <Icon name="download" size={11} /> {tr("Handbuch (.md)")} </button>
            <Segmented
              small
              value={level}
              onChange={(lv) => setHelpLevel(lv)}
              options={[
                { id: "beginner", label: "Beginner" },
                { id: "advanced", label: "Advanced" },
                { id: "engineering", label: "Engineering" },
              ]}
            />
          </div>
        }
      >
        <div className="p-3.5 grid gap-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("Suche nach Einstellung, Einheit, Formel oder Risiko (z. B. True Peak, Q-Faktor, BS.1770, WSOLA, Knee) …")}
              aria-label={tr("Hilfe durchsuchen")}
              className="flex-1 min-w-60 bg-panel2 border border-line2 rounded-md px-3 h-9 text-[12.5px] placeholder:text-dim"
            />
            <select
              value={cat}
              onChange={(e) => setCat(e.target.value as GlossaryCategory | "Alle")}
              aria-label={tr("Kategorie filtern")}
              className="bg-panel2 border border-line2 rounded-md px-3 h-9 text-[12px]"
            >
              {categories.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
            </select>
          </div>

          <div className="grid md:grid-cols-2 gap-3 max-h-[620px] overflow-y-auto pr-1">
            {filtered.map((entry) => {
              const live = getContextualMeasurementHint(entry.id, app.track?.analysis, app.master?.analysis);
              return (
                <article key={entry.id} className="rounded-lg border border-line bg-panel2/80 p-3.5 grid gap-2 content-start">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold text-[12.5px] text-amber leading-snug">{entry.term}</h3>
                    <span className="text-[9.5px] uppercase tracking-wider text-dim shrink-0 px-1.5 py-0.5 rounded bg-bg border border-line">
                      {tr(entry.category)}
                    </span>
                  </div>

                  <p className="text-[12px] text-ink leading-relaxed">{entry.levels[level]}</p>

                  {live && (
                    <div className="rounded border border-teal/40 bg-teal/10 px-2.5 py-1.5 num text-[10.5px] text-teal">
                      {live}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] pt-2 border-t border-line/70">
                    <div><span className="text-dim">{tr("Einheit:")}</span> <span className="num text-ink font-medium">{entry.meta.unit}</span></div>
                    <div><span className="text-dim">{tr("Bereich:")}</span> <span className="num text-ink font-medium">{entry.meta.range}</span></div>
                    <div className="col-span-2"><span className="text-dim">{tr("Wirkung:")}</span> <span className="text-mut">{entry.meta.impact}</span></div>
                    <div className="col-span-2"><span className="text-dim">{tr("Praxis:")}</span> <span className="text-teal">{entry.meta.useCase}</span></div>
                    <div className="col-span-2"><span className="text-dim">{tr("Risiken:")}</span> <span className="text-amber">{entry.meta.risks}</span></div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel
        title={`Zentrales Parameter-Schema – eine Datenquelle für Regler, Tooltips & Handbuch (${STUDIO_PARAMETER_SCHEMA.length} Parameter)`}
        icon="sliders"
        tone="text-blu"
      >
        <div className="p-3.5 grid gap-2">
          <p className="text-[11px] text-mut"> {tr("Jeder reale Regler ist hier mit technischem Schlüssel, Einheit, Min/Max, Standardwert, Abhängigkeiten und Warnungen definiert. Tooltips, Help Center, Lernmodus und das exportierbare Handbuch werden aus derselben Registry gespeist – keine widersprüchlichen Texte.")} </p>
          <div className="overflow-x-auto max-h-80 overflow-y-auto border border-line rounded-md">
            <table className="w-full text-[10.5px]">
              <thead className="sticky top-0 bg-panel2">
                <tr className="text-mut text-[9.5px] uppercase tracking-[0.1em]">
                  <th className="text-left px-2.5 py-1.5">{tr("Schlüssel")}</th>
                  <th className="text-left px-2 py-1.5">{tr("Name / Modul")}</th>
                  <th className="text-left px-2 py-1.5">{tr("Einheit")}</th>
                  <th className="text-right px-2 py-1.5">{tr("Min – Max (Std.)")}</th>
                  <th className="text-left px-2 py-1.5">{tr("Abhängigkeiten")}</th>
                  <th className="text-left px-2.5 py-1.5">{tr("Warnungen")}</th>
                </tr>
              </thead>
              <tbody>
                {STUDIO_PARAMETER_SCHEMA.map((entry) => (
                  <tr key={entry.key} className="border-t border-line/60 align-top">
                    <td className="px-2.5 py-1.5 num text-amber whitespace-nowrap">{entry.key}</td>
                    <td className="px-2 py-1.5">
                      <div className="text-ink font-medium">{entry.name}</div>
                      <div className="text-[9.5px] text-dim">{entry.module}</div>
                    </td>
                    <td className="px-2 py-1.5 num text-teal whitespace-nowrap">{entry.unit}</td>
                    <td className="px-2 py-1.5 num text-right text-mut whitespace-nowrap">
                      {entry.min ?? "–"} … {entry.max ?? "–"} <span className="text-dim">({entry.defaultValue ?? "–"})</span>
                    </td>
                    <td className="px-2 py-1.5 num text-[9.5px] text-dim">{entry.dependsOn.join(", ") || "–"}</td>
                    <td className="px-2.5 py-1.5 text-amber/90">{entry.warnings.join(" ") || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Panel>

      <Hint> {tr("Überall in der Anwendung kannst du jeden gepunktet unterstrichenen Parameter oder jedes")} <strong>?</strong>{tr("-Symbol mit der Maus überfahren, per")} <strong>{tr("Tab")}</strong> {tr("fokussieren oder auf Touch-Geräten antippen – die gewählte Erklärungsebene (")}<em>{tr(HELP_LEVEL_LABELS[level].label)}</em>) gilt sofort studio-weit.
      </Hint>
    </div>
  );
}
