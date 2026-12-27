// MUSCAL-Ecosystem P4 „Nachspielen“ – PracticePassage (Audit §6):
// Abschnitt aus dem Song wählen und wiederholen: freier Loop (P3-Engine),
// Wiederholungs-Zähler, Tempo-Rampe, Auto-Fade nach N, Song-MIDI-Bezug.
// KI-frei, keine erfundenen Daten: alles aus SongObject/Playlist/Deck-Snapshot.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  djClearLoopRegion, djFadeDeckOut, djLoadToDeck, djResetDeckRate, djSeekDeck,
  djSetDeckRate, djSetLoopRegion, djToggleDeckPlay, getState, setSongContext,
  setPage, useApp,
} from "@/lib/store";
import {
  defaultPassage, detectLoopWrap, nextRampRate, normalizePassage,
  type PracticePassage,
} from "@/lib/practiceFeatures";
import { idb } from "@/lib/storage";
import { Btn, Hint, Panel, Toggle } from "@/ui/components";
import { tr } from "@/i18n";

const fmt = (s: number): string => {
  const sec = Math.max(0, Math.round(s));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

export default function PracticeRoom() {
  const app = useApp();
  const [songId, setSongId] = useState<string | null>(app.songContext.songId);
  const song = app.songs.find((s) => s.id === songId) ?? null;
  const [deckId, setDeckId] = useState<"A" | "B">("A");
  const deck = deckId === "A" ? app.dj.deckA : app.dj.deckB;

  const [passage, setPassage] = useState<PracticePassage>({ fromSec: 0, toSec: 16 });
  const [running, setRunning] = useState(false);
  const [wraps, setWraps] = useState(0);
  const [ramp, setRamp] = useState(false);
  const [stopAfter, setStopAfter] = useState<number>(4);
  const [autoFade, setAutoFade] = useState(true);
  const [patternNames, setPatternNames] = useState<Record<string, string>>({});
  const posRef = useRef({ prev: 0, cur: 0 });

  // Song wechselt → Default-Passage (erste Section) + Songkontext merken (P2)
  useEffect(() => {
    if (!song) return;
    setPassage(defaultPassage(song.sections, song.meta.durationSec));
    setSongContext(song.id, app.songContext.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songId]);

  // Pattern-Namen für die MIDI-Anzeige (gleicher idb-Lesepfad wie CreativeMode)
  useEffect(() => {
    void idb.listComposer()
      .then((list) => {
        const names: Record<string, string> = {};
        for (const p of list) for (const pat of p.patterns) names[pat.id] = pat.name;
        setPatternNames(names);
      })
      .catch(() => { /* ohne indexedDB: IDs zeigen */ });
  }, []);

  // Umlauf-Überwachung (nur während der Übung)
  useEffect(() => {
    if (!running) return;
    const h = window.setInterval(() => {
      const s = getState().dj;
      const d = deckId === "A" ? s.deckA : s.deckB;
      const p = normalizePassage(passage);
      if (!p) return;
      const prev = posRef.current.cur;
      posRef.current = { prev, cur: d.position };
      if (detectLoopWrap(prev, d.position, p)) {
        setWraps((w) => {
          const n = w + 1;
          if (ramp) djSetDeckRate(deckId, nextRampRate(n, true));
          return n;
        });
      }
    }, 200);
    return () => window.clearInterval(h);
  }, [running, deckId, passage, ramp]);

  // Auto-Fade: ab N Wiederholungen sanft ausfahren und stoppen
  useEffect(() => {
    if (!running || !autoFade || stopAfter <= 0 || wraps < stopAfter) return;
    djFadeDeckOut(deckId, 1.2);
    const h = window.setTimeout(() => {
      djClearLoopRegion(deckId);
      djResetDeckRate(deckId);
      const s = getState().dj;
      const d = deckId === "A" ? s.deckA : s.deckB;
      if (d.playing) djToggleDeckPlay(deckId);
      setRunning(false);
    }, 1300);
    return () => window.clearTimeout(h);
  }, [wraps, stopAfter, autoFade, running, deckId]);

  const passageNorm = normalizePassage(passage);

  const trackIdxForSong = useMemo(
    () => app.playlist.findIndex((t) => t.songId != null && t.songId === song?.id),
    [app.playlist, song],
  );
  const deckHasSong = deck.trackId != null
    && app.playlist.find((t) => t.id === deck.trackId)?.songId === song?.id;

  const startPractice = () => {
    if (!song || !passageNorm) return;
    if (trackIdxForSong >= 0 && !deckHasSong) djLoadToDeck(deckId, trackIdxForSong, true);
    djSetLoopRegion(deckId, passageNorm.fromSec, passageNorm.toSec);
    if (!deck.playing) djToggleDeckPlay(deckId);
    djSeekDeck(deckId, passageNorm.fromSec);
    djSetDeckRate(deckId, nextRampRate(0, ramp));
    posRef.current = { prev: passageNorm.fromSec, cur: passageNorm.fromSec };
    setWraps(0);
    setRunning(true);
  };

  const stopPractice = () => {
    djClearLoopRegion(deckId);
    djResetDeckRate(deckId);
    setRunning(false);
    setWraps(0);
  };

  const midiRows = useMemo(() => {
    if (!song) return [];
    return song.midiRefs.map((ref) => ({
      patternId: ref.patternId,
      name: patternNames[ref.patternId] ?? ref.patternId,
      offsetSec: ref.offsetSec,
      inPassage: passageNorm != null
        && ref.offsetSec >= passageNorm.fromSec
        && ref.offsetSec < passageNorm.toSec,
    }));
  }, [song, patternNames, passageNorm]);

  if (!song) {
    return (
      <Panel title={tr("Üben · PracticePassage")}>
        <Hint>
          Noch kein Song gewählt. Öffne den Kontext-Tab{" "}
          <button type="button" className="underline text-amber" onClick={() => setPage("musik")}> {tr("Musikbibliothek")} </button>{" "}
          und wähle dort einen Song – er erscheint hier als Übungsgrundlage.
        </Hint>
      </Panel>
    );
  }

  return (
    <div className="grid gap-4">
      <Panel title={tr("Üben · PracticePassage")} right={
        <span className="num text-[10.5px] text-dim">
          {song.meta.title}{song.meta.durationSec > 0 ? ` · ${fmt(song.meta.durationSec)}` : ""}
        </span>
      }>
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <label className="grid gap-1">
            <span className="text-[10px] text-dim uppercase tracking-wider">{tr("Song")}</span>
            <select value={songId ?? ""} onChange={(e) => setSongId(e.target.value || null)}
              className="bg-bg border border-line rounded px-2 py-1.5 text-[12px] text-ink">
              {app.songs.map((s) => <option key={s.id} value={s.id}>{s.meta.title}</option>)}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-[10px] text-dim uppercase tracking-wider">{tr("Deck")}</span>
            <span className="flex gap-1">
              {(["A", "B"] as const).map((id) => (
                <button key={id} type="button" onClick={() => setDeckId(id)}
                  className={`num text-[11px] px-2 py-1.5 rounded border transition ${
                    deckId === id ? "border-amber text-amber bg-[#2e2512]" : "border-line text-mut hover:text-ink"
                  }`}>Deck {id}</button>
              ))}
            </span>
          </label>
          <span className="num text-[10.5px] text-dim pb-1.5">
            {deck.trackId
              ? `${deckHasSong ? tr("Song liegt auf ") : "Spielt: "}${deck.name || "…"}`
              : "Deck leer – Song wird beim Start geladen"}
          </span>
        </div>

        {/* Passage wählen */}
        <div className="border-t border-line/60 pt-3">
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className="text-[10px] text-dim uppercase tracking-wider mr-1"> {tr("Passage:")} </span>
            {song.sections.length > 0 ? song.sections.map((sec) => {
              const active = passageNorm != null
                && Math.abs(passageNorm.fromSec - sec.startSec) < 0.01
                && Math.abs(passageNorm.toSec - sec.endSec) < 0.01;
              return (
                <button key={sec.id} type="button"
                  onClick={() => setPassage({ fromSec: sec.startSec, toSec: sec.endSec })}
                  className={`num text-[10px] px-1.5 py-0.5 rounded border transition ${
                    active ? "border-teal bg-[#142c2a] text-teal" : "border-line bg-bg text-mut hover:text-ink"
                  }`} title={`Abschnitt „${sec.label}“ · ${sec.origin === "auto" ? "automatisch" : "manuell"}`}>
                  {sec.label} · {fmt(sec.startSec)}
                </button>
              );
            }) : (
              <span className="text-[11px] text-dim">{tr("Keine Abschnitte – manuell wählen:")}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[11px] text-mut"> {tr("Von (s)")} <input type="number" min={0} step={0.5} value={passage.fromSec}
                onChange={(e) => setPassage((p) => ({ ...p, fromSec: Number(e.target.value) }))}
                className="w-20 bg-bg border border-line rounded px-1.5 py-1 num text-[11px] text-ink" />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-mut"> {tr("Bis (s)")} <input type="number" min={0} step={0.5} value={passage.toSec}
                onChange={(e) => setPassage((p) => ({ ...p, toSec: Number(e.target.value) }))}
                className="w-20 bg-bg border border-line rounded px-1.5 py-1 num text-[11px] text-ink" />
            </label>
            <span className="num text-[10.5px] text-dim">
              {passageNorm
                ? `${fmt(passageNorm.fromSec)} → ${fmt(passageNorm.toSec)} (${(passageNorm.toSec - passageNorm.fromSec).toFixed(1)} s)`
                : tr("Passage zu kurz (min. 0,1 s)")}
            </span>
          </div>
        </div>

        {/* Übungs-Steuerung */}
        <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-line/60">
          {!running ? (
            <Btn kind="primary" disabled={!passageNorm} onClick={startPractice}>{tr("▶ Passage üben")}</Btn>
          ) : (
            <Btn kind="ghost" onClick={stopPractice}>{tr("■ Stopp & Reset")}</Btn>
          )}
          <span title={tr("Tempo startet bei 0,8× und steigt je Wiederholung um 0,05 bis 1,0×")}>
            <Toggle on={ramp} onChange={(v) => { setRamp(v); if (!v) djResetDeckRate(deckId); }}
              label={tr("Tempo-Rampe")} />
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-mut"> {tr("Auto-Fade nach")} <input type="number" min={1} max={99} value={stopAfter}
              onChange={(e) => setStopAfter(Math.max(1, Number(e.target.value) || 1))}
              className="w-14 bg-bg border border-line rounded px-1.5 py-1 num text-[11px] text-ink" />
            <Toggle on={autoFade} onChange={setAutoFade} label={tr("Wdh.")} />
          </span>
          <span className="ml-auto num text-[11px] text-mut"> {tr("Wiederholungen:")} <span className="text-ink font-semibold">{wraps}</span>
            {ramp && <span className="text-dim"> · Rate {nextRampRate(wraps, true).toFixed(2)}×</span>}
            {running && passageNorm && (
              <span className="text-dim"> · Pos {fmt(deck.position)}</span>
            )}
          </span>
        </div>

        {running && wraps < stopAfter && (
          <p className="text-[10.5px] text-dim mt-2">
            Loop läuft über {fmt(passageNorm?.fromSec ?? 0)}–{fmt(passageNorm?.toSec ?? 0)}.
            Ab Wiederholung {stopAfter} wird sanft ausgefadet und gestoppt.
          </p>
        )}
        <p className="text-[10px] text-dim mt-2">
          Ehrlich: der Zähler erkennt den Sprung Passage-Ende → Passage-Anfang (200-ms-Takt);
          manuelles Seeken zählt nicht. Rate greift weich (50 ms) auf dem gewählten Deck.
        </p>
      </Panel>

      {/* Audio + MIDI synchron: Song-MIDI-Referenzen mit Passagen-Bezug */}
      <Panel title={tr("Audio + Song-MIDI")} right={
        <Btn kind="ghost" onClick={() => setPage("creative")}>{tr("Im Kreativ Studio öffnen")}</Btn>
      }>
        {midiRows.length === 0 ? (
          <Hint>{tr("Der Song hat noch keine Pattern-Referenzen (midiRefs). Lege im Kreativ Studio Patterns an und verknüpfe sie über die Song-Bibliothek.")}</Hint>
        ) : (
          <div className="grid gap-1">
            <div className="flex text-[9.5px] text-dim uppercase tracking-wider">
              <span className="flex-1">{tr("Pattern")}</span>
              <span className="w-24 text-right">{tr("ab (s)")}</span>
              <span className="w-28 text-right">{tr("in Passage?")}</span>
            </div>
            {midiRows.map((r) => (
              <div key={r.patternId} className="flex items-center text-[11.5px] border-t border-line/40 py-1">
                <span className="flex-1 text-ink truncate">{r.name}</span>
                <span className="w-24 text-right num text-mut">{r.offsetSec.toFixed(1)}</span>
                <span className={`w-28 text-right num ${r.inPassage ? "text-teal" : "text-dim"}`}>
                  {r.inPassage ? "ja" : "nein"}
                </span>
              </div>
            ))}
            <p className="text-[10px] text-dim mt-1">
              Passage ab {passageNorm ? fmt(passageNorm.fromSec) : "–"}: die markierten Patterns
              liegen zeitlich darin. Beide Ansichten beziehen sich auf dieselben Sekunden des Songs.
            </p>
          </div>
        )}
      </Panel>
    </div>
  );
}
