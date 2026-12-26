/**
 * UX (Owner-Zielbild): Die Bibliothek ist eine kontextuelle Ressource –
 * „Das Deck bestimmt das Ziel, die Bibliothek liefert den Inhalt.“
 * Vollbild-Panel (mobile ✓) mit Ziel-Deck-Beschriftung; das Ziel bleibt
 * über Suche/Filter bestehen. Auswahl = nur laden, KEIN Auto-Play.
 */
import { useMemo, useState } from "react";
import type { DeckId } from "@/lib/audio/liveDj";
import type { PlaylistTrack } from "@/lib/audio/djmix";
import { Icon } from "@/ui/components";
import { fmtTimeShort } from "@/lib/store";

interface Props {
  target: DeckId;
  tracks: PlaylistTrack[];
  onPick: (trackIndex: number) => void;
  onClose: () => void;
}

export function TrackPicker({ target, tracks, onPick, onClose }: Props) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tracks.map((tr, i) => ({ tr, i }));
    return tracks
      .map((tr, i) => ({ tr, i }))
      .filter(({ tr }) => tr.name.toLowerCase().includes(q) || (tr.artist ?? "").toLowerCase().includes(q));
  }, [tracks, query]);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-stretch justify-center sm:p-6" role="dialog" aria-label={`Track laden für Deck ${target}`}>
      <div className="bg-panel border border-line w-full max-w-2xl flex flex-col shadow-2xl sm:rounded-lg sm:my-8 overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line shrink-0">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <Icon name="folder" size={14} className="text-amber" />
            Track laden → <span className="text-amber">Deck {target}</span>
          </h2>
          <button type="button" onClick={onClose} aria-label="Schließen" className="text-mut hover:text-ink text-lg leading-none">✕</button>
        </div>
        <div className="px-4 pt-3 shrink-0">
          <input value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Suchen (Name, Interpret)…"
            className="w-full bg-panel2 border border-line rounded px-3 h-9 text-[12.5px] text-ink placeholder:text-dim"
            autoFocus aria-label="Track suchen" />
          <p className="text-[10px] text-dim mt-1.5">Auswahl lädt nur – Abspielen bleibt eine eigene Aktion.</p>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2 min-h-0">
          {filtered.length === 0 ? (
            <p className="text-[11.5px] text-dim px-2 py-6 text-center">
              Kein Treffer. Tracks zuerst über „Ordner“/„Dateien“ in die Bibliothek laden.
            </p>
          ) : (
            filtered.map(({ tr, i }) => (
              <button key={tr.id} type="button" onClick={() => onPick(i)}
                className="w-full text-left px-3 py-2 rounded hover:bg-amber/10 focus:bg-amber/15 focus:outline-none group">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon name="play" size={11} className="text-dim group-hover:text-amber shrink-0" />
                  <span className="text-[12.5px] text-ink truncate">{tr.name}</span>
                  <span className="num text-[10px] text-mut ml-auto shrink-0">{fmtTimeShort(tr.duration)}</span>
                </div>
                <div className="num text-[10px] text-dim pl-5">
                  {tr.artist || "Lokal"} · {tr.bpm} BPM · {tr.camelot?.code ?? "–"}
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
