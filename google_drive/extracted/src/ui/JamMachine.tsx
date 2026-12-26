/**
 * JAM MACHINE – Akkord-Engine, Griffbrett, Mikrofon-Erkennung, Step-Composer & Projekt-Speicherung (KI-frei, Local-First).
 *
 * Baut auf dem EINEN gemeinsamen Unified Master Bus auf (creativeSynth -> masterBus).
 *  - Diatonische Akkord-Engine (7 Stufen) + regelbasierte "welche Akkorde passen?"-Vorschläge.
 *  - Griffbrett (Gitarre) & Klaviatur (Piano) markieren Skala / Akkord / Grundton; Mikrofon erkennt echte Gitarre.
 *  - Progression + Jam-Loop (1 Akkord/Takt) und ein scale-locker Step-Composer (Takt-für-Takt).
 *  - Jams werden lokal in IndexedDB gespeichert (kein Upload, keine Cloud).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  creativeSynth, isMidiInScale, metronome, NOTE_LABELS, SCALE_DEFS,
  type ScaleId,
} from "@/lib/audio/creative";
import { getAudioContext } from "@/lib/audio/render";
import { toast, useApp , setSongContext, upsertSongsForTracks} from "@/lib/store";
import { idb, type StoredJam } from "@/lib/storage";
import {
  connect as driveConnect, deleteRemote, downloadJam, exportJamJson, getClientId, isConfigured as driveIsConfigured,
  listRemote, parseJamJson, setClientId as driveSetClientId, uploadJam, type DriveRemoteJam,
} from "@/lib/driveSync";
import { PRO_MAX_FREE_PROJECTS } from "@/lib/licensing";
import { useLicense } from "@/lib/useLicense";
import { Btn, Hint, Icon, Panel, ProGate, Segmented } from "@/ui/components";
import { tr } from "@/i18n";
import { TrackPicker } from "@/ui/TrackPicker";

/* ------------------------------------------------------------------ */
/* Musiktheorie-Helfer                                                 */
/* ------------------------------------------------------------------ */

type ChordQuality = "major" | "minor" | "dim" | "aug";
interface ChordInfo {
  degree: number;
  roman: string;
  label: string;
  midis: number[];
  quality: ChordQuality;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
const STEPS = 16; // Step-Composer: 1 Bar in 16tel

function qualityOf(rootPc: number, thirdPc: number, fifthPc: number): ChordQuality {
  const t = (((thirdPc - rootPc) % 12) + 12) % 12;
  const f = (((fifthPc - rootPc) % 12) + 12) % 12;
  if (t === 4 && f === 7) return "major";
  if (t === 3 && f === 7) return "minor";
  if (t === 3 && f === 6) return "dim";
  if (t === 4 && f === 8) return "aug";
  return "minor";
}

function romanFor(degree: number, q: ChordQuality): string {
  const up = ROMAN[degree];
  if (q === "major") return up;
  if (q === "aug") return up + "+";
  if (q === "minor") return up.toLowerCase();
  return up.toLowerCase() + "°";
}

function buildDiatonicChords(rootPc: number, scale: ScaleId, baseOctave = 3): ChordInfo[] {
  const parent: ScaleId = scale === "pentatonic_minor" ? "minor" : scale;
  const iv = SCALE_DEFS[parent].intervals;
  const n = iv.length;
  return Array.from({ length: n }, (_, d) => {
    const rootOff = iv[d];
    const thirdOff = iv[(d + 2) % n] + ((d + 2 >= n) ? 12 : 0);
    const fifthOff = iv[(d + 4) % n] + ((d + 4 >= n) ? 12 : 0);
    const rootMidi = (baseOctave + 1) * 12 + rootPc + rootOff;
    const q = qualityOf((rootPc + rootOff) % 12, (rootPc + thirdOff) % 12, (rootPc + fifthOff) % 12);
    const suffix = q === "minor" ? "m" : q === "dim" ? "dim" : q === "aug" ? "aug" : "";
    return {
      degree: d,
      roman: romanFor(d, q),
      label: `${NOTE_LABELS[(rootPc + rootOff) % 12]}${suffix}`,
      midis: [rootMidi, rootMidi + (thirdOff - rootOff), rootMidi + (fifthOff - rootOff)],
      quality: q,
    };
  });
}

/** Regelbasierte, KI-freie Folge-Vorschläge (häufige Pop/Jazz-Progressions-Muster). */
const NEXT_HINTS: Record<number, number[]> = {
  0: [4, 5, 3], // I  -> V, vi, IV
  1: [4, 5],    // ii -> V, vi
  2: [3, 5],    // iii-> IV, vi
  3: [0, 4],    // IV -> I, V
  4: [0, 3, 5], // V  -> I, IV, vi
  5: [3, 4],    // vi -> IV, V
  6: [0, 5],    // vii°-> I, vi
};

/** Autokorrelations-Pitch-Detection (zeitbereich) – KI-frei. */
function autoCorrelate(buf: Float32Array, sampleRate: number): number | null {
  const SIZE = buf.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.01) return null;
  let r1 = 0, r2 = SIZE - 1;
  const thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) if (Math.abs(buf[i]) < thres) { r1 = i; break; }
  for (let i = 1; i < SIZE / 2; i++) if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break; }
  const trimmed = buf.subarray(r1, r2);
  const n = trimmed.length;
  if (n < 2) return null;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < n - i; j++) sum += trimmed[j] * trimmed[j + i];
    c[i] = sum;
  }
  let d = 0;
  while (d < n - 1 && c[d] > c[d + 1]) d++;
  let maxval = -1, maxpos = -1;
  for (let i = d; i < n; i++) if (c[i] > maxval) { maxval = c[i]; maxpos = i; }
  if (maxpos <= 0) return null;
  let T0 = maxpos;
  const y0 = c[T0 - 1], y1 = c[T0], y2 = c[T0 + 1];
  const a = (y0 + y2 - 2 * y1) / 2, b = (y2 - y0) / 2;
  if (a) T0 = T0 - b / (2 * a);
  return sampleRate / T0;
}

