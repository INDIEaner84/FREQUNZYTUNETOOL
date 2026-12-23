// MUSCAL ACADEMY (Ecosystem P5) – Übungskatalog + Spiele auf der
// bestehenden Learning-Engine (scoreTiming/scorePitch/scoreSequence/
// applyAttempt) und dem bestehenden Sound (creativeSynth/metronome).
// Fortschritt: store.learningState, persistiert in IDB v7; bei gesetztem
// Songkontext zusätzlich am Song verankert (P1). KI-frei, keine neuen
// Audio-Engines, keine erfundenen Werte.
import { useEffect, useRef, useState } from "react";
import { creativeSynth, metronome } from "@/lib/audio/creative";
import { createMidiEngine, type MidiEngine } from "@/lib/audio/midi";
import { midiToHz, scoreSequence, scoreTiming } from "@/lib/learning/engine";
import type { ScoreResult } from "@/lib/learning/types";
import {
  ACADEMY_EXERCISES, exerciseById, pitchScoreResult, sequenceScoreResult,
  type AcademyExercise,
} from "@/lib/learning/catalog";
import { loadLearningFromStore, recordLearningAttempt, recommendNextExercise, useApp } from "@/lib/store";
import { Btn, Hint, Panel } from "@/ui/components";

const INSTRUMENT_LABELS: Record<string, string> = {
  piano: "Klavier",
  guitar: "Gitarre",
  vocal: "Gesang",
  drums: "Schlagwerk",
  sounddesign: "Sound-Design",
  eartraining: "Gehör",
};

const PIANO_MIDIS = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71]; // C4..B4
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const sleep = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));

/** MIDI-Note auf die C4..B4-Tasten falten (Keyboard-Oktaven egal). */
const foldToPiano = (note: number): number => 60 + (((note % 12) + 12) % 12);

