/**
 * PIANO ROLL (P5.1) – Notenraster über die bestehende Pattern-Welt.
 *  - Lesen/Schreiben: composer-IDB (idb.listComposer/putComposer, derselbe Store
 *    wie das Kreativ Studio) – KEINE zweite Datenbank.
 *  - Owner-Vertrag: jede Änderung hängt eine NEUE PatternVersion an (nie überschrieben);
 *    Undo schiebt nur den Versionenzeiger.
 *  - Klang: bestehender creativeSynth (keine zweite Audio-Engine).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { creativeSynth, type SynthVoiceId } from "@/lib/audio/creative";
import { idb } from "@/lib/storage";
import type { ComposerProject, Pattern } from "@/lib/composer/projectModel";
import {
  activeVersion, loopMsOf, noteAt, pitchRange, playbackQueue, rollSteps,
  stepVersionPointer, toggleNoteAt,
} from "@/lib/pianoRoll";
import { takeToPattern } from "@/lib/composer/projectModel";
import { exportMidi } from "@/lib/composer/midiExport";
import { Icon, Panel, Segmented, Btn } from "@/ui/components";
import { setReferenceFromTrack, toast, useApp } from "@/lib/store";
import { TrackPicker } from "@/ui/TrackPicker";
import { tr } from "@/i18n";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const noteLabel = (n: number): string => `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

export default function PianoRoll() {
  const app = useApp();
  const appPlaylist = app.playlist;
  const [project, setProject] = useState<ComposerProject | null>(null);
  const [patternId, setPatternId] = useState("");
  const [playing, setPlaying] = useState(false);
  const [takeId, setTakeId] = useState("");
  /** P6.4: Stimmen-A/B mit Crossfade (Equal-Power, beide Stimmen gleichzeitig). */
  const [voiceA, setVoiceA] = useState<SynthVoiceId>("keys");
  const [voiceB, setVoiceB] = useState<SynthVoiceId>("pad");
  const [voiceSlot, setVoiceSlot] = useState<"A" | "B">("A");
  const [crossfadeMs, setCrossfadeMs] = useState(600);
  const crossfadeAnimRef = useRef<number | null>(null);
  const [refPickerOpen, setRefPickerOpen] = useState(false);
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

  const applyVoice = useCallback(() => {
    creativeSynth.setVoicePair(voiceA, voiceB);
    if (crossfadeAnimRef.current === null) {
      creativeSynth.setCrossfadePosition(voiceSlot === "A" ? 0 : 1);
    }
  }, [voiceSlot, voiceA, voiceB]);

  /** P6.4: Slot-Wechsel mit Crossfade-Animation (0 ms = sofort, wie bisher). */
  const toggleSlot = useCallback(() => {
    const next = voiceSlot === "A" ? "B" : "A";
    setVoiceSlot(next);
    const from = creativeSynth.getCrossfadePosition();
    const to = next === "A" ? 0 : 1;
    if (crossfadeAnimRef.current !== null) cancelAnimationFrame(crossfadeAnimRef.current);
    if (crossfadeMs <= 0 || from === to) {
      crossfadeAnimRef.current = null;
      creativeSynth.setCrossfadePosition(to);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / crossfadeMs);
      creativeSynth.setCrossfadePosition(from + (to - from) * k);
      if (k < 1) {
        crossfadeAnimRef.current = requestAnimationFrame(step);
      } else {
        crossfadeAnimRef.current = null;
      }
    };
    crossfadeAnimRef.current = requestAnimationFrame(step);
  }, [voiceSlot, crossfadeMs]);

  useEffect(() => () => {
    if (crossfadeAnimRef.current !== null) cancelAnimationFrame(crossfadeAnimRef.current);
  }, []);

  const onCell = useCallback((note: number, step: number) => {
    if (!project || !pattern) return;
    const existing = noteAt(events, note, step, tempo);
    const next = toggleNoteAt(project, pattern.id, note, step);
    commit(next);
    if (existing) {
      // entfernte Note leise quittieren
    } else {
      applyVoice();
      creativeSynth.noteOn(note, 0.8, 0.4);
    }
  }, [project, pattern, events, tempo, commit, applyVoice]);

  /** P5.4: Take → eigenes Pattern (immutable, Take bleibt). */
  const onTakeToPattern = useCallback(() => {
    if (!project || !takeId) return;
    const take = project.takes.find((t) => t.id === takeId);
    const next = takeToPattern(project, takeId, `Pattern aus Take ${takeId.replace(/^take-\d+-/, "")}`);
    if (next === project) return;
    commit(next);
    const created = next.patterns[next.patterns.length - 1];
    if (created) setPatternId(created.id);
    setTakeId("");
    toast(`Take → Pattern „${created?.name ?? ""}“ (${take?.events.length ?? 0} Noten). Take bleibt erhalten.`);
  }, [project, takeId, commit]);

  /** P5.4: Aktuelles Pattern als .mid exportieren (bestehender midiExport). */
  const onExportMidi = useCallback(() => {
    if (!pattern || !ver || ver.events.length === 0 || !project) return;
    const bytes = exportMidi([{ name: pattern.name, events: ver.events }], tempo);
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([ab], { type: "audio/midi" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${pattern.name.replace(/[^\w\-]+/g, "_") || "pattern"}.mid`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`MIDI exportiert: ${a.download} (${ver.events.length} Noten).`);
  }, [pattern, ver, project, tempo]);

  const undo = useCallback(() => {
    if (!project || !pattern) return;
    commit(stepVersionPointer(project, pattern.id, -1));
    toast(tr("Vorherige Version (nur Zeiger, nichts gelöscht)."));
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
          applyVoice();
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
  }, [pattern, events, bars, tempo, project, playing, stopLoop, applyVoice]);

  useEffect(() => () => stopLoop(), [stopLoop]);

  const pitches: number[] = [];
  for (let p = range.high; p >= range.low; p--) pitches.push(p);

  return (
    <div className="space-y-3">
      <Panel title={tr("Piano Roll")} icon="note" term="live_auto_dj"
        right={
          <div className="flex flex-wrap items-center gap-2">
            {project && project.patterns.length > 0 && (
              <select value={patternId} onChange={(e) => { stopLoop(); setPatternId(e.target.value); }}
                className="num text-[11px] bg-panel2 border border-line rounded px-2 h-7 text-ink"
                aria-label={tr("Pattern wählen")}>
                {project.patterns.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.kind})</option>
                ))}
              </select>
            )}
            <Btn className="h-7 text-[11px]" title={tr("UX: Audio-Referenz aus der Bibliothek laden (Owner: Composer → Referenz)")}
              onClick={() => setRefPickerOpen(true)}> {tr("Referenz")} </Btn>
            {project && project.takes.length > 0 && (
              <>
                <select aria-label={tr("Take wählen")} value={takeId}
                  onChange={(e) => setTakeId(e.target.value)}
                  className="num text-[11px] bg-panel2 border border-line rounded px-2 h-7 text-ink">
                  <option value="">{tr("Take…")}</option>
                  {project.takes.map((t) => (
                    <option key={t.id} value={t.id}>
                      Take {t.id.replace(/^take-\d+-/, "")} ({t.events.length} N.)
                    </option>
                  ))}
                </select>
                <Btn className="h-7 text-[11px]" disabled={!takeId} title={tr("P5.4: Take als neues Pattern übernehmen (Take bleibt erhalten)")}
                  onClick={onTakeToPattern}> {tr("→ Pattern")} </Btn>
              </>
            )}
            <Segmented small value={octaveView} onChange={(v) => setOctaveView(v as "auto" | "low" | "high")}
              options={[{ id: "low", label: tr("Tief") }, { id: "auto", label: "Auto" }, { id: "high", label: tr("Hoch") }]} />
            <Btn className="h-7 text-[11px]" onClick={undo} disabled={!pattern || (pattern?.currentVersion ?? 0) === 0}
              title={tr("Versionenzeiger zurück (löscht nichts)")}> {tr("↩ Undo")} </Btn>
            <Btn kind={playing ? "danger" : "primary"} className="h-7 text-[11px]"
              onClick={() => (playing ? stopLoop() : startLoop())}
              disabled={!pattern || events.length === 0}>
              {playing ? "■ Stopp" : "▶ Loop"}
            </Btn>
            <span className="flex items-center gap-1 text-[10px] text-dim" title={tr("P6.4: Stimmen-A/B mit Crossfade (Equal-Power) – beide Stimmen spielen gleichzeitig, der Regler bestimmt die Übergangszeit")}>
              <select aria-label={tr("Stimme A")} value={voiceA} onChange={(e) => setVoiceA(e.target.value as SynthVoiceId)}
                className="num text-[10.5px] bg-panel2 border border-line rounded px-1 h-7 text-ink">
                {(["keys", "pad", "bass", "bell"] as SynthVoiceId[]).map((v) => <option key={v} value={v}>A: {v}</option>)}
              </select>
              <select aria-label={tr("Stimme B")} value={voiceB} onChange={(e) => setVoiceB(e.target.value as SynthVoiceId)}
                className="num text-[10.5px] bg-panel2 border border-line rounded px-1 h-7 text-ink">
                {(["keys", "pad", "bass", "bell"] as SynthVoiceId[]).map((v) => <option key={v} value={v}>B: {v}</option>)}
              </select>
              <button type="button" onClick={toggleSlot}
                className={`num text-[10.5px] px-1.5 h-7 rounded border transition ${
                  voiceSlot === "A" ? "border-teal text-teal bg-teal/10" : "border-amber text-amber bg-amber/10"
                }`} title={tr("Aktive Stimme umschalten")}>
                {voiceSlot}
              </button>
              <input type="range" aria-label={tr("Crossfade-Zeit")} min={0} max={2000} step={100} value={crossfadeMs}
                onChange={(e) => setCrossfadeMs(Number(e.target.value))}
                className="w-16 accent-teal" title={`Crossfade-Zeit: ${crossfadeMs} ms (0 = sofort)`} />
              <span className="num text-[9.5px] w-9 text-right">{crossfadeMs} ms</span>
            </span>
            <Btn className="h-7 text-[11px]" onClick={onExportMidi}
              disabled={!pattern || events.length === 0}
              title={tr("Aktuelles Pattern als Standard-MIDI exportieren")}>
              .mid
            </Btn>
          </div>
        }>
        <div className="px-3.5 pb-3">
          {!project || project.patterns.length === 0 ? (
            <p className="text-[11px] text-dim"> {tr("Kein Composer-Projekt gefunden. Lege zuerst im Kreativ Studio ein Pattern an – es erscheint hier zum Bearbeiten (gleicher Speicher, keine zweite Datenbank).")} </p>
          ) : !pattern || !ver ? (
            <p className="text-[11px] text-dim">{tr("Pattern wählen.")}</p>
          ) : (
            <>
              <p className="text-[10.5px] text-dim mb-2">
                {steps} Schritte (16tel) · {bars} Takte · {tempo} BPM · {events.length} Noten ·
                Version {pattern.currentVersion + 1}/{pattern.versions.length} –
                <span className="text-teal"> {tr("jede Änderung hängt eine neue Version an, nichts wird überschrieben.")}</span>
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
      {refPickerOpen && (
        <TrackPicker target="A" tracks={appPlaylist}
          onPick={(i) => {
            const pt = appPlaylist[i];
            if (pt) setReferenceFromTrack(pt);
            setRefPickerOpen(false);
          }}
          onClose={() => setRefPickerOpen(false)} />
      )}
    </div>
  );
}
