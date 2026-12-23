/**
 * PIANO ROLL (P5.1) – Notenraster über die bestehende Pattern-Welt.
 *  - Lesen/Schreiben: composer-IDB (idb.listComposer/putComposer, derselbe Store
 *    wie das Kreativ Studio) – KEINE zweite Datenbank.
 *  - Owner-Vertrag: jede Änderung hängt eine NEUE PatternVersion an (nie überschrieben);
 *    Undo schiebt nur den Versionenzeiger.
 *  - Klang: bestehender creativeSynth (keine zweite Audio-Engine).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { creativeSynth } from "@/lib/audio/creative";
import { idb } from "@/lib/storage";
import type { ComposerProject, Pattern } from "@/lib/composer/projectModel";
import {
  activeVersion, loopMsOf, noteAt, pitchRange, playbackQueue, rollSteps,
  stepVersionPointer, toggleNoteAt,
} from "@/lib/pianoRoll";
import { Icon, Panel, Segmented, Btn } from "@/ui/components";
import { toast } from "@/lib/store";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const noteLabel = (n: number): string => `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

export default function PianoRoll() {
  const [project, setProject] = useState<ComposerProject | null>(null);
  const [patternId, setPatternId] = useState("");
  const [playing, setPlaying] = useState(false);
  const [octaveView, setOctaveView] = useState<"auto" | "low" | "high">("auto");
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    void idb.listComposer()
      .then((list) => {
        if (list.length === 0) return;
        const last = [...list].sort((a, b) => b.updatedAt - a.updatedAt)[0]!;
        setProject(last);
        setPatternId(last.patterns[0]?.id ?? "");
      })
      .catch(() => { /* jsdom/o. indexedDB: leer lassen, UI bleibt nutzbar */ });
  }, []);

  const pattern: Pattern | null = useMemo(
    () => project?.patterns.find((p) => p.id === patternId) ?? null,
    [project, patternId],
  );
  const ver = pattern ? activeVersion(pattern) : null;
  const events = ver?.events ?? [];
  const tempo = project?.meta.tempo ?? 100;
  const bars = ver?.meta.bars ?? 2;
  const steps = rollSteps(bars, project?.meta.timeSigNum ?? 4);

  const range = useMemo(() => {
    const base = pitchRange(events);
    if (octaveView === "low") return { low: Math.max(0, base.low - 12), high: base.low + 11 };
    if (octaveView === "high") return { low: base.high - 11, high: Math.min(127, base.high + 12) };
    return base;
  }, [events, octaveView]);

  const commit = useCallback((next: ComposerProject) => {
    setProject(next);
    void idb.putComposer(next).catch(() => { /* still – UI bleibt */ });
  }, []);

  const onCell = useCallback((note: number, step: number) => {
    if (!project || !pattern) return;
    const existing = noteAt(events, note, step, tempo);
    const next = toggleNoteAt(project, pattern.id, note, step);
    commit(next);
    if (existing) {
      // entfernte Note leise quittieren
    } else {
      creativeSynth.noteOn(note, 0.8, 0.4);
    }
  }, [project, pattern, events, tempo, commit]);

  const undo = useCallback(() => {
    if (!project || !pattern) return;
    commit(stepVersionPointer(project, pattern.id, -1));
    toast("Vorherige Version (nur Zeiger, nichts gelöscht).");
  }, [project, pattern, commit]);

  // Loop-Wiedergabe über den bestehenden creativeSynth
  const stopLoop = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    setPlaying(false);
  }, []);

  const startLoop = useCallback(() => {
    if (!pattern || events.length === 0) return;
    stopLoop();
    setPlaying(true);
    const loop = loopMsOf(bars, tempo, project?.meta.timeSigNum ?? 4);
    const queue = playbackQueue(events);
    let cycle = 0;
    const schedule = () => {
      for (const e of queue) {
        const t = window.setTimeout(() => {
          creativeSynth.noteOn(e.note, Math.max(0.2, Math.min(1, e.vel / 127)), 0.35);
        }, e.at + cycle * loop);
        timersRef.current.push(t);
      }
      cycle += 1;
    };
    schedule();
    const rep = window.setInterval(() => {
      if (!playing && timersRef.current.length > 0) return;
      schedule();
      if (cycle > 100) stopLoop();
    }, loop);
    timersRef.current.push(rep);
  }, [pattern, events, bars, tempo, project, playing, stopLoop]);

  useEffect(() => () => stopLoop(), [stopLoop]);

  const pitches: number[] = [];
  for (let p = range.high; p >= range.low; p--) pitches.push(p);

  return (
    <div className="space-y-3">
      <Panel title="Piano Roll" icon="note" term="live_auto_dj"
        right={
          <div className="flex flex-wrap items-center gap-2">
            {project && project.patterns.length > 0 && (
              <select value={patternId} onChange={(e) => { stopLoop(); setPatternId(e.target.value); }}
                className="num text-[11px] bg-panel2 border border-line rounded px-2 h-7 text-ink"
                aria-label="Pattern wählen">
                {project.patterns.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.kind})</option>
                ))}
              </select>
            )}
            <Segmented small value={octaveView} onChange={(v) => setOctaveView(v as "auto" | "low" | "high")}
              options={[{ id: "low", label: "Tief" }, { id: "auto", label: "Auto" }, { id: "high", label: "Hoch" }]} />
            <Btn className="h-7 text-[11px]" onClick={undo} disabled={!pattern || (pattern?.currentVersion ?? 0) === 0}
              title="Versionenzeiger zurück (löscht nichts)">
              ↩ Undo
            </Btn>
            <Btn kind={playing ? "danger" : "primary"} className="h-7 text-[11px]"
              onClick={() => (playing ? stopLoop() : startLoop())}
              disabled={!pattern || events.length === 0}>
              {playing ? "■ Stopp" : "▶ Loop"}
            </Btn>
          </div>
        }>
        <div className="px-3.5 pb-3">
          {!project || project.patterns.length === 0 ? (
            <p className="text-[11px] text-dim">
              Kein Composer-Projekt gefunden. Lege zuerst im Kreativ Studio ein Pattern an – es erscheint hier zum
              Bearbeiten (gleicher Speicher, keine zweite Datenbank).
            </p>
          ) : !pattern || !ver ? (
            <p className="text-[11px] text-dim">Pattern wählen.</p>
          ) : (
            <>
              <p className="text-[10.5px] text-dim mb-2">
                {steps} Schritte (16tel) · {bars} Takte · {tempo} BPM · {events.length} Noten ·
                Version {pattern.currentVersion + 1}/{pattern.versions.length} –
                <span className="text-teal"> jede Änderung hängt eine neue Version an, nichts wird überschrieben.</span>
              </p>
              <div className="overflow-x-auto border border-line rounded">
                <div className="grid" style={{ gridTemplateColumns: `44px repeat(${steps}, minmax(18px, 1fr))`, minWidth: 44 + steps * 18 }}>
                  {/* Kopfzeile: Taktzahlen */}
                  <div className="sticky left-0 z-10 bg-panel2 border-b border-r border-line" />
                  {Array.from({ length: steps }, (_, s) => (
                    <div key={`h${s}`} className={`text-[8px] text-dim text-center border-b border-line/60 py-0.5 ${s % 4 === 0 ? "bg-panel2" : ""}`}>
                      {s % 4 === 0 ? s / 4 + 1 : ""}
                    </div>
                  ))}
                  {/* Notenzeilen */}
                  {pitches.map((note) => (
                    <div key={note} className="contents">
                      <div className={`sticky left-0 z-10 num text-[9px] px-1 py-0.5 border-r border-b border-line/60 text-mut bg-panel2 ${note % 12 === 0 ? "text-ink" : ""}`}>
                        {noteLabel(note)}
                      </div>
                      {Array.from({ length: steps }, (_, s) => {
                        const has = noteAt(events, note, s, tempo) != null;
                        const barStart = s % 4 === 0;
                        return (
                          <button key={`${note}-${s}`} type="button"
                            onClick={() => onCell(note, s)}
                            aria-label={`${noteLabel(note)} Schritt ${s + 1}${has ? " (gesetzt)" : ""}`}
                            className={`h-5 border-b border-r transition-colors
                              ${has ? "bg-teal border-teal hover:bg-rd" : "bg-bg/40 hover:bg-amber/25"}
                              ${barStart ? "border-r-amber/40" : "border-line/40"}`} />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between mt-2">
                <p className="text-[10px] text-dim flex items-center gap-1">
                  <Icon name="info" size={11} /> Zelle klicken = Note setzen/entfernen (16tel-Grid, Snap am Tempo)
                </p>
                <p className="text-[10px] text-dim num">Loop {Math.round(loopMsOf(bars, tempo, project.meta.timeSigNum))} ms</p>
              </div>
            </>
          )}
        </div>
      </Panel>
      <p className="text-[10px] text-dim">
        Klang über den bestehenden Kreativ-Synth; Wiedergabe nicht im Song-Transport eingebunden (offen).
      </p>
    </div>
  );
}