export default function Academy() {
  const app = useApp();
  const [selId, setSelId] = useState<string | null>(null);
  const exercise = selId ? exerciseById(selId) : undefined;

  useEffect(() => { void loadLearningFromStore(); }, []);

  /* P-Konsolidierung: MIDI-Keyboard-Eingabe über die BESTEHENDE MidiEngine
     (audio/midi.ts, eine Quelle) – Spiele abonnieren über midiNote$. */
  const [midiEngine, setMidiEngine] = useState<MidiEngine | null>(null);
  const [midiInfo, setMidiInfo] = useState<string>("kein Keyboard verbunden");
  const midiNote$ = useRef<((note: number) => void) | null>(null);

  const connectMidi = async () => {
    if (midiEngine) { midiEngine.stop(); setMidiEngine(null); setMidiInfo("getrennt"); return; }
    const eng = createMidiEngine();
    eng.onNote = (ev) => {
      if (ev.type === "noteon" && ev.velocity > 0) midiNote$?.current?.(ev.note);
    };
    const st = await eng.start();
    if (st === "error" || st === "denied") {
      eng.stop();
      setMidiInfo(st === "denied" ? "Zugriff verweigert" : "nicht verfügbar (Browser/OS)");
      return;
    }
    setMidiEngine(eng);
    setMidiInfo(eng.inputs.length > 0
      ? `${eng.inputs.length} Eingang(e) verbunden`
      : "bereit – kein Gerät erkannt (Tastatur bleibt aktiv)");
  };

  useEffect(() => () => { midiEngine?.stop(); }, [midiEngine]);

  return (
    <div className="grid gap-4">
      <Panel title="Academy – Übungskatalog" right={
        <span className="flex items-center gap-2">
          <button type="button" onClick={() => void connectMidi()}
            title="MIDI-Keyboard für die Spiele verbinden (bestehende MidiEngine)"
            className={`num text-[10px] px-2 py-1 rounded border transition ${
              midiEngine ? "border-teal text-teal bg-[#142c2a]" : "border-line text-mut hover:text-ink"
            }`}>
            {midiEngine ? "MIDI ✓" : "MIDI verbinden"}
          </button>
          <span className="num text-[10px] text-dim">{midiInfo}</span>
          <span className="num text-[10.5px] text-dim">
            {(() => {
              const rec = recommendNextExercise();
              return rec ? (
                <span className="text-teal" title={rec.reason}>
                  Empfehlung: nächste Stufe bei „{exerciseById(rec.exerciseId)?.title ?? rec.exerciseId}“ (Stufe {rec.level}) – {rec.reason}
                </span>
              ) : null;
            })()}{" "}
            {Object.keys(app.learningState.progress).length} Übung(en) mit Fortschritt
          </span>
        </span>
      }>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {ACADEMY_EXERCISES.map((ex) => {
            const rec = app.learningState.progress[ex.id];
            const active = selId === ex.id;
            return (
              <button key={ex.id} type="button" onClick={() => setSelId(active ? null : ex.id)}
                className={`text-left rounded border p-3 transition ${
                  active ? "border-amber bg-[#2e2512]" : "border-line bg-panel2 hover:border-amber/60"
                }`}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[12.5px] font-semibold text-ink">{ex.title}</span>
                  <span className={`num text-[9px] px-1.5 py-0.5 rounded border ${
                    ex.status === "spielbar" ? "border-teal text-teal" : "border-line text-dim"
                  }`}>{ex.status === "spielbar" ? "spielbar" : "Kern da"}</span>
                </div>
                <div className="num text-[10px] text-dim mb-1.5">
                  {INSTRUMENT_LABELS[ex.instrument] ?? ex.instrument} · Stufe {ex.level}
                  {rec ? ` · Best ${rec.bestScore} · ${rec.attempts} Versuche` : " · noch nicht gespielt"}
                </div>
                <p className="text-[11px] text-mut leading-snug">{ex.howTo}</p>
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-dim mt-3">
          Bewertung ausschließlich über die bestehende Engine (kein KI-Scoring); Levels wachsen
          über adaptiveNextLevel (letzte 10 Scores). Bei gesetztem Songkontext wird jedes
          Ergebnis zusätzlich am Song verankert.
        </p>
      </Panel>

      {exercise && exercise.status === "spielbar" && <ExerciseRunner ex={exercise} midiNote$={midiNote$} />}
      {exercise && exercise.status === "kern-da" && (
        <Panel title={`${exercise.title} – Kern vorhanden`}>
          <Hint>
            Der Bewertungskern liegt fertig in <code>src/lib/learning/reconstruction.ts</code>
            (spektral + parameter, zweigliedrig). Das vollständige Spiel-UI wird separat
            ausgeliefert – hier wird nichts simuliert.
          </Hint>
        </Panel>
      )}
    </div>
  );
}

function ExerciseRunner({ ex, midiNote$ }: {
  ex: AcademyExercise;
  midiNote$: { current: ((note: number) => void) | null };
}) {
  if (ex.id === "timing_beat") return <TimingGame ex={ex} midiNote$={midiNote$} />;
  if (ex.id === "pitch_match") return <PitchGame ex={ex} midiNote$={midiNote$} />;
  if (ex.id === "seq_memory") return <SeqGame ex={ex} midiNote$={midiNote$} />;
  return null;
}

function ProgressPanel({ exerciseId }: { exerciseId: string }) {
  const app = useApp();
  const rec = app.learningState.progress[exerciseId];
  return (
    <div className="flex flex-wrap items-center gap-3 num text-[10.5px] text-mut mt-3 pt-3 border-t border-line/60">
      <span>Fortschritt:</span>
      {!rec ? <span className="text-dim">noch kein Versuch</span> : (
        <>
          <span>Versuche <span className="text-ink">{rec.attempts}</span></span>
          <span>Best <span className="text-ink">{rec.bestScore}</span></span>
          <span>Letzt <span className="text-ink">{rec.lastScore}</span></span>
          <span>Serie <span className="text-ink">{rec.streak}</span></span>
          <span>Stufe <span className="text-amber">{rec.level}</span></span>
        </>
      )}
      {app.songContext.songId && <span className="text-dim">· wird am Song verankert</span>}
    </div>
  );
}

/* ---------------- Beat-Timing (metronome + scoreTiming) ------------------ */

function TimingGame({ ex, midiNote$ }: { ex: AcademyExercise; midiNote$: { current: ((n: number) => void) | null } }) {
  const [bpm, setBpm] = useState(100);
  const [running, setRunning] = useState(false);
  const [last, setLast] = useState<ReturnType<typeof scoreTiming> | null>(null);

  useEffect(() => { metronome.setBpm(bpm); }, [bpm]);
  useEffect(() => () => { if (metronome.isRunning()) metronome.stop(); }, []);

  const tap = () => {
    if (!metronome.isRunning()) return;
    const period = 60000 / bpm;
    let off = performance.now() - metronome.getLastBeatMs();
    if (off > period / 2) off -= period; // knapp vor dem nächsten Beat = zu früh
    const t = scoreTiming(off);
    setLast(t);
    recordLearningAttempt(ex.id, t.points);
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.code === "Space" && running) { e.preventDefault(); tap(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, bpm]);

  const toggle = () => {
    if (running) { metronome.stop(); setRunning(false); }
    else { metronome.start(); setRunning(true); }
  };

  // MIDI: Note = Tap (z. B. Drum-Pad), gleiche Bewertung wie Leertaste
  useEffect(() => {
    midiNote$.current = () => { if (running) tap(); };
    return () => { midiNote$.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, bpm]);

  return (
    <Panel title="Beat-Timing" right={
      <span className="num text-[10.5px] text-dim">{bpm} BPM</span>
    }>
      <div className="flex flex-wrap items-center gap-3">
        <Btn kind={running ? "ghost" : "primary"} onClick={toggle}>
          {running ? "■ Metronom stoppen" : "▶ Metronom starten"}
        </Btn>
        <label className="flex items-center gap-2 text-[11px] text-mut">
          BPM
          <input type="range" min={60} max={180} value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))} className="w-36" />
        </label>
        <Btn kind="ghost" disabled={!running} onClick={tap}>Tap (Leertaste)</Btn>
      </div>
      {last && (
        <p className="mt-3 text-[12.5px]">
          <span className={last.points >= 70 ? "text-teal" : "text-red"}>
            {last.rating} · {last.points} Pkt
          </span>
          <span className="text-dim"> ({last.direction})</span>
        </p>
      )}
      <p className="text-[10.5px] text-dim mt-2">
        Fenster: ≤30 ms perfekt, ≤65 ms gut, ≤115 ms knapp – identisch zum bestehenden
        Rhythmustrainer-Scoring (evaluateRhythmTap, eine Quelle).
      </p>
      <ProgressPanel exerciseId={ex.id} />
    </Panel>
  );
}

/* ---------------- Pitch-Match (creativeSynth + scorePitch) --------------- */

function PitchGame({ ex, midiNote$ }: { ex: AcademyExercise; midiNote$: { current: ((n: number) => void) | null } }) {
  const [target, setTarget] = useState(() => 60 + Math.floor(Math.random() * 12));
  const [last, setLast] = useState<ScoreResult | null>(null);

  const playTarget = () => { creativeSynth.noteOn(target, 0.8, 1.4); };

  const answer = (midi: number) => {
    const r = pitchScoreResult(midiToHz(target), midiToHz(midi));
    setLast(r);
    recordLearningAttempt(ex.id, r.total);
    creativeSynth.noteOn(midi, 0.75, 0.5);
    setTarget((t) => {
      let n = t;
      while (n === t) n = 60 + Math.floor(Math.random() * 12);
      return n;
    });
  };

  // MIDI-Keyboard: echte Note beantwortet (auf C4..B4 gefaltet)
  useEffect(() => {
    midiNote$.current = (n) => answer(foldToPiano(n));
    return () => { midiNote$.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return (
    <Panel title="Tonhöhe treffen" right={
      <span className="num text-[10.5px] text-dim">Ziel: {NOTE_NAMES[target % 12]}{4 + Math.floor(target / 12) - 5}</span>
    }>
      <div className="flex flex-wrap items-center gap-3">
        <Btn kind="primary" onClick={playTarget}>🔊 Ziel anhören</Btn>
        <span className="text-[11.5px] text-mut">Dann die Note auf dem Piano antworten (±50 Cent).</span>
      </div>
      <div className="flex mt-3 rounded overflow-hidden border border-line">
        {PIANO_MIDIS.map((m, i) => (
          <button key={m} type="button" onClick={() => answer(m)}
            className={`flex-1 py-3 text-[10px] num border-r border-line last:border-r-0 transition ${
              i % 2 === 0 ? "bg-bg text-ink hover:bg-panel3" : "bg-panel2 text-mut hover:bg-panel3"
            }`} title={`${NOTE_NAMES[i]} (${m})`}>
            {NOTE_NAMES[i]}
          </button>
        ))}
      </div>
      {last && (
        <div className="mt-3 text-[12.5px]">
          <span className={last.passed ? "text-teal" : "text-red"}>
            {last.total} Punkte {last.passed ? "· bestanden" : "· noch nicht"}
          </span>
          <ul className="text-[11px] text-mut mt-1">
            {last.feedback.map((f) => <li key={f}>· {f}</li>)}
          </ul>
        </div>
      )}
      <ProgressPanel exerciseId={ex.id} />
    </Panel>
  );
}

/* ---------------- Sequenz-Memory (creativeSynth + scoreSequence) --------- */

function SeqGame({ ex, midiNote$ }: { ex: AcademyExercise; midiNote$: { current: ((n: number) => void) | null } }) {
  const app = useApp();
  const level = app.learningState.progress[ex.id]?.level ?? ex.level;
  const seqLen = 3 + Math.min(5, Math.max(0, level - 1)); // Stufe 1 → 3 Noten, max. 8
  const [phase, setPhase] = useState<"idle" | "show" | "input" | "done">("idle");
  const [expected, setExpected] = useState<number[]>([]);
  const [actual, setActual] = useState<number[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [last, setLast] = useState<ScoreResult | null>(null);
  const aborted = useRef(false);

  useEffect(() => () => { aborted.current = true; }, []);

  // MIDI-Keyboard: Noten speilen die Folge nach (nur in der Eingabephase)
  useEffect(() => {
    midiNote$.current = (n) => { if (phase === "input") press(foldToPiano(n)); };
    return () => { midiNote$.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, actual, expected]);

  const showSequence = async () => {
    aborted.current = false;
    const seq = Array.from({ length: seqLen }, () => 60 + Math.floor(Math.random() * 12));
    setExpected(seq);
    setActual([]);
    setLast(null);
    setPhase("show");
    for (const m of seq) {
      if (aborted.current) return;
      setActive(m);
      creativeSynth.noteOn(m, 0.7, 0.35);
      await sleep(430);
      if (aborted.current) return;
      setActive(null);
      await sleep(130);
    }
    if (!aborted.current) setPhase("input");
  };

  const press = (midi: number) => {
    if (phase !== "input") return;
    creativeSynth.noteOn(midi, 0.7, 0.3);
    const next = [...actual, midi];
    setActual(next);
    if (next.length >= expected.length) {
      const s = scoreSequence(expected, next, 0);
      setLast(sequenceScoreResult(s, expected.length, next.length));
      recordLearningAttempt(ex.id, s);
      setPhase("done");
    }
  };

  return (
    <Panel title="Sequenz merken" right={
      <span className="num text-[10.5px] text-dim">Stufe {level} · {seqLen} Noten</span>
    }>
      <div className="flex flex-wrap items-center gap-3">
        <Btn kind="primary" disabled={phase === "show" || phase === "input"} onClick={() => void showSequence()}>
          {phase === "idle" ? "▶ Folge anzeigen" : "neue Folge"}
        </Btn>
        <span className="text-[11.5px] text-mut">
          {phase === "show" && "Merken …"}
          {phase === "input" && `Nachspielen (${actual.length}/${expected.length})`}
          {phase === "done" && "Runde beendet."}
          {phase === "idle" && `Zeige ${seqLen} Tasten – danach nachspielen.`}
        </span>
      </div>
      <div className="flex mt-3 rounded overflow-hidden border border-line">
        {PIANO_MIDIS.map((m, i) => (
          <button key={m} type="button" disabled={phase !== "input"} onClick={() => press(m)}
            className={`flex-1 py-3 text-[10px] num border-r border-line last:border-r-0 transition disabled:opacity-50 ${
              active === m ? "bg-amber text-black font-semibold"
                : i % 2 === 0 ? "bg-bg text-ink hover:bg-panel3" : "bg-panel2 text-mut hover:bg-panel3"
            }`} title={`${NOTE_NAMES[i]} (${m})`}>
            {NOTE_NAMES[i]}
          </button>
        ))}
      </div>
      {last && (
        <div className="mt-3 text-[12.5px]">
          <span className={last.passed ? "text-teal" : "text-red"}>
            {last.total} Punkte {last.passed ? "· bestanden" : "· noch nicht"}
          </span>
          <ul className="text-[11px] text-mut mt-1">
            {last.feedback.map((f) => <li key={f}>· {f}</li>)}
          </ul>
        </div>
      )}
      <ProgressPanel exerciseId={ex.id} />
    </Panel>
  );
}
