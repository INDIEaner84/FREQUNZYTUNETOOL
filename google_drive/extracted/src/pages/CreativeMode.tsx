/**
 * CREATIVE MODE – Loops · Keyboard · Rhythmustrainer · Musical Challenge · Frequency Playground.
 * Läuft über den EINEN gemeinsamen Unified Master Bus & übernimmt den aktuellen A4-Kammerton
 * (z. B. 432 Hz / 440 Hz) sowie optional BPM & Tonart des aktiven Tracks/DJ-Decks.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildScaleChords, creativeSynth, evaluateRhythmTap, generateChallengePattern,
  isMidiInScale, loopStation, metronome, NOTE_LABELS, SCALE_DEFS,
  type LoopSourceKind, type ScaleId, type SynthVoiceId,
} from "@/lib/audio/creative";
import {
  bindCc, ccToValue, DEFAULT_CC_MAPPINGS, loadMidiMappings, MIDI_CC_TARGETS,
  parseMidiMessage, saveMidiMappings, type MidiCcMapping, type MidiCcTargetId,
} from "@/lib/audio/midiCc";
import { computePlaygroundFrequencies, type PlaygroundFilterType, type PlaygroundWave } from "@/lib/audio/playground";
import {
  createTake, loopLengthMs, wrapToLoop,
  type MidiRecordEvent, type RecordMode,
} from "@/lib/composer/midiRecording";
import {
  addPattern, addSection, addTake, appendPatternVersion, assignPatternToSection,
  createPattern, createProject, deletePattern, deleteSection,
  renamePattern, renameSection,
  type ComposerProject, type PatternKind,
} from "@/lib/composer/projectModel";
import { idb } from "@/lib/storage";
import { RollingMidiBuffer } from "@/lib/composer/rollingBuffer";
import { findRelatedTake } from "@/lib/composer/patternCapture";
import {
  harmonicFit, recognizeChord, suggestNextChords, NOTE_NAMES,
  type ChordRecognition, type ChordSuggestion,
} from "@/lib/composer/harmony";
import { exportArrangement, exportMidi } from "@/lib/composer/midiExport";
import {
  buildLibrary, currentBars, filterPatterns, similarPatterns,
  type LibraryEntry, type LibraryFilter,
} from "@/lib/composer/library";
import {
  TRANSPORT_ACTIONS, TRANSPORT_LABELS, bindingFor, defaultMapping,
  resolveControlChange, setBinding,
  type ControllerMapping, type TransportAction,
} from "@/lib/composer/controllerMapping";
import {
  JITTER_GATE_MS, measureTimerJitter, type JitterStats,
} from "@/lib/composer/latencyGate";
import { useLicense } from "@/lib/useLicense";
import {
  exportLoopSlotWav, setExperienceMode, setPage, toast, togglePlayground,
  transferLoopToPlaylist, transferLoopToStudio, triggerPlaygroundSweep,
  updatePlayground, useApp,
} from "@/lib/store";
import { Btn, Fader, Hint, Icon, Led, Panel, Segmented } from "@/ui/components";
import { LiveReactionPanel } from "@/ui/LiveVisuals";
import { MasterControlBar } from "@/ui/MasterControlBar";
import { RotaryKnob } from "@/ui/RotaryKnob";
import { tr } from "@/i18n";

const KEYBOARD_MAP: Record<string, number> = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12,
};
const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

export default function CreativeMode() {
  const app = useApp();
  const activeA4 = app.masterTuningMode !== "original" ? app.masterTargetHz : 440.0;

  /* --- Keyboard & Skala --- */
  const [voice, setVoice] = useState<SynthVoiceId>("keys");
  const [octave, setOctave] = useState(4);
  const [rootPc, setRootPc] = useState(9); // A
  const [scale, setScale] = useState<ScaleId>("minor");
  const [pressedMidis, setPressedMidis] = useState<number[]>([]);
  const [midiStatus, setMidiStatus] = useState<string>("nicht verbunden");
  const [kbTyping, setKbTyping] = useState(false);
  /* --- MIDI-CC-Zuordnung (Learn-Modus, lokal gespeichert) --- */
  const [ccMappings, setCcMappings] = useState<MidiCcMapping[]>(() => loadMidiMappings());
  const [learnTarget, setLearnTarget] = useState<MidiCcTargetId | null>(null);
  const [lastCc, setLastCc] = useState<{ cc: number; value: number } | null>(null);
  const ccMappingsRef = useRef(ccMappings);
  const learnRef = useRef<MidiCcTargetId | null>(null);
  ccMappingsRef.current = ccMappings;
  learnRef.current = learnTarget;

  /* --- Loop Station --- */
  const [loopBpm, setLoopBpm] = useState(100);
  const [loopBars, setLoopBars] = useState<1 | 2 | 4>(2);
  const [loopSource, setLoopSource] = useState<LoopSourceKind>("master");

  /* --- Composer A1: MIDI-Recording (Modus + Quantize + Takes) --- */
  const [recMode, setRecMode] = useState<RecordMode>("replace");
  const [qGrid, setQGrid] = useState(0.25); // 0.25 = Sechzehntel
  const [qStrength, setQStrength] = useState(100); // %
  const [qSwing, setQSwing] = useState(0); // %
  const [recording, setRecording] = useState(false);
  const [recCount, setRecCount] = useState(0);
  /* Projekt = Single Source of Truth (Takes/Patterns/Sections) – Paket A2/D2-UI */
  const [project, setProject] = useState<ComposerProject>(() => createProject("Mein Song"));
  const takes = project.takes;
  const [newPatternKind, setNewPatternKind] = useState<PatternKind>("melody");
  /** UI-Iteration §11.8: Pattern, das gerade im Rename-Modus ist. */
  const [renamingPat, setRenamingPat] = useState<string | null>(null);

  /* --- Musikbibliothek §6.5 (Sicht auf den bestehenden composer-Store) --- */
  const [libEntries, setLibEntries] = useState<LibraryEntry[]>([]);
  const [libText, setLibText] = useState("");
  const [libKind, setLibKind] = useState<PatternKind | "all">("all");
  const [libBpmMin, setLibBpmMin] = useState("");
  const [libBpmMax, setLibBpmMax] = useState("");
  const [libBarsMin, setLibBarsMin] = useState("");
  const [libBarsMax, setLibBarsMax] = useState("");
  const [libTarget, setLibTarget] = useState<LibraryEntry | null>(null);

  const refreshLibrary = useCallback(async () => {
    try {
      const list = await idb.listComposer();
      setLibEntries(buildLibrary([...list].sort((a, b) => b.updatedAt - a.updatedAt)));
    } catch {
      /* jsdom ohne indexedDB / erster Start → Liste bleibt still leer */
    }
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  /** Freitext-Input → optionaler Zahlenwert (leer/Unsinn = kein Filter). */
  const parseOpt = (s: string): number | undefined => {
    const t = s.trim();
    if (!t) return undefined;
    const v = Number(t);
    return Number.isFinite(v) ? v : undefined;
  };
  const libFilter: LibraryFilter = {
    text: libText,
    kind: libKind,
    bpmMin: parseOpt(libBpmMin),
    bpmMax: parseOpt(libBpmMax),
    barsMin: parseOpt(libBarsMin),
    barsMax: parseOpt(libBarsMax),
  };
  const libFiltered = filterPatterns(libEntries, libFilter);
  const libSimilar = libTarget ? similarPatterns(libEntries, libTarget, 0.5) : [];

  /* Auto-Save in die bestehende IndexedDB (composer-Store, DB v4) + letztes Projekt laden. */
  useEffect(() => {
    void idb.putComposer(project).catch(() => { /* ohne indexedDB still bleiben */ });
  }, [project]);
  useEffect(() => {
    void idb.listComposer()
      .then((list) => {
        if (list.length === 0) return;
        const last = [...list].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        setProject(last);
      })
      .catch(() => { /* jsdom/o. indexedDB: Default-Projekt behalten */ });
  }, []);

  /* --- C1 Harmony Builder: Echtzeit-Erkennung + kontextuelle Vorschläge --- */
  const liveChord = useMemo(() => recognizeChord(pressedMidis), [pressedMidis]);
  const [chordHistory, setChordHistory] = useState<ChordRecognition[]>([]);
  const heldChordRef = useRef<ChordRecognition | null>(null);
  const prevNoteCountRef = useRef(0);

  /* Verlauf: ein gehaltener Akkord (≥3 Noten), der losgelassen wird, wandert in den Verlauf. */
  useEffect(() => {
    const c = recognizeChord(pressedMidis);
    if (c) heldChordRef.current = c;
    if (prevNoteCountRef.current >= 3 && pressedMidis.length === 0 && heldChordRef.current) {
      const done = heldChordRef.current;
      setChordHistory((h) => [...h.slice(-7), done]);
      heldChordRef.current = null;
    }
    prevNoteCountRef.current = pressedMidis.length;
  }, [pressedMidis]);

  const chordContext = liveChord
    ?? (chordHistory.length > 0 ? chordHistory[chordHistory.length - 1] : null);
  const suggestions = useMemo(
    () => suggestNextChords(chordContext, chordHistory, rootPc, scale === "major" ? "Dur" : "Moll"),
    [chordContext, chordHistory, rootPc, scale],
  );

  const playChordMidis = useCallback((midis: number[]) => {
    midis.forEach((m) => creativeSynth.noteOn(m, 0.85));
    window.setTimeout(() => midis.forEach((m) => creativeSynth.noteOff(m)), 750);
  }, []);

  /* Vorschlag annehmen: hörbar machen + in den Verlauf übernehmen (bleibt wählbar). */
  const acceptSuggestion = useCallback((s: ChordSuggestion) => {
    playChordMidis(s.midis);
    setChordHistory((h) => [...h.slice(-7), {
      rootPc: s.rootPc, quality: s.quality, bassPc: s.rootPc, inversion: 0,
      label: s.label, midis: s.midis,
    }]);
  }, [playChordMidis]);

  const recRef = useRef({ active: false, start: 0, loopMs: 4800, events: [] as MidiRecordEvent[] });
  /* B1: Retrospective Capture – sammelt IMMER (auch ohne Record) */
  const retroRef = useRef(new RollingMidiBuffer());

  useEffect(() => {
    recRef.current.loopMs = loopLengthMs({ bpm: loopBpm, bars: loopBars });
  }, [loopBpm, loopBars]);

  /** Sammelt jede Note (Keyboard/Tastatur/MIDI): immer für Retro-Keep, zusätzlich für Record. */
  const recordNote = useCallback((note: number, vel: number) => {
    const vel127 = Math.max(0, Math.min(127, Math.round(vel * 127)));
    retroRef.current.push(note, vel127, performance.now());
    const r = recRef.current;
    if (!r.active) return;
    r.events.push({ note, vel: vel127, at: wrapToLoop(performance.now() - r.start, r.loopMs) });
    setRecCount(r.events.length);
  }, []);

  const toggleRecord = useCallback(() => {
    const r = recRef.current;
    if (r.active) {
      r.active = false;
      setRecording(false);
      return;
    }
    r.events = [];
    r.start = performance.now();
    r.active = true;
    setRecCount(0);
    setRecording(true);
  }, []);

  const keepTake = useCallback(() => {
    const r = recRef.current;
    if (r.events.length === 0) {
      toast("Noch keine MIDI-Events aufgenommen – zuerst Record starten.", "warn");
      return;
    }
    const take = createTake(r.events, recMode, r.loopMs, {
      bpm: loopBpm, grid: qGrid, strength: qStrength / 100, swing: qSwing / 100,
    });
    const related = findRelatedTake(takes, take.events); // B2: sortiert nur, speichert immer
    const fit = chordHistory.length > 0 ? harmonicFit(take.events, chordHistory) : null; // D1
    setProject((p) => {
      // Keep = gesicherter Entwurf → Pattern mit erster Version (Owner-Modell §5)
      const pat = createPattern(newPatternKind, `Take ${p.takes.length + 1}`);
      const p1 = addPattern(p, pat);
      const p2 = appendPatternVersion(p1, pat.id, take.events, { quantized: take.quantized, bars: loopBars });
      return addTake(p2, take);
    });
    toast(`Take gesichert: ${take.events.length} Events · ${recMode}${take.quantized ? " · quantisiert" : " · roh"}${fit !== null ? ` · Passung ${(fit * 100).toFixed(0)} %` : ""}${related ? " · ⚠ verwandt zu einem früheren Take" : ""} → Pattern angelegt.`);
  }, [recMode, loopBpm, qGrid, qStrength, qSwing, takes, chordHistory, newPatternKind, loopBars]);

  /** B1: Retro-Keep – sichert die letzten 5 s OHNE laufende Aufnahme. */
  const retroKeep = useCallback(() => {
    const events = retroRef.current.keepLastMs(5000, performance.now());
    if (events.length === 0) {
      toast("Letzte 5 Sekunden keine MIDI-Noten gehört – vorher etwas einspielen.", "warn");
      return;
    }
    const take = createTake(events, "take", recRef.current.loopMs, {
      bpm: loopBpm, grid: qGrid, strength: qStrength / 100, swing: qSwing / 100,
    });
    const related = findRelatedTake(takes, take.events); // B2
    const fit = chordHistory.length > 0 ? harmonicFit(take.events, chordHistory) : null; // D1
    setProject((p) => {
      const pat = createPattern(newPatternKind, `Take ${p.takes.length + 1}`);
      const p1 = addPattern(p, pat);
      const p2 = appendPatternVersion(p1, pat.id, take.events, { quantized: take.quantized, bars: loopBars });
      return addTake(p2, take);
    });
    toast(`Retro-Keep: ${take.events.length} Events der letzten 5 s als Take gesichert${fit !== null ? ` · Passung ${(fit * 100).toFixed(0)} %` : ""}${related ? " · ⚠ verwandt zu einem früheren Take" : ""} → Pattern angelegt.`);
  }, [loopBpm, qGrid, qStrength, qSwing, takes, chordHistory, newPatternKind, loopBars]);

  /** D2: aktuelle Takes als Standard-MIDI-Datei (.mid) exportieren. */
  const exportTakesMidi = useCallback(() => {
    if (takes.length === 0) {
      toast("Noch keine Takes zum Exportieren – zuerst aufnehmen oder Retro-Keep.", "warn");
      return;
    }
    const bytes = exportMidi(
      takes.map((t, i) => ({ name: `Take ${takes.length - i} (${t.mode})`, events: t.events })),
      loopBpm,
    );
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "audio/midi" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "muscal-composer.mid";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`MIDI exportiert: ${takes.length} Spur(en) · ${loopBpm} BPM (.mid).`);
  }, [takes, loopBpm]);

  /** D2: Arrangement (Sections × platzierte Patterns) als Song-.mid exportieren. */
  const exportArrangementMidi = useCallback(() => {
    const bytes = exportArrangement(project);
    if (!bytes) {
      toast("Noch keine Patterns in Abschnitten platziert – erst Keep Take, dann Chips klicken.", "warn");
      return;
    }
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "audio/midi" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "muscal-song.mid";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`Arrangement exportiert: ${project.sections.length} Abschnitt(e) als Song-MIDI (.mid).`);
  }, [project]);

    /* Transfer-Feinarheit je Slot erst aufklappen */
  const [transferSlot, setTransferSlot] = useState<number | null>(null);
  /* Pro-Lizenz (offline verifiziert) – Gate für WAV-Export */
  const license = useLicense();

  /* --- Metronom & Rhythmustrainer --- */
  const [metroOn, setMetroOn] = useState(false);
  const [beatIdx, setBeatIdx] = useState(-1);

  /* --- §13.4 Generisches Controller-Mapping (CC → globale Aktion) --- */
  const [ctrlMap, setCtrlMap] = useState<ControllerMapping>(() => defaultMapping());
  const ctrlMapRef = useRef(ctrlMap);
  const dispatchRef = useRef<(a: TransportAction) => void>(() => {});
  useEffect(() => {
    ctrlMapRef.current = ctrlMap;
  }, [ctrlMap]);
  useEffect(() => {
    void (async () => {
      try {
        const stored = await idb.getControllerMap("default");
        if (stored?.bindings?.length) setCtrlMap(stored);
      } catch {
        /* jsdom ohne indexedDB → neutrale Vorschläge bleiben */
      }
    })();
  }, []);

  const toggleMetronom = useCallback(() => {
    if (metroOn) {
      metronome.stop();
      setMetroOn(false);
      setBeatIdx(-1);
    } else {
      metronome.setBpm(loopBpm);
      metronome.start((b) => setBeatIdx(b));
      setMetroOn(true);
    }
  }, [metroOn, loopBpm]);

  const dispatchTransport = useCallback((action: TransportAction) => {
    switch (action) {
      case "keep": keepTake(); break;
      case "retroKeep": retroKeep(); break;
      case "metronome": toggleMetronom(); break;
      case "stopAll": loopStation.stopAll(); break;
      case "stopRecord": loopStation.stopRecord(); break;
    }
  }, [keepTake, retroKeep, toggleMetronom]);
  useEffect(() => {
    dispatchRef.current = dispatchTransport;
  }, [dispatchTransport]);

  /** Mapping speichern (idb-Store „controllerMap", gleiche IndexedDB). */
  const saveCtrlMap = useCallback((next: ControllerMapping) => {
    setCtrlMap(next);
    void idb.putControllerMap(next).catch(() => { /* still, UI bleibt responsiv */ });
  }, []);

  /* --- §13.1 Latenz-/Jitter-Gate (Scheduling-Messung, 5 s) --- */
  const [jitterResult, setJitterResult] = useState<JitterStats | null>(null);
  const [jitterRunning, setJitterRunning] = useState(false);
  const startJitterMeasurement = useCallback(async () => {
    setJitterRunning(true);
    try {
      const stats = await measureTimerJitter({ durationMs: 5000, intervalMs: 100 });
      setJitterResult(stats);
      toast(stats.stable
        ? `Jitter-Gate bestanden: P95 ${stats.p95ErrMs.toFixed(1)} ms ≤ ${stats.gateMs} ms.`
        : `Jitter-Gate NICHT bestanden: P95 ${stats.p95ErrMs.toFixed(1)} ms > ${stats.gateMs} ms.`,
        stats.stable ? "ok" : "warn");
    } finally {
      setJitterRunning(false);
    }
  }, []);
  const [lastTap, setLastTap] = useState<{ ms: number; rating: string; dir: string } | null>(null);
  const [rhythmScore, setRhythmScore] = useState(0);
  const [rhythmHits, setRhythmHits] = useState(0);

  /* --- Musical Challenge (1–4 Spieler) --- */
  const [playerCount, setPlayerCount] = useState(1);
  const [curPlayer, setCurPlayer] = useState(0);
  const [scores, setScores] = useState<number[]>([0, 0, 0, 0]);
  const [level, setLevel] = useState(1);
  const [challengeActive, setChallengeActive] = useState(false);
  const [pattern, setPattern] = useState<number[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [challengeMsg, setChallengeMsg] = useState("Starte die Challenge – MUSCAL spielt eine kurze Melodie in deiner Skala vor.");
  const [roundSeed, setRoundSeed] = useState(101);

  /* --- A4-Kammerton immer synchron halten --- */
  useEffect(() => {
    creativeSynth.setA4(activeA4);
  }, [activeA4]);

  useEffect(() => {
    creativeSynth.setVoice(voice);
  }, [voice]);

  useEffect(() => {
    return () => {
      metronome.stop();
      creativeSynth.stopAll();
    };
  }, []);

  const syncWithSession = () => {
    const activeDeck = app.dj.activeDeck === "A" ? app.dj.deckA : app.dj.deckB;
    const bpm = activeDeck.bpm > 30 ? Math.round(activeDeck.bpm) : app.track?.music?.bpm ?? 100;
    setLoopBpm(bpm);
    metronome.setBpm(bpm);
    const activePl = activeDeck.trackIndex >= 0 ? app.playlist[activeDeck.trackIndex] : null;
    if (activePl) {
      setRootPc(activePl.keyPc);
      setScale(activePl.keyMode === "Dur" ? "major" : "minor");
      toast(`Synchronisiert: ${bpm} BPM · ${activePl.keyName} ${activePl.keyMode} · A4 = ${activeA4.toFixed(1)} Hz.`);
    } else if (app.track?.music) {
      setRootPc(app.track.music.keyPc);
      setScale(app.track.music.keyMode === "Dur" ? "major" : "minor");
      toast(`Synchronisiert: ${bpm} BPM · ${app.track.music.keyName} ${app.track.music.keyMode}.`);
    } else {
      toast(`BPM auf ${bpm} gesetzt.`);
    }
  };

  const playPattern = useCallback((notes: number[]) => {
    notes.forEach((m, i) => {
      window.setTimeout(() => {
        creativeSynth.noteOn(m, 0.85, 0.36);
        setPressedMidis((prev) => [...prev, m]);
        window.setTimeout(() => setPressedMidis((prev) => prev.filter((x) => x !== m)), 300);
      }, i * 440);
    });
  }, []);

  const startRound = (lvl: number, pIdx: number, seed: number) => {
    const pat = generateChallengePattern(rootPc, scale, octave, lvl, seed);
    setPattern(pat);
    setStepIdx(0);
    setChallengeActive(true);
    setChallengeMsg(`Spieler ${pIdx + 1} · Level ${lvl}: Höre zu (${pat.length} Töne) und spiele nach!`);
    playPattern(pat);
  };

  const handleNoteInput = useCallback((midi: number) => {
    if (!challengeActive || pattern.length === 0) return;
    const expected = pattern[stepIdx];
    if (midi === expected) {
      const nextStep = stepIdx + 1;
      if (nextStep >= pattern.length) {
        const bonus = level * 50;
        setScores((prev) => prev.map((sc, i) => (i === curPlayer ? sc + bonus : sc)));
        const nextPlayer = (curPlayer + 1) % playerCount;
        const nextLevel = nextPlayer === 0 ? Math.min(8, level + 1) : level;
        const nextSeed = roundSeed + 19;
        setCurPlayer(nextPlayer);
        setLevel(nextLevel);
        setRoundSeed(nextSeed);
        setChallengeMsg(`Treffer! Spieler ${curPlayer + 1} erhält +${bonus} Punkte. Nächste Runde startet …`);
        window.setTimeout(() => startRound(nextLevel, nextPlayer, nextSeed), 900);
      } else {
        setStepIdx(nextStep);
        setChallengeMsg(`Richtig (${nextStep}/${pattern.length}) – weiter!`);
      }
    } else {
      const expName = `${NOTE_LABELS[expected % 12]}${Math.floor(expected / 12) - 1}`;
      setChallengeMsg(`Daneben – gesucht war ${expName}. Spieler ${curPlayer + 1}: nochmal abspielen oder neu starten!`);
      setStepIdx(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeActive, pattern, stepIdx, curPlayer, playerCount, level, roundSeed, rootPc, scale, octave]);

  const triggerNoteDown = useCallback((midi: number, vel = 0.85) => {
    creativeSynth.noteOn(midi, vel);
    setPressedMidis((prev) => (prev.includes(midi) ? prev : [...prev, midi]));
    recordNote(midi, vel); // Composer A1: Aufnahme (reagiert nur bei aktivem Record)
    handleNoteInput(midi);
  }, [handleNoteInput, recordNote]);

  const triggerNoteUp = useCallback((midi: number) => {
    creativeSynth.noteOff(midi);
    setPressedMidis((prev) => prev.filter((x) => x !== midi));
  }, []);

  /* --- Computertastatur für Piano-Spiel (optional zuschaltbar, um globale Shortcuts nicht zu kapern) --- */
  useEffect(() => {
    if (!kbTyping) return;
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const off = KEYBOARD_MAP[e.key.toLowerCase()];
      if (off === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      triggerNoteDown((octave + 1) * 12 + off, 0.85);
    };
    const up = (e: KeyboardEvent) => {
      const off = KEYBOARD_MAP[e.key.toLowerCase()];
      if (off === undefined) return;
      e.preventDefault();
      triggerNoteUp((octave + 1) * 12 + off);
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, [kbTyping, octave, triggerNoteDown, triggerNoteUp]);

  /** Wendet einen CC-Wert (0..127) auf das zugeordnete Klangziel an. */
  const applyCc = useCallback((target: MidiCcTargetId, value127: number) => {
    const v = ccToValue(value127, target);
    if (target === "volume") creativeSynth.setGain(v);
    else if (target === "cutoff") creativeSynth.setCutoff(v);
    else if (target === "resonance") creativeSynth.setResonance(v);
    else if (target === "bpm") metronome.setBpm(Math.round(v));
  }, []);

  const startLearn = (target: MidiCcTargetId) => {
    setLearnTarget(target);
    toast(tr("Learn aktiv: bewege jetzt den Regler am MIDI-Gerät."), "ok");
  };

  const resetCcMappings = () => {
    setCcMappings([...DEFAULT_CC_MAPPINGS]);
    saveMidiMappings([...DEFAULT_CC_MAPPINGS]);
    setLearnTarget(null);
    toast(tr("CC-Zuordnung auf Standard zurückgesetzt."));
  };

  /* --- Web MIDI (optional) --- */
  const connectMidi = async () => {
    const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<{ inputs: Map<string, { name?: string; onmidimessage: ((ev: { data: Uint8Array }) => void) | null }> }> };
    if (typeof nav.requestMIDIAccess !== "function") {
      setMidiStatus("Browser unterstützt kein Web MIDI");
      toast("Dieser Browser unterstützt kein Web MIDI – nutze Maus, Touch oder Computertastatur.", "warn");
      return;
    }
    try {
      const access = await nav.requestMIDIAccess();
      let count = 0;
      access.inputs.forEach((input) => {
        count++;
        input.onmidimessage = (ev) => {
          // Ein Parser, drei Wege: Noten/Pitch-Bend → Synth, CC → Learn-Ziel oder
          // Klangziel, unbenutzte CCs → generisches Transport-Mapping (§13.4).
          if (!ev.data || ev.data.length < 3) return;
          const msg = parseMidiMessage(ev.data);
          if (msg.kind === "noteOn") triggerNoteDown(msg.note, msg.velocity);
          else if (msg.kind === "noteOff") triggerNoteUp(msg.note);
          else if (msg.kind === "pitchBend") creativeSynth.setPitchBend(msg.semitones);
          else if (msg.kind === "cc") {
            const ccValue127 = Math.round(msg.value * 127);
            setLastCc({ cc: msg.cc, value: ccValue127 });
            const learning = learnRef.current;
            if (learning) {
              const next = bindCc(ccMappingsRef.current, msg.cc, learning);
              setCcMappings(next);
              saveMidiMappings(next);
              setLearnTarget(null);
              toast(tr("CC {cc} ist jetzt mit „{ziel}“ verknüpft.", { cc: String(msg.cc), ziel: MIDI_CC_TARGETS.find((t) => t.id === learning)?.label ?? learning }), "ok");
              return;
            }
            const target = ccMappingsRef.current.find((m) => m.cc === msg.cc)?.target;
            if (target) { applyCc(target, ccValue127); return; }
            const action = resolveControlChange(ctrlMapRef.current, ev.data[0] & 0x0f, msg.cc, ccValue127);
            if (action) {
              dispatchRef.current(action);
              toast(`Controller: ${TRANSPORT_LABELS[action]}`);
            }
          }
        };
      });
      setMidiStatus(count > 0 ? `${count} Gerät(e) aktiv` : "kein MIDI-Gerät erkannt");
      toast(count > 0 ? `${count} MIDI-Keyboard(s) verbunden.` : "Web MIDI bereit – schließe ein USB-MIDI-Keyboard an.");
    } catch {
      setMidiStatus("Zugriff abgelehnt");
    }
  };

  /* --- Loop-Aufnahme starten --- */
  const handleRecordSlot = async (id: number, overdub: boolean) => {
    try {
      await loopStation.startRecord(id, loopSource, loopBars, loopBpm, overdub);
      toast(`${overdub ? "Overdub" : "Aufnahme"} auf Loop ${id + 1} (${loopBars} Takte @ ${loopBpm} BPM · ${loopSource === "mic" ? "Mikrofon" : "Master/Synth"}).`);
    } catch (e) {
      toast(`Aufnahme fehlgeschlagen: ${e instanceof Error ? e.message : "Zugriff verweigert"}`, "err");
    }
  };

  /* --- Tastatur-Tasten (2 Oktaven ab octave) --- */
  const startMidi = (octave + 1) * 12;
  const allNotes = Array.from({ length: 25 }, (_, i) => startMidi + i);
  const whiteNotes = allNotes.filter((m) => !BLACK_OFFSETS.has(m % 12));
  const chords = buildScaleChords(rootPc, scale, Math.max(2, octave - 1));
  const pg = app.playgroundParams;
  const pgFreqs = computePlaygroundFrequencies(pg);

  return (
    <div className="grid gap-4">
      <MasterControlBar />

      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[11px] text-mut">{tr("Werkzeuge: Akkord-Engine, Griffbrett & Takt-für-Takt-Jam – 100 % lokal, keine KI. Die Jam Machine hat einen eigenen Tab in der linken Leiste.")}</span>
      </div>

      {/* ============================================================ */}
      {/* 1. 4-SLOT LIVE LOOP STATION                                  */}
      {/* ============================================================ */}
      <Panel title={tr("Live Loop Station · 4 Slots")} icon="disc" tone="text-teal" term="loop_station"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented small value={loopSource} onChange={(v) => setLoopSource(v as LoopSourceKind)} options={[
              { id: "master", label: "Synth / Master" },
              { id: "mic", label: "Mikrofon" },
            ]} />
            <Segmented small value={String(loopBars)} onChange={(v) => setLoopBars(parseInt(v, 10) as 1 | 2 | 4)} options={[
              { id: "1", label: "1 Takt" },
              { id: "2", label: "2 Takte" },
              { id: "4", label: "4 Takte" },
            ]} />
            <Btn kind="ghost" onClick={syncWithSession}><Icon name="refresh" size={12} /> {tr("Sync BPM/Tonart")}</Btn>
            <Btn kind="ghost" onClick={() => loopStation.stopAll()}><Icon name="stop" size={12} /> {tr("Alle Stopp")}</Btn>
          </div>
        }>
        <div className="p-2.5 grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {app.loopSlots.map((slot) => (
            <div key={slot.id} className={`rounded-lg border p-2.5 grid gap-1.5 transition-all ${
              slot.recording ? "border-rd bg-[#321a1e]/50 shadow-[0_0_16px_rgba(255,97,97,0.25)]"
                : slot.playing ? "border-teal bg-[#112826]/70"
                : "border-line bg-panel2"
            }`}>
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider text-ink flex items-center gap-1.5 truncate">
                  <Led on={slot.playing || slot.recording} color={slot.recording ? "red" : ""} />
                  {slot.label}
                </span>
                <span className="num text-[9.5px] text-mut shrink-0">
                  {slot.recording ? "REC …" : slot.hasAudio ? `${slot.durationSec.toFixed(1)} s · ${slot.bpm} BPM` : "leer"}
                </span>
              </div>

              <div className="flex gap-1">
                {slot.recording ? (
                  <Btn kind="danger" onClick={() => loopStation.stopRecord()} className="flex-1 justify-center h-7 text-[11px]">
                    <Icon name="stop" size={11} /> {tr("Stopp")} </Btn>
                ) : (
                  <Btn kind="danger" onClick={() => void handleRecordSlot(slot.id, false)} className="h-7 px-2 text-[10.5px]" title={tr("Neu aufnehmen")}> {tr("● Rec")} </Btn>
                )}
                {slot.hasAudio && !slot.recording && (
                  <>
                    <Btn kind={slot.playing ? "blue" : "primary"} onClick={() => loopStation.togglePlay(slot.id)} className="flex-1 justify-center h-7 text-[11px]">
                      <Icon name={slot.playing ? "pause" : "play"} size={11} /> {slot.playing ? "Stopp" : "Loop"}
                    </Btn>
                    <Btn onClick={() => void handleRecordSlot(slot.id, true)} className="h-7 px-2 text-[10.5px]" title={tr("Zusätzliche Ebene darüber aufnehmen")}> {tr("+Dub")} </Btn>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => loopStation.toggleMute(slot.id)} disabled={!slot.hasAudio}
                  className={`num text-[9px] px-1 h-5 rounded border disabled:opacity-35 ${slot.muted ? "border-amber text-amber bg-[#2e2512]" : "border-line text-mut bg-bg"}`}>
                  {slot.muted ? "MUT" : "MUTE"}
                </button>
                <input type="range" className="fader flex-1" min={0} max={1} step={0.02} value={slot.volume}
                  disabled={!slot.hasAudio} onChange={(e) => loopStation.setVolume(slot.id, parseFloat(e.target.value))} aria-label={`${slot.label} Lautstärke`} />
                <button type="button" onClick={() => loopStation.undoSlot(slot.id)} disabled={!slot.canUndo}
                  className="text-mut hover:text-ink disabled:opacity-30" title={tr("Undo")}><Icon name="refresh" size={11} /></button>
                <button type="button" onClick={() => loopStation.clearSlot(slot.id)} disabled={!slot.hasAudio}
                  className="text-mut hover:text-rd disabled:opacity-30" title={tr("Leeren")}><Icon name="trash" size={11} /></button>
              </div>

              {slot.hasAudio && (
                <div className="flex flex-wrap gap-1 text-[9.5px] items-center">
                  <button type="button" onClick={() => setTransferSlot(transferSlot === slot.id ? null : slot.id)}
                    aria-expanded={transferSlot === slot.id}
                    className={`px-1.5 py-0.5 rounded border transition ${
                      transferSlot === slot.id ? "border-amber text-amber bg-[#2e2512]" : "border-line bg-bg text-mut hover:text-ink"
                    }`}> {tr("⋯ Übertragen")} </button>
                  {transferSlot === slot.id && (
                    <>
                      <button type="button" onClick={() => { transferLoopToPlaylist(slot.id); setTransferSlot(null); }}
                        className="px-1.5 py-0.5 rounded border border-line bg-bg text-amber hover:border-amber transition">{tr("+ DJ-Set")}</button>
                      <button type="button" onClick={() => { transferLoopToStudio(slot.id); setTransferSlot(null); }}
                        className="px-1.5 py-0.5 rounded border border-line bg-bg text-blu hover:border-blu transition">{tr("→ Mastern")}</button>
                      <button type="button" onClick={() => {
                          if (license.verdict.status !== "valid") {
                            toast("WAV-Export ist Pro – Details in den Einstellungen (Lizenz & Pro).", "warn");
                            return;
                          }
                          void exportLoopSlotWav(slot.id);
                          setTransferSlot(null);
                        }}
                        className="px-1.5 py-0.5 rounded border border-line bg-bg text-teal hover:border-teal transition">{tr("WAV")}</button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {/* MIDI-CC-Zuordnung: Learn-Modus für echte Klangparameter */}
      <Panel title={tr("MIDI-CC-Zuordnung")} icon="sliders" tone="text-teal"
        right={<Btn kind="ghost" onClick={resetCcMappings}>{tr("Standard wiederherstellen")}</Btn>}>
        <div className="p-3.5 grid gap-2.5">
          <p className="text-[11px] text-mut leading-relaxed">
            {tr("Regler und Mod-Wheel steuern die Klangparameter direkt (7 Bit, keine NRPN-/RPN-Unterstützung). „Learn“ anklicken und den Regler am Gerät bewegen – die Zuordnung wird lokal gespeichert.")}
          </p>
          <div className="grid gap-1.5">
            {MIDI_CC_TARGETS.map((t) => {
              const bound = ccMappings.find((m) => m.target === t.id);
              const learning = learnTarget === t.id;
              return (
                <div key={t.id} className="flex flex-wrap items-center gap-2 text-[11.5px]">
                  <span className="text-ink min-w-[128px]">{tr(t.label)}</span>
                  <span className="num text-[10.5px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut min-w-[64px] text-center">
                    {bound ? `CC ${bound.cc}` : tr("nicht belegt")}
                  </span>
                  <button type="button" onClick={() => startLearn(t.id)}
                    className={`num text-[10px] px-2 py-0.5 rounded border transition ${
                      learning ? "border-amber bg-[#2e2512] text-amber font-semibold" : "border-line bg-bg text-dim hover:text-ink"
                    }`}>
                    {learning ? tr("wartet auf Regler…") : tr("Learn")}
                  </button>
                  {learning && (
                    <button type="button" onClick={() => setLearnTarget(null)} className="text-[10px] text-dim hover:text-ink">
                      {tr("abbrechen")}
                    </button>
                  )}
                  {t.id === "bpm" && <span className="num text-[10px] text-dim">{metronome.getBpm()} BPM</span>}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-dim num">
            <span>{lastCc ? tr("zuletzt: CC {cc} = {value}", { cc: String(lastCc.cc), value: String(lastCc.value) }) : tr("noch kein CC-Signal empfangen")}</span>
            <span>·</span>
            <span>{tr("Pitch-Bend wirkt auf klingende Töne (±2 Halbtöne)")}</span>
          </div>
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 1b. COMPOSER · MIDI-RECORDING (Paket A1)                      */}
      {/* ============================================================ */}
      <Panel title="Composer · MIDI-Recording (Paket A1)" icon="disc" tone="text-blu"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented small value={recMode} onChange={(v) => setRecMode(v as RecordMode)} options={[
              { id: "replace", label: "Replace" },
              { id: "overdub", label: "Overdub" },
              { id: "take", label: "Take" },
            ]} />
            <Segmented small value={String(qGrid)} onChange={(v) => setQGrid(parseFloat(v))} options={[
              { id: "0.125", label: "1/32" },
              { id: "0.25", label: "1/16" },
              { id: "0.5", label: "1/8" },
            ]} />
          </div>
        }>
        <div className="p-2.5 grid gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Btn kind={recording ? "primary" : "ghost"} onClick={toggleRecord}>
              <Icon name={recording ? "stop" : "disc"} size={12} /> {recording ? "Aufnahme läuft" : "Record"}
            </Btn>
            <Btn kind="ghost" onClick={keepTake}><Icon name="save" size={12} /> Keep Take</Btn>
            <Btn kind="ghost" onClick={retroKeep} title="Letzte 5 Sekunden nachträglich sichern – auch ohne Record">
              <Icon name="refresh" size={12} /> Retro-Keep (5 s)
            </Btn>
            <Btn kind="ghost" onClick={exportTakesMidi} title="Alle Takes als Standard-MIDI-Datei exportieren">
              <Icon name="download" size={12} /> .mid
            </Btn>
            <span className={`text-[11px] ${recording ? "text-amber" : "opacity-70"}`}>
              {recording
                ? `${recCount} Events · Loop ${Math.round(recRef.current.loopMs)} ms`
                : "Record starten und beliebig einspielen – auch OHNE Aufnahme klingt es weiter."}
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <Fader label="Quantisierung (Strength)" value={qStrength} min={0} max={100} step={1} unit=" %" onChange={setQStrength} />
            <Fader label="Swing" value={qSwing} min={0} max={75} step={1} unit=" %" onChange={setQSwing} />
          </div>
          {takes.length > 0 && (
            <div className="grid gap-1">
              <div className="text-[10px] uppercase opacity-70">Takes · automatisch gesichert (Projekt + IndexedDB)</div>
              {takes.map((t, i) => (
                <div key={t.id} className="flex items-center justify-between rounded border px-2 py-1 text-[11px]">
                  <span>#{takes.length - i} · {t.mode} · {t.events.length} Events</span>
                  <span className="opacity-70">{t.quantized ? "quantisiert" : "roh"} · {new Date(t.createdAt).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          )}
          <Hint>
            Keep Take erzeugt den Take mit angewandtem Grid/Strength/Swing – die Roh-Events bleiben
            unverändert erhalten (nichts wird überschrieben). Der Modus bestimmt, was beim nächsten
            Durchlauf mit dem Loop passiert: Replace ersetzt, Overdub ergänzt, Take bleibt separat.
            Jeder Keep legt automatisch ein Pattern mit erster Version an; das Projekt wird
            automatisch in der IndexedDB gespeichert (Pakete A2/B2/D2).
          </Hint>
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 1c. ARRANGEMENT · SONG BUILDER (D2-UI)                        */}
      {/* ============================================================ */}
      <Panel title="Arrangement · Song Builder (Paket D2)" icon="folder" tone="text-teal"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[9.5px] text-dim uppercase tracking-wider">Neue Takes als:</span>
            <Segmented small value={newPatternKind} onChange={(v) => setNewPatternKind(v as PatternKind)} options={[
              { id: "melody", label: "Melodie" },
              { id: "drum", label: "Beat" },
              { id: "harmony", label: "Akkorde" },
              { id: "bass", label: "Bass" },
              { id: "other", label: "Sonstiges" },
            ]} />
            <Btn kind="ghost" onClick={() => setProject((p) => addSection(p, "", loopBars))}>
              <Icon name="save" size={12} /> ＋ Abschnitt
            </Btn>
            <Btn kind="ghost" onClick={exportArrangementMidi}
              title="Sections und platzierte Patterns als Song-MIDI exportieren">
              <Icon name="download" size={12} /> Song .mid
            </Btn>
          </div>
        }>
        <div className="p-2.5 grid gap-2">
          {project.sections.length === 0 && (
            <span className="text-[11px] text-mut">
              Noch keine Songstruktur – „＋ Abschnitt“ legt Intro/Strophe/Refrain an.
              Patterns kommen automatisch mit jedem Keep Take.
            </span>
          )}
          {project.sections.map((sec, si) => (
            <div key={sec.id} className="rounded border border-line p-2 grid gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="num text-[11.5px] flex items-center gap-1.5">
                  <span className="text-dim">{si + 1}.</span>
                  <input
                    key={`${sec.id}-${sec.name}`}
                    defaultValue={sec.name}
                    aria-label="Abschnittsname"
                    onBlur={(e) => setProject((p) => renameSection(p, sec.id, e.target.value))}
                    className="bg-transparent border-b border-line focus:border-teal outline-none w-36 text-ink"
                  />
                  <span className="text-dim">· {sec.bars} Takte</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-[9.5px] text-dim">{sec.slots.length} Spur(en) platziert</span>
                  <Btn kind="ghost"
                    onClick={() => setProject((p) => deleteSection(p, sec.id))}
                    title="Abschnitt löschen (Patterns bleiben erhalten)">
                    <Icon name="trash" size={11} />
                  </Btn>
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {project.patterns.length === 0 && (
                  <span className="text-[10.5px] opacity-60">Noch keine Patterns – zuerst Keep Take.</span>
                )}
                {project.patterns.map((pat) => {
                  const assigned = sec.slots.find((s) => s.patternId === pat.id);
                  const vIdx = assigned ? assigned.versionIdx : Math.max(0, pat.currentVersion);
                  return (
                    <span key={pat.id} className="inline-flex items-center">
                      <button type="button"
                        onClick={() => setProject((p) => assignPatternToSection(p, sec.id, {
                          trackKind: pat.kind, patternId: pat.id, versionIdx: vIdx,
                        }))}
                        title={`${pat.kind} · ${pat.versions.length} Version(en) – Klick platziert/entfernt`}
                        className={`num text-[10.5px] px-2 py-1 rounded-l border transition ${
                          assigned
                            ? "border-teal text-ink bg-[#0e2b28]"
                            : "border-line bg-bg text-mut hover:text-ink hover:border-teal"
                        }`}>
                        {pat.name} <span className="opacity-70">v{vIdx + 1}</span>
                      </button>
                      {assigned && pat.versions.length > 1 && (
                        <button type="button"
                          onClick={() => setProject((p) => assignPatternToSection(p, sec.id, {
                            trackKind: pat.kind, patternId: pat.id,
                            versionIdx: (assigned.versionIdx + 1) % pat.versions.length,
                          }))}
                          title="Nächste Version dieses Patterns platzieren"
                          className="num text-[9.5px] px-1.5 py-1 border border-l-0 border-teal text-mut hover:text-ink">
                          ↻
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
          {/* UI-Iteration §11.8: globale Pattern-Verwaltung (Umbenennen, Version, Löschen) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-line">
            <span className="text-[9.5px] text-dim uppercase tracking-wider">Patterns:</span>
            {project.patterns.length === 0 && (
              <span className="text-[10.5px] opacity-60">noch keine – erst Keep Take.</span>
            )}
            {project.patterns.map((pat) => (
              <span key={pat.id}
                className="inline-flex items-center gap-1.5 rounded border border-line px-2 py-1">
                {renamingPat === pat.id ? (
                  <input
                    key={`${pat.id}-${pat.name}`}
                    defaultValue={pat.name}
                    autoFocus
                    aria-label="Patternname"
                    onBlur={(e) => {
                      setProject((p) => renamePattern(p, pat.id, e.target.value));
                      setRenamingPat(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                    className="num bg-transparent border-b border-teal outline-none w-28 text-[10.5px] text-ink"
                  />
                ) : (
                  <span className="num text-[10.5px] text-ink">{pat.name}</span>
                )}
                <span className="num text-[9.5px] text-dim">
                  v{pat.currentVersion + 1}/{pat.versions.length}
                </span>
                <button type="button"
                  onClick={() => setRenamingPat(pat.id)}
                  title="Pattern umbenennen"
                  className="text-mut hover:text-ink">
                  <Icon name="edit" size={10} />
                </button>
                <button type="button"
                  onClick={() => setProject((p) => deletePattern(p, pat.id))}
                  title="Pattern löschen (inkl. Platzierungen)"
                  className="text-mut hover:text-red">
                  <Icon name="trash" size={10} />
                </button>
              </span>
            ))}
          </div>
          <Hint>
            Patterns sind die gesicherten Entwürfe aus Keep/Retro-Keep – ein Klick platziert sie
            in den Abschnitt (nochmals Klick entfernt). Die Platzierung speichert sich automatisch;
            der Arrangement-Export (Slots → Song-Timeline) folgt, sobald genug Abschnitte da sind.
          </Hint>
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 2b. MUSIKBIBLIOTHEK (§6.5 – Wissensobjekte, Sicht auf idb)   */}
      {/* ============================================================ */}
      <Panel title="Musikbibliothek · Wissensobjekte (§6.5)" icon="folder" tone="text-ink"
        right={
          <Btn kind="ghost" onClick={() => void refreshLibrary()}
            title="Alle gespeicherten Projekte aus IndexedDB neu einlesen">
            <Icon name="refresh" size={12} /> Laden
          </Btn>
        }>
        <div className="p-2.5 grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={libText}
              onChange={(e) => setLibText(e.target.value)}
              placeholder="Name suchen…"
              aria-label="Bibliothekssuche"
              className="bg-transparent border-b border-line focus:border-teal outline-none w-32 text-[11px] text-ink"
            />
            <Segmented small value={libKind}
              onChange={(v) => setLibKind(v as PatternKind | "all")}
              options={[
                { id: "all", label: "Alle" },
                { id: "melody", label: "Melodie" },
                { id: "drum", label: "Beat" },
                { id: "harmony", label: "Akkorde" },
                { id: "bass", label: "Bass" },
                { id: "other", label: "Sonstiges" },
              ]} />
            <span className="text-[9.5px] text-dim uppercase tracking-wider">BPM</span>
            <input type="number" min={0} max={999} value={libBpmMin}
              onChange={(e) => setLibBpmMin(e.target.value)}
              aria-label="BPM min"
              className="num w-14 bg-transparent border-b border-line focus:border-teal outline-none text-[11px] text-ink" />
            <span className="text-dim">–</span>
            <input type="number" min={0} max={999} value={libBpmMax}
              onChange={(e) => setLibBpmMax(e.target.value)}
              aria-label="BPM max"
              className="num w-14 bg-transparent border-b border-line focus:border-teal outline-none text-[11px] text-ink" />
            <span className="text-[9.5px] text-dim uppercase tracking-wider">Takte</span>
            <input type="number" min={0} max={64} value={libBarsMin}
              onChange={(e) => setLibBarsMin(e.target.value)}
              aria-label="Takte min"
              className="num w-12 bg-transparent border-b border-line focus:border-teal outline-none text-[11px] text-ink" />
            <span className="text-dim">–</span>
            <input type="number" min={0} max={64} value={libBarsMax}
              onChange={(e) => setLibBarsMax(e.target.value)}
              aria-label="Takte max"
              className="num w-12 bg-transparent border-b border-line focus:border-teal outline-none text-[11px] text-ink" />
          </div>

          {libEntries.length === 0 && (
            <span className="text-[10.5px] text-mut">
              Noch nichts gespeichert – Keep Take legt das erste Pattern an; „Laden“ liest alle Projekte.
            </span>
          )}
          {libEntries.length > 0 && libFiltered.length === 0 && (
            <span className="text-[10.5px] text-mut">Kein Treffer bei diesen Filtern.</span>
          )}
          <div className="grid gap-1">
            {libFiltered.map((e) => (
              <button key={`${e.projectId}-${e.pattern.id}`} type="button"
                onClick={() => setLibTarget(e)}
                title="Ähnliche Grooves zu diesem Eintrag anzeigen"
                className={`flex items-center gap-2 rounded border px-2 py-1 text-left transition ${
                  libTarget?.projectId === e.projectId && libTarget?.pattern.id === e.pattern.id
                    ? "border-teal bg-[#0e2b28]"
                    : "border-line hover:border-teal"
                }`}>
                <span className="num text-[10.5px] text-ink">{e.pattern.name}</span>
                <span className="text-[9.5px] text-dim">
                  {e.pattern.kind} · {currentBars(e)} Takt · {e.tempo} BPM ·
                  v{e.pattern.currentVersion + 1}/{e.pattern.versions.length}
                  {e.keyPc != null && ` · ${NOTE_NAMES[e.keyPc]}${e.keyMode === "Moll" ? "m" : ""}`}
                  · {e.projectName}
                </span>
              </button>
            ))}
          </div>

          {libTarget && (
            <div className="rounded border border-line p-2 grid gap-1">
              <span className="text-[9.5px] text-dim uppercase tracking-wider">
                Ähnlich zu „{libTarget.pattern.name}“ (similarity ≥ 0,5)
              </span>
              {libSimilar.length === 0 && (
                <span className="text-[10.5px] text-mut">
                  Kein ähnlicher Groove in der Bibliothek – Ähnlichkeit = gewichtete
                  Chroma/Onset/Längen-Messung (KI-frei).
                </span>
              )}
              {libSimilar.map(({ entry, score }) => (
                <div key={`${entry.projectId}-${entry.pattern.id}`}
                  className="flex items-center gap-2 text-[10.5px]">
                  <span className="num text-ink">{entry.pattern.name}</span>
                  <span className="num text-teal">{Math.round(score * 100)} %</span>
                  <span className="text-dim">{entry.projectName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 2c. CONTROLLER-MAPPING (§13.4 – generisch, kein Hersteller)   */}
      {/* ============================================================ */}
      <Panel title="Controller-Mapping · generisch (§13.4)" icon="activity" tone="text-blu"
        right={
          <Btn kind="ghost" onClick={() => void connectMidi()}
            title="Web-MIDI verbinden (gleiche Verbindung wie das Keyboard-Panel)">
            <Icon name="activity" size={12} /> MIDI: {midiStatus}
          </Btn>
        }>
        <div className="p-2.5 grid gap-1.5">
          <span className="text-[10px] text-mut">
            Frei belegbare CCs für globale Aktionen – neutrale Vorschläge, KEIN Hersteller-Mapping
            (§13.4). Kanal leer = alle Kanäle; nur Werte ≥ 64 lösen aus; Änderungen speichern
            automatisch.
          </span>
          {TRANSPORT_ACTIONS.map((action) => {
            const b = bindingFor(ctrlMap, action);
            return (
              <div key={action} className="flex items-center gap-2">
                <span className="num text-[10.5px] text-ink w-44">{TRANSPORT_LABELS[action]}</span>
                <span className="text-[9.5px] text-dim uppercase">CC</span>
                <input
                  type="number" min={0} max={127}
                  value={b?.cc ?? ""}
                  onChange={(e) => {
                    const t = e.target.value;
                    saveCtrlMap(setBinding(ctrlMap, action,
                      t === "" ? null : Number(t), b?.channel));
                  }}
                  aria-label={`CC für ${TRANSPORT_LABELS[action]}`}
                  className="num w-14 bg-transparent border-b border-line focus:border-teal outline-none text-[11px] text-ink"
                />
                <span className="text-[9.5px] text-dim uppercase">Kanal</span>
                <select
                  value={b?.channel ?? ""}
                  onChange={(e) => {
                    const t = e.target.value;
                    saveCtrlMap(setBinding(ctrlMap, action,
                      b?.cc ?? null, t === "" ? undefined : Number(t)));
                  }}
                  aria-label={`Kanal für ${TRANSPORT_LABELS[action]}`}
                  className="bg-transparent border-b border-line focus:border-teal outline-none text-[10.5px] text-mut"
                >
                  <option value="">alle</option>
                  {Array.from({ length: 16 }, (_, i) => (
                    <option key={i} value={i}>{i + 1}</option>
                  ))}
                </select>
              </div>
            );
          })}
          <div className="pt-1">
            <Btn kind="ghost" onClick={() => saveCtrlMap(defaultMapping())}
              title="Neutrale Vorschläge (CC 40–44) wiederherstellen">
              <Icon name="refresh" size={12} /> Vorschläge zurücksetzen
            </Btn>
          </div>
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 2d. LATENZ-/JITTER-GATE (§13.1 – Scheduling, ehrlich abgegrenzt) */}
      {/* ============================================================ */}
      <Panel title="Latenz-Gate · Scheduling-Jitter (§13.1)" icon="zap" tone="text-amb">
        <div className="p-2.5 grid gap-2">
          <span className="text-[10px] text-mut">
            Misst den Timer-/Scheduling-Jitter im Browser (Ist-Abstände geplanter Callbacks über 5 s).
            <strong className="text-ink"> Keine Audio-Ausgabe-Latenz</strong> – die messbar erst der
            native Takt-Dienst liefert (Phase E). Gate: P95-Fehler ≤ {JITTER_GATE_MS} ms =
            brauchbar für Web-Scheduling.
          </span>
          <div className="flex items-center gap-3">
            <Btn kind="ghost" disabled={jitterRunning} onClick={() => void startJitterMeasurement()}>
              <Icon name="zap" size={12} />
              {jitterRunning ? "Misse … (5 s)" : "Jitter messen (5 s)"}
            </Btn>
            {jitterResult && (
              <span className="num text-[10.5px]">
                <span className="text-dim">Mean</span>{" "}
                <span className="text-ink">{jitterResult.meanErrMs.toFixed(1)} ms</span>
                <span className="text-dim"> · Max</span>{" "}
                <span className="text-ink">{jitterResult.maxErrMs.toFixed(1)} ms</span>
                <span className="text-dim"> · P95</span>{" "}
                <span className={jitterResult.stable ? "text-teal" : "text-red"}>
                  {jitterResult.p95ErrMs.toFixed(1)} ms
                </span>
                <span className="text-dim"> · n={jitterResult.count}</span>
                <span className={jitterResult.stable ? "text-teal" : "text-red"}>
                  {" "}· Gate {jitterResult.stable ? "✓" : "✗"}
                </span>
              </span>
            )}
          </div>
          {jitterResult && !jitterResult.stable && (
            <span className="text-[10px] text-amb">
              P95 über dem Gate: Scheduling unter Last instabil – native Takt-Dienst-Option
              (Phase E) gemäß §13.1 prüfen; kein Anspruch auf sub-ms-Audio-Latenz.
            </span>
          )}
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 2. VIRTUELLES & MIDI-KEYBOARD (im aktuellen A4-Kammerton!)   */}
      {/* ============================================================ */}
      <Panel title={`Keyboard & Akkord-Pads (A4 = ${activeA4.toFixed(2)} Hz)`} icon="note" tone="text-amber" term="creative_mode"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setKbTyping(!kbTyping)}
              className={`num text-[10px] px-2 h-6 rounded border transition ${kbTyping ? "border-amber bg-[#2e2512] text-amber font-semibold" : "border-line bg-bg text-mut hover:text-ink"}`}>
              PC-Tasten (A–K) {kbTyping ? "AN" : "AUS"}
            </button>
            <Btn kind="ghost" onClick={() => void connectMidi()}>MIDI: {midiStatus}</Btn>
          </div>
        }>
        <div className="p-3.5 grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented small value={voice} onChange={(v) => setVoice(v as SynthVoiceId)} options={[
              { id: "keys", label: "Warm Keys" },
              { id: "pad", label: "Analog Pad" },
              { id: "bass", label: "Pluck Bass" },
              { id: "bell", label: "Bell Sine" },
            ]} />
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="text-mut">{tr("Oktave:")}</span>
              <Btn kind="ghost" onClick={() => setOctave(Math.max(2, octave - 1))}>−</Btn>
              <span className="num text-ink w-6 text-center">C{octave}</span>
              <Btn kind="ghost" onClick={() => setOctave(Math.min(5, octave + 1))}>+</Btn>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] ml-auto">
              <span className="text-mut">{tr("Skala:")}</span>
              <select value={rootPc} onChange={(e) => setRootPc(parseInt(e.target.value, 10))}
                className="num bg-bg border border-line2 rounded px-2 h-7 text-[11.5px]">
                {NOTE_LABELS.map((n, i) => <option key={n} value={i}>{n}</option>)}
              </select>
              <select value={scale} onChange={(e) => setScale(e.target.value as ScaleId)}
                className="bg-bg border border-line2 rounded px-2 h-7 text-[11.5px]">
                {(Object.keys(SCALE_DEFS) as ScaleId[]).map((id) => (
                  <option key={id} value={id}>{SCALE_DEFS[id].label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 1-Klick Akkord-Pads */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-dim mr-1">{tr("Akkord-Pads:")}</span>
            {chords.map((ch) => (
              <button key={ch.label} type="button" onPointerDown={() => creativeSynth.playChord(ch.midis, 0.9)}
                className="num text-[11.5px] font-semibold px-3 h-8 rounded-md border border-teal/50 bg-[#122725] text-teal hover:brightness-125 active:scale-95 transition">
                {ch.label}
              </button>
            ))}
          </div>

          {/* 2-Oktaven Piano-Klaviatur */}
          <div className="relative flex w-full h-32 select-none touch-none overflow-hidden rounded-lg border border-line2 bg-bg">
            {whiteNotes.map((midi) => {
              const pressed = pressedMidis.includes(midi);
              const inScale = isMidiInScale(midi, rootPc, scale);
              const isRoot = midi % 12 === rootPc;
              const name = `${NOTE_LABELS[midi % 12]}${Math.floor(midi / 12) - 1}`;
              return (
                <button key={midi} type="button"
                  onPointerDown={() => triggerNoteDown(midi)}
                  onPointerUp={() => triggerNoteUp(midi)}
                  onPointerLeave={() => { if (pressed) triggerNoteUp(midi); }}
                  className={`relative flex-1 h-full border-r border-line2/80 last:border-r-0 flex flex-col justify-end items-center pb-2 transition-colors ${
                    pressed ? "bg-amber text-[#1a1206]" : "bg-[#e3e8f0] hover:bg-white text-[#1d2530]"
                  }`}>
                  {inScale && !pressed && (
                    <span className={`w-2 h-2 rounded-full mb-1 ${isRoot ? "bg-amber2" : "bg-teal"}`} title={isRoot ? "Grundton" : "Skalenton"} />
                  )}
                  <span className="num text-[9px] font-semibold">{name}</span>
                </button>
              );
            })}
            {/* Schwarze Tasten */}
            {allNotes.map((midi) => {
              if (!BLACK_OFFSETS.has(midi % 12)) return null;
              const whitesBefore = allNotes.filter((m) => m < midi && !BLACK_OFFSETS.has(m % 12)).length;
              const leftPct = (whitesBefore / whiteNotes.length) * 100;
              const widthPct = (0.62 / whiteNotes.length) * 100;
              const pressed = pressedMidis.includes(midi);
              const inScale = isMidiInScale(midi, rootPc, scale);
              return (
                <button key={midi} type="button"
                  aria-label={NOTE_LABELS[midi % 12]}
                  onPointerDown={(e) => { e.stopPropagation(); triggerNoteDown(midi); }}
                  onPointerUp={(e) => { e.stopPropagation(); triggerNoteUp(midi); }}
                  onPointerLeave={() => { if (pressed) triggerNoteUp(midi); }}
                  style={{ left: `${leftPct - widthPct / 2}%`, width: `${widthPct}%` }}
                  className={`absolute top-0 h-[60%] z-10 rounded-b-md border border-[#0a0d12] flex flex-col justify-end items-center pb-1.5 transition-colors ${
                    pressed ? "bg-teal" : "bg-[#19202a] hover:bg-[#273140]"
                  }`}>
                  {inScale && !pressed && <span className="w-1.5 h-1.5 rounded-full bg-teal" />}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap justify-between text-[10px] text-dim">
            <span>Amber-Punkt = Grundton ({NOTE_LABELS[rootPc]}) · Türkis = passender Ton in {SCALE_DEFS[scale].label}</span>
            <span className="num">Stimmung: A4 = {activeA4.toFixed(2)} Hz (synchron mit Master Control)</span>
          </div>
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 2b. HARMONY BUILDER (Paket C1)                               */}
      {/* ============================================================ */}
      <Panel title="Harmony Builder · Echtzeit-Erkennung (Paket C1)" icon="note" tone="text-teal"
        right={liveChord ? <span className="num text-[11px] text-teal">{liveChord.label}</span> : undefined}>
        <div className="p-2.5 grid gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
            <span className="uppercase tracking-wider text-[9.5px] text-dim">Aktuell:</span>
            {liveChord ? (
              <span className="num text-ink">
                {liveChord.label}{" "}
                <span className="text-mut">
                  ({liveChord.quality}{liveChord.inversion > 0 ? ` · ${liveChord.inversion}. Umkehrung` : " · Grundstellung"})
                </span>
              </span>
            ) : (
              <span className="text-mut">3+ Noten am Keyboard halten, um den Akkord zu erkennen.</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="uppercase tracking-wider text-[9.5px] text-dim mr-1">Nächster:</span>
            {suggestions.length === 0 && (
              <span className="text-[11px] text-mut">Erst Akkord spielen – dann kommen Vorschläge.</span>
            )}
            {suggestions.map((s) => (
              <button key={`${s.rootPc}:${s.quality}`} type="button"
                onClick={() => acceptSuggestion(s)}
                title={`${s.reason} · Score ${(s.score * 100).toFixed(0)} %`}
                className="num text-[11px] px-2 py-1 rounded border border-line bg-bg text-mut hover:text-ink hover:border-teal transition">
                {s.label} <span className="text-[9px] opacity-70">{(s.score * 100).toFixed(0)}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="uppercase tracking-wider text-[9.5px] text-dim mr-1">Verlauf:</span>
            {chordHistory.length === 0 && (
              <span className="text-[11px] opacity-60">Akkord spielen und loslassen – er landet hier.</span>
            )}
            {chordHistory.map((h, i) => (
              <button key={`${i}-${h.label}`} type="button" onClick={() => playChordMidis(h.midis)}
                className="num text-[10px] px-1.5 py-0.5 rounded border border-line text-mut hover:text-ink transition">
                {h.label}
              </button>
            ))}
          </div>
          <Hint>
            Die Vorschläge werden aus Funktion, Stimmführung (gemeinsame Töne) und deinem Verlauf
            gewichtet – keine starre Tonarttabelle. Klick macht den Vorschlag sofort hörbar; die
            Zahlen sind relative Score-Werte. Ungewöhnliche Folgen bleiben jederzeit möglich.
          </Hint>
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 3. RHYTHMUSTRAINER + MUSICAL CHALLENGE (1–4 SPIELER)         */}
      {/* ============================================================ */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tr("Metronom & Rhythmustrainer")} icon="activity" tone="text-blu">
          <div className="p-3.5 grid gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Btn kind={metroOn ? "danger" : "primary"} onClick={toggleMetronom}>
                <Icon name={metroOn ? "stop" : "play"} size={12} /> {metroOn ? "Metronom Stopp" : "Metronom Start"}
              </Btn>
              <div className="flex items-center gap-2">
                {[0, 1, 2, 3].map((b) => (
                  <span key={b} className={`w-4 h-4 rounded-full border transition-all ${
                    beatIdx === b
                      ? (b === 0 ? "bg-amber border-amber scale-115 shadow-[0_0_12px_rgba(255,180,84,0.7)]" : "bg-teal border-teal scale-110")
                      : "bg-panel3 border-line2"
                  }`} />
                ))}
              </div>
              <span className="ml-auto num text-[12px] text-ink font-semibold">{loopBpm} BPM</span>
            </div>
            <Fader label={tr("Tempo (BPM)")} term="bpm" value={loopBpm} min={50} max={180} step={1} unit={tr("BPM")}
              onChange={(v) => { setLoopBpm(v); metronome.setBpm(v); }} />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={!metroOn}
                onPointerDown={() => {
                  const ms = metronome.measureTapOffsetMs();
                  const ev = evaluateRhythmTap(ms);
                  setLastTap({ ms: Math.round(ms), rating: ev.rating, dir: ev.direction });
                  setRhythmScore((s) => s + ev.points);
                  setRhythmHits((h) => h + 1);
                }}
                className="flex-1 h-12 rounded-lg border-2 border-blu/60 bg-[#17283d] text-blu font-display font-bold uppercase tracking-wider hover:brightness-115 active:scale-[0.98] transition disabled:opacity-35"> {tr("Im Takt tippen (TAP)")} </button>
              <div className="num text-[11px] bg-bg border border-line rounded-md px-3 py-2 min-w-32 text-right">
                <div className="text-amber font-bold">{rhythmScore} Pkt.</div>
                <div className="text-mut text-[10px]">
                  {lastTap ? `${lastTap.rating} (${lastTap.ms >= 0 ? "+" : ""}${lastTap.ms} ms)` : `${rhythmHits} Taps`}
                </div>
              </div>
            </div>
          </div>
        </Panel>

        <Panel title={tr("Musical Challenge (Call & Response · 1–4 Spieler)")} icon="star" tone="text-amber" term="musical_challenge"
          right={
            <Segmented small value={String(playerCount)} onChange={(v) => { setPlayerCount(parseInt(v, 10)); setCurPlayer(0); }} options={[
              { id: "1", label: "1P" }, { id: "2", label: "2P" }, { id: "3", label: "3P" }, { id: "4", label: "4P" },
            ]} />
          }>
          <div className="p-3.5 grid gap-3">
            <div className="rounded-md border border-line bg-bg px-3 py-2 text-[12px] text-ink min-h-10 flex items-center">
              {challengeMsg}
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn kind="primary" onClick={() => { setScores([0, 0, 0, 0]); setLevel(1); setCurPlayer(0); startRound(1, 0, roundSeed + 7); }}>
                <Icon name="play" size={12} /> {challengeActive ? "Neu starten" : "Challenge starten"}
              </Btn>
              <Btn kind="blue" disabled={!challengeActive || pattern.length === 0} onClick={() => playPattern(pattern)}>
                <Icon name="refresh" size={12} /> {tr("Melodie wiederholen")} </Btn>
              {challengeActive && (
                <Btn kind="ghost" onClick={() => setChallengeActive(false)}>{tr("Beenden")}</Btn>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5 num text-[10.5px]">
              {Array.from({ length: playerCount }, (_, i) => (
                <div key={i} className={`rounded border px-2 py-1.5 text-center ${i === curPlayer && challengeActive ? "border-amber bg-[#2e2512] text-amber font-bold" : "border-line bg-panel2 text-mut"}`}>
                  <div>Sp. {i + 1}</div>
                  <div className="text-[12.5px]">{scores[i]}</div>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      {/* ============================================================ */}
      {/* 4. FREQUENCY PLAYGROUND & LIVE-SPEKTRUM                      */}
      {/* ============================================================ */}
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Panel title={tr("Frequency Playground (Obertöne · LFO · Isochron-AM · Resonanz)")} icon="brain" tone="text-teal" term="frequency_playground"
          right={
            <div className="flex gap-1.5">
              <Btn kind={app.playgroundRunning ? "danger" : "primary"} onClick={togglePlayground}>
                <Icon name={app.playgroundRunning ? "stop" : "play"} size={12} /> {app.playgroundRunning ? "Stopp" : "Synth Start"}
              </Btn>
              <Btn kind="blue" onClick={triggerPlaygroundSweep}>{tr("Sweep")}</Btn>
              <Btn kind="ghost" onClick={() => { setExperienceMode("pro"); setPage("tuning"); }}>{tr("Hemi-Sync →")}</Btn>
            </div>
          }>
          <div className="p-3.5 grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Segmented small value={pg.wave} onChange={(v) => updatePlayground({ wave: v as PlaygroundWave })} options={[
                { id: "sine", label: "Sinus" }, { id: "triangle", label: "Dreieck" },
                { id: "sawtooth", label: "Sägezahn" }, { id: "square", label: "Rechteck" },
              ]} />
              {[108, 216, 432, 440, 528].map((hz) => (
                <button key={hz} type="button" onClick={() => updatePlayground({ carrierHz: hz })}
                  className={`num text-[10px] px-2 h-6 rounded border ${Math.abs(pg.carrierHz - hz) < 0.5 ? "border-teal text-teal bg-[#142c2a]" : "border-line text-mut bg-bg"}`}>
                  {hz} Hz
                </button>
              ))}
              <button type="button" onClick={() => updatePlayground({ isoEnabled: !pg.isoEnabled })}
                className={`ml-auto num text-[10px] px-2 h-6 rounded border ${pg.isoEnabled ? "border-amber text-amber bg-[#2e2512]" : "border-line text-mut bg-bg"}`}>
                Iso-Puls {pg.isoEnabled ? `${pg.isoRateHz.toFixed(1)} Hz` : "AUS"}
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 justify-items-center bg-bg/70 border border-line rounded-lg py-2.5">
              <RotaryKnob label={tr("Sub")} value={Math.round(pg.subMix * 100)} min={0} max={100} step={1} unit="%" color="#ffb454" size={44}
                onChange={(v) => updatePlayground({ subMix: v / 100 })} />
              <RotaryKnob label={tr("2. Harm")} value={Math.round(pg.overtone2Mix * 100)} min={0} max={100} step={1} unit="%" color="#3bd6c6" size={44}
                onChange={(v) => updatePlayground({ overtone2Mix: v / 100 })} />
              <RotaryKnob label={tr("3. Harm")} value={Math.round(pg.overtone3Mix * 100)} min={0} max={100} step={1} unit="%" color="#5aa7ff" size={44}
                onChange={(v) => updatePlayground({ overtone3Mix: v / 100 })} />
              <RotaryKnob label={tr("Iso Hz")} term="beat_freq" value={pg.isoRateHz} min={0.5} max={40} step={0.5} unit={tr("Hz")} color="#3bd6c6" size={44}
                disabled={!pg.isoEnabled} onChange={(v) => updatePlayground({ isoRateHz: v })} />
              <RotaryKnob label={tr("L/R Diff")} term="binaural" value={pg.stereoDetuneHz} min={0} max={16} step={0.1} unit={tr("Hz")} color="#5aa7ff" size={44}
                onChange={(v) => updatePlayground({ stereoDetuneHz: v })} />
              <RotaryKnob label={tr("Cutoff")} value={pg.filterCutoffHz} min={120} max={10000} step={40} unit={tr("Hz")} color="#c8a2ff" size={44}
                onChange={(v) => updatePlayground({ filterCutoffHz: v })} />
            </div>
            <div className="flex items-center justify-between text-[10px] text-dim">
              <span>{tr("Träger:")} <strong className="num text-ink">{pgFreqs.leftHz.toFixed(1)} / {pgFreqs.rightHz.toFixed(1)} Hz</strong> {tr("(getrennt vom Amplitudenpuls!)")}</span>
              <Segmented small value={pg.filterType} onChange={(v) => updatePlayground({ filterType: v as PlaygroundFilterType })} options={[
                { id: "lowpass", label: "LP" }, { id: "bandpass", label: "BP" }, { id: "highpass", label: "HP" },
              ]} />
            </div>
          </div>
        </Panel>
        <div className="grid gap-3 content-start">
          <LiveReactionPanel />
          <Hint> {tr("Spiele live auf dem Keyboard, nimm 2 Takte direkt in")} <strong className="text-teal">{tr("Loop 1")}</strong> {tr("auf, schicke den Loop per")} <strong> {tr("+ DJ-Set")}</strong> {tr("in deine Playlist oder per")} <strong>{tr("→ Mastern")}</strong> {tr("direkt ins Pro Studio – alles ohne Unterbrechung auf derselben Audio-Engine.")} </Hint>
        </div>
      </div>
    </div>
  );
}
