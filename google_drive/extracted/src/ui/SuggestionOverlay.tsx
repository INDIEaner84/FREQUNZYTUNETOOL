/**
 * P8.2 Vorschlags-Overlay (§20 kontrolliert übernehmen):
 * Der Assistent schlägt vor – NIE automatisch editieren.
 * Jede Übernahme braucht einen Klick; Schreibaktionen (writesData) eine
 * explizite Freigabe erst danach.
 */
import { useEffect, useMemo, useState } from "react";
import { buildSuggestion, acceptanceMessage, type Suggestion } from "@/lib/assistant/suggestions";
import { describeSound } from "@/lib/audio/soundWords";
import { Icon, Btn } from "@/ui/components";
import { tr } from "@/i18n";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Aktuelle Analysewerte für die Sound-Erklärung (P8.4). */
  analysis?: { spectralCentroid?: number; spectralFlatnessDb?: number } | null;
}

export function SuggestionOverlay({ open, onClose, analysis }: Props) {
  const [query, setQuery] = useState("");
  const [approved, setApproved] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    if (!open) { setQuery(""); setApproved(false); setResult(null); }
  }, [open]);

  const suggestion: Suggestion | null = useMemo(
    () => (query.trim().length >= 3 ? buildSuggestion(query) : null),
    [query],
  );

  if (!open) return null;

  const accept = (s: Suggestion) => {
    const canWrite = !s.requiresApproval || approved;
    if (!canWrite) {
      setResult(acceptanceMessage(s, false));
      setApproved(true); // erster Klick = Freigabe, zweiter = Übernahme (§20)
      return;
    }
    let msg = acceptanceMessage(s, approved);
    if (s.match.intent.id === "sound.explain" && analysis?.spectralCentroid) {
      msg += ` ${describeSound(analysis.spectralCentroid, analysis.spectralFlatnessDb)}`;
    }
    setResult(msg);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center pt-20 px-4" role="dialog" aria-label={tr("Vorschläge")}>
      <div className="bg-panel border border-line rounded-lg w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <Icon name="info" size={14} className="text-teal" /> {tr("Vorschläge – Übernahme nur per Klick")} </h2>
          <button type="button" onClick={onClose} aria-label={tr("Schließen")} className="text-mut hover:text-ink">✕</button>
        </div>
        <div className="p-4 space-y-3">
          <input value={query} onChange={(e) => { setQuery(e.target.value); setApproved(false); setResult(null); }}
            placeholder={tr("Was brauchst du? z. B. „Synth-Sound erklären“, „Übergang vorschlagen“")}
            className="w-full bg-panel2 border border-line rounded px-3 h-9 text-[12.5px] text-ink placeholder:text-dim"
            autoFocus aria-label={tr("Vorschlag anfragen")} />
          {suggestion && (
            <div className="border border-line rounded p-3 bg-panel2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] text-ink font-medium">{suggestion.match.intent.label}</span>
                <span className={`text-[9.5px] px-1.5 py-0.5 rounded ${suggestion.requiresApproval ? "bg-amber/20 text-amber" : "bg-teal/15 text-teal"}`}>
                  {suggestion.requiresApproval ? tr("Schreibaktion – Freigabe nötig") : tr("nur Anzeige")}
                </span>
              </div>
              <Btn kind={suggestion.requiresApproval && !approved ? "danger" : "primary"} className="h-8 text-[11.5px]"
                onClick={() => accept(suggestion)}>
                {suggestion.requiresApproval && !approved ? "⚠ Freigeben (1. Klick)" : "Übernehmen"}
              </Btn>
            </div>
          )}
          {query.trim().length >= 3 && !suggestion && (
            <p className="text-[11.5px] text-dim">{tr("Kein Vorschlag für diese Anfrage (regelbasiert, ohne KI geraten).")}</p>
          )}
          {result && <p className="text-[11.5px] text-teal" role="status">{result}</p>}
          <p className="text-[10px] text-dim">{tr("Nichts wird automatisch geändert – jede Übernahme ist ein bewusster Klick (§20).")}</p>
        </div>
      </div>
    </div>
  );
}