const STRINGS: { name: string; open: number }[] = [
  { name: "E", open: 40 },
  { name: "A", open: 45 },
  { name: "D", open: 50 },
  { name: "G", open: 55 },
  { name: "B", open: 59 },
  { name: "e", open: 64 },
];
const FRETS = 12;
const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

const noteName = (midi: number) => `${NOTE_LABELS[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

/* ------------------------------------------------------------------ */
/* Komponente                                                          */
/* ------------------------------------------------------------------ */

export default function JamMachine() {
  const app = useApp();
  const activeA4 = app.masterTuningMode !== "original" ? app.masterTargetHz : 440.0;

  const [begleitOpen, setBegleitOpen] = useState(false);

  const [rootPc, setRootPc] = useState(9); // A
  const [scale, setScale] = useState<ScaleId>("minor");
  const [bpm, setBpm] = useState(90);
  const [octave, setOctave] = useState(4);

  const [activeChord, setActiveChord] = useState<number | null>(null);
  const [prog, setProg] = useState<number[]>([0, 4, 5, 3]); // I – V – vi – IV
  const [playIdx, setPlayIdx] = useState(-1);
  const [metroOn, setMetroOn] = useState(false);
  const [pressed, setPressed] = useState<number[]>([]);
  const [lastNote, setLastNote] = useState<string | null>(null);

  /* Step-Composer */
  const [cells, setCells] = useState<Record<string, boolean>>({});
  const cellsRef = useRef(cells);
  const [seqStep, setSeqStep] = useState(-1);
  const seqTimer = useRef<number | null>(null);

  /* Mikrofon */
  const [micOn, setMicOn] = useState(false);
  const [detected, setDetected] = useState<number | null>(null);
  const micStream = useRef<MediaStream | null>(null);
  const micAnalyser = useRef<AnalyserNode | null>(null);
  const micRaf = useRef<number | null>(null);

  /* Projekte */
  const [jamName, setJamName] = useState("Mein Jam");
  const [savedJams, setSavedJams] = useState<StoredJam[]>([]);

  /* Tabs: Hauptfunktion sofort sichtbar, Rest je Tab – kein Seiten-Scrollen */
  const [jamTab, setJamTab] = useState<"jam" | "instrument" | "composer" | "dateien">("jam");

  /* Pro-Lizenz (offline verifiziert) – Gates für Drive-Sync & Projekt-Limit */
  const license = useLicense();

  /* ---- Drive / Cloud-Sync ---- */
  const [clientId, setClientIdState] = useState(getClientId());
  const [driveLinked, setDriveLinked] = useState(driveIsConfigured());
  const [remoteJams, setRemoteJams] = useState<DriveRemoteJam[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const chordTimer = useRef<number | null>(null);

  const chords = useMemo(() => buildDiatonicChords(rootPc, scale, Math.max(2, octave - 1)), [rootPc, scale, octave]);
  const activeMidis = activeChord !== null ? chords[activeChord]?.midis ?? [] : [];

  const scaleMidis = useMemo(() => {
    const iv = SCALE_DEFS[scale].intervals;
    const out: number[] = [];
    for (let o = 0; o < 2; o++) for (const off of iv) out.push((octave + 1) * 12 + rootPc + off + o * 12);
    return out; // aufsteigend
  }, [scale, rootPc, octave]);

  useEffect(() => { cellsRef.current = cells; }, [cells]);

  /* A4 + weicherer Pad-Klang für Akkorde; beim Verlassen zurück auf Keys. */
  useEffect(() => { creativeSynth.setA4(activeA4); }, [activeA4]);
  useEffect(() => {
    const prev = creativeSynth.getVoice();
    creativeSynth.setVoice("pad");
    return () => { creativeSynth.setVoice(prev); };
  }, []);

  useEffect(() => () => {
    if (chordTimer.current !== null) window.clearInterval(chordTimer.current);
    if (seqTimer.current !== null) window.clearInterval(seqTimer.current);
    stopMic();
    metronome.stop();
    creativeSynth.stopAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---- Ton-Wiedergabe + Klassifizierung ---- */
  const down = (midi: number, vel = 0.8) => {
    creativeSynth.noteOn(midi, vel);
    setPressed((p) => (p.includes(midi) ? p : [...p, midi]));
    classify(midi);
  };
  const up = (midi: number) => {
    creativeSynth.noteOff(midi);
    setPressed((p) => p.filter((x) => x !== midi));
  };

  const classify = (midi: number) => {
    const name = noteName(midi);
    if (activeMidis.includes(midi)) setLastNote(`${name} · im aktuellen Akkord ✓`);
    else if (isMidiInScale(midi, rootPc, scale)) setLastNote(`${name} · Skalenton (passend) ✓`);
    else setLastNote(`${name} · außerhalb Skala / Akkord`);
  };

  const playChordNow = (deg: number) => {
    const c = chords[deg];
    if (c) { creativeSynth.playChord(c.midis, 0.95); setActiveChord(deg); }
  };

  /* ---- Progression / Jam-Loop ---- */
  const stopLoop = () => {
    if (chordTimer.current !== null) { window.clearInterval(chordTimer.current); chordTimer.current = null; }
    setPlayIdx(-1);
  };
  const startLoop = () => {
    if (prog.length === 0) { toast(tr("Füge zuerst Akkorde zur Progression hinzu."), "warn"); return; }
    stopLoop();
    if (metroOn) { metronome.setBpm(bpm); metronome.start(); }
    const barMs = (60 / bpm) * 1000 * 4; // 4/4
    let i = 0;
    const tick = () => {
      setPlayIdx(i);
      setActiveChord(prog[i]);
      creativeSynth.playChord(chords[prog[i]].midis, (barMs / 1000) * 0.95);
      i = (i + 1) % prog.length;
    };
    tick();
    chordTimer.current = window.setInterval(tick, barMs);
  };

  const syncSession = () => {
    const activeDeck = app.dj.activeDeck === "A" ? app.dj.deckA : app.dj.deckB;
    const b = activeDeck.bpm > 30 ? Math.round(activeDeck.bpm) : app.track?.music?.bpm ?? bpm;
    setBpm(b); metronome.setBpm(b);
    const pl = activeDeck.trackIndex >= 0 ? app.playlist[activeDeck.trackIndex] : null;
    if (pl) { setRootPc(pl.keyPc); setScale(pl.keyMode === "Dur" ? "major" : "minor"); toast(`Sync: ${b} BPM · ${pl.keyName} ${pl.keyMode}.`); }
    else if (app.track?.music) { setRootPc(app.track.music.keyPc); setScale(app.track.music.keyMode === "Dur" ? "major" : "minor"); toast(`Sync: ${b} BPM · ${app.track.music.keyName}.`); }
    else toast(`BPM auf ${b} gesetzt.`);
  };

  /* ---- Step-Composer ---- */
  const toggleCell = (step: number, midi: number) => {
    const k = `${step}:${midi}`;
    setCells((c) => { const n = { ...c }; if (n[k]) delete n[k]; else n[k] = true; return n; });
  };
  const stopSeq = () => {
    if (seqTimer.current !== null) { window.clearInterval(seqTimer.current); seqTimer.current = null; }
    setSeqStep(-1);
  };
  const startSeq = () => {
    stopSeq();
    const stepMs = (60 / bpm) * 1000 / 4; // 16tel
    let s = 0;
    const tick = () => {
      setSeqStep(s);
      scaleMidis.forEach((midi) => {
        if (cellsRef.current[`${s}:${midi}`]) creativeSynth.noteOn(midi, 0.55, (stepMs / 1000) * 0.9);
      });
      s = (s + 1) % STEPS;
    };
    tick();
    seqTimer.current = window.setInterval(tick, stepMs);
  };

  /* ---- Mikrofon-Pitch-Erkennung (echte Gitarre) ---- */
  const stopMic = () => {
    if (micRaf.current !== null) { cancelAnimationFrame(micRaf.current); micRaf.current = null; }
    micStream.current?.getTracks().forEach((t) => t.stop());
    micAnalyser.current = null; micStream.current = null;
    setMicOn(false); setDetected(null);
  };
  const toggleMic = async () => {
    if (micOn) { stopMic(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      micStream.current = stream;
      const ctx = getAudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      src.connect(an);
      micAnalyser.current = an;
      setMicOn(true);
      const buf = new Float32Array(an.fftSize);
      const loop = () => {
        an.getFloatTimeDomainData(buf);
        const f = autoCorrelate(buf, ctx.sampleRate);
        if (f && f > 40 && f < 2000) {
          const midi = Math.round(69 + 12 * Math.log2(f / 440));
          const inCh = activeMidis.includes(midi);
          const inSc = isMidiInScale(midi, rootPc, scale);
          setDetected(midi);
          setLastNote(`${noteName(midi)} (${f.toFixed(1)} Hz) · ${inCh ? "im Akkord ✓" : inSc ? "Skalenton ✓" : tr("außerhalb")}`);
        }
        micRaf.current = requestAnimationFrame(loop);
      };
      micRaf.current = requestAnimationFrame(loop);
    } catch (e) {
      toast(`Mikrofon fehlgeschlagen: ${e instanceof Error ? e.message : "Zugriff verweigert"}`, "err");
    }
  };

  /* ---- Projekte (IndexedDB) ---- */
  const refreshJams = async () => { try { setSavedJams(await idb.listJams()); } catch { /* DB nicht verfügbar */ } };
  useEffect(() => { void refreshJams(); }, []);
  const saveJam = async () => {
    if (license.verdict.status !== "valid" && savedJams.length >= PRO_MAX_FREE_PROJECTS) {
      toast(`Free: max. ${PRO_MAX_FREE_PROJECTS} Projekte. Pro schaltet unbegrenzt frei (Einstellungen → Lizenz).`, "warn");
      return;
    }
    const j: StoredJam = {
      id: `jam-${Date.now()}`, name: jamName || "Jam", savedAt: Date.now(),
      rootPc, scale, bpm, octave, prog, activeChord, cells,
    };
    await idb.putJam(j);
    toast(`Jam „${j.name}" gespeichert.`);
    await refreshJams();
  };
  const loadJam = async (id: string) => {
    const j = await idb.getJam(id);
    if (!j) return;
    setRootPc(j.rootPc); setScale(j.scale as ScaleId); setBpm(j.bpm); setOctave(j.octave);
    setProg(j.prog); setActiveChord(j.activeChord); setCells(j.cells);
    toast(`Jam „${j.name}" geladen.`);
  };
  const deleteJam = async (id: string) => { await idb.deleteJam(id); await refreshJams(); };

  /* ---- Drive-Handler + lokaler JSON-Export/Import ---- */
  const buildJam = (): StoredJam => ({
    id: `jam-${Date.now()}`, name: jamName || "Jam", savedAt: Date.now(),
    rootPc, scale, bpm, octave, prog, activeChord, cells,
  });
  const applyJam = (j: StoredJam) => {
    setRootPc(j.rootPc); setScale(j.scale as ScaleId); setBpm(j.bpm); setOctave(j.octave);
    setProg(j.prog); setActiveChord(j.activeChord); setCells(j.cells);
  };
  const saveClientId = () => { driveSetClientId(clientId); setDriveLinked(driveIsConfigured()); toast(driveIsConfigured() ? "Client-ID gespeichert." : tr("Client-ID gelöscht."), "ok"); };
  const refreshRemote = async () => {
    try { setDriveBusy(true); setRemoteJams(await listRemote()); }
    catch (e) { toast(`Drive-Liste fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err"); }
    finally { setDriveBusy(false); }
  };
  const driveSignIn = async () => {
    try { setDriveBusy(true); await driveConnect(); toast(tr("Mit Google Drive verbunden."), "ok"); await refreshRemote(); }
    catch (e) { toast(`Verbindung fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err"); }
    finally { setDriveBusy(false); }
  };
  const driveUpload = async () => {
    const jam = buildJam();
    try {
      setDriveBusy(true);
      const result = await uploadJam(jam);
      toast(result === "updated" ? tr("Jam im Drive aktualisiert (kein Doppel-Eintrag).") : tr("Jam zu Google Drive hochgeladen."), "ok");
      await refreshRemote();
    }
    catch (e) {
      // P7.1: statt Datenverlust in die Sync-Queue (Retry bei „online“)
      const { enqueueUpload, queueSize } = await import("@/lib/syncQueue");
      enqueueUpload(jam.id, jam.name);
      toast(`Upload fehlgeschlagen (${e instanceof Error ? e.message : "Fehler"}) – wartet in Sync-Queue (#${queueSize()}).`, "err");
    }
    finally { setDriveBusy(false); }
  };
  const driveDownload = async (fileId: string) => {
    try { setDriveBusy(true); applyJam(await downloadJam(fileId)); toast("Jam vom Drive geladen.", "ok"); }
    catch (e) { toast(`Download fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err"); }
    finally { setDriveBusy(false); }
  };
  const driveDelete = async (fileId: string) => {
    try { setDriveBusy(true); await deleteRemote(fileId); setRemoteJams((r) => r.filter((x) => x.fileId !== fileId)); }
    catch (e) { toast(`Löschen fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err"); }
    finally { setDriveBusy(false); }
  };
  const onImportFile = async (file: File | undefined) => {
    if (!file) return;
    try { applyJam(parseJamJson(await file.text())); toast(tr("Jam aus Datei geladen."), "ok"); }
    catch { toast(tr("Datei ungültig (kein Jam-JSON)."), "warn"); }
  };

  /* Klaviatur-Ableitungen */
  const startMidi = (octave + 1) * 12;
  const allNotes = Array.from({ length: 25 }, (_, i) => startMidi + i);
  const whiteNotes = allNotes.filter((m) => !BLACK_OFFSETS.has(m % 12));
  const suggestions = activeChord !== null ? NEXT_HINTS[activeChord] ?? [] : [];

  const keyControls = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[10px] uppercase tracking-wider text-dim mr-1">{tr("Tonart:")}</span>
      <select value={rootPc} onChange={(e) => setRootPc(parseInt(e.target.value, 10))}
        className="num bg-bg border border-line2 rounded px-2 h-7 text-[11.5px]">
        {NOTE_LABELS.map((n, i) => <option key={n} value={i}>{n}</option>)}
      </select>
      <select value={scale} onChange={(e) => { setScale(e.target.value as ScaleId); setActiveChord(null); }}
        className="bg-bg border border-line2 rounded px-2 h-7 text-[11.5px]">
        {(Object.keys(SCALE_DEFS) as ScaleId[]).map((id) => (
          <option key={id} value={id}>{SCALE_DEFS[id].label}</option>
        ))}
      </select>
      <div className="flex items-center gap-1.5 text-[11px]">
        <span className="text-mut">{tr("Okt:")}</span>
        <Btn kind="ghost" onClick={() => setOctave(Math.max(2, octave - 1))}>−</Btn>
        <span className="num text-ink w-6 text-center">C{octave}</span>
        <Btn kind="ghost" onClick={() => setOctave(Math.min(5, octave + 1))}>+</Btn>
      </div>
      <div className="flex items-center gap-1.5 text-[11px]">
        <span className="text-mut">{tr("BPM:")}</span>
        <Btn kind="ghost" onClick={() => setBpm((b) => Math.max(40, b - 5))}>−</Btn>
        <span className="num text-ink w-9 text-center">{bpm}</span>
        <Btn kind="ghost" onClick={() => setBpm((b) => Math.min(200, b + 5))}>+</Btn>
        <Btn kind="ghost" onClick={syncSession}><Icon name="refresh" size={12} /> {tr("Sync")}</Btn>
      </div>
      <button type="button" onClick={() => void toggleMic()}
        className={`num text-[10px] px-2 h-6 rounded border ml-auto ${micOn ? "border-teal bg-[#112826] text-teal" : "border-line text-mut bg-bg hover:text-ink"}`}>
        Gitarre (Mikro) {micOn ? tr("AN") : tr("AUS")}
      </button>
    </div>
  );

  return (
    <div className="grid gap-3">
      {/* Tabs: eine Sicht pro Fokus – Hauptfunktion (JAM) zuerst, kein Seiten-Scrollen */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented small value={jamTab} onChange={setJamTab} options={[
          { id: "jam", label: "JAM" },
          { id: "instrument", label: "Instrument" },
          { id: "composer", label: "Composer" },
          { id: "dateien", label: "Dateien" },
        ]} />
        <span className="num text-[10px] text-mut">
          {NOTE_LABELS[rootPc]} {SCALE_DEFS[scale].label} · {bpm} BPM{micOn ? " · Mikro AN" : ""}
        </span>
      </div>

      {jamTab === "jam" && (
      <>
      {/* ============================================================ */}
      {/* A. AKKORD-ENGINE + "WELCHE AKKORDE PASSEN?"                  */}
      {/* ============================================================ */}
      <Panel title={`Akkord-Engine · ${NOTE_LABELS[rootPc]} ${SCALE_DEFS[scale].label} · A4 ${activeA4.toFixed(1)} Hz`}
        icon="note" tone="text-amber">
      <div className="px-3.5 pb-1 flex flex-wrap items-center gap-2">
        <Btn className="h-7 text-[11px]" onClick={() => setBegleitOpen(true)} title={tr("UX: Begleittrack aus der Bibliothek als Song-Anker")}>{tr("Begleittrack wählen")}</Btn>
        {app.songContext.songId && <span className="text-[10px] text-dim">{tr("· Song verankert")}</span>}
        {begleitOpen && (
          <TrackPicker target="A" tracks={app.playlist}
            onPick={(i) => {
              const pt = app.playlist[i];
              if (pt) {
                if (!pt.songId) void upsertSongsForTracks([pt], [`file:${pt.name}`]);
                setSongContext(pt.songId ?? `file:${pt.name}`);
              }
              setBegleitOpen(false);
            }}
            onClose={() => setBegleitOpen(false)} />
        )}
      </div>
        <div className="p-3.5 grid gap-3">
          {keyControls}
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-lg border border-line bg-bg p-3 grid gap-2">
              <div className="text-[10px] uppercase tracking-wider text-dim">{tr("Alle diatonischen Akkorde (klick = markieren + spielen)")}</div>
              <div className="grid grid-cols-7 gap-1">
                {chords.map((c) => {
                  const on = activeChord === c.degree;
                  return (
                    <button key={c.degree} type="button" onPointerDown={() => playChordNow(c.degree)}
                      className={`flex flex-col items-center justify-center h-10 rounded border transition active:scale-95 ${

                        on ? "border-amber bg-[#2e2512] text-amber shadow-[0_0_14px_rgba(255,180,84,0.3)]" : "border-teal/40 bg-[#122725] text-teal hover:brightness-125"
                      }`}>
                      <span className="font-display text-[11px] font-bold leading-none">{c.roman}</span>
                      <span className="num text-[10.5px] font-semibold leading-none mt-0.5">{c.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="text-[10px] text-mut">{tr("Tipp: Klicke mehrere Stufen nacheinander – das ist deine erste eigenständige Progression.")}</div>
            </div>

            <div className="rounded-lg border border-line bg-bg p-3 grid gap-2">
              <div className="text-[10px] uppercase tracking-wider text-dim">{tr("Welche Akkorde passen? (regelbasiert, keine KI)")}</div>
              {activeChord === null ? (
                <div className="text-[12px] text-ink/80">{tr("Markiere oben einen Akkord, um passende Folge-Vorschläge zu sehen.")}</div>
              ) : (
                <>
                  <div className="text-[12px] text-ink"> {tr("Nach")} <strong className="text-amber">{chords[activeChord].roman} ({chords[activeChord].label})</strong> funktionieren oft:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.map((d) => (
                      <button key={d} type="button" onPointerDown={() => { setActiveChord(d); setProg((p) => [...p, d]); playChordNow(d); }}
                        className="num text-[11.5px] font-semibold px-2.5 h-8 rounded-md border border-blu/50 bg-[#17283d] text-blu hover:brightness-125 transition">
                        + {chords[d].roman} {chords[d].label}
                      </button>
                    ))}
                    {suggestions.length === 0 && <span className="text-[11px] text-mut">{tr("keine Regel-Vorschläge")}</span>}
                  </div>
                  <div className="text-[10px] text-mut">{tr("Klick fügt den Akkord gleich der Progression unten hinzu.")}</div>
                </>
              )}
            </div>
          </div>
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* B. PROGRESSION (Takt-für-Takt) + JAM-LOOP                    */}
      {/* ============================================================ */}
      <Panel title={tr("Progression & Jam-Loop")} icon="disc" tone="text-teal"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => { setMetroOn((m) => { const nm = !m; if (nm) { metronome.setBpm(bpm); metronome.start(); } else metronome.stop(); return nm; })}}
              className={`num text-[10px] px-2 h-6 rounded border ${metroOn ? "border-amber bg-[#2e2512] text-amber" : "border-line text-mut bg-bg"}`}>
              Metronom {metroOn ? tr("AN") : tr("AUS")}
            </button>
            <Btn kind={playIdx >= 0 ? "danger" : "primary"} onClick={() => (playIdx >= 0 ? stopLoop() : startLoop())}>
              <Icon name={playIdx >= 0 ? "stop" : "play"} size={12} /> {playIdx >= 0 ? "Stopp" : "Jammen"}
            </Btn>
            <Btn kind="ghost" onClick={() => { setProg([0, 4, 5, 3]); setActiveChord(null); }}><Icon name="refresh" size={12} /> {tr("I–V–vi–IV")}</Btn>
          </div>
        }>
        <div className="p-3.5 grid gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-dim mr-1">{tr("Progression:")}</span>
            {prog.length === 0 && <span className="text-[11px] text-mut">{tr("leer – klicke Akkorde oben, um sie hinzuzufügen.")}</span>}
            {prog.map((deg, i) => (
              <span key={i} className={`inline-flex items-center gap-1 num text-[11.5px] font-semibold px-2.5 h-8 rounded-md border ${

                playIdx === i ? "border-amber bg-[#2e2512] text-amber" : "border-teal/40 bg-[#122725] text-teal"
              }`}>
                <span className="text-[9px] text-mut mr-0.5">T{i + 1}</span>
                {chords[deg].roman} {chords[deg].label}
                <button type="button" onClick={() => { stopLoop(); setProg((p) => p.filter((_, j) => j !== i)); }}
                  className="ml-0.5 text-mut hover:text-rd" aria-label={tr("Entfernen")}><Icon name="trash" size={11} /></button>
              </span>
            ))}
          </div>
          <div className="text-[11px] text-mut">
            {lastNote ? <span className="text-ink">{lastNote}</span> : "Spiele eine Note auf Griffbrett, Klaviatur oder Gitarre (Mikro) – sie wird sofort eingeordnet."}
          </div>
        </div>
      </Panel>

      </>
      )}

      {jamTab === "instrument" && (
      <>
      {/* C. GRIFFBRETT (Gitarre) + KLAVIATUR (Piano) */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={tr("Griffbrett · EADGBe")} icon="note" tone="text-blu">
          <div className="p-3.5 grid gap-2">
            <div className="flex pl-6">
              {Array.from({ length: FRETS + 1 }, (_, f) => (
                <div key={f} className="flex-1 text-center num text-[9px] text-mut">{f}</div>
              ))}
            </div>
            {STRINGS.map((s) => (
              <div key={s.name} className="flex items-center gap-1">
                <div className="w-5 text-[10px] font-bold text-ink text-center">{s.name}</div>
                {Array.from({ length: FRETS + 1 }, (_, fret) => {
                  const midi = s.open + fret;
                  const isPressed = pressed.includes(midi);
                  const isDetected = detected === midi;
                  const inChord = activeMidis.includes(midi);
                  const inScale = isMidiInScale(midi, rootPc, scale);
                  const isRoot = midi % 12 === rootPc;
                  let cls = "border-line2/70 bg-[#e3e8f0] text-[#1d2530] hover:bg-white";
                  if (inChord && !isPressed) cls = "border-amber/70 bg-[#ffdca0] text-[#1a1206]";
                  else if (inScale && !isPressed) cls = "border-teal/60 bg-[#bdeee8] text-[#0d2b27]";
                  if (isRoot && !isPressed) cls = "border-amber2/70 bg-[#ffd98a] text-[#1a1206]";
                  if (isPressed) cls = "border-amber bg-amber text-[#1a1206]";
                  return (
                    <button key={fret} type="button" onPointerDown={() => down(midi)} onPointerUp={() => up(midi)}
                      onPointerLeave={() => { if (isPressed) up(midi); }}
                      className={`flex-1 h-7 rounded-sm border text-[8px] font-bold transition-colors ${cls} ${isDetected ? "ring-2 ring-blu" : ""}`}>
                      {(inChord && !isPressed) ? "●" : inScale ? "·" : ""}
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="flex flex-wrap gap-3 text-[10px] text-dim pt-1">
              <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#ffd98a] align-middle" /> {tr("Grundton")}</span>
              <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#ffdca0] align-middle" /> {tr("Akkordton (●)")}</span>
              <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#bdeee8] align-middle" /> {tr("Skalenton (·)")}</span>
              <span><span className="inline-block w-2.5 h-2.5 rounded-sm ring-2 ring-blu align-middle" /> {tr("erkannt (Mikro)")}</span>
            </div>
          </div>
        </Panel>

        <Panel title={tr("Klaviatur · 2 Oktaven")} icon="note" tone="text-teal">
          <div className="p-3.5 grid gap-3">
            <div className="relative flex w-full h-32 select-none touch-none overflow-hidden rounded-lg border border-line2 bg-bg">
              {whiteNotes.map((midi) => {
                const isPressed = pressed.includes(midi);
                const isDetected = detected === midi;
                const inChord = activeMidis.includes(midi);
                const inScale = isMidiInScale(midi, rootPc, scale);
                const isRoot = midi % 12 === rootPc;
                const name = noteName(midi);
                return (
                  <button key={midi} type="button" onPointerDown={() => down(midi)} onPointerUp={() => up(midi)}
                    onPointerLeave={() => { if (isPressed) up(midi); }}
                    className={`relative flex-1 h-full border-r border-line2/80 last:border-r-0 flex flex-col justify-end items-center pb-2 transition-colors ${

                      isPressed ? "bg-amber text-[#1a1206]" : isRoot ? "bg-[#ffd98a] hover:bg-[#ffcf66] text-[#1a1206]"
                        : inChord ? "bg-[#ffdca0] hover:brightness-110 text-[#1a1206]"
                        : inScale ? "bg-[#bdeee8] hover:brightness-105 text-[#0d2b27]"
                        : "bg-[#e3e8f0] hover:bg-white text-[#1d2530]"
                    } ${isDetected ? "ring-2 ring-blu" : ""}`}>
                    {inScale && !isPressed && !isRoot && <span className={`w-2 h-2 rounded-full mb-1 ${isRoot ? "bg-amber2" : "bg-teal"}`} />}
                    <span className="num text-[9px] font-semibold">{name}</span>
                  </button>
                );
              })}
              {allNotes.map((midi) => {
                if (!BLACK_OFFSETS.has(midi % 12)) return null;
                const whitesBefore = allNotes.filter((m) => m < midi && !BLACK_OFFSETS.has(m % 12)).length;
                const leftPct = (whitesBefore / whiteNotes.length) * 100;
                const widthPct = (0.62 / whiteNotes.length) * 100;
                const isPressed = pressed.includes(midi);
                const isDetected = detected === midi;
                const inChord = activeMidis.includes(midi);
                const inScale = isMidiInScale(midi, rootPc, scale);
                return (
                  <button key={midi} type="button" aria-label={noteName(midi)}
                    onPointerDown={(e) => { e.stopPropagation(); down(midi); }}
                    onPointerUp={(e) => { e.stopPropagation(); up(midi); }}
                    onPointerLeave={() => { if (isPressed) up(midi); }}
                    style={{ left: `${leftPct - widthPct / 2}%`, width: `${widthPct}%` }}
                    className={`absolute top-0 h-[60%] z-10 rounded-b-md border border-[#0a0d12] flex flex-col justify-end items-center pb-1.5 transition-colors ${

                      isPressed ? "bg-amber" : inChord ? "bg-[#ffdca0] hover:brightness-110"
                        : inScale ? "bg-[#7fd4c9] hover:brightness-110" : "bg-[#19202a] hover:bg-[#273140]"
                    } ${isDetected ? "ring-2 ring-blu" : ""}`}>
                    {inScale && !isPressed && inChord === false && <span className="w-1.5 h-1.5 rounded-full bg-[#0d2b27]" />}
                    {inChord && !isPressed && <span className="w-1.5 h-1.5 rounded-full bg-[#1a1206]" />}
                  </button>
                );
              })}
            </div>
            <div className="text-[10px] text-dim">{tr("Amber = Grundton · hell = Akkordton · türkis = Skalenton · blauer Ring = mikrofongesteuerte Gitarre. Alles über den gemeinsamen Master-Bus.")}</div>
          </div>
        </Panel>
      </div>

      </>
      )}

      {jamTab === "composer" && (
      <>
      {/* D. STEP-COMPOSER (Takt-für-Takt, scale-locked) */}
      <Panel title={tr("Step-Composer · scale-locked")} icon="star" tone="text-amber"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Btn kind={seqStep >= 0 ? "danger" : "primary"} onClick={() => (seqStep >= 0 ? stopSeq() : startSeq())}>
              <Icon name={seqStep >= 0 ? "stop" : "play"} size={12} /> {seqStep >= 0 ? tr("Stopp") : tr("Abspielen")}
            </Btn>
            <Btn kind="ghost" onClick={() => { stopSeq(); setCells({}); }}><Icon name="trash" size={12} /> {tr("Leeren")}</Btn>
          </div>
        }>
        <div className="p-3.5 grid gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] uppercase tracking-wider text-dim">{tr("16 Steps = 1 Bar (16tel):")}</span>
            {Array.from({ length: STEPS }, (_, s) => (
              <span key={s} className={`w-3.5 h-3.5 rounded-sm border text-center num text-[8px] leading-[14px] ${

                seqStep === s ? "border-amber bg-amber text-[#1a1206]" : s % 4 === 0 ? "border-line2 bg-panel3 text-mut" : "border-line2 bg-bg text-mut"
              }`}>{s + 1}</span>
            ))}
          </div>
          <div className="rounded-lg border border-line bg-bg p-2 overflow-x-auto">
            {[...scaleMidis].reverse().map((midi) => {
              const inChord = activeMidis.includes(midi);
              const inScale = isMidiInScale(midi, rootPc, scale);
              return (
                <div key={midi} className="flex items-center gap-1 mb-1">
                  <div className={`w-9 text-right num text-[10px] mr-1 ${midi % 12 === rootPc ? "text-amber font-bold" : "text-mut"}`}>{noteName(midi)}</div>
                  <div className="flex gap-1">
                    {Array.from({ length: STEPS }, (_, s) => {
                      const on = !!cells[`${s}:${midi}`];
                      return (
                        <button key={s} type="button" onClick={() => toggleCell(s, midi)}
                          className={`w-4 h-5 rounded-sm border transition-colors ${

                            on ? (inChord ? "bg-amber border-amber" : inScale ? "bg-teal border-teal" : "bg-blu border-blu")
                              : s % 4 === 0 ? "bg-panel3 border-line2 hover:bg-panel2" : "bg-bg border-line2 hover:bg-panel2"
                          }`} />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="text-[10px] text-mut">{tr("Klicke Töne der Skala pro Step – nur Skalentöne sind wählbar (scale-locked). Nutze den Composer über der Loop Station, um Loops zu bauen.")}</div>
        </div>
      </Panel>

      </>
      )}

      {jamTab === "dateien" && (
      <>
      {/* E. PROJEKTE (lokal, IndexedDB) */}
      <Panel title={tr("Jam-Projekte · lokal")} icon="folder" tone="text-teal">
        <div className="p-3.5 grid gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input value={jamName} onChange={(e) => setJamName(e.target.value)} placeholder={tr("Name")}
              className="bg-bg border border-line2 rounded px-2 h-7 text-[11.5px] w-40" />
            <Btn kind="primary" onClick={() => void saveJam()}><Icon name="save" size={12} /> {tr("Speichern")}</Btn>
          </div>
          {savedJams.length === 0 ? (
            <div className="text-[11px] text-mut">{tr("Noch keine gespeicherten Jams. Baue eine Progression/Pattern und klicke „Speichern“.")}</div>
          ) : (
            <div className="grid gap-1.5">
              {savedJams.map((j) => (
                <div key={j.id} className="flex items-center gap-2 rounded border border-line bg-bg px-2.5 py-1.5">
                  <span className="text-[12px] text-ink font-semibold truncate">{j.name}</span>
                  <span className="num text-[10px] text-mut">{NOTE_LABELS[j.rootPc]} · {j.scale} · {j.bpm} BPM · {Object.keys(j.cells).length} Steps</span>
                  <div className="ml-auto flex gap-1.5">
                    <Btn kind="ghost" onClick={() => void loadJam(j.id)}>{tr("Laden")}</Btn>
                    <button type="button" onClick={() => void deleteJam(j.id)} className="text-mut hover:text-rd" aria-label={tr("Löschen")}><Icon name="trash" size={12} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* F. CLOUD-SYNC (Google Drive, KI-frei) + lokaler JSON-Export  */}
      {/* ============================================================ */}
      <Panel title={tr("Cloud-Sync · Drive")} icon="layers" tone="text-blu">
        <div className="p-3.5 grid gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Btn kind="ghost" onClick={() => exportJamJson(buildJam())}><Icon name="download" size={12} /> {tr("JSON exportieren")}</Btn>
            <Btn kind="ghost" onClick={() => importRef.current?.click()}><Icon name="upload" size={12} /> {tr("JSON importieren")}</Btn>
            <input ref={importRef} type="file" accept="application/json,.json" className="hidden"
              onChange={(e) => { void onImportFile(e.target.files?.[0]); e.target.value = ""; }} />
          </div>

          {/* Drive-Sync erst mit Pro-Lizenz – JSON bleibt Free */}
          {license.verdict.status !== "valid" ? (
            <ProGate feature="Cloud-Sync · Google Drive"
              hint={tr("Sichere Jams in deinen Google Drive (Drive REST v3, eigene Client-ID, kein fremder Server). Free nutzt weiterhin JSON-Export/Import.")} />
          ) : (
          <>
          <div className="rounded border border-line bg-bg p-2.5 grid gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <input value={clientId} onChange={(e) => setClientIdState(e.target.value)} placeholder={tr("Google Client-ID (Web-Anwendung)")}
                className="bg-bg border border-line2 rounded px-2 h-7 text-[11px] flex-1 min-w-[200px]" />
              <Btn kind="ghost" onClick={saveClientId}>{tr("Speichern")}</Btn>
              {driveLinked ? (
                <Btn kind="primary" disabled={driveBusy} onClick={() => void driveSignIn()}>
                  <Icon name="layers" size={12} /> {driveBusy ? "…" : tr("Mit Drive verbinden")}
                </Btn>
              ) : (
                <span className="text-[10px] text-mut">{tr("Client-ID nötig (siehe Hinweis unten)")}</span>
              )}
            </div>
            <div className="text-[10px] text-mut leading-relaxed">
              Einrichtung: Google Cloud Console → Drive API aktivieren → OAuth-Client-ID (Web) erstellen → JavaScript-Herkunft = Vorschau-URL eintragen.
              Die ID wird nur lokal im Browser gespeichert. Danach „Mit Drive verbinden", dann „Hochladen".
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Btn kind="primary" disabled={driveBusy || !driveLinked} onClick={() => void driveUpload()}>
              <Icon name="upload" size={12} /> {tr("Aktuelles Jam zu Drive")} </Btn>
            <Btn kind="ghost" disabled={driveBusy} onClick={() => void refreshRemote()}>{tr("Liste aktualisieren")}</Btn>
          </div>

          {remoteJams.length === 0 ? (
            <div className="text-[11px] text-mut">{tr("Noch keine Jams in „INDIEANER Jams“ auf deinem Drive. Verbinde dich und lade eines hoch.")}</div>
          ) : (
            <div className="grid gap-1.5">
              {remoteJams.map((r) => (
                <div key={r.fileId} className="flex items-center gap-2 rounded border border-line bg-bg px-2.5 py-1.5">
                  <span className="text-[12px] text-ink font-semibold truncate">{r.name}</span>
                  <span className="num text-[10px] text-mut">{NOTE_LABELS[r.jam.rootPc]} · {r.jam.scale} · {r.jam.bpm} BPM</span>
                  <div className="ml-auto flex gap-1.5">
                    <Btn kind="ghost" onClick={() => void driveDownload(r.fileId)}>{tr("Laden")}</Btn>
                    <button type="button" onClick={() => void driveDelete(r.fileId)} className="text-mut hover:text-rd" aria-label={tr("Aus Drive löschen")}><Icon name="trash" size={12} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
          </>
          )}
        </div>
      </Panel>

      </>
      )}

      {jamTab === "jam" && (
      <Hint>
        <strong className="text-amber">{tr("So jammst du:")}</strong> {tr("Tonart + Skala wählen → Akkord-Pads anklicken → Stufen zur Progression tippen →")} <strong className="text-teal">{tr("Jammen")}</strong>.
        {tr("Für Gitarre")} <strong className="text-teal">{tr("„Gitarre (Mikro)“")}</strong> {tr("aktivieren: die erkannte Note leuchtet auf Griffbrett & Klaviatur. Patterns baust du Takt-für-Takt im")} <strong className="text-amber">{tr("Step-Composer")}</strong> {tr("und speicherst sie als lokales Projekt. 100 % lokal, regelbasiert, keine KI.")} </Hint>
      )}
    </div>
  );
}
