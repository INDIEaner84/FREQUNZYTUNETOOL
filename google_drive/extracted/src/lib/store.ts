/**
 * Zentraler App-Store (useSyncExternalStore) + Orchestrierung des Datenflusses:
 * Import → Dekodierung → Analyse → Befunde → Regel-Engine → DSP → Re-Analyse → QA → Export.
 */
import { useSyncExternalStore } from "react";
import { analyzeAudio, computeWavePeaks, type Analysis } from "./audio/analysis";
import {
  beatJump, cueStorageKey, deleteCue, loopAt, nextFreeSlot, parseCues, phraseJump,
  serializeCues, setCue, setLoopIn, setLoopOut, updateCue,
  type BeatGrid, type CueColor, type CuePoint, type LoopRange,
} from "./audio/cueGrid";
import {
  chainGainStages, chainGainTotalDb, clippingReport,
  normalizationGainDb, sanitizeChain, TRANSPARENT_CHAIN,
  type ClippingReport, type GainStage,
} from "./audio/gainStaging";
import { BRAINWAVE_PRESETS, mixBrainwaveIntoTrack, synthesizeBrainwave, type BrainwaveLayer } from "./audio/brainwave";
import { generateDemoTrack, type DemoVariant } from "./audio/demo";
import { creativeSynth, loopStation, type LoopSlotSnapshot } from "./audio/creative";
import {
  DEFAULT_MIX_CONFIG, ensureStereo, pickRandomTransitions, renderPlaylistMix,
  renderTransitionSegment, sortPlaylistHarmonic, toCamelot,
  type MixRenderResult, type PlaylistMixConfig, type PlaylistTrack,
} from "./audio/djmix";
import {
  analyzeTransitionPair, arrangeByDramaturgy, deriveTrackProfile, FEEL_CONTROLS,
  findDuplicateTracks, getMixPersonality, loadUserMixPrefs, parseBasicMetadata,
  recordUserMixPref, resetUserMixPrefs, type DramaturgyArcId, type MixPersonalityId,
  type ParsedMeta, type UserMixPreferences,
} from "./audio/intelligence";
import { readId3Tags } from "./audio/id3";
import { cueRouter } from "./audio/outputs";
import { tr } from "@/i18n";
import { LiveDjPlayer, type DeckEqState, type DeckId, type LiveDjSnapshot, type RepeatMode } from "./audio/liveDj";
import { camelotDistance, parseCamelotCode, type TransitionRecipe, type TransitionType } from "./audio/djmix";
import { masterBus, type PartySafeState, type RecordedSession } from "./audio/masterBus";
import { analyzeMusic, deriveAutoCues, type MusicAnalysis } from "./audio/music";
import {
  detectSilenceBounds, getPlatformPreset, trimSilenceChannels, type PlatformId,
} from "./audio/platforms";
import { playground, type PlaygroundParams } from "./audio/playground";
import {
  buildReferenceCorrections, DEFAULT_RACK_ORDER, mixDiagnostics, normalizeRackOrder, qaChecks, qaOverall,
  RACK_STAGE_LABELS, runDecisionEngine,
  type ChainSettings, type Decision, type Finding, type ProfileId, type QaCheck, type RackStageId, type RefMatchOptions,
} from "./audio/rules";
import {
  decodeAudioFile, getAudioContext, onAudioContextStatus, resumeAudioContext, setAudioSuspendGate,
  Player, renderExport, runMastering, downloadBlob, downloadText,
  type AudioContextStateName, type ExportOptions, type VariantId,
} from "./audio/render";
import {
  addSongCue, buildSongFromTrack, fileSourceRef, removeSongCue, songIdFor, validateSong,
  updateSongMeta, setSongAnalysis, rememberSongTab, tabForSong,
  type SongContext, type SongContextTab, type SongObject, restoreSongSnapshot, snapshotSong,
} from "./songLibrary";
import { sectionConfidence } from "./audio/deckFeatures";
import { applyAttempt } from "./learning/engine";
import type { LearningState } from "./learning/types";
import { exerciseById } from "./learning/catalog";
import { recordSongLearning } from "./songLibrary";
import { getScenePreset, NEUTRAL_FX, type MasterFxParams, type SceneId } from "./audio/scenes";
import { analyzeTuning, applyPrecisionTuning, centsFromRatio, type PitchMode, type TuningAnalysis } from "./audio/tuning";
import { buildMasterStatus, copyForProcessing, prepareLibraryTransfer } from "./libraryAsset";
import { ditherRngFor, encodeWav } from "./audio/wav";
import { splitStems, STEM_DEFS, type StemId } from "./audio/stems";
import { saveAudioToOpfs } from "./opfsAudio";
import {
  idb, isProfileId, loadPresets, loadSettings, parsePresetSettings,
  savePresets, saveSettings,
  type AppSettings, type PresetEntry, type StoredAudio, type StoredPartySession, type StoredProject,
} from "./storage";
import { THEMES } from "@/ui/theme";

export interface TrackState {
  name: string; fileSize: number; container: string; bitDepth: number | null;
  channels: Float32Array[]; sampleRate: number; duration: number;
  rawOriginalChannels: Float32Array[]; // absolut unveränderte Import-Kopie
  processingTags: string[];            // z. B. ["432,00 Hz (Vari-Speed)", "Isochron Alpha −18 dB"]
  peaks: { min: Float32Array; max: Float32Array };
  analysis: Analysis | null;
  music: MusicAnalysis | null;
  tuning: TuningAnalysis | null;
  findings: Finding[];
  /** Gemeinsame Asset-ID: identisch mit der ID in der zentralen Musikbibliothek. */
  assetId: string | null;
  /** Herkunft des Materials – macht den Datenfluss nachvollziehbar. */
  sourceKind: "import" | "library" | "demo" | "loop" | "recording";
  /** Anzeigename der Herkunft (z. B. „Musikbibliothek“). */
  sourceLabel: string;
}

export interface MasterState {
  channels: Float32Array[]; sampleRate: number; duration: number;
  peaks: { min: Float32Array; max: Float32Array };
  analysis: Analysis;
  tuning: TuningAnalysis | null;
  platformId: PlatformId;
  qa: QaCheck[];
  grCurveComp: Float32Array; grCurveLim: Float32Array; grStep: number;
  decisions: Decision[];
  renderedAt: number;
  /** Tatsächlich angewandte Auto-Normalisierung in dB (0 = keine). Nie in der Kette gespeichert. */
  normalizationDb: number;
  /** Bewertung von Clipping/True-Peak des gerenderten Masters. */
  clipping: ClippingReport;
  /** Sichtbare Gain-Stufen des Rendervorgangs (inkl. Auto-Normalisierung). */
  gainStages: GainStage[];
}

export type MasterTuningMode = "original" | "432" | "440" | "528" | "custom";

export interface RefState {
  name: string; channels: Float32Array[]; sampleRate: number;
  peaks: { min: Float32Array; max: Float32Array };
  analysis: Analysis;
}

export interface Toast { id: number; msg: string; kind: "ok" | "warn" | "err" }

export type ExperienceMode = "party" | "creative" | "dj" | "pro" | "jam";
export type PartyLevel = "easy" | "dj" | "creative";

export interface MasterVersion {
  id: string;
  label: string;
  createdAt: number;
  platformId: PlatformId;
  profile: ProfileId;
  targetHz: number | null;
  lufs: number;
  truePeakDb: number;
  qaStatus: "PASS" | "WARNUNG" | "FAIL";
  /** Asset-ID des Bibliothekstitels (null bei reinem Studio-Import). */
  assetId: string | null;
  normalizationDb: number;
  snapshot: MasterState;
}

/** Zwei getrennte, ehrliche Zerlegungen. Sie werden NIE gemeinsam summiert. */
export type StemMixMode = "bands" | "ms";

export interface StemMixState {
  mode: StemMixMode;
  gainDb: Record<StemId, number>;
  mute: Record<StemId, boolean>;
}

export const STEM_MIX_DEFAULT: StemMixState = {
  mode: "bands",
  gainDb: { bass: 0, mid: 0, high: 0, center: 0, side: 0 },
  mute: { bass: false, mid: false, high: false, center: false, side: false },
};

export const STEM_MIX_IDS: Record<StemMixMode, StemId[]> = {
  bands: ["bass", "mid", "high"],
  ms: ["center", "side"],
};

export interface OneClickImproveState {
  open: boolean;
  running: boolean;
  trackName: string;
  findingsSummary: string[];
  actionsSummary: string[];
  beforeLufs: number;
  afterLufs: number;
  beforeTp: number;
  afterTp: number;
  qaStatus: "PASS" | "WARNUNG" | "FAIL";
}

export type PageId = "studio" | "analyse" | "musik" | "tuning" | "mastering" | "referenz" | "playlist" | "presets" | "projekte" | "einstellungen" | "hilfe" | "capture" | "creative" | "jam" | "ueben" | "academy" | "roll";

export interface AppState {
  experienceMode: ExperienceMode;
  partyLevel: PartyLevel;
  showWelcomeAssistant: boolean;
  learningTourStep: number | null;
  feelCounts: Record<string, number>;
  contextBanner: string | null;
  activeSceneId: SceneId;
  sceneBypass: boolean;
  masterFx: MasterFxParams;
  partySafe: PartySafeState;
  mixPersonality: MixPersonalityId;
  dramaturgyArc: DramaturgyArcId;
  userMixPrefs: UserMixPreferences;
  canUndoPlaylist: boolean;
  canRedoPlaylist: boolean;
  sleepTimerEndsAt: number | null;
  loopSlots: LoopSlotSnapshot[];
  playgroundRunning: boolean;
  playgroundParams: PlaygroundParams;
  recording: boolean;
  lastRecording: RecordedSession | null;
  partySessions: StoredPartySession[];
  improveFlow: OneClickImproveState | null;
  /** Externer Audio-Capture läuft (globaler Aufnahme-Indikator, EAI). */
  eaiRecording: { startedAt: number } | null;
  masterVersions: MasterVersion[];
  stemMix: StemMixState;
  activeMasterVersionId: string | null;
  page: PageId;
  track: TrackState | null;
  analyzing: boolean;
  master: MasterState | null;
  reference: RefState | null;
  refAnalyzing: boolean;
  platformId: PlatformId;
  masterTuningMode: MasterTuningMode;
  masterTargetHz: number;
  masterPitchMode: PitchMode;
  masterTrimSilence: boolean;
  profile: ProfileId;
  intensity: number;
  chain: ChainSettings;
  refOptions: RefMatchOptions;
  brainwaveLayers: BrainwaveLayer[];
  brainwaveMixDb: number;
  brainwaveFadeSec: number;
  brainwavePreviewPeaks: { min: Float32Array; max: Float32Array } | null;
  brainwavePreviewDur: number;
  playlist: PlaylistTrack[];
  /** Phase 1: persistente Audio-Song-Bibliothek (Store „songs“). */
  songs: SongObject[];
  /** P2: kontextuelle Navigation – aktiver Song + Tab (sessionlokal). */
  songContext: SongContext;
  /** P5 Academy: Fortschritt je Übung (eine Quelle, IDB v7). */
  learningState: LearningState;
  /** Konsolidierung: gespeicherte Übergangsobjekte (IDB v8, eine Quelle). */
  transitions: TransitionRecipe[];
  /** Letzte Scores je Übung (max. 10) für adaptiveNextLevel. */
  learningHistory: Record<string, number[]>;
  /** P2: zuletzt gewählter Tab je Song (Wiederherstellung beim Zurückkehren). */
  songTabs: Record<string, SongContextTab>;
  mixConfig: PlaylistMixConfig;
  mixResult: (MixRenderResult & { peaks: { min: Float32Array; max: Float32Array } }) | null;
  dj: LiveDjSnapshot;
  busy: { active: boolean; label: string; fraction: number };
  settings: AppSettings;
  presets: PresetEntry[];
  projects: StoredProject[];
  toasts: Toast[];
  playing: boolean;
  variant: VariantId;
  matchLoudness: boolean;
  monoMonitor: boolean;
  masterVolume: number;
  selectedSection: number;
  /** Ist der Kopfhörer-Cue-Weg aktiv (zweites Ausgabegerät oder Split-Cue)? */
  cueEnabled: boolean;
  /** Split-Cue aktiv: Master links, Cue rechts (ein Stereo-Ausgang). */
  splitCue: boolean;
  /** Hot-/Memory-Cues je Deck (pro Track gespeichert). */
  deckCues: Record<DeckId, CuePoint[]>;
  /** Beatgrid je Deck (aus Analyse abgeleitet oder manuell gesetzt). */
  deckGrids: Record<DeckId, BeatGrid | null>;
  /** Aktiver manueller Loop je Deck. */
  deckLoops: Record<DeckId, LoopRange | null>;
  /**
   * Zustand des gemeinsamen AudioContext (Browser kann ihn jederzeit anhalten:
   * Autoplay, Hintergrund-Tab, Standby, Gerätewechsel). `unknown` = noch keiner gebaut.
   */
  audioContextState: AudioContextStateName;
}

export const player = new Player();
export const liveDj = new LiveDjPlayer();

let toastId = 1;
let playlistUndoStack: PlaylistTrack[][] = [];
let playlistRedoStack: PlaylistTrack[][] = [];
let sleepInterval: ReturnType<typeof setInterval> | null = null;

let state: AppState = {
  experienceMode: "party",
  partyLevel: "easy",
  showWelcomeAssistant: false,
  learningTourStep: null,
  feelCounts: {},
  contextBanner: null,
  activeSceneId: "neutral",
  sceneBypass: false,
  masterFx: { ...NEUTRAL_FX },
  partySafe: masterBus.getPartySafe(),
  mixPersonality: "hypnotic_journey",
  dramaturgyArc: "journey",
  userMixPrefs: loadUserMixPrefs(),
  canUndoPlaylist: false,
  canRedoPlaylist: false,
  sleepTimerEndsAt: null,
  loopSlots: loopStation.getSnapshots(),
  playgroundRunning: false,
  playgroundParams: playground.getParams(),
  recording: false,
  lastRecording: null,
  partySessions: [],
  improveFlow: null,
  eaiRecording: null,
  masterVersions: [],
  stemMix: STEM_MIX_DEFAULT,
  activeMasterVersionId: null,
  page: "studio",
  track: null, analyzing: false,
  master: null,
  reference: null, refAnalyzing: false,
  platformId: "spotify",
  masterTuningMode: "original",
  masterTargetHz: 432.0,
  masterPitchMode: "varispeed",
  masterTrimSilence: false,
  profile: (loadSettings().masterProfile ?? "neutral") as ProfileId,
  intensity: loadSettings().masterIntensity ?? 70,
  chain: loadSettings().masterChain ?? runDecisionEngine("neutral", 70, emptyCtx()).settings,
  refOptions: { matchFreq: true, matchLoudness: false, matchStereo: false, maxEqDb: 3, maxGainDb: 6 },
  brainwaveLayers: JSON.parse(JSON.stringify(BRAINWAVE_PRESETS[0].layers)),
  brainwaveMixDb: -18,
  brainwaveFadeSec: 3,
  brainwavePreviewPeaks: null,
  brainwavePreviewDur: 0,
  playlist: [],
  songs: [],
  songContext: { songId: null, tab: "uebersicht" },
  learningState: { progress: {} },
  learningHistory: {},
  transitions: [],
  songTabs: {},
  mixConfig: { ...DEFAULT_MIX_CONFIG },
  mixResult: null,
  dj: liveDj.getSnapshot(),
  busy: { active: false, label: "", fraction: 0 },
  settings: loadSettings(),
  presets: loadPresets(),
  projects: [],
  toasts: [],
  playing: false, variant: "original", matchLoudness: true,
  monoMonitor: false, masterVolume: 0.9,
  selectedSection: -1,
  cueEnabled: false,
  splitCue: false,
  deckCues: { A: [], B: [] },
  deckGrids: { A: null, B: null },
  deckLoops: { A: null, B: null },
  audioContextState: "unknown",
};

function emptyCtx() {
  return { analysis: nullAnalysis(), music: null, targetLufs: -14, ceilingDb: -1, maxEqDb: 3, maxGainDb: 6 };
}
function nullAnalysis(): Analysis {
  return {
    sampleRate: 44100, channelCount: 2, samples: 0, duration: 0,
    samplePeak: 0, samplePeakDb: -240, truePeak: 0, truePeakDb: -240, rms: 0, rmsDb: -240,
    crestDb: 0, integratedLufs: -240, shortTermMaxLufs: -240, momentaryMaxLufs: -240, lra: 0,
    dcOffset: [0, 0], clippingSamples: 0, hardClipSamples: 0,
    bands: [], spectralCentroid: 0, spectralFlatnessDb: -100,
    balanceDb: 0, corrMean: 1, corrMin: 1, msRatioDb: -200, widthEstimate: 0,
    loudnessMomentary: new Float32Array(0), momentaryStep: 0.1,
    loudnessShort: new Float32Array(0), shortStep: 0.8,
    energyCurve: new Float32Array(0), energyStep: 0.05,
    corrCurve: new Float32Array(0), corrStep: 0.1,
    spectrumDb: new Float32Array(0), spectrumBins: 0, spectrumNyquist: 22050,
    pumpingScore: 0, silent: true, nanFree: true,
  };
}

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const getState = (): AppState => state;
function set(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  emit();
}

player.onWillPlay = () => {
  if (liveDj.getSnapshot().playing) liveDj.togglePlay();
};
player.onChange = () => {
  state = { ...state, playing: player.playing, variant: player.variant, matchLoudness: player.matchLoudness };
  emit();
};
liveDj.setCallbacks(
  () => {
    const prev = state.dj;
    const next = liveDj.getSnapshot();
    state = { ...state, dj: next };
    emit();
    /* Trackwechsel auf einem Deck: Cues/Beatgrid des neuen Titels nachladen. */
    if (next.deckA.trackId !== prev.deckA.trackId) syncDeckMeta("A");
    if (next.deckB.trackId !== prev.deckB.trackId) syncDeckMeta("B");
  },
  () => {
    if (player.playing) player.pause();
  }
);
masterBus.setOnChange(() => {
  state = {
    ...state,
    masterFx: masterBus.getFx(),
    partySafe: masterBus.getPartySafe(),
    recording: masterBus.isRecording(),
  };
  emit();
});

/* ---------------- AudioContext-Status & Cue-Geräte ----------------
 * Der Browser hält den Context bei Tab-Wechsel/Standby an. Vorher blieb die App
 * stumm und behauptete weiter „läuft". Jetzt: Status im Store, Toast nur bei
 * echten Übergängen, Wiederaufnahme als Aktion.
 */
let lastAudioState: AudioContextStateName = "unknown";
onAudioContextStatus((st) => {
  const prev = lastAudioState;
  lastAudioState = st.state;
  if (state.audioContextState !== st.state) set({ audioContextState: st.state });
  // Kein Toast beim ersten Bauen (suspended vor der ersten Geste ist normal).
  if (prev === "unknown") return;
  if (st.state === "running" && (prev === "suspended" || prev === "interrupted")) {
    toast(tr("Audio ist wieder aktiv."), "ok");
  } else if (st.state === "suspended" || st.state === "interrupted") {
    if (prev === "running") {
      toast(tr("Audio wurde vom Browser angehalten – Wiedergabe pausiert. Klick auf „Audio wieder aufnehmen“."), "warn");
    }
  } else if (st.state === "closed") {
    toast(tr("Audio-Ausgabe wurde geschlossen. Seite neu laden, um weiterzuarbeiten."), "err");
  }
});

setAudioSuspendGate(() => state.recording || state.busy.active);

cueRouter.onEvent = (e) => {
  if (e.kind === "device-lost") {
    // Einstellung bereinigen, damit die App nicht auf ein Geister-Gerät zeigt.
    if (state.settings.cueOutputId) updateSettings({ cueOutputId: "" });
    set({ cueEnabled: false });
    toast(`${tr("Cue-Gerät entfernt:")} ${tr(e.message)}`, "warn");
    return;
  }
  if (e.kind === "sink-failed") {
    toast(`${tr("Cue-Routing fehlgeschlagen:")} ${e.message}`, "warn");
  }
};
playground.setOnChange(() => {
  state = {
    ...state,
    playgroundRunning: playground.isRunning(),
    playgroundParams: playground.getParams(),
  };
  emit();
});
loopStation.setOnChange(() => {
  state = { ...state, loopSlots: loopStation.getSnapshots() };
  emit();
});

let lastProgress = 0;
function progress(label: string, fraction: number): void {
  const now = performance.now();
  if (fraction >= 1 || now - lastProgress > 90) {
    lastProgress = now;
    set({ busy: { active: fraction < 1, label, fraction } });
  }
}

export function toast(msg: string, kind: Toast["kind"] = "ok"): void {
  const id = toastId++;
  set({ toasts: [...state.toasts, { id, msg, kind }] });
  setTimeout(() => set({ toasts: state.toasts.filter((t) => t.id !== id) }), 4200);
}

/* ---------------- Navigation ---------------- */
/** Song-Snapshot speichern (P1.4) – mit History-Eintrag. */
export function snapshotSongById(id: string, note?: string): void {
  const song = state.songs.find((x) => x.id === id);
  if (!song) return;
  const next = snapshotSong(song, "user", note);
  upsertSongLocal(next);
  toast("Song-Snapshot gespeichert.");
}

/** Snapshot wiederherstellen (P1.4) – Original wird ersetzt, Snapshot-Liste bleibt. */
export function restoreSongSnapshotById(id: string, index: number): boolean {
  const song = state.songs.find((x) => x.id === id);
  if (!song) return false;
  const restored = restoreSongSnapshot(song, index);
  if (!restored) return false;
  upsertSongLocal(restored);
  toast("Snapshot wiederhergestellt.");
  return true;
}

/**
 * Set-Analyse (P4.1): Energie-/BPM-/Harmonieverlauf aus ECHTEN Set-Daten
 * (transitions[] + Playlist-Energie). Keine Simulation – nur gespeicherte Werte.
 */
export function getSetAnalysis(): {
  transitions: number;
  avgBpmDelta: number;
  keyPath: string[];
  avgKeyDistance: number | null;
  energyPath: { name: string; energy: number }[];
} | null {
  const tr = state.transitions;
  if (tr.length === 0 && state.playlist.length === 0) return null;
  const avgBpmDelta = tr.length
    ? tr.reduce((a, t) => a + Math.abs(t.bpmTo - t.bpmFrom), 0) / tr.length
    : 0;
  const keyPath: string[] = [];
  for (const t of tr) {
    if (t.keyFrom) keyPath.push(t.keyFrom);
    if (t.keyTo) keyPath.push(t.keyTo);
  }
  const dists = tr.map((t) => t.keyDistance).filter((d): d is number => d != null);
  const avgKeyDistance = dists.length ? dists.reduce((a, b) => a + b, 0) / dists.length : null;
  const energyPath = state.playlist
    .map((t) => ({ name: t.name, energy: t.energy ?? 0 }))
    .filter((e) => e.energy > 0);
  return { transitions: tr.length, avgBpmDelta, keyPath, avgKeyDistance, energyPath };
}

/** Set-Analyse als kompakte Toast-Zusammenfassung (echte Daten). */
export function showSetAnalysis(): void {
  const a = getSetAnalysis();
  if (!a) {
    toast("Noch keine Set-Daten – spiele einige Übergänge ein oder lade Tracks.");
    return;
  }
  const parts = [`${a.transitions} Übergänge`];
  if (a.transitions > 0) parts.push(`Ø BPM-Δ ${a.avgBpmDelta.toFixed(1)}`);
  if (a.avgKeyDistance != null) parts.push(`Ø Camelot-Distanz ${a.avgKeyDistance.toFixed(1)}`);
  if (a.energyPath.length > 0) {
    const e = a.energyPath;
    parts.push(`Energie ${e[0]?.energy.toFixed(2)} → ${e[e.length - 1]?.energy.toFixed(2)}`);
  }
  toast(`Set-Analyse: ${parts.join(" · ")}`);
}

/**
 * Nächste Übungs-Empfehlung (P6.1, adaptiv): aus ECHTEM Lernstand
 * (adaptiveNextLevel-Prinzip: letzte Scores bestimmen Stufe).
 */
export function recommendNextExercise(): { exerciseId: string; level: number; reason: string } | null {
  const ids = Object.keys(state.learningState.progress ?? {});
  if (ids.length === 0) return null;
  let best: { exerciseId: string; level: number; reason: string } | null = null;
  for (const id of ids) {
    const rec = state.learningState.progress[id];
    if (!rec) continue;
    const hist = state.learningHistory[id] ?? [];
    const recent = hist.slice(-5);
    if (recent.length >= 3 && recent.reduce((a, b) => a + b, 0) / recent.length >= 80) {
      return {
        exerciseId: id,
        level: Math.min(3, rec.level + 1),
        reason: `Letzte ${recent.length} Versuche im Ø ≥ 80 % – nächste Stufe versuchen.`,
      };
    }
    if (hist.length > 0 && hist[hist.length - 1] < 50 && !best) {
      best = {
        exerciseId: id,
        level: Math.max(1, rec.level - 1),
        reason: "Letzter Versuch unter 50 % – Stufe wiederholen.",
      };
    }
  }
  return best ?? { exerciseId: ids[0]!, level: state.learningState.progress[ids[0]!]?.level ?? 1, reason: "Weiter bei deiner aktuellen Stufe." };
}

/* ---------------- Transition-Templates (P4.2) ---------------- */
const LS_TEMPLATES = "muscal.transitionTemplates.v1";
export interface TransitionTemplate { name: string; durSec: number; type: string; savedAt: number; }

export function getTransitionTemplates(): TransitionTemplate[] {
  try {
    const raw = localStorage.getItem(LS_TEMPLATES);
    return raw ? (JSON.parse(raw) as TransitionTemplate[]) : [];
  } catch { return []; }
}

/** Das zuletzt gespeicherte Übergangs-Rezept als benannte Vorlage sichern. */
export function saveTransitionTemplate(name: string): boolean {
  const last = state.transitions[0];
  if (!last) { toast("Noch kein Übergang gespeichert – spiele zuerst einen ein.", "warn"); return false; }
  const list = getTransitionTemplates().filter((t) => t.name !== name);
  list.unshift({ name, durSec: last.durSec, type: last.type, savedAt: Date.now() });
  localStorage.setItem(LS_TEMPLATES, JSON.stringify(list.slice(0, 20)));
  toast(`Vorlage „${name}“ gespeichert (${last.durSec}s, ${last.type}).`);
  return true;
}

/** Vorlage laden UND als echten Übergang starten (keine Attrappe). */
export function startFromTransitionTemplate(name: string): boolean {
  const t = getTransitionTemplates().find((x) => x.name === name);
  if (!t) return false;
  djStartLiveTransitionNow(t.durSec, t.type as TransitionType);
  toast(`Vorlage „${name}“: Übergang gestartet (${t.durSec}s, ${t.type}).`);
  return true;
}

export function deleteTransitionTemplate(name: string): void {
  localStorage.setItem(LS_TEMPLATES, JSON.stringify(getTransitionTemplates().filter((t) => t.name !== name)));
}

const PAGE_IDS: readonly PageId[] = ["studio", "analyse", "musik", "tuning", "mastering", "referenz", "playlist", "presets", "projekte", "einstellungen", "hilfe", "capture", "creative", "jam", "ueben", "academy", "roll"];

/** URL-Hash (#/seite) auslesen – Grundlage für Back/Refresh/Deep-Links (P2.3). */
export function pageFromHash(): PageId | null {
  if (typeof location === "undefined") return null;
  const raw = location.hash.replace(/^#\/?/, "");
  return (PAGE_IDS as readonly string[]).includes(raw) ? (raw as PageId) : null;
}

export const setPage = (page: PageId): void => {
  set({ page });
  // Hash nachziehen (nur wenn abweichend, um Events zu vermeiden)
  if (typeof location !== "undefined" && location.hash !== `#/${page}`) {
    location.hash = `#/${page}`;
  }
};

/* ---------------- Import & Analyse ---------------- */

export async function importFile(file: File): Promise<void> {
  try {
    set({ busy: { active: true, label: "Dekodierung …", fraction: 0.05 } });
    const src = await decodeAudioFile(file);
    if (src.channels.length > 2) src.channels = src.channels.slice(0, 2);
    adoptSource(file.name, file.size, src.container, src.bitDepth, src.channels, src.sampleRate);
    toast(`„${file.name}“ importiert – Original bleibt unverändert.`);
  } catch (e) {
    set({ busy: { active: false, label: "", fraction: 1 } });
    toast(`Import fehlgeschlagen: ${e instanceof Error ? e.message : "unbekannter Fehler"}`, "err");
  }
}

export function loadDemoTrack(): void {
  const demo = generateDemoTrack(44100);
  adoptSource(demo.name, 0, "WAV 32-bit Float (synthetisch)", 32, demo.channels, demo.sampleRate, demo.description,
    { sourceKind: "demo", sourceLabel: "Demo-Generator" });
  toast("Demo-Track erzeugt (100 BPM, A-Moll, deterministisch synthetisiert).");
}

/**
 * Analyse-Cache pro Asset-ID: Ein Bibliothekstitel, der bereits analysiert
 * wurde, wird beim Öffnen im Studio nicht erneut dekodiert oder analysiert.
 * Damit bleiben Analysewerte identisch und der Weg „Bibliothek → Mastering"
 * benötigt keinen zweiten Import.
 */
interface CachedAnalysis {
  analysis: Analysis; music: MusicAnalysis | null; tuning: TuningAnalysis | null; findings: Finding[];
}
const assetAnalysisCache = new Map<string, CachedAnalysis>();

/** Gecachte Analyse zu einer Asset-ID (oder null). */
export function getCachedAssetAnalysis(assetId: string): CachedAnalysis | null {
  return assetAnalysisCache.get(assetId) ?? null;
}

export interface SourceOrigin {
  assetId?: string | null;
  sourceKind?: TrackState["sourceKind"];
  sourceLabel?: string;
  /** Bereits vorhandene Analyse (Bibliothek) – verhindert doppelte Analysearbeit. */
  cached?: CachedAnalysis | null;
}

function adoptSource(
  name: string, fileSize: number, container: string, bitDepth: number | null,
  channels: Float32Array[], sampleRate: number, note?: string, origin?: SourceOrigin
): void {
  player.stop();
  player.setVariantData("original", null, sampleRate, -240);
  player.setVariantData("master", null, sampleRate, -240);
  const cached = origin?.cached ?? null;
  const track: TrackState = {
    name, fileSize, container, bitDepth, channels, sampleRate,
    rawOriginalChannels: channels.map((c) => new Float32Array(c)),
    processingTags: [],
    duration: channels[0].length / sampleRate,
    peaks: computeWavePeaks(channels, 1600),
    analysis: cached?.analysis ?? null,
    music: cached?.music ?? null,
    tuning: cached?.tuning ?? null,
    findings: cached?.findings ?? [],
    assetId: origin?.assetId ?? null,
    sourceKind: origin?.sourceKind ?? "import",
    sourceLabel: origin?.sourceLabel ?? "Datei-Import",
  };
  set({ track, master: null, masterVersions: [], activeMasterVersionId: null, analyzing: !cached, page: "studio", selectedSection: -1 });
  player.setVariantData("original", channels, sampleRate, cached?.analysis.integratedLufs ?? -240);
  if (!cached) void analyzeCurrent(track, note);
  else if (note) toast(note);
}

async function analyzeCurrent(track: TrackState, note?: string): Promise<void> {
  await new Promise((r) => setTimeout(r, 30));
  try {
    progress("Lautheit & Pegel (BS.1770)", 0.15);
    const analysis = analyzeAudio(track.channels, track.sampleRate);
    set({ track: { ...state.track!, analysis }, analyzing: false });
    progress("Kammerton- & Grundton-Analyse", 0.4);
    await new Promise((r) => setTimeout(r, 10));
    let tuning: TuningAnalysis | null = null;
    try { tuning = analyzeTuning(track.channels, track.sampleRate); } catch { tuning = null; }
    progress("Musik-Intelligenz (MICA)", 0.65);
    await new Promise((r) => setTimeout(r, 10));
    let music: MusicAnalysis | null = null;
    try {
      music = analyzeMusic(track.channels, track.sampleRate);
    } catch {
      music = null; // Musikanalyse optional – App bleibt voll funktionsfähig
    }
    const findings = mixDiagnostics(analysis, music);
    set({ track: { ...state.track!, music, tuning, findings }, analyzing: false });
    const assetId = state.track?.assetId;
    if (assetId) assetAnalysisCache.set(assetId, { analysis, music, tuning, findings });
    player.setVariantData("original", track.channels, track.sampleRate, analysis.integratedLufs);
    if (note) toast(note);
    const pitchNote = tuning && tuning.confidence > 0.25 ? `, A4 ≈ ${tuning.detectedA4Hz.toFixed(2)} Hz` : "";
    toast(`Analyse fertig: ${analysis.integratedLufs.toFixed(1)} LUFS${pitchNote}, ${findings.length} Befund(e).`);
  } catch (e) {
    set({ analyzing: false });
    toast(`Analyse fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
  set({ busy: { active: false, label: "", fraction: 1 } });
}

/* ---------------- Mastering ---------------- */

export function setProfile(p: Exclude<ProfileId, "custom">, intensity?: number): void {
  const inten = intensity ?? state.intensity;
  if (!state.track?.analysis) {
    set({ profile: p, intensity: inten, chain: runDecisionEngine(p, inten, emptyCtx()).settings });
    persistMasterState();
    return;
  }
  const ctx = {
    analysis: state.track.analysis, music: state.track.music,
    targetLufs: state.settings.targetLufs, ceilingDb: state.settings.ceilingDb,
    maxEqDb: state.settings.maxEqDb, maxGainDb: state.settings.maxGainDb,
    autoGain: state.settings.autoGain === true,
  };
  const { settings, decisions } = runDecisionEngine(p, inten, ctx);
  set({ profile: p, intensity: inten, chain: settings, master: null });
  persistMasterState();
  void decisions; // Regeln werden beim Rendern erneut dokumentiert
}

export function setIntensity(v: number): void {
  set({ intensity: v });
  if (state.profile !== "custom") setProfile(state.profile as Exclude<ProfileId, "custom">, v);
}

export function setChain(chain: ChainSettings): void {
  set({ chain, profile: "custom", master: null });
  persistMasterState();
}

/** Teiländerung der Kette; markCustom=false behält das Profil bei (z. B. Modul-Reset). */
export function patchChain(patch: Partial<ChainSettings>, markCustom: boolean): void {
  set({ chain: { ...state.chain, ...patch }, profile: markCustom ? "custom" : state.profile, master: null });
  persistMasterState();
}

/** Modular Processing Rack: verschiebt eine DSP-Stufe in der echten Render-Reihenfolge. */
export function moveRackStage(stage: RackStageId, dir: -1 | 1): void {
  const order = normalizeRackOrder(state.chain.rackOrder);
  const idx = order.indexOf(stage);
  const target = idx + dir;
  if (target < 0 || target >= order.length) return;
  const next = [...order];
  [next[idx], next[target]] = [next[target], next[idx]];
  set({ chain: { ...state.chain, rackOrder: next }, master: null });
  persistMasterState();
  const stages = next.map((id) => tr(RACK_STAGE_LABELS[id])).join(" → ");
  const warn = next[next.length - 1] !== "limiter" ? tr(" (Achtung: Limiter nicht letzte Stufe!)") : "";
  toast(tr("Rack-Reihenfolge geändert: {stages}", { stages }) + warn);
}

export function resetRackOrder(): void {
  set({ chain: { ...state.chain, rackOrder: [...DEFAULT_RACK_ORDER] }, master: null });
  persistMasterState();
  toast("Rack-Reihenfolge auf Standard zurückgesetzt (EQ → Compressor → Transient → Stereo → Limiter).");
}

export function setPlatform(id: PlatformId): void {
  const preset = getPlatformPreset(id);
  if (id === "custom") {
    set({ platformId: "custom", master: null });
    return;
  }
  const nextSettings: AppSettings = {
    ...state.settings,
    targetLufs: preset.targetLufs,
    ceilingDb: preset.ceilingDb,
    defaultSampleRate: preset.sampleRate,
    defaultBitDepth: preset.bitDepth,
  };
  saveSettings(nextSettings);
  set({ platformId: id, settings: nextSettings, master: null });
  persistMasterState();
  if (state.profile !== "custom") {
    setProfile(preset.recommendedProfile, state.intensity);
  }
  toast(`Plattform-Ziel: ${preset.name} (${preset.targetLufs.toFixed(1)} LUFS · ${preset.ceilingDb.toFixed(1)} dBTP).`);
}

export function setMasterTuning(mode: MasterTuningMode, customHz?: number, pitchMode?: PitchMode): void {
  const targetHz = mode === "432" ? 432.0
    : mode === "440" ? 440.0
    : mode === "528" ? 443.994
    : customHz !== undefined ? Math.min(480, Math.max(380, customHz)) : state.masterTargetHz;
  set({
    masterTuningMode: mode,
    masterTargetHz: targetHz,
    masterPitchMode: pitchMode ?? state.masterPitchMode,
    master: null,
  });
  persistMasterState();
}

export function setMasterTrimSilence(on: boolean): void {
  set({ masterTrimSilence: on, master: null });
  persistMasterState();
}

export async function startMastering(): Promise<void> {
  const t = state.track;
  if (!t?.analysis || state.busy.active) return;
  if (!t.channels.some((c) => c.length > 0)) {
    toast("Der Track enthält keine Audiodaten – Mastering abgebrochen.", "err");
    return;
  }
  /* Quelle festhalten: Wenn der Nutzer während des Renderns den Track wechselt,
   * darf das Ergebnis nicht am falschen Titel landen. */
  const sourceAssetId = t.assetId ?? null;
  const sourceName = t.name;
  const stillSameSource = () =>
    state.track?.assetId === sourceAssetId && state.track?.name === sourceName;
  const plat = getPlatformPreset(state.platformId);
  const ctx = {
    analysis: t.analysis, music: t.music,
    targetLufs: state.settings.targetLufs, ceilingDb: state.settings.ceilingDb,
    maxEqDb: state.settings.maxEqDb, maxGainDb: state.settings.maxGainDb,
    autoGain: state.settings.autoGain === true,
  };
  // Regel-Engine (frisch, mit aktueller Intensität) – außer bei manueller Kette
  let chain = state.chain;
  let decisions: Decision[] = [];
  if (state.profile !== "custom") {
    const r = runDecisionEngine(state.profile as Exclude<ProfileId, "custom">, state.intensity, ctx);
    chain = r.settings; decisions = r.decisions;
    set({ chain });
  } else {
    decisions = [{
      ruleId: "MANUAL", title: "Manuelle Kette", priority: 100, certainty: "sicher",
      rationale: "Nutzer hat Parameter manuell gesetzt – Regel-Engine umgangen.",
      action: "Manuelle Einstellungen werden 1:1 gerendert.",
    }];
  }
  if (state.platformId !== "custom") {
    decisions.unshift({
      ruleId: "PLAT-01", title: `Plattform-Profil: ${plat.name}`, priority: 100, certainty: "sicher",
      rationale: plat.summary,
      action: `Ziel ${state.settings.targetLufs.toFixed(1)} LUFS, Ceiling ${state.settings.ceilingDb.toFixed(1)} dBTP.`,
    });
  }

  set({ busy: { active: true, label: "Mastering wird vorbereitet …", fraction: 0.02 } });
  await new Promise((r) => setTimeout(r, 30));
  try {
    let sourceChannels = t.channels;

    // Optional: Stille am Track-Anfang/-Ende sauber abschneiden
    if (state.masterTrimSilence) {
      const bounds = detectSilenceBounds(sourceChannels, t.sampleRate, -50, 40);
      if (bounds.trimmedStartSec > 0.1 || bounds.trimmedEndSec > 0.1) {
        sourceChannels = trimSilenceChannels(sourceChannels, bounds, t.sampleRate);
        decisions.push({
          ruleId: "TRIM-01", title: "Auto-Silence-Trim (−50 dBFS)", priority: 96, certainty: "sicher",
          rationale: `Tote Stille erkannt: Intro ${bounds.trimmedStartSec.toFixed(2)} s, Outro ${bounds.trimmedEndSec.toFixed(2)} s.`,
          action: "Anfang/Ende sauber mit 15-ms-Mikro-Fade getrimmt.",
        });
      }
    }

    // Optional: Präzisions-Umstimmung (z. B. 432 Hz) vor der DSP-Kette!
    let tunedTargetHz: number | null = null;
    if (state.masterTuningMode !== "original") {
      const srcA4 = t.tuning && t.tuning.confidence >= 0.2 ? t.tuning.detectedA4Hz : 440.0;
      const targetHz = state.masterTargetHz;
      const ratio = targetHz / srcA4;
      if (Math.abs(ratio - 1) > 0.0002) {
        progress(`Präzisions-Tuning → ${targetHz.toFixed(2)} Hz`, 0.08);
        sourceChannels = await applyPrecisionTuning(sourceChannels, t.sampleRate, ratio, state.masterPitchMode, (f) =>
          progress(`Präzisions-Tuning (${state.masterPitchMode === "varispeed" ? "64-Tap Sinc" : "WSOLA"})`, 0.08 + f * 0.22)
        );
        tunedTargetHz = targetHz;
        const ct = centsFromRatio(ratio);
        decisions.push({
          ruleId: "TUNE-01", title: `Zielstimmung A4 = ${targetHz.toFixed(2)} Hz`, priority: 97, certainty: "sicher",
          rationale: `Gemessener Ist-Kammerton ${srcA4.toFixed(2)} Hz → Ziel ${targetHz.toFixed(2)} Hz (${ct >= 0 ? "+" : ""}${ct.toFixed(2)} ct, Faktor ${ratio.toFixed(6)}×).`,
          action: state.masterPitchMode === "varispeed"
            ? "64-Tap-Blackman-Harris-Sinc Vari-Speed (phasen- & transientenrein) vor DSP angewendet."
            : "Tempo-Lock WSOLA + Sinc Pitch-Shift (BPM bleibt exakt erhalten) vor DSP angewendet.",
        });
      }
    }

    const rendered = await runMastering(sourceChannels, t.sampleRate, chain, (p) => progress(p.phase, 0.3 + p.fraction * 0.42));
    progress("Re-Analyse des Masters (BS.1770)", 0.76);
    await new Promise((r) => setTimeout(r, 10));
    const analysis = analyzeAudio(rendered.channels, rendered.sampleRate);

    /* Auto-Normalisierung: nur wenn ausdrücklich eingeschaltet. Der Korrektur-Gain
     * lebt ausschließlich im Rendering – die Nutzer-Kette bleibt unverändert,
     * damit ein zweiter Mastering-Lauf nicht aufaddiert. */
    let final = rendered, finalAnalysis = analysis, finalChain = chain, normalizationDb = 0;
    const normGain = normalizationGainDb({
      enabled: state.settings.autoNormalize === true,
      integratedLufs: analysis.integratedLufs,
      truePeakDb: analysis.truePeakDb,
      targetLufs: state.settings.targetLufs,
      ceilingDb: state.settings.ceilingDb,
      maxDb: 12,
      thresholdDb: 0.75,
    });
    if (normGain !== 0) {
      finalChain = { ...chain, outputGainDb: Number((chain.outputGainDb + normGain).toFixed(3)) };
      decisions = [...decisions, {
        ruleId: "NORM-01", title: "Loudness-Angleichung (2. Durchlauf, temporär)", priority: 92, certainty: "sicher",
        rationale: `Erster Durchlauf: ${analysis.integratedLufs.toFixed(1)} LUFS, Ziel ${state.settings.targetLufs.toFixed(1)} LUFS (Δ ${(state.settings.targetLufs - analysis.integratedLufs).toFixed(1)} LU), True-Peak-Reserve ${(state.settings.ceilingDb - analysis.truePeakDb).toFixed(1)} dB.`,
        action: `Output-Gain ${normGain >= 0 ? "+" : ""}${normGain.toFixed(2)} dB nur für dieses Rendering – die Kette bleibt unverändert.`,
      }];
      progress("Loudness-Angleichung: 2. Render-Durchlauf", 0.82);
      const r2 = await runMastering(sourceChannels, t.sampleRate, finalChain, (p) => progress("2. Durchlauf", 0.82 + p.fraction * 0.1));
      final = r2;
      finalAnalysis = analyzeAudio(r2.channels, r2.sampleRate);
      normalizationDb = normGain;
    }

    let masterTuning: TuningAnalysis | null = null;
    try { masterTuning = analyzeTuning(final.channels, final.sampleRate); } catch { masterTuning = null; }
    const qa = qaChecks(finalAnalysis, finalChain, state.settings.targetLufs);
    if (tunedTargetHz !== null && masterTuning && masterTuning.confidence >= 0.2) {
      const hzErr = Math.abs(masterTuning.detectedA4Hz - tunedTargetHz);
      qa.push({
        id: "QA-TUNE",
        name: `Zielstimmung A4 ≈ ${tunedTargetHz.toFixed(2)} Hz`,
        status: hzErr <= 0.8 ? "PASS" : hzErr <= 2.0 ? "WARNUNG" : "FAIL",
        value: `${masterTuning.detectedA4Hz.toFixed(2)} Hz (Δ ${hzErr.toFixed(2)} Hz)`,
        detail: hzErr <= 0.8 ? "Zielstimmung nach Post-Render-Messung exakt erreicht." : "Abweichung durch stark perkussives/atonales Material möglich.",
      });
    }

    const clipping = clippingReport(finalAnalysis, finalChain.limiter.ceilingDb);
    const gainStages = chainGainStages(finalChain, normalizationDb);
    const gainTotal = chainGainTotalDb(finalChain, normalizationDb);
    decisions.push({
      ruleId: "GAIN-STAGE", title: "Gain-Staging dieses Masters", priority: 89, certainty: "sicher",
      rationale: `Aktive Pegel-Stufen: ${gainStages.filter((g) => g.active && Math.abs(g.db) > 0.001)
        .map((g) => `${g.label} ${g.db >= 0 ? "+" : ""}${g.db.toFixed(2)} dB`).join(" · ") || "keine"}.`,
      action: `Summe der Verstärkungen: ${gainTotal >= 0 ? "+" : ""}${gainTotal.toFixed(2)} dB. Angleichung ${normalizationDb === 0 ? "inaktiv" : `${normalizationDb.toFixed(2)} dB (nur Rendering)`}.`,
    });
    if (clipping.level !== "OK") {
      decisions.push({
        ruleId: "CLIP-01", title: `Clipping-Prüfung: ${clipping.level}`, priority: 99, certainty: "sicher",
        rationale: `True Peak ${clipping.peakDb.toFixed(2)} dBTP bei Ceiling ${clipping.ceilingDb.toFixed(2)} dBTP, ${clipping.hardClips} harte Clips.`,
        action: clipping.message,
      });
    }
    const master: MasterState = {
      channels: final.channels, sampleRate: final.sampleRate,
      duration: final.channels[0].length / final.sampleRate,
      peaks: computeWavePeaks(final.channels, 1600),
      analysis: finalAnalysis,
      tuning: masterTuning,
      platformId: state.platformId,
      qa,
      grCurveComp: final.grCurveComp, grCurveLim: final.grCurveLim, grStep: final.grStep,
      decisions, renderedAt: Date.now(),
      normalizationDb,
      clipping,
      gainStages,
    };
    const verId = `mv_${Date.now()}`;
    const qaSt = qaOverall(qa);
    const ver: MasterVersion = {
      id: verId,
      label: `${plat.short} · ${state.profile}${tunedTargetHz !== null ? ` · ${tunedTargetHz.toFixed(0)} Hz` : ""}`,
      createdAt: Date.now(),
      platformId: state.platformId,
      profile: state.profile,
      targetHz: tunedTargetHz,
      lufs: finalAnalysis.integratedLufs,
      truePeakDb: finalAnalysis.truePeakDb,
      qaStatus: qaSt,
      assetId: t.assetId ?? null,
      normalizationDb,
      snapshot: master,
    };
    if (!stillSameSource()) {
      set({ busy: { active: false, label: "", fraction: 1 } });
      toast("Track wurde während des Renderns gewechselt – Mastering-Ergebnis verworfen.", "warn");
      return;
    }
    const nextVersions = [ver, ...state.masterVersions].slice(0, 6);
    player.setVariantData("master", final.channels, final.sampleRate, finalAnalysis.integratedLufs);
    set({
      master,
      masterVersions: nextVersions,
      activeMasterVersionId: verId,
      busy: { active: false, label: "", fraction: 1 },
    });
    /* Masteringstatus am Bibliothekstitel festhalten (Analyse + Master hängen am Asset). */
    const assetId = t.assetId ?? null;
    if (assetId) {
      assetAnalysisCache.set(assetId, {
        analysis: t.analysis!, music: t.music, tuning: t.tuning, findings: t.findings,
      });
      if (state.playlist.some((x) => x.id === assetId)) {
        setPlaylistSynced(state.playlist.map((x) => x.id === assetId ? {
          ...x,
          masterStatus: buildMasterStatus({
            lufs: finalAnalysis.integratedLufs, truePeakDb: finalAnalysis.truePeakDb,
            versionId: verId, profile: state.profile, qaStatus: qaSt,
          }),
        } : x));
      }
    }
    const tuneMsg = tunedTargetHz !== null && masterTuning ? ` · A4 ${masterTuning.detectedA4Hz.toFixed(1)} Hz` : "";
    toast(`Mastering fertig (${plat.short}) – QA: ${qaOverall(qa)} · ${finalAnalysis.integratedLufs.toFixed(1)} LUFS · ${finalAnalysis.truePeakDb.toFixed(2)} dBTP${tuneMsg}.`);
    if (clipping.level !== "OK") toast(clipping.message, clipping.level === "KRITISCH" ? "err" : "warn");
  } catch (e) {
    set({ busy: { active: false, label: "", fraction: 1 } });
    toast(`Mastering fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
}

/* ---------------- Referenz ---------------- */

export async function importReference(file: File): Promise<void> {
  try {
    set({ refAnalyzing: true, busy: { active: true, label: "Referenz wird analysiert …", fraction: 0.1 } });
    const src = await decodeAudioFile(file);
    progress("Referenz-Analyse", 0.5);
    await new Promise((r) => setTimeout(r, 10));
    const analysis = analyzeAudio(src.channels, src.sampleRate);
    const reference: RefState = {
      name: file.name, channels: src.channels, sampleRate: src.sampleRate,
      peaks: computeWavePeaks(src.channels, 1600), analysis,
    };
    player.setVariantData("reference", src.channels, src.sampleRate, analysis.integratedLufs);
    set({ reference, refAnalyzing: false, busy: { active: false, label: "", fraction: 1 } });
    toast(`Referenz „${file.name}“ analysiert (${analysis.integratedLufs.toFixed(1)} LUFS).`);
  } catch (e) {
    set({ refAnalyzing: false, busy: { active: false, label: "", fraction: 1 } });
    toast(`Referenz-Import fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
}

export function setRefOptions(o: RefMatchOptions): void { set({ refOptions: o }); }

/**
 * UX (Owner): „Composer → Audio-Referenz laden“ – Referenz direkt aus der
 * Bibliothek (PlaylistTrack), ohne Datei-Dialog. Gleiche Analyse-Pipeline
 * wie importReference (nur ohne Decode – Kanäle sind bereits berechnet).
 */
export function setReferenceFromTrack(track: PlaylistTrack): void {
  try {
    const analysis = analyzeAudio(track.channels, track.sampleRate);
    const reference: RefState = {
      name: track.name, channels: track.channels, sampleRate: track.sampleRate,
      peaks: computeWavePeaks(track.channels, 1600), analysis,
    };
    player.setVariantData("reference", track.channels, track.sampleRate, analysis.integratedLufs);
    set({ reference, refAnalyzing: false });
    toast(`Referenz aus der Bibliothek: „${track.name}“ (${analysis.integratedLufs.toFixed(1)} LUFS).`);
  } catch (e) {
    toast(`Referenz fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
}

export function applyReferenceMatching(): void {
  const { track, reference, refOptions } = state;
  if (!track?.analysis || !reference) return;
  const corr = buildReferenceCorrections(track.analysis, reference.analysis, refOptions);
  const chain = JSON.parse(JSON.stringify(state.chain)) as ChainSettings;
  corr.applyTo(chain);
  set({ chain, profile: "custom", master: null });
  toast(`${corr.decisions.length} Referenz-Korrektur(en) auf die Mastering-Kette angewendet.`);
}

/* ---------------- Export ---------------- */

/**
 * Exportiert Band-/Center-Stems des aktuellen Masters als einzelne 24-bit-WAVs.
 * Ehrlich benannt: Bänder + Phantommitte, keine neuronale Quellentrennung.
 */
export function exportStemsAction(ids: StemId[] = STEM_DEFS.map((d) => d.id)): void {
  const master = state.master;
  if (!master) {
    toast(tr("Zuerst ein Mastering erzeugen – Stems entstehen aus dem Master."), "warn");
    return;
  }
  try {
    const stems = splitStems(master.channels, master.sampleRate);
    const base = state.track?.name.replace(/\.[^.]+$/, "") ?? "master";
    let count = 0;
    for (const id of ids) {
      const def = STEM_DEFS.find((d) => d.id === id);
      if (!def) continue;
      const blob = encodeWav(stems[id], master.sampleRate, 24, false);
      downloadBlob(`${base}_stem_${id}_24bit_${Math.round(master.sampleRate / 1000)}k.wav`, blob);
      count++;
    }
    toast(
      tr("{n} Stems exportiert (Bänder + Center/Side, 24-bit) – im selben Band liegende Instrumente bleiben zusammen.", { n: String(count) }),
      "ok",
    );
  } catch (e) {
    toast(`${tr("Stem-Export fehlgeschlagen:")} ${e instanceof Error ? e.message : tr("unbekannter Fehler")}`, "err");
  }
}

/* ---------------- Stem-Mixer (ehrlich: Frequenzbänder bzw. M/S) ---------------- */

export function setStemMixMode(mode: StemMixMode): void {
  set({ stemMix: { ...state.stemMix, mode } });
}

export function setStemMixGain(id: StemId, gainDb: number): void {
  const clamped = Math.max(-24, Math.min(12, Number.isFinite(gainDb) ? gainDb : 0));
  set({ stemMix: { ...state.stemMix, gainDb: { ...state.stemMix.gainDb, [id]: clamped } } });
}

export function toggleStemMute(id: StemId): void {
  set({ stemMix: { ...state.stemMix, mute: { ...state.stemMix.mute, [id]: !state.stemMix.mute[id] } } });
}

export function resetStemMix(): void {
  set({ stemMix: { ...STEM_MIX_DEFAULT, mode: state.stemMix.mode } });
}

/**
 * Summiert die aktive Zerlegung mit Mute/Gain. Es wird bewusst nur EINE
 * Zerlegung verwendet – Bänder und Center/Side gleichzeitig zu addieren wäre
 * doppelte Energie und würde den Pegel künstlich anheben.
 */
export function renderStemMix(): { channels: Float32Array[]; sampleRate: number; analysis: Analysis } | null {
  const master = state.master;
  if (!master) return null;
  const mix = state.stemMix;
  const ids = STEM_MIX_IDS[mix.mode];
  const stems = splitStems(master.channels, master.sampleRate);
  const channels = master.channels.map(() => new Float32Array(master.channels[0]?.length ?? 0));
  let active = 0;
  for (const id of ids) {
    if (mix.mute[id]) continue;
    const lin = Math.pow(10, (mix.gainDb[id] ?? 0) / 20);
    active++;
    const src = stems[id];
    for (let ch = 0; ch < channels.length; ch++) {
      const s = src[ch] ?? src[0];
      if (!s) continue;
      const dst = channels[ch];
      const n = Math.min(dst.length, s.length);
      for (let i = 0; i < n; i++) dst[i] += s[i] * lin;
    }
  }
  if (active === 0) return null;
  return { channels, sampleRate: master.sampleRate, analysis: analyzeAudio(channels, master.sampleRate) };
}

/** Übernimmt den Stem-Mix als neue, nachvollziehbare Master-Version (Original bleibt). */
export function applyStemMixAsVersion(): void {
  const mixed = renderStemMix();
  if (!mixed) {
    toast(tr("Stem-Mix nicht möglich: alle Kanäle stumm oder kein Master vorhanden."), "warn");
    return;
  }
  const label = state.stemMix.mode === "bands" ? "Stem-Mix · Frequenzbänder" : "Stem-Mix · Mitte/Seite";
  const ver: MasterVersion = {
    id: `stem_${Date.now()}`,
    label,
    createdAt: Date.now(),
    platformId: state.platformId,
    profile: "custom",
    targetHz: null,
    lufs: mixed.analysis.integratedLufs,
    truePeakDb: mixed.analysis.truePeakDb,
    qaStatus: qaOverall(qaChecks(mixed.analysis, state.chain, state.settings.targetLufs)),
    assetId: state.track?.assetId ?? null,
    normalizationDb: 0,
    snapshot: {
      channels: mixed.channels,
      sampleRate: mixed.sampleRate,
      duration: mixed.channels[0]?.length ? mixed.channels[0].length / mixed.sampleRate : 0,
      peaks: computeWavePeaks(mixed.channels, 1200),
      analysis: mixed.analysis,
      tuning: state.master?.tuning ?? null,
      platformId: state.platformId,
      qa: qaChecks(mixed.analysis, state.chain, state.settings.targetLufs),
      grCurveComp: new Float32Array(0),
      grCurveLim: new Float32Array(0),
      grStep: 0,
      decisions: [{
        ruleId: "STEM-MIX-01",
        title: "Stem-Mix angewendet",
        priority: 3,
        certainty: "sicher",
        rationale: `Zerlegung: ${state.stemMix.mode === "bands" ? "Frequenzbänder" : "Mitte/Seite"} – keine Quellentrennung, Instrumente im selben Band bleiben zusammen.`,
        action: `Mute/Gain angewendet (${STEM_MIX_IDS[state.stemMix.mode].map((id) => `${id} ${state.stemMix.mute[id] ? "stumm" : `${state.stemMix.gainDb[id].toFixed(1)} dB`}`).join(", ")}).`,
      }],
      renderedAt: Date.now(),
      normalizationDb: 0,
      clipping: clippingReport(mixed.analysis, state.settings.ceilingDb),
      gainStages: chainGainStages(state.chain, 0),
    },
  };
  set({ masterVersions: [ver, ...state.masterVersions].slice(0, 8), activeMasterVersionId: ver.id, master: ver.snapshot });
  toast(`${label} als neue Version gespeichert (${ver.lufs.toFixed(1)} LUFS). Das Original bleibt erhalten.`);
}

/** Exportiert den Stem-Mix als 24-bit-WAV (eigene Datei, Original unverändert). */
export function exportStemMixAction(): void {
  const mixed = renderStemMix();
  if (!mixed) {
    toast(tr("Stem-Mix nicht möglich: alle Kanäle stumm oder kein Master vorhanden."), "warn");
    return;
  }
  try {
    const base = state.track?.name.replace(/\.[^.]+$/, "") ?? "master";
    const blob = encodeWav(mixed.channels, mixed.sampleRate, 24, false);
    downloadBlob(`${base}_stemmix_${state.stemMix.mode}_24bit_${Math.round(mixed.sampleRate / 1000)}k.wav`, blob);
    toast(tr("Stem-Mix exportiert (24-bit WAV) – Zerlegung {mode}, keine Quellentrennung.", {
      mode: state.stemMix.mode === "bands" ? tr("Frequenzbänder") : tr("Mitte/Seite"),
    }), "ok");
  } catch (e) {
    toast(`${tr("Stem-Mix-Export fehlgeschlagen:")} ${e instanceof Error ? e.message : tr("unbekannter Fehler")}`, "err");
  }
}

export async function exportMaster(opts: ExportOptions): Promise<void> {
  if (!state.master || state.busy.active) return;
  if (!state.master.channels.some((c) => c.length > 0)) {
    toast("Der Master enthält keine Audiodaten – Export abgebrochen.", "err");
    return;
  }
  set({ busy: { active: true, label: "Export wird vorbereitet …", fraction: 0 } });
  try {
    const res = await renderExport(
      state.master.channels, state.master.sampleRate,
      /* Export normalisiert nur auf ausdrücklichen Wunsch (settings.exportNormalize).
       * Vorher wurde bei ausgeschalteter Auto-Normalisierung still normalisiert. */
      { ...opts, targetLufs: state.settings.exportNormalize === true
        ? (opts.targetLufs ?? state.settings.targetLufs)
        : null },
      (p) => progress(p.phase, p.fraction)
    );
    const base = state.track?.name.replace(/\.[^.]+$/, "") ?? "master";
    // FLAC kann nur Mono/Stereo abbilden. Mehrkanal-Master (z. B. 5.1) werden
    // ehrlich als WAV exportiert statt still herunterzumischen.
    const wantsFlac = (opts.format ?? "wav") === "flac";
    const wantsMp3 = (opts.format ?? "wav") === "mp3";
    const tooManyChannels = (wantsFlac || wantsMp3) && state.master.channels.length > 2;
    const format = tooManyChannels ? "wav" : opts.format ?? "wav";
    // FLAC kennt nur 16/24-bit PCM → 32-bit-Float-Master wird als 24-bit kodiert.
    const depthTag = format === "flac" ? (opts.bitDepth === 32 ? 24 : opts.bitDepth) : opts.bitDepth === 32 ? "f32" : opts.bitDepth;
    const ext = format === "flac" ? "flac" : format === "mp3" ? "mp3" : "wav";
    const fname = `${base}_master_${state.profile}_${depthTag}bit_${opts.sampleRate / 1000}k.${ext}`;
    downloadBlob(fname, res.blob);
    set({ busy: { active: false, label: "", fraction: 1 } });
    const lossless =
      format === "flac" ? "FLAC verlustfrei komprimiert" : format === "mp3" ? "MP3 320 kbit/s" : "WAV verlustfrei";
    // Ehrlicher Hinweis: bei rauschhaftem Material kann FLAC größer als PCM werden.
    const bytesPerSample = format === "flac" ? Number(depthTag) / 8 : depthTag === "f32" ? 4 : Number(depthTag) / 8;
    const pcmBytes = res.channels.length * res.channels[0].length * bytesPerSample;
    const biggerThanPcm = format === "flac" && res.blob.size > pcmBytes;
    const hint = biggerThanPcm
      ? " · Hinweis: bei rauschhaftem Material ist WAV kleiner"
      : tooManyChannels
        ? " · Hinweis: FLAC/MP3 können nur Mono/Stereo – Mehrkanal daher als WAV"
        : "";
    toast(
      `Exportiert: ${fname} (${(res.blob.size / 1e6).toFixed(1)} MB, ${lossless}) – QA ${qaOverall(qaChecks(res.analysis, state.chain, state.settings.targetLufs))}${hint}.`,
      biggerThanPcm || tooManyChannels ? "warn" : "ok",
    );
  } catch (e) {
    set({ busy: { active: false, label: "", fraction: 1 } });
    toast(`Export fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
}

/* ---------------- Player ---------------- */

export const selectSection = (idx: number): void => set({ selectedSection: idx });
export const togglePlay = (): void => { void (player.playing ? player.pause() : player.play()); };
export const stopPlayback = (): void => player.stop();
export const seekTo = (t: number): void => player.seek(t);
export const setVariant = (v: VariantId): void => player.setVariant(v);
export const setMatchLoudness = (m: boolean): void => player.setMatch(m);

/* ---------------- Projekte ---------------- */

export async function refreshProjects(): Promise<void> {
  try { set({ projects: await idb.listProjects() }); } catch { /* IndexedDB nicht verfügbar */ }
}

function serialize(obj: unknown): string {
  return JSON.stringify(obj, (_k, v) => {
    if (v instanceof Float32Array) return { __f32: Array.from(v) };
    return v;
  });
}
function revive<T>(json: string): T {
  return JSON.parse(json, (_k, v) => {
    if (v && typeof v === "object" && "__f32" in v) return Float32Array.from((v as { __f32: number[] }).__f32);
    return v;
  }) as T;
}

export async function saveProject(includeAudio: boolean): Promise<void> {
  const t = state.track;
  if (!t) { toast("Kein Track geladen.", "warn"); return; }
  const id = `p_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const proj: StoredProject = {
    id, name: t.name, createdAt: Date.now(), updatedAt: Date.now(),
    trackName: t.name, durationSec: t.duration, sampleRate: t.sampleRate,
    profile: state.profile, intensity: state.intensity,
    settingsJson: serialize(state.chain),
    analysisJson: serialize({ analysis: t.analysis, music: t.music, findings: t.findings }),
    hasAudio: includeAudio,
    assetId: t.assetId ?? null,
  };
  try {
    await idb.putProject(proj);
    if (includeAudio) {
      const audio: StoredAudio = { id, sampleRate: t.sampleRate, channels: t.channels };
      await idb.putAudio(audio);
      // P7.2: OPFS-Spiegel (best effort, Chrome-only – Fehler still, IDB bleibt Quelle)
      void saveAudioToOpfs(id, t.sampleRate, t.channels);
    }
    await refreshProjects();
    toast(includeAudio ? "Projekt gespeichert (inkl. Audiodaten, lokal in IndexedDB)." : "Projekt gespeichert (nur Metadaten & Einstellungen).");
  } catch {
    toast("Speichern fehlgeschlagen (IndexedDB nicht verfügbar).", "err");
  }
}

export async function openProject(id: string): Promise<void> {
  try {
    const proj = await idb.getProject(id);
    if (!proj) { toast("Projekt nicht gefunden.", "err"); return; }
    const audio = proj.hasAudio ? await idb.getAudio(id) : undefined;
    /* Profil/Intensität defensiv prüfen: ein unbekanntes Profil aus einem alten
     * Projekt ließ `buildChain()` später mit `PROFILES[profile] === undefined`
     * abstürzen. */
    const profile = (isProfileId(proj.profile) ? proj.profile : "neutral") as ProfileId;
    const intensity = Number.isFinite(proj.intensity) ? Math.min(100, Math.max(0, Math.round(proj.intensity))) : 70;
    if (!audio) {
      toast("Zu diesem Projekt wurden keine Audiodaten gespeichert – nur Einstellungen verfügbar.", "warn");
      set({ chain: sanitizeChain(revive<unknown>(proj.settingsJson)), profile, intensity, page: "mastering" });
      return;
    }
    const analysis = revive<{ analysis: Analysis | null; music: MusicAnalysis | null; findings: Finding[] }>(proj.analysisJson);
    player.stop();
    player.setVariantData("original", null, audio.sampleRate, -240);
    player.setVariantData("master", null, audio.sampleRate, -240);
    let tuning: TuningAnalysis | null = null;
    try { tuning = analyzeTuning(audio.channels, audio.sampleRate); } catch { tuning = null; }
    const track: TrackState = {
      name: proj.trackName, fileSize: 0, container: "Projekt (IndexedDB)", bitDepth: null,
      channels: audio.channels, sampleRate: audio.sampleRate,
      rawOriginalChannels: audio.channels.map((c) => new Float32Array(c)),
      processingTags: [],
      duration: audio.channels[0].length / audio.sampleRate,
      peaks: computeWavePeaks(audio.channels, 1600),
      analysis: analysis.analysis, music: analysis.music, tuning, findings: analysis.findings ?? [],
      assetId: proj.assetId ?? null, sourceKind: "import", sourceLabel: "Projekt (IndexedDB)",
    };
    player.setVariantData("original", audio.channels, audio.sampleRate, analysis.analysis?.integratedLufs ?? -240);
    set({
      track, master: null, page: "studio",
      chain: sanitizeChain(revive<unknown>(proj.settingsJson)),
      profile, intensity, selectedSection: -1,
    });
    toast(`Projekt „${proj.name}“ wiederhergestellt.`);
  } catch {
    toast("Projekt konnte nicht geöffnet werden.", "err");
  }
}

export async function deleteProject(id: string): Promise<void> {
  await idb.deleteProject(id);
  await refreshProjects();
  toast("Projekt gelöscht.");
}

/* ---------------- Presets ---------------- */

export function savePreset(name: string): void {
  const presets = [...state.presets, {
    name, profile: state.profile, intensity: state.intensity,
    settingsJson: JSON.stringify(state.chain), savedAt: Date.now(),
  }];
  savePresets(presets);
  set({ presets });
  toast(`Preset „${name}“ gespeichert.`);
}
export function loadPreset(name: string): void {
  const p = state.presets.find((x) => x.name === name);
  if (!p) return;
  /* Defekte Preset-Datei: früher flog hier eine SyntaxError mitten im Klick,
   * bei falscher Struktur wurde die Kette sogar zu `[]`. */
  const chain = parsePresetSettings(p.settingsJson);
  if (!chain) { toast(`Preset „${name}“ ist beschädigt und wurde nicht geladen.`, "err"); return; }
  const intensity = Number.isFinite(p.intensity) ? Math.min(100, Math.max(0, Math.round(p.intensity))) : 70;
  set({
    chain,
    profile: (isProfileId(p.profile) ? p.profile : "neutral") as ProfileId,
    intensity,
    master: null,
  });
  toast(`Preset „${name}“ geladen.`);
}
export function deletePreset(name: string): void {
  const presets = state.presets.filter((x) => x.name !== name);
  savePresets(presets);
  set({ presets });
}

export function exportPresetsJson(): void {
  downloadText(
    `Indieaner_Presets_${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({ app: "Indieaner Mastering Studio", version: 1, exportedAt: new Date().toISOString(), presets: state.presets }, null, 2)
  );
  toast(`${state.presets.length} Preset(s) als JSON exportiert.`);
}

export function importPresetsJson(text: string): void {
  try {
    const parsed = JSON.parse(text) as { presets?: unknown } | unknown[];
    const incoming = Array.isArray(parsed) ? parsed : (parsed as { presets?: unknown }).presets ?? [];
    if (!Array.isArray(incoming)) { toast("Keine gültigen Presets in der Datei gefunden.", "warn"); return; }
    /* Prüft Name *und* ladbare Kette – ein Eintrag mit `settingsJson: "{oops"`
     * wurde vorher importiert und warf beim Laden eine Ausnahme. */
    const valid = incoming.filter((p) =>
      p && typeof p === "object"
      && typeof (p as PresetEntry).name === "string"
      && (p as PresetEntry).name.trim() !== ""
      && parsePresetSettings((p as PresetEntry).settingsJson) !== null
    ) as PresetEntry[];
    if (valid.length === 0) { toast("Keine gültigen Presets in der Datei gefunden.", "warn"); return; }
    const skipped = incoming.length - valid.length;
    const merged = [...state.presets.filter((p) => !valid.some((v) => v.name === p.name)), ...valid];
    savePresets(merged);
    set({ presets: merged });
    toast(skipped > 0
      ? `${valid.length} Preset(s) importiert, ${skipped} beschädigte übersprungen.`
      : `${valid.length} Preset(s) importiert.`);
  } catch {
    toast("Preset-Import fehlgeschlagen: ungültiges JSON.", "err");
  }
}

/** Manuelle Korrektur der MICA-Songstruktur (Abschnittsbezeichnungen). */
export function renameSection(index: number, label: string): void {
  const t = state.track;
  if (!t?.music) return;
  const clean = label.trim().slice(0, 48) || `Abschnitt ${String.fromCharCode(65 + (index % 8))}`;
  const sections = t.music.sections.map((s, i) => (i === index ? { ...s, label: clean } : s));
  set({ track: { ...t, music: { ...t.music, sections } } });
  toast(`Abschnitt ${index + 1} manuell als „${clean}“ benannt.`);
}

/**
 * Profilvergleich: rendert Neutral, Warm und Powerful mit identischen Ausgangsdaten,
 * identischen Plattform-Zielen und identischer Intensität; speichert alle Ergebnisse
 * in der Master-Versionshistorie und aktiviert das erste Ergebnis für A/B.
 */
export async function renderProfileComparison(profiles: Exclude<ProfileId, "custom">[] = ["neutral", "warm", "powerful"]): Promise<void> {
  const t = state.track;
  if (!t?.analysis || state.busy.active) return;
  const ctx = {
    analysis: t.analysis, music: t.music,
    targetLufs: state.settings.targetLufs, ceilingDb: state.settings.ceilingDb,
    maxEqDb: state.settings.maxEqDb, maxGainDb: state.settings.maxGainDb,
    autoGain: state.settings.autoGain === true,
  };
  player.stop();
  set({ busy: { active: true, label: "Profilvergleich: Rendering läuft …", fraction: 0.02 } });
  await new Promise((r) => setTimeout(r, 20));
  const created: MasterVersion[] = [];
  let firstMaster: MasterState | null = null;
  try {
    for (let i = 0; i < profiles.length; i++) {
      const p = profiles[i];
      const base = `${profiles.length} Profile (${Math.round((i / profiles.length) * 100)} %)`;
      progress(`${base}: ${p}`, 0.04 + (i / profiles.length) * 0.9);
      const { settings, decisions } = runDecisionEngine(p, state.intensity, ctx);
      const rendered = await runMastering(t.channels, t.sampleRate, settings);
      const analysis = analyzeAudio(rendered.channels, rendered.sampleRate);
      const qa = qaChecks(analysis, settings, state.settings.targetLufs);
      let tuning: TuningAnalysis | null = null;
      try { tuning = analyzeTuning(rendered.channels, rendered.sampleRate); } catch { tuning = null; }
      const master: MasterState = {
        channels: rendered.channels,
        sampleRate: rendered.sampleRate,
        duration: rendered.channels[0].length / rendered.sampleRate,
        peaks: computeWavePeaks(rendered.channels, 1600),
        analysis, tuning,
        platformId: state.platformId,
        qa,
        grCurveComp: rendered.grCurveComp, grCurveLim: rendered.grCurveLim, grStep: rendered.grStep,
        decisions: [
          {
            ruleId: "CMP-01", title: `Profilvergleich – ${p}`, priority: 100, certainty: "sicher",
            rationale: `Identische Ausgangsdaten, Plattform-Ziel (${state.settings.targetLufs} LUFS / ${state.settings.ceilingDb} dBTP) und Intensität (${state.intensity} %).`,
            action: `Profil ${p} gerendert und als Master-Version gespeichert.`,
          },
          ...decisions,
        ],
        renderedAt: Date.now(),
        normalizationDb: 0,
        clipping: clippingReport(analysis, settings.limiter.ceilingDb),
        gainStages: chainGainStages(settings, 0),
      };
      created.push({
        id: `cmp_${p}_${Date.now()}_${i}`,
        label: `Vergleich · ${p}`,
        createdAt: Date.now() + i,
        platformId: state.platformId,
        profile: p,
        targetHz: null,
        lufs: analysis.integratedLufs,
        truePeakDb: analysis.truePeakDb,
        qaStatus: qaOverall(qa),
        assetId: t.assetId ?? null,
        normalizationDb: 0,
        snapshot: master,
      });
      if (p === "neutral") firstMaster = master;
    }
    const nextVersions = [...created, ...state.masterVersions].slice(0, 8);
    const activeVer = created.find((v) => v.profile === "neutral") ?? created[0];
    const activeMaster = activeVer.snapshot;
    player.setVariantData("master", activeMaster.channels, activeMaster.sampleRate, activeMaster.analysis.integratedLufs);
    player.setMatch(true);
    player.setVariant("master");
    set({
      master: activeMaster,
      masterVersions: nextVersions,
      activeMasterVersionId: activeVer.id,
      busy: { active: false, label: "", fraction: 1 },
    });
    void firstMaster;
    toast(`Profilvergleich fertig: ${created.map((v) => `${v.profile} ${v.lufs.toFixed(1)} LUFS`).join(" · ")}. A/B über die Master-Versionen.`);
  } catch (e) {
    set({ busy: { active: false, label: "", fraction: 1 } });
    toast(`Profilvergleich fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
}

/* ---------------- Einstellungen ---------------- */

/**
 * Schreibt den kompletten Mastering-Zustand in die Einstellungen (Teil C: eine
 * sichtbare Einstellung muss den Neustart überleben). Wird von allen
 * Mastering-Aktionen aufgerufen.
 */
function persistMasterState(): void {
  const settings: AppSettings = {
    ...state.settings,
    masterChain: JSON.parse(JSON.stringify(state.chain)) as ChainSettings,
    masterProfile: state.profile,
    masterIntensity: state.intensity,
    masterPlatformId: state.platformId,
    masterTuningMode: state.masterTuningMode,
    masterTargetHz: state.masterTargetHz,
    masterPitchMode: state.masterPitchMode,
    masterTrimSilence: state.masterTrimSilence,
  };
  saveSettings(settings);
  set({ settings });
}

/**
 * Setzt alle Mastering-Einstellungen auf definierte Standardwerte zurück:
 * signalneutrale Kette (kein Compressor, kein Limiter, alle Gains 0 dB),
 * Auto-Normalisierung aus, Export-Normalisierung aus, Profil Neutral.
 */
export function resetMasteringDefaults(notify = true): void {
  const chain = sanitizeChain(TRANSPARENT_CHAIN, TRANSPARENT_CHAIN);
  set({
    chain,
    profile: "neutral",
    intensity: 70,
    master: null,
    masterTuningMode: "original",
    masterTargetHz: 432,
    masterPitchMode: "varispeed",
    masterTrimSilence: false,
  });
  updateSettings({ autoNormalize: false, exportNormalize: false });
  persistMasterState();
  if (notify) toast("Mastering-Einstellungen auf Standard zurückgesetzt (signalneutral, keine Normalisierung).");
}

export function updateSettings(patch: Partial<AppSettings>): void {
  const settings = { ...state.settings, ...patch };
  saveSettings(settings);
  set({ settings });
}

export function cycleTheme(): void {
  /* Einzige Theme-Quelle: THEMES aus @/ui/theme (kein zweites Inventar
   * aus Reihenfolge + Namen – Architektur-Prinzip „eine Quelle"). */
  const order = THEMES.map((t) => t.id);
  const next = order[(order.indexOf(state.settings.theme ?? "retro-lcd") + 1) % order.length];
  updateSettings({ theme: next });
  toast(`Theme gewechselt: ${THEMES.find((t) => t.id === next)?.name ?? next}.`);
}

export function setHelpLevel(helpLevel: AppSettings["helpLevel"]): void {
  updateSettings({ helpLevel });
}

export function setMotionMode(motionMode: AppSettings["motionMode"]): void {
  updateSettings({ motionMode });
}

/**
 * Cue-Ausgang (Kopfhörer-Vorabhören) einrichten. Zwei Ausgabegeräte brauchen zwei
 * AudioContexts; die Brücke läuft über einen MediaStream (siehe `audio/outputs.ts`).
 * Ohne zweiten Ausgang bleibt der Cue-Weg stumm – das wird hier offen gesagt.
 */
/** Nimmt die Audio-Ausgabe wieder auf (nach Tab-Wechsel, Standby, Autoplay-Lock). */
export async function resumeAudio(): Promise<boolean> {
  const ok = await resumeAudioContext("resume");
  set({ audioContextState: ok ? "running" : state.audioContextState });
  if (!ok) {
    toast(tr("Audio konnte nicht gestartet werden. Einmal auf die Seite klicken und erneut versuchen."), "warn");
  }
  return ok;
}

export async function setCueOutput(deviceId: string): Promise<boolean> {
  updateSettings({ cueOutputId: deviceId });
  if (!deviceId) {
    await cueRouter.setEnabled(false);
    set({ cueEnabled: false });
    toast(tr("Cue-Ausgang deaktiviert – Vorhören läuft nicht mehr über Kopfhörer."), "warn");
    return true;
  }
  let bus: AudioNode | null = null;
  try {
    bus = liveDj.ensureCueBus();
    if (!bus) {
      toast(tr("Cue-Weg nicht verfügbar: zuerst ein Deck starten (Audio-Graph wird erst dann gebaut)."), "warn");
      return false;
    }
    cueRouter.attach(getAudioContext(), bus);
  } catch {
    toast(tr("Cue-Weg konnte nicht aufgebaut werden – dieser Browser erlaubt kein zweites Ausgabegerät."), "warn");
    return false;
  }
  const ok = await cueRouter.setDevice(deviceId);
  const enabled = await cueRouter.setEnabled(true);
  set({ cueEnabled: ok && enabled });
  toast(
    ok && enabled
      ? tr("Cue-Ausgang aktiv: Decks lassen sich jetzt vorhören (CUE-Taste am Deck).")
      : tr("Cue-Gerät konnte nicht gesetzt werden – Browser erlaubt nur einen Ausgang."),
    ok && enabled ? "ok" : "warn",
  );
  return ok && enabled;
}

/**
 * Split-Cue: Master auf den linken, Cue auf den rechten Kanal eines einzigen
 * Stereo-Ausgangs. Funktioniert überall, ist aber mono je Seite – deshalb als
 * Notbehelf deklariert, nicht als Ersatz für den zweiten Ausgang.
 */
export async function setSplitCueEnabled(on: boolean): Promise<boolean> {
  const ctx = getAudioContext();
  if (!on) {
    masterBus.setSplitCue(ctx, false);
    updateSettings({ splitCue: false });
    set({ splitCue: false, cueEnabled: cueRouter.isActive() });
    toast(tr("Split-Cue aus – Ausgabe wieder stereo."));
    return true;
  }
  let bus: AudioNode | null = null;
  try {
    bus = liveDj.ensureCueBus();
  } catch {
    bus = null;
  }
  if (!bus) {
    toast(tr("Split-Cue braucht den DJ-Audio-Graph – zuerst ein Deck starten."), "warn");
    return false;
  }
  // Zweitgeräte-Cue und Split-Cue schließen sich aus.
  if (cueRouter.isActive()) {
    await cueRouter.setEnabled(false);
    updateSettings({ cueOutputId: "" });
  }
  const ok = masterBus.setSplitCue(ctx, true, bus);
  masterBus.setCueLevel(state.settings.cueLevel ?? 0.8);
  updateSettings({ splitCue: ok });
  set({ splitCue: ok, cueEnabled: ok });
  toast(
    ok
      ? tr("Split-Cue aktiv: Master links, Kopfhörer rechts (mono je Seite). CUE-Tasten an den Decks vorhören.")
      : tr("Split-Cue konnte nicht gesetzt werden."),
    ok ? "ok" : "warn",
  );
  return ok;
}

/** Cue-Lautstärke (Kopfhörer) setzen. */
export function setCueLevel(level: number): void {
  const v = Math.max(0, Math.min(1, level));
  cueRouter.setLevel(v);
  masterBus.setCueLevel(v);
  updateSettings({ cueLevel: v });
}

/** Vorhören eines Decks umschalten. */
export function toggleDeckCue(deck: DeckId): void {
  if (!state.cueEnabled) {
    toast(tr("Cue braucht einen zweiten Ausgang: Einstellungen → Audio-Geräte → Cue-Ausgang (Kopfhörer)."), "warn");
    return;
  }
  liveDj.setDeckCue(deck, !liveDj.isDeckCue(deck));
}

export function setLearningTourStep(step: number | null): void {
  set({ learningTourStep: step });
}

/* ---------------- Berichte ---------------- */

export function exportMusicReport(): void {
  const t = state.track;
  if (!t?.analysis) { toast("Kein analysierter Track geladen.", "warn"); return; }
  const a = t.analysis, m = t.music;
  const L: string[] = [];
  L.push(`# Indieaner Analysebericht – ${t.name}`, "");
  L.push(`Erstellt: ${new Date().toLocaleString("de-DE")} · 100 % lokal, ohne KI`);
  L.push("", "## A. Track-Informationen", "");
  L.push(`| Eigenschaft | Wert |`, `|---|---|`);
  L.push(`| Dauer | ${fmtTime(t.duration)} |`);
  L.push(`| Sample-Rate | ${t.sampleRate} Hz |`);
  L.push(`| Kanäle | ${a.channelCount === 1 ? "Mono" : "Stereo"} |`);
  L.push(`| Container | ${t.container} |`);
  L.push(`| Dateigröße | ${t.fileSize ? (t.fileSize / 1e6).toFixed(2) + " MB" : "–"} |`);
  L.push("", "## B. Musikalische Eigenschaften (algorithmische Schätzungen)", "");
  if (m) {
    L.push(`- **Tempo:** ${m.bpm} BPM (Kandidaten: ${m.bpmCandidates.map((c) => `${c.bpm} @ ${(c.score * 100).toFixed(0)} %`).join(", ")})`);
    L.push(`- **Rhythmische Regelmäßigkeit:** ${(m.regularity * 100).toFixed(0)} % · ${m.assumedMeter}`);
    L.push(`- **Tonart:** ${m.keyName} ${m.keyMode} (Konfidenz ${(m.keyConfidence * 100).toFixed(0)} %, Alternative: ${m.keyRunnerUp})`);
    L.push(`- **Akkordfolge (erste 16 Takte):** ${m.chords.slice(0, 16).map((c) => c.label).join(" – ")}`);
    L.push(`- **Abschnitte:** ${m.sections.map((s) => `${s.label} ${fmtTime(s.start)}–${fmtTime(s.end)} (${s.occurrences}×)`).join(" · ")}`);
  } else L.push("- Musikanalyse nicht verfügbar.");
  L.push("", "## C. Klangcharakter (Messwerte)", "");
  L.push(`- Integrated Loudness: **${a.integratedLufs.toFixed(2)} LUFS**, LRA ${a.lra.toFixed(2)} LU, Crest ${a.crestDb.toFixed(2)} dB`);
  L.push(`- True Peak: **${a.truePeakDb.toFixed(2)} dBTP**, Sample Peak ${a.samplePeakDb.toFixed(2)} dBFS`);
  L.push(`- Spektraler Zentroid: ${a.spectralCentroid.toFixed(0)} Hz`);
  if (m) {
    L.push(`- Charakterachsen: ${m.character.map((c) => `${c.low} ↔ ${c.high}: ${(c.value * 100).toFixed(0)} (${c.measure})`).join("; ")}`);
    L.push(`- Klangquellen-Hypothesen: ${m.instruments.map((i) => `${i.name} ${(i.confidence * 100).toFixed(0)} %`).join("; ")}`);
    L.push(`- ${m.emotionHeuristic}`);
  }
  L.push("", "## D. Mix-Qualität (Befunde)", "");
  if (t.findings.length === 0) L.push("- Keine Auffälligkeiten erkannt.");
  for (const f of t.findings)
    L.push(`- **[${f.severity.toUpperCase()}] ${f.title}** (${f.category}, ${f.certainty}) – ${f.measure} im Bereich ${f.range}. Ursache: ${f.cause} Vorschlag: ${f.suggestion} ${f.fixableInMastering ? "Im Mastering korrigierbar." : "Erfordert Mix-Revision."}`);
  L.push("", "## E. Mastering-Empfehlung", "");
  const profile = a.crestDb < 8 ? "Neutral (Material ist bereits verdichtet)" : a.lra > 9 ? "Warm (Dynamik erhalten)" : "Powerful (kontrollierte Verdichtung möglich)";
  L.push(`- Empfohlenes Profil: **${profile}**`);
  L.push(`- Ziellautheit ${state.settings.targetLufs} LUFS bei Ceiling ${state.settings.ceilingDb} dBTP.`);
  L.push("", "## F. Vertrauenswürdigkeit", "");
  L.push("- Loudness/True Peak: Messung nach ITU-R BS.1770 (4x-Oversampling) – **Fakt**.");
  L.push("- Tempo/Tonart/Akkorde/Struktur: algorithmische Schätzungen mit ausgewiesener Konfidenz – **Schätzung**.");
  L.push("- Emotionale Wirkung: einfache Heuristik – **Interpretation**, keine Messung.");
  downloadText(`${t.name.replace(/\.[^.]+$/, "")}_Analysebericht.md`, L.join("\n"));
  toast("Analysebericht (.md) exportiert.");
}

export const fmtTime = (s: number): string => {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, "0")}`;
};
export const fmtTimeShort = (s: number): string => {
  const m = Math.floor(s / 60), r = Math.floor(s - m * 60);
  return `${m}:${String(r).padStart(2, "0")}`;
};

/* ---------------- Präzisions-Tuning (432 Hz etc.) & Brainwave ---------------- */

export async function applyTrackTuning(targetA4Hz: number, sourceA4Hz: number, mode: PitchMode): Promise<void> {
  const t = state.track;
  if (!t || state.busy.active) return;
  /* Bereichsprüfung vor dem Rendern: der DSP klemmt das Verhältnis still auf
   * 0,5–2×, das Etikett behauptete danach aber die eingegebene Frequenz. */
  const validHz = (v: number) => Number.isFinite(v) && v >= 380 && v <= 480;
  if (!validHz(sourceA4Hz) || !validHz(targetA4Hz)) {
    toast("Stimmfrequenz außerhalb 380–480 Hz – bitte Ausgangs- und Zielwert prüfen.", "warn");
    return;
  }
  const ratio = targetA4Hz / sourceA4Hz;
  if (Math.abs(ratio - 1) < 1e-5) { toast("Ziel- und Ausgangsfrequenz sind identisch.", "warn"); return; }
  player.stop();
  set({ busy: { active: true, label: `Präzisions-Pitching (${mode === "varispeed" ? "64-Tap Sinc" : "WSOLA Tempo-Lock"}) …`, fraction: 0.05 } });
  await new Promise((r) => setTimeout(r, 20));
  try {
    // Immer ausgehend von der aktuellen Verarbeitungskopie bzw. vom Original?
    // Ausgehend von rawOriginalChannels verhindert Qualitätsverlust durch mehrfaches Resampling!
    const shifted = await applyPrecisionTuning(t.rawOriginalChannels, t.sampleRate, ratio, mode, (f) =>
      progress(`Präzisions-Pitching → ${targetA4Hz.toFixed(2)} Hz`, f * 0.8)
    );
    progress("Re-Analyse nach Tuning …", 0.85);
    const analysis = analyzeAudio(shifted, t.sampleRate);
    const tuning = analyzeTuning(shifted, t.sampleRate);
    let music: MusicAnalysis | null = t.music;
    try { music = analyzeMusic(shifted, t.sampleRate); } catch { /* optional */ }
    const findings = mixDiagnostics(analysis, music);
    const tag = `${targetA4Hz.toFixed(2)} Hz (${mode === "varispeed" ? "Vari-Speed" : "Tempo-Lock"})`;
    const otherTags = t.processingTags.filter((x) => !x.includes("Hz ("));
    const updated: TrackState = {
      ...t,
      channels: shifted,
      duration: shifted[0].length / t.sampleRate,
      peaks: computeWavePeaks(shifted, 1600),
      processingTags: [...otherTags, tag],
      analysis, music, tuning, findings,
    };
    player.setVariantData("original", shifted, t.sampleRate, analysis.integratedLufs);
    player.setVariantData("master", null, t.sampleRate, -240);
    set({ track: updated, master: null, busy: { active: false, label: "", fraction: 1 } });
    toast(`Track umgestimmt auf ${targetA4Hz.toFixed(2)} Hz (gemessen: ${tuning.detectedA4Hz.toFixed(2)} Hz). Original bleibt wiederherstellbar.`);
  } catch (e) {
    set({ busy: { active: false, label: "", fraction: 1 } });
    toast(`Umstimmen fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
}

export async function resetTrackToOriginal(): Promise<void> {
  const t = state.track;
  if (!t || t.processingTags.length === 0) return;
  player.stop();
  const restored = t.rawOriginalChannels.map((c) => new Float32Array(c));
  const analysis = analyzeAudio(restored, t.sampleRate);
  const tuning = analyzeTuning(restored, t.sampleRate);
  let music: MusicAnalysis | null = null;
  try { music = analyzeMusic(restored, t.sampleRate); } catch { music = null; }
  const findings = mixDiagnostics(analysis, music);
  const updated: TrackState = {
    ...t,
    channels: restored,
    duration: restored[0].length / t.sampleRate,
    peaks: computeWavePeaks(restored, 1600),
    processingTags: [],
    analysis, music, tuning, findings,
  };
  player.setVariantData("original", restored, t.sampleRate, analysis.integratedLufs);
  player.setVariantData("master", null, t.sampleRate, -240);
  set({ track: updated, master: null });
  toast("Unverändertes Original wiederhergestellt.");
}

export function setBrainwaveLayers(layers: BrainwaveLayer[]): void { set({ brainwaveLayers: layers }); }
export function setBrainwaveMix(mixDb: number, fadeSec: number): void {
  set({ brainwaveMixDb: mixDb, brainwaveFadeSec: fadeSec });
}

export function previewBrainwave(durationSec: number): void {
  const sr = state.track?.sampleRate ?? 44100;
  const dur = Math.min(180, Math.max(5, durationSec));
  const [L, R] = synthesizeBrainwave(state.brainwaveLayers, dur, sr, Math.min(2, dur * 0.15));
  const a = analyzeAudio([L, R], sr);
  player.setVariantData("brainwave", [L, R], sr, a.integratedLufs);
  set({ brainwavePreviewPeaks: computeWavePeaks([L, R], 800), brainwavePreviewDur: dur });
  player.setVariant("brainwave");
  void player.play(0);
  toast(`Brainwave-Vorschau (${dur} s) gestartet.`);
}

export function exportBrainwaveWav(durationSec: number, bitDepth: 16 | 24 | 32): void {
  const sr = state.track?.sampleRate ?? 44100;
  const dur = Math.min(1800, Math.max(5, durationSec));
  const [L, R] = synthesizeBrainwave(state.brainwaveLayers, dur, sr, Math.min(4, dur * 0.1));
  const blob = encodeWav([L, R], sr, bitDepth, bitDepth !== 32,
    ditherRngFor(["brainwave", sr, bitDepth, dur, state.brainwaveLayers.length]));
  downloadBlob(`Indieaner_Brainwave_${dur}s_${bitDepth}bit.wav`, blob);
  toast(`Eigenständige Brainwave-WAV (${dur} s) exportiert.`);
}

export async function applyBrainwaveToTrack(): Promise<void> {
  const t = state.track;
  if (!t || state.busy.active) return;
  const active = state.brainwaveLayers.filter((l) => l.on);
  if (active.length === 0) { toast("Mindestens eine Ebene aktivieren.", "warn"); return; }
  player.stop();
  set({ busy: { active: true, label: "Brainwave-Ebenen werden eingemischt …", fraction: 0.3 } });
  await new Promise((r) => setTimeout(r, 20));
  try {
    const mixed = mixBrainwaveIntoTrack(t.channels, t.sampleRate, state.brainwaveLayers, state.brainwaveMixDb, state.brainwaveFadeSec);
    progress("Re-Analyse nach Integration …", 0.75);
    const analysis = analyzeAudio(mixed, t.sampleRate);
    const findings = mixDiagnostics(analysis, t.music);
    const label = active.map((l) => l.kind === "binaural" ? "Binaural" : l.kind === "isochronic" ? "Isochron" : l.kind === "pink" ? "Pink" : "Brown").join("+");
    const tag = `${label} (${state.brainwaveMixDb.toFixed(0)} dB)`;
    const updated: TrackState = {
      ...t,
      channels: mixed,
      peaks: computeWavePeaks(mixed, 1600),
      processingTags: [...t.processingTags, tag],
      analysis, findings,
    };
    player.setVariantData("original", mixed, t.sampleRate, analysis.integratedLufs);
    player.setVariantData("master", null, t.sampleRate, -240);
    set({ track: updated, master: null, busy: { active: false, label: "", fraction: 1 } });
    toast(`Ebenen in Verarbeitungskopie eingemischt (${state.brainwaveMixDb} dB). Jetzt im Studio/Mastering weiterverarbeiten oder exportieren.`);
  } catch (e) {
    set({ busy: { active: false, label: "", fraction: 1 } });
    toast(`Einmischen fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
}

/* ---------------- Playlist & DJ-Mix ---------------- */

function setPlaylistSynced(playlist: PlaylistTrack[], extra?: Partial<AppState>, recordUndo = false): void {
  if (recordUndo && state.playlist.length > 0) {
    playlistUndoStack = [...playlistUndoStack.slice(-19), state.playlist.map((t) => ({ ...t }))];
    playlistRedoStack = [];
  }
  liveDj.setPlaylist(playlist);
  set({
    playlist,
    mixResult: null,
    dj: liveDj.getSnapshot(),
    canUndoPlaylist: playlistUndoStack.length > 0,
    canRedoPlaylist: playlistRedoStack.length > 0,
    ...extra,
  });
}

function makePlaylistTrack(
  name: string, channels: Float32Array[], sampleRate: number,
  meta?: ParsedMeta, coverUrl?: string, songId?: string,
): PlaylistTrack {
  const analysis = analyzeAudio(channels, sampleRate);
  const tuning = analyzeTuning(channels, sampleRate);
  const bounds = detectSilenceBounds(channels, sampleRate, -50, 40);
  let bpm = 120, keyPc = 9, keyName = "A", keyMode: "Dur" | "Moll" = "Moll";
  let music: MusicAnalysis | null = null;
  let structure: PlaylistTrack["structure"];
  let chords: PlaylistTrack["chords"];
  let timeSignature: string | undefined;
  let cuePoints: { label: string; timeSec: number }[] = [{ label: "Start", timeSec: bounds.startSec }];
  try {
    music = analyzeMusic(channels, sampleRate);
    bpm = music.bpm; keyPc = music.keyPc; keyName = music.keyName; keyMode = music.keyMode;
    cuePoints = deriveAutoCues(music.sections, bounds.startSec);
    // P3: Auto-Abschnitte mit HEURISTISCHER Konfidenz (kein ML, siehe deckFeatures)
    structure = music.sections.map((sec, i, arr) => ({
      startSec: sec.start,
      endSec: sec.end,
      label: sec.label || `Abschnitt ${i + 1}`,
      confidence: sectionConfidence(sec, arr[i - 1] ?? null),
    }));
    // Konsolidierung: Akkordfolge (B-Klasse) mitführen – Analyse-Ergebnis, keine Berechnung hier
    if (music.chords.length > 0) {
      chords = music.chords.map((c) => ({ t: c.t, dur: c.dur, label: c.label, conf: c.conf }));
    }
    // Taktart: analyzeMusic liefert assumedMeter (Annahme, ehrlich als Text)
    timeSignature = music.assumedMeter;
  } catch { /* Fallback */ }
  const prof = deriveTrackProfile(analysis, music);
  const parsed = meta ?? parseBasicMetadata(null, name);
  // 7-Band-Energie normalisiert für generative Cover-Art (aus echter Analyse)
  const bandDb = analysis.bands.map((b) => b.db);
  const bMax = Math.max(...bandDb, -40), bMin = Math.min(...bandDb, -80);
  const spectrumBands = bandDb.map((db) => (db - bMin) / Math.max(1e-6, bMax - bMin));
  const track: PlaylistTrack = {
    id: `pl_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
    name,
    artist: parsed.artist,
    album: parsed.album,
    genre: parsed.genre,
    year: parsed.year,
    energy: prof.energy,
    brightness: prof.brightness,
    spectrumBands,
    vocalScore: prof.vocalScore,
    mood: prof.mood,
    tags: prof.autoTags,
    coverUrl,
    rating: 0,
    playCount: 0,
    channels,
    sampleRate,
    duration: channels[0].length / sampleRate,
    bpm,
    keyPc,
    keyName,
    keyMode,
    camelot: toCamelot(keyPc, keyMode),
    integratedLufs: analysis.integratedLufs,
    detectedA4Hz: tuning.detectedA4Hz,
    tuningConfidence: tuning.confidence,
    transitionOut: "equal_power",
    transitionSec: state.mixConfig.defaultTransitionSec,
    favorite: false,
    audibleStartSec: bounds.startSec,
    audibleEndSec: bounds.endSec,
    cuePoints,
    ...(songId != null ? { songId } : {}),
    ...(structure != null ? { structure } : {}),
    ...(chords != null ? { chords } : {}),
    ...(timeSignature != null ? { timeSignature } : {}),
  };
  /* Analyse hängt am Asset: beim späteren Öffnen im Studio wird sie
   * wiederverwendet statt erneut berechnet. */
  assetAnalysisCache.set(track.id, { analysis, music, tuning, findings: mixDiagnostics(analysis, music) });
  return track;
}

export async function addFilesToPlaylist(files: FileList | File[]): Promise<void> {
  // Nur Audiodateien aus Ordner- oder Mehrfachauswahl filtern
  const arr = Array.from(files).filter((f) =>
    f.type.startsWith("audio/") || /\.(wav|wave|flac|mp3|ogg|oga|m4a|aac|aif|aiff)$/i.test(f.name)
  );
  if (arr.length === 0) { toast("Keine unterstützten Audiodateien gefunden.", "warn"); return; }
  set({ busy: { active: true, label: `Importiere ${arr.length} Track(s) in Bibliothek …`, fraction: 0.05 } });
  const added: PlaylistTrack[] = [];
  let duplicates = 0;
  const sourceRefs: string[] = [];
  for (let i = 0; i < arr.length; i++) {
    progress(`Analysiere ${arr[i].name} (${i + 1}/${arr.length})`, (i + 0.5) / arr.length);
    await new Promise((r) => setTimeout(r, 15));
    try {
      // ID3-Tag vollständig lesen (Cover-Bilder sind oft größer als 128 kB)
      const tags = await readId3Tags(arr[i]);
      const baseMeta = parseBasicMetadata(null, arr[i].name);
      const meta: ParsedMeta = {
        title: tags.title ?? baseMeta.title,
        artist: tags.artist ?? baseMeta.artist,
        album: tags.album ?? baseMeta.album,
        genre: tags.genre ?? baseMeta.genre,
        year: tags.year ?? baseMeta.year,
      };
      let coverUrl: string | undefined;
      if (tags.cover && tags.cover.bytes.length > 0 && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
        try {
          coverUrl = URL.createObjectURL(new Blob([tags.cover.bytes as unknown as BlobPart], { type: tags.cover.mime }));
        } catch { coverUrl = undefined; }
      }
      const src = await decodeAudioFile(arr[i]);
      if (src.channels.length > 2) src.channels = src.channels.slice(0, 2);
      const ref = fileSourceRef(arr[i].name, arr[i].size, arr[i].lastModified);
      // P3.4 Duplikaterkennung: gleiche Datei (Ref) → bereits vorhanden?
      if (state.songs.some((x) => x.id === songIdFor(ref))) {
        duplicates++;
        continue;
      }
      sourceRefs.push(ref);
      added.push(makePlaylistTrack(arr[i].name, src.channels, src.sampleRate, meta, coverUrl, songIdFor(ref)));
    } catch {
      toast(`Übersprungen: „${arr[i].name}“ konnte nicht dekodiert werden.`, "warn");
    }
  }
  const nextList = [...state.playlist, ...added];
  setPlaylistSynced(nextList, { busy: { active: false, label: "", fraction: 1 } });
  if (added.length) {
    void upsertSongsForTracks(added, sourceRefs);
    toast(`${added.length} Track(s) in die Musikbibliothek geladen (inkl. BPM, Camelot, Hot-Cues & A4).`);
  }
  if (duplicates > 0) {
    toast(`${duplicates} Datei(en) waren bereits in der Bibliothek – übersprungen (kein Duplikat).`);
  }
}

/** Bestehenden Song mit frischen Importdaten fusionieren – eigene Änderungen bleiben. */
function mergeSongImport(existing: SongObject, fresh: SongObject, now = Date.now()): SongObject {
  let out = existing;
  const metaPatch: Partial<SongObject["meta"]> = {};
  if (fresh.meta.title && fresh.meta.title !== existing.meta.title) metaPatch.title = fresh.meta.title;
  if (fresh.meta.artist && fresh.meta.artist !== existing.meta.artist) metaPatch.artist = fresh.meta.artist;
  if (fresh.meta.album && fresh.meta.album !== existing.meta.album) metaPatch.album = fresh.meta.album;
  if (fresh.meta.genre && fresh.meta.genre !== existing.meta.genre) metaPatch.genre = fresh.meta.genre;
  if (fresh.meta.timeSignature && !existing.meta.timeSignature) metaPatch.timeSignature = fresh.meta.timeSignature;
  if (fresh.meta.license && !existing.meta.license) metaPatch.license = fresh.meta.license;
  if (Object.keys(metaPatch).length) out = updateSongMeta(out, metaPatch, now);
  if ((!out.tempoMap || out.tempoMap.length === 0) && fresh.tempoMap && fresh.tempoMap.length > 0) {
    out = { ...out, tempoMap: fresh.tempoMap };
  }
  if ((!out.versions || out.versions.length === 0) && fresh.versions && fresh.versions.length > 0) {
    out = { ...out, versions: fresh.versions };
  }
  if (fresh.analysis) {
    const changed =
      (fresh.analysis.bpm != null && fresh.analysis.bpm !== existing.analysis?.bpm) ||
      (fresh.analysis.keyPc != null && fresh.analysis.keyPc !== existing.analysis?.keyPc);
    if (changed || !existing.analysis) {
      const { analyzedAt: _a, ...a } = fresh.analysis;
      out = setSongAnalysis(out, a, now);
    }
  }
  if (out.cues.length === 0 && fresh.cues.length > 0) {
    out = {
      ...out,
      cues: fresh.cues, // Auto-Cues nur einmal übernehmen
      history: [...out.history, {
        at: now,
        what: `${fresh.cues.length} Auto-Cues übernommen`,
        by: "system",
      }],
    };
  }
  if (out.sections.length === 0 && fresh.sections.length > 0) {
    out = {
      ...out,
      sections: fresh.sections,
      history: [...out.history, {
        at: now,
        what: `${fresh.sections.length} Auto-Abschnitte übernommen (heuristische Konfidenz)`,
        by: "system",
      }],
    };
  }
  if ((out.chords ?? []).length === 0 && (fresh.chords ?? []).length > 0) {
    out = {
      ...out,
      chords: fresh.chords,
      history: [...out.history, {
        at: now,
        what: `${fresh.chords!.length} Akkorde aus der Analyse übernommen`,
        by: "system",
      }],
    };
  }
  return out;
}

/** Phase 1: Import-Tracks als SongObjects in Store „songs“ + app.songs sichern. */
/**
 * P3: Eigene Deck-Cues im SongObject persistent machen (eine Quelle;
 * Duplikate nach label+Zeit vermeiden, entfernte Cues werden gelöscht).
 */
async function syncDeckCuesToSong(id: DeckId): Promise<void> {
  try {
    const snap = liveDj.getSnapshot();
    const deck = id === "A" ? snap.deckA : snap.deckB;
    if (!deck.trackId) return;
    const track = state.playlist.find((t) => t.id === deck.trackId);
    if (!track?.songId) return;
    const song = state.songs.find((x) => x.id === track.songId);
    if (!song) return;
    const key = (label: string, sec: number) => `${label}|${sec.toFixed(2)}`;
    let out = song;
    const want = new Set(deck.customCues.map((c) => key(c.label, c.timeSec)));
    const have = new Set(out.cues.filter((c) => c.origin === "custom").map((c) => key(c.label, c.sec)));
    for (const c of deck.customCues) {
      if (!have.has(key(c.label, c.timeSec))) {
        out = addSongCue(out, { sec: c.timeSec, label: c.label, origin: "custom" });
      }
    }
    for (const c of out.cues) {
      if (c.origin === "custom" && !want.has(key(c.label, c.sec))) {
        out = removeSongCue(out, c.id);
      }
    }
    if (out !== song) upsertSongLocal(out);
  } catch { /* still */ }
}

/**
 * P5 Academy: Versuch werten und speichern – applyAttempt (Stufe/Bestwert/
 * Streak) + IDB-Persistenz. Bei gesetztem Songkontext wird der Lernstand
 * am Song verankert (P1 recordSongLearning, Skala 0..1).
 */
export function recordLearningAttempt(exerciseId: string, score: number): void {
  const ex = exerciseById(exerciseId);
  const level = ex?.level ?? 1;
  const prev = state.learningState;
  const hist = [...(state.learningHistory[exerciseId] ?? []), score].slice(-10);
  const next = applyAttempt(prev, { id: exerciseId, level }, score, hist.slice(0, -1), Date.now());
  set({ learningState: next, learningHistory: { ...state.learningHistory, [exerciseId]: hist } });
  void idb.putLearning({ id: "state", progress: next.progress }).catch(() => { /* ohne indexedDB still */ });

  const songId = state.songContext.songId;
  if (songId) {
    const song = state.songs.find((x) => x.id === songId);
    if (song) upsertSongLocal(recordSongLearning(song, exerciseId, score / 100));
  }
}

/** P5: Lernstand beim Start aus IDB laden (eine Quelle). */
export async function loadLearningFromStore(): Promise<void> {
  try {
    const rec = await idb.getLearning();
    if (rec?.progress) set({ learningState: { progress: rec.progress } });
  } catch { /* ohne indexedDB: leerer Stand */ }
}

/* ---------------- Konsolidierung: Übergangsobjekte (IDB v8) ---------------- */

/** Übergangsobjekte laden (z. B. beim DJ-Panel-Mount). */
export async function loadTransitionsFromStore(): Promise<void> {
  try {
    const list = await idb.listTransitions();
    set({ transitions: [...list].sort((a, b) => b.createdAt - a.createdAt) });
  } catch { /* ohne indexedDB: leer */ }
}

/**
 * Aktuellen Übergang zwischen den beiden Decks als Objekt speichern.
 * Es werden NUR Fakten (Positionen, BPM, Camelot) gespeichert – keine
 * Qualitätsbehauptung. Liefert false, wenn ein Deck keinen Track hat.
 */
export function saveTransitionFromDecks(type: TransitionType, durSec: number): boolean {
  const st = state;
  const snap = st.dj;
  const a = snap.deckA;
  const b = snap.deckB;
  if (!a.trackId || !b.trackId) return false;
  const ta = st.playlist.find((t) => t.id === a.trackId);
  const tb = st.playlist.find((t) => t.id === b.trackId);
  if (!ta || !tb) return false;
  const ka = parseCamelotCode(a.camelot);
  const kb = parseCamelotCode(b.camelot);
  const recipe: TransitionRecipe = {
    id: `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    fromTrackName: ta.name,
    toTrackName: tb.name,
    fromSongId: ta.songId,
    toSongId: tb.songId,
    fromSec: a.position,
    toSec: b.position,
    bpmFrom: a.bpm,
    bpmTo: b.bpm,
    ...(ka ? { keyFrom: ka.code } : {}),
    ...(kb ? { keyTo: kb.code } : {}),
    ...(ka && kb ? { keyDistance: camelotDistance(ka, kb) } : {}),
    type,
    durSec: Math.max(0.5, durSec),
  };
  void idb.putTransition(recipe).catch(() => { /* still */ });
  set({ transitions: [recipe, ...st.transitions] });
  return true;
}

/** Übergangsobjekt löschen. */
export function deleteTransition(id: string): void {
  void idb.deleteTransition(id).catch(() => { /* still */ });
  set({ transitions: state.transitions.filter((t) => t.id !== id) });
}

/* ---------------- Song-Backup (JSON, offline – Audio nie enthalten) ---------------- */

/**
 * Alle Songs als JSON exportieren (NUR SongObject-Metadaten, nie Audio).
 * Formatversion mitgeführt für künftige Migrationen.
 */
export function exportSongLibrary(): void {
  const payload = {
    format: "muscal-song-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    songs: state.songs,
  };
  downloadText(
    `muscal_songs_backup_${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
  );
  toast(`Song-Backup exportiert (${state.songs.length} Songs, ohne Audio).`);
}

/**
 * Song-Backup wiederherstellen: Einträge validieren und über den
 * bestehenden Merge (schützt Nutzer-Änderungen) einfügen.
 * Liefert eine ehrliche Zusammenfassung.
 */
export function importSongLibrary(json: string): { imported: number; merged: number; invalid: number } {
  let imported = 0;
  let merged = 0;
  let invalid = 0;
  try {
    const data = JSON.parse(json) as { format?: string; version?: number; songs?: SongObject[] };
    if (data.format !== "muscal-song-backup" || !Array.isArray(data.songs)) {
      toast("Kein gültiges MUSCAL-Song-Backup (format/version).", "warn");
      return { imported: 0, merged: 0, invalid: 0 };
    }
    for (const raw of data.songs) {
      if (!raw || typeof raw.id !== "string") { invalid++; continue; }
      const song = raw as SongObject;
      const problems = validateSong(song);
      if (problems.length > 0) { invalid++; continue; }
      const existing = state.songs.find((x) => x.id === song.id);
      if (existing) {
        upsertSongLocal(mergeSongImport(existing, song));
        merged++;
      } else {
        upsertSongLocal(song);
        imported++;
      }
    }
  } catch {
    toast("Backup konnte nicht gelesen werden (JSON-Fehler).", "warn");
    return { imported: 0, merged: 0, invalid: 0 };
  }
  toast(`Backup: ${imported} neu, ${merged} zusammengeführt, ${invalid} ungültig.`);
  return { imported, merged, invalid };
}

/**
 * P2: Songkontext setzen (Tab merken) – Player/Position bleiben im
 * globalen `player` unberührt, der Seitenwechsel verliert nichts.
 */
export function setSongContext(songId: string | null, tab?: SongContextTab): void {
  const nextTab = tab ?? (songId ? tabForSong(state.songTabs, songId) : "uebersicht");
  set({
    songContext: { songId, tab: nextTab },
    songTabs: songId ? rememberSongTab(state.songTabs, songId, nextTab) : state.songTabs,
  });
}

export async function upsertSongsForTracks(tracks: PlaylistTrack[], refs: string[]): Promise<void> {
  try {
    const stored = await idb.listSongs();
    const byId = new Map(stored.map((x) => [x.id, x]));
    let nextSongs = state.songs;
    for (let i = 0; i < tracks.length && i < refs.length; i++) {
      const fresh = buildSongFromTrack(tracks[i], refs[i]);
      const existing = byId.get(fresh.id) ?? nextSongs.find((x) => x.id === fresh.id);
      const merged = existing ? mergeSongImport(existing, fresh) : fresh;
      await idb.putSong(merged);
      nextSongs = [...nextSongs.filter((x) => x.id !== merged.id), merged];
    }
    set({ songs: nextSongs });
  } catch {
    /* jsdom ohne indexedDB / Speicher voll → Playlist läuft weiter */
  }
}

/** Gespeicherte Songs in den AppState laden (lazy, z. B. beim Playlist-Panel). */
export async function loadSongsFromStore(): Promise<void> {
  try {
    const list = await idb.listSongs();
    if (list.length) set({ songs: list });
  } catch { /* still */ }
}

/** Ein Songobjekt lokal + im Store sichern (UI-Edits, immutable Logik dahinter). */
export function upsertSongLocal(song: SongObject): void {
  set({ songs: [...state.songs.filter((x) => x.id !== song.id), song] });
  void idb.putSong(song).catch(() => { /* still */ });
}

export function addCurrentTrackToPlaylist(): void {
  const t = state.track;
  if (!t) { toast("Kein Track im Studio geladen.", "warn"); return; }
  const a = t.analysis ?? analyzeAudio(t.channels, t.sampleRate);
  const tu = t.tuning ?? analyzeTuning(t.channels, t.sampleRate);
  const bounds = detectSilenceBounds(t.channels, t.sampleRate, -50, 40);
  const m = t.music;
  const cuePoints = m
    ? deriveAutoCues(m.sections, bounds.startSec)
    : [{ label: "Start", timeSec: bounds.startSec }];
  const item: PlaylistTrack = {
    id: `pl_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
    name: t.name,
    channels: t.channels.map((c) => new Float32Array(c)),
    sampleRate: t.sampleRate,
    duration: t.duration,
    bpm: m?.bpm ?? 120,
    keyPc: m?.keyPc ?? 9,
    keyName: m?.keyName ?? "A",
    keyMode: m?.keyMode ?? "Moll",
    camelot: toCamelot(m?.keyPc ?? 9, m?.keyMode ?? "Moll"),
    integratedLufs: a.integratedLufs,
    detectedA4Hz: tu.detectedA4Hz,
    tuningConfidence: tu.confidence,
    transitionOut: "equal_power",
    transitionSec: state.mixConfig.defaultTransitionSec,
    favorite: false,
    audibleStartSec: bounds.startSec,
    audibleEndSec: bounds.endSec,
    cuePoints,
  };
  assetAnalysisCache.set(item.id, { analysis: a, music: m ?? null, tuning: tu, findings: t.findings });
  setPlaylistSynced([...state.playlist, item]);
  toast(`„${t.name}“ zur Musikbibliothek hinzugefügt.`);
}

export async function addDemoSetToPlaylist(): Promise<void> {
  set({ busy: { active: true, label: "Erzeuge 3-Track-Demo-Set …", fraction: 0.1 } });
  await new Promise((r) => setTimeout(r, 20));
  const variants: DemoVariant[] = ["dm92", "am100", "em122"];
  const added: PlaylistTrack[] = [];
  for (let i = 0; i < variants.length; i++) {
    progress(`Synthetisiere & analysiere Demo ${i + 1}/3`, (i + 0.5) / 3);
    await new Promise((r) => setTimeout(r, 15));
    const d = generateDemoTrack(44100, variants[i]);
    // auf ~22 s kürzen für schnelle Demo-Übergänge
    const short = d.channels.map((c) => c.slice(0, Math.min(c.length, 44100 * 22)));
    added.push(makePlaylistTrack(d.name, short, d.sampleRate));
  }
  const nextList = [...state.playlist, ...added];
  const rand = pickRandomTransitions(nextList, state.mixConfig.enabledRandomPool, state.mixConfig.bpmAwareRandom);
  const withTrans = nextList.map((tr, i) => ({ ...tr, transitionOut: rand[i] }));
  setPlaylistSynced(withTrans, { busy: { active: false, label: "", fraction: 1 } });
  toast("3 Demo-Tracks (92 / 100 / 122 BPM · 7A/8A/9A · 440/442 Hz) geladen & Übergänge gewürfelt – bereit für Live-DJ!");
}

export function removePlaylistTrack(id: string): void {
  // Blob-URL des ID3-Covers freigeben (sonst hält der Browser die Bilddaten im Speicher).
  const gone = state.playlist.find((t) => t.id === id);
  if (gone?.coverUrl) releaseCoverUrl(gone.coverUrl);
  setPlaylistSynced(state.playlist.filter((t) => t.id !== id), undefined, true);
}

/** Gibt eine Cover-Blob-URL frei – nur, wenn es wirklich eine Blob-URL ist. */
function releaseCoverUrl(url: string): void {
  if (!url.startsWith("blob:") || typeof URL === "undefined" || typeof URL.revokeObjectURL !== "function") return;
  try { URL.revokeObjectURL(url); } catch { /* bereits freigegeben */ }
}

export function movePlaylistTrack(idx: number, dir: -1 | 1): void {
  const list = [...state.playlist];
  const target = idx + dir;
  if (target < 0 || target >= list.length) return;
  [list[idx], list[target]] = [list[target], list[idx]];
  setPlaylistSynced(list, undefined, true);
}

export function updatePlaylistTrack(id: string, patch: Partial<PlaylistTrack>): void {
  const prev = state.playlist.find((t) => t.id === id);
  let nextPrefs = state.userMixPrefs;
  if (prev && (patch.transitionOut !== undefined || patch.transitionSec !== undefined)) {
    nextPrefs = recordUserMixPref(patch.transitionOut ?? prev.transitionOut, patch.transitionSec ?? prev.transitionSec);
  }
  setPlaylistSynced(
    state.playlist.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    { userMixPrefs: nextPrefs },
    true
  );
}

export function toggleTrackTag(id: string, tag: string): void {
  const list = state.playlist.map((t) => {
    if (t.id !== id) return t;
    const cur = t.tags ?? [];
    return { ...t, tags: cur.includes(tag) ? cur.filter((x) => x !== tag) : [...cur, tag] };
  });
  setPlaylistSynced(list);
}

export function setTrackRating(id: string, rating: number): void {
  const r = Math.min(5, Math.max(0, Math.round(rating)));
  setPlaylistSynced(state.playlist.map((t) => (t.id === id ? { ...t, rating: r, favorite: r >= 4 ? true : t.favorite } : t)));
}

export function undoPlaylist(): void {
  const prev = playlistUndoStack.pop();
  if (!prev) return;
  playlistRedoStack.push(state.playlist.map((t) => ({ ...t })));
  setPlaylistSynced(prev);
  toast("Letzte Playlist-Änderung rückgängig gemacht.");
}

export function redoPlaylist(): void {
  const next = playlistRedoStack.pop();
  if (!next) return;
  playlistUndoStack.push(state.playlist.map((t) => ({ ...t })));
  setPlaylistSynced(next);
  toast("Playlist-Änderung wiederhergestellt.");
}

export function applyMixPersonality(id: MixPersonalityId): void {
  const pers = getMixPersonality(id);
  const nextCfg: PlaylistMixConfig = {
    ...state.mixConfig,
    defaultTransitionSec: pers.defaultSec,
    enabledRandomPool: [...pers.preferredPool],
  };
  const updated = state.playlist.map((tr, i, arr) => {
    if (i >= arr.length - 1) return tr;
    const info = analyzeTransitionPair(tr, arr[i + 1], id, state.userMixPrefs);
    return { ...tr, transitionOut: info.recommendedType, transitionSec: info.recommendedSec };
  });
  setPlaylistSynced(updated, { mixPersonality: id, dramaturgyArc: pers.defaultArc, mixConfig: nextCfg }, true);
  toast(`Mix-Persönlichkeit „${pers.name}“ angewendet (${pers.tagline}).`);
}

export function applyDramaturgy(arcId: DramaturgyArcId): void {
  const ordered = arrangeByDramaturgy(state.playlist, arcId, state.mixPersonality);
  const withTransitions = ordered.map((tr, i, arr) => {
    if (i >= arr.length - 1) return tr;
    const info = analyzeTransitionPair(tr, arr[i + 1], state.mixPersonality, state.userMixPrefs);
    return { ...tr, transitionOut: info.recommendedType, transitionSec: info.recommendedSec };
  });
  setPlaylistSynced(withTransitions, { dramaturgyArc: arcId }, true);
  toast("Playlist entlang der gewählten Dramaturgie optimiert & alle Übergänge erklärt berechnet.");
}

/** Berechnet beim Tausch eines Tracks nur die direkt angrenzenden Übergänge neu (stabiler Mix!). */
export function recalculateTransitionAt(index: number): void {
  const arr = state.playlist;
  if (index < 0 || index >= arr.length - 1) return;
  const info = analyzeTransitionPair(arr[index], arr[index + 1], state.mixPersonality, state.userMixPrefs);
  const next = arr.map((tr, i) =>
    i === index ? { ...tr, transitionOut: info.recommendedType, transitionSec: info.recommendedSec } : tr
  );
  setPlaylistSynced(next, undefined, true);
  toast(`Übergang ${index + 1} → ${index + 2} neu berechnet: ${info.category} (${info.recommendedType}, ${info.recommendedSec} s).`);
}

export function applyOrderedIds(ids: string[]): void {
  const byId = new Map(state.playlist.map((t) => [t.id, t]));
  const ordered = ids.map((id) => byId.get(id)).filter((x): x is PlaylistTrack => !!x);
  const rest = state.playlist.filter((t) => !ids.includes(t.id));
  const combined = [...ordered, ...rest];
  setPlaylistSynced(combined, undefined, true);
  toast(`${ordered.length} gefundene Track(s) an den Anfang der Queue sortiert.`);
}

export function mergeDuplicateTracksAction(): void {
  const groups = findDuplicateTracks(state.playlist);
  if (groups.length === 0) { toast("Keine Duplikate in der Bibliothek gefunden."); return; }
  const drop = new Set<string>();
  for (const g of groups) g.ids.slice(1).forEach((id) => drop.add(id));
  setPlaylistSynced(state.playlist.filter((t) => !drop.has(t.id)), undefined, true);
  toast(`${drop.size} Duplikat(e) entfernt (jeweils erste Version behalten).`);
}

export function resetLearnedMixProfile(): void {
  set({ userMixPrefs: resetUserMixPrefs() });
  toast("Gelerntes lokales Mixprofil zurückgesetzt.");
}

export function exportSingleTransitionWav(index: number): void {
  const a = state.playlist[index];
  const b = state.playlist[index + 1];
  if (!a || !b) return;
  const sr = a.sampleRate;
  const ov = Math.min(Math.round(a.transitionSec * sr), Math.floor(Math.min(a.channels[0].length, b.channels[0].length) * 0.45));
  const sA = ensureStereo(a.channels);
  const sB = ensureStereo(b.channels);
  const [L, R] = renderTransitionSegment(
    [sA[0].subarray(sA[0].length - ov), sA[1].subarray(sA[1].length - ov)],
    [sB[0].subarray(0, ov), sB[1].subarray(0, ov)],
    a.transitionOut, sr, a.bpm, b.bpm
  );
  const blob = encodeWav([L, R], sr, 24, true, ditherRngFor(["transition", sr, index, a.transitionOut]));
  downloadBlob(`MUSCAL_Transition_${index + 1}to${index + 2}_${a.transitionOut}.wav`, blob);
  toast(`Übergang ${index + 1} → ${index + 2} (${a.transitionOut}) separat als 24-bit WAV exportiert.`);
}

export function exportSingleLibraryTrackWav(id: string): void {
  const tr = state.playlist.find((t) => t.id === id);
  if (!tr) return;
  const blob = encodeWav(tr.channels, tr.sampleRate, 24, true, ditherRngFor(["library-track", tr.id]));
  downloadBlob(`${tr.name.replace(/\.[^.]+$/, "")}_export_24bit.wav`, blob);
  toast(`„${tr.name}“ als 24-bit WAV exportiert.`);
}

export function activateMasterVersion(id: string): void {
  const ver = state.masterVersions.find((v) => v.id === id);
  if (!ver) return;
  player.setVariantData("master", ver.snapshot.channels, ver.snapshot.sampleRate, ver.snapshot.analysis.integratedLufs);
  set({ master: ver.snapshot, activeMasterVersionId: ver.id });
  toast(`Master-Version „${ver.label}“ aktiviert – sofort über A/B vergleichbar.`);
}

export function applyFeelControl(feelId: string): void {
  const feel = FEEL_CONTROLS.find((f) => f.id === feelId);
  if (!feel) return;
  const cur = masterBus.getFx();
  const patch: Partial<MasterFxParams> = {};
  for (const [k, delta] of Object.entries(feel.fxDelta) as [keyof MasterFxParams, number][]) {
    patch[k] = cur[k] + delta;
  }
  masterBus.setFx(patch);
  masterBus.setPartySafe({ fxBypass: false });
  if (feel.transitionSecDelta) {
    const nextSec = Math.min(20, Math.max(2, state.mixConfig.defaultTransitionSec + feel.transitionSecDelta));
    setMixConfig({ defaultTransitionSec: nextSec });
  }
  const nextCount = (state.feelCounts[feelId] ?? 0) + 1;
  set({
    masterFx: masterBus.getFx(),
    sceneBypass: false,
    feelCounts: { ...state.feelCounts, [feelId]: nextCount },
  });
  toast(`Feel „${feel.label}“ (×${nextCount}): ${feel.explanation}.`);
}

export function setSleepTimer(minutes: number): void {
  if (sleepInterval !== null) { globalThis.clearInterval(sleepInterval); sleepInterval = null; }
  if (minutes <= 0) {
    set({ sleepTimerEndsAt: null });
    toast("Sleep-Timer deaktiviert.");
    return;
  }
  const endsAt = Date.now() + minutes * 60 * 1000;
  set({ sleepTimerEndsAt: endsAt });
  sleepInterval = globalThis.setInterval(() => {
    const left = endsAt - Date.now();
    if (left <= 0) {
      if (sleepInterval !== null) { globalThis.clearInterval(sleepInterval); sleepInterval = null; }
      player.pause();
      if (liveDj.getSnapshot().playing) liveDj.togglePlay();
      set({ sleepTimerEndsAt: null });
      toast("Sleep-Timer abgelaufen – Wiedergabe pausiert.");
    }
  }, 1000);
  toast(`Sleep-Timer gestellt: Wiedergabe stoppt in ${minutes} Min.`);
}

export function setShowWelcomeAssistant(open: boolean): void {
  set({ showWelcomeAssistant: open });
}

export function transferLoopToPlaylist(slotId: number): void {
  const audio = loopStation.getSlotAudio(slotId);
  if (!audio) { toast("Loop-Slot ist leer.", "warn"); return; }
  const tr = makePlaylistTrack(`MUSCAL_${audio.label}_${Date.now().toString().slice(-4)}.wav`, audio.channels, audio.sampleRate);
  setPlaylistSynced([...state.playlist, tr], undefined, true);
  toast(`„${audio.label}“ in die gemeinsame Musikbibliothek & DJ-Queue übernommen.`);
}

export function transferLoopToStudio(slotId: number): void {
  const audio = loopStation.getSlotAudio(slotId);
  if (!audio) { toast("Loop-Slot ist leer.", "warn"); return; }
  adoptSource(`MUSCAL_${audio.label}.wav`, 0, "Loop Station (32-bit Float)", 32, audio.channels, audio.sampleRate,
    undefined, { sourceKind: "loop", sourceLabel: "Loop Station" });
  set({ experienceMode: "pro", page: "studio" });
  toast(`„${audio.label}“ direkt ins Pro Mastering Studio übernommen.`);
}

/* ---------------- EAI – External Audio Capture ---------------- */

/** Globaler Aufnahme-Indikator (sichtbar über Badge + EAI-Seite). */
export function setEaiRecording(v: { startedAt: number } | null): void {
  set({ eaiRecording: v });
}

/**
 * Übernimmt ein fertiges External-Capture als Track-Referenz in die
 * gemeinsame Bibliothek & DJ-Queue – gleiche Pipeline wie Loop-Transfer
 * (makePlaylistTrack = volle Analyse inkl. Track-Registry-Daten).
 */
export function adoptCaptureAsTrack(name: string, channels: Float32Array[], sampleRate: number): void {
  if (!channels.length || !channels[0].length) {
    toast("Capture enthält keine Audiodaten – nichts übernommen.", "warn");
    return;
  }
  const tr = makePlaylistTrack(name, channels, sampleRate);
  setPlaylistSynced([...state.playlist, tr], undefined, true);
  toast(`„${name}“ als Track-Referenz übernommen (${tr.bpm} BPM · ${tr.camelot.code} · ${tr.integratedLufs.toFixed(1)} LUFS).`);
}

/** Lädt ein External-Capture direkt ins Pro Mastering Studio (nichtdestruktiv). */
export function adoptCaptureForStudio(name: string, channels: Float32Array[], sampleRate: number): void {
  if (!channels.length || !channels[0].length) {
    toast("Capture enthält keine Audiodaten.", "warn");
    return;
  }
  adoptSource(name, 0, "External Capture (Browser, Float32)", 32, channels, sampleRate);
  set({ experienceMode: "pro", page: "studio" });
  toast(`Capture „${name}“ fürs Mastering geladen – Original bleibt unverändert.`);
}

export function exportLoopSlotWav(slotId: number): void {
  const audio = loopStation.getSlotAudio(slotId);
  if (!audio) return;
  const blob = encodeWav(audio.channels, audio.sampleRate, 24, true, ditherRngFor(["loop-slot", slotId, audio.sampleRate]));
  downloadBlob(`MUSCAL_${audio.label.replace(/\s+/g, "_")}_24bit.wav`, blob);
  toast(`„${audio.label}“ als 24-bit WAV exportiert.`);
}

export function toggleFavoriteTrack(id: string): void {
  setPlaylistSynced(state.playlist.map((t) => (t.id === id ? { ...t, favorite: !t.favorite } : t)));
}

/**
 * Öffnet einen Bibliothekstitel im Studio/Mastering. Das Audio wird kopiert
 * (das Original in der Bibliothek bleibt unangetastet), die Asset-ID wird
 * mitgeführt und eine vorhandene Analyse wiederverwendet – kein Re-Import.
 */
export function loadLibraryTrackIntoStudio(id: string): void {
  const tr = state.playlist.find((x) => x.id === id);
  if (!tr) { toast("Titel nicht in der Bibliothek gefunden.", "warn"); return; }
  let transfer;
  try {
    transfer = prepareLibraryTransfer(tr, assetAnalysisCache.get(tr.id) ?? null);
  } catch (e) {
    toast(e instanceof Error ? e.message : "Titel konnte nicht geöffnet werden.", "err");
    return;
  }
  adoptSource(
    transfer.name, 0, "Bibliothek (32-bit Float)", 32,
    transfer.channels, transfer.sampleRate,
    `„${transfer.name}“ aus der Bibliothek geöffnet – bereit zum Mastern (kein Re-Import).`,
    {
      assetId: transfer.assetId,
      sourceKind: transfer.sourceKind,
      sourceLabel: transfer.sourceLabel,
      cached: transfer.cached,
    },
  );
  set({ experienceMode: "pro", page: "studio" });
}

export function setMixConfig(patch: Partial<PlaylistMixConfig>): void {
  const next = { ...state.mixConfig, ...patch };
  let playlist = state.playlist;
  if (patch.defaultTransitionSec !== undefined) {
    playlist = playlist.map((t) => ({ ...t, transitionSec: patch.defaultTransitionSec! }));
  }
  if (patch.normalizeLufs !== undefined || patch.targetLufs !== undefined) {
    liveDj.setNormalize(next.normalizeLufs, next.targetLufs);
  }
  if (patch.targetA4Hz !== undefined && state.dj.liveTuneEnabled) {
    liveDj.setLiveTuning(true, next.targetA4Hz);
  }
  setPlaylistSynced(playlist, { mixConfig: next });
}

export function randomizePlaylistTransitions(seed?: number): void {
  if (state.playlist.length < 2) { toast("Mindestens 2 Tracks in der Playlist nötig.", "warn"); return; }
  const picked = pickRandomTransitions(
    state.playlist,
    state.mixConfig.enabledRandomPool,
    state.mixConfig.bpmAwareRandom,
    seed
  );
  setPlaylistSynced(state.playlist.map((t, i) => ({ ...t, transitionOut: picked[i] })));
  toast("Übergänge regelgestützt zufällig neu ausgewählt.");
}

export function sortPlaylistBy(mode: "harmonic" | "bpm_asc" | "bpm_desc"): void {
  const list = mode === "harmonic"
    ? sortPlaylistHarmonic(state.playlist)
    : [...state.playlist].sort((a, b) => (mode === "bpm_asc" ? a.bpm - b.bpm : b.bpm - a.bpm));
  setPlaylistSynced(list);
  toast(mode === "harmonic" ? "Playlist harmonisch nach Camelot Wheel & BPM sortiert." : "Playlist nach BPM sortiert.");
}

/* ---------------- Live-DJ & Global-Player-Steuerung ---------------- */

export function djPlayTrack(index: number, startSec?: number): void {
  const tr = state.playlist[index];
  if (tr) {
    const updated = state.playlist.map((item, i) =>
      i === index ? { ...item, playCount: (item.playCount ?? 0) + 1, lastPlayedAt: Date.now() } : item
    );
    liveDj.setPlaylist(updated);
    set({ playlist: updated });
  }
  liveDj.playTrack(index, startSec);
}

/** Startet eine Queue (z. B. einen Auto-Mix oder „Weiter hören“) an Position 0. */
export function playQueue(ids: string[], startIndex = 0): void {
  const byId = new Map(state.playlist.map((t) => [t.id, t]));
  const queue = ids.map((id) => byId.get(id)).filter((x): x is PlaylistTrack => !!x);
  if (queue.length === 0) return;
  // Reihenfolge der Bibliothek = Queue; übrige Tracks hinten an
  const rest = state.playlist.filter((t) => !ids.includes(t.id));
  const next = [...queue, ...rest];
  liveDj.setPlaylist(next);
  set({ playlist: next, mixResult: null, experienceMode: "party", partyLevel: "easy", dj: liveDj.getSnapshot() });
  djPlayTrack(Math.min(queue.length - 1, Math.max(0, startIndex)));
}

export function toggleHomeFavorite(id: string): void {
  setPlaylistSynced(state.playlist.map((t) => (t.id === id ? { ...t, favorite: !t.favorite } : t)));
}

/** Lädt die Demo-Bibliothek (3 Tracks) und startet sofort die Wiedergabe. */
export async function startInstantDemoPlayback(): Promise<void> {
  if (state.playlist.length === 0) {
    await addDemoSetToPlaylist();
  }
  const first = state.playlist.findIndex((t) => t.id !== liveDj.getSnapshot().deckA.trackId);
  djPlayTrack(first >= 0 ? first : 0);
  set({ experienceMode: "party", partyLevel: "easy" });
}
export function djTogglePlay(): void { liveDj.togglePlay(); }
export function djStop(): void { liveDj.stopAll(); }
export function djNext(): void { liveDj.next(); }
export function djPrev(): void { liveDj.prev(); }
export function djSeek(sec: number): void { liveDj.seekActive(sec); }
export function djTriggerTransitionNow(): void { liveDj.triggerTransitionNow(); }
/** P6: zeitgesteuerte Live-XF-Rampe (rampenweise Überblendung über Zeit). */
export function djStartLiveTransition(nextIndex: number, durSec?: number, type?: TransitionType): void {
  liveDj.startLiveTransition(nextIndex, durSec, type);
}
/** P6: XF-Rampe auf den nächsten Track (Knopfdruck, ohne Auto-DJ). */
export function djStartLiveTransitionNow(durSec?: number, type?: TransitionType): void {
  liveDj.startLiveTransitionNow(durSec, type);
}
export function djSetCrossfader(v: number): void { liveDj.setCrossfader(v); }
export function djSetAutoDj(on: boolean): void { liveDj.setAutoDj(on); }
export function djSetShuffle(on: boolean): void { liveDj.setShuffle(on); }
export function djSetRepeat(mode: RepeatMode): void { liveDj.setRepeat(mode); }
export function djSetLive432(on: boolean, hz?: number): void {
  liveDj.setLiveTuning(on, hz ?? state.mixConfig.targetA4Hz);
  toast(on ? `Live-Wiedergabe auf ${(hz ?? state.mixConfig.targetA4Hz).toFixed(2)} Hz umgestellt (Echtzeit).` : "Live-Stimmung zurück auf Original.");
}
export function djSetDeckEq(id: DeckId, patch: Partial<DeckEqState>): void { liveDj.setDeckEq(id, patch); }
/** UX: Track nur laden (kein Auto-Play) – Deck bestimmt das Ziel. */
export function djLoadDeck(id: DeckId, trackIndex: number): void { liveDj.loadDeck(id, trackIndex); }
/** UX: Deck leeren (Menü „Entfernen“). */
export function djClearDeck(id: DeckId): void { liveDj.clearDeck(id); }

export function setGlobalVolume(v: number): void {
  const clamped = Math.min(1, Math.max(0, v));
  player.setVolume(clamped);
  liveDj.setVolume(clamped);
  set({ masterVolume: clamped });
}

export function setGlobalMono(on: boolean): void {
  player.setMono(on);
  liveDj.setMono(on);
  set({ monoMonitor: on });
}

export function djLoadToDeck(id: DeckId, index: number, autoplay = true): void {
  if (index < 0 || index >= state.playlist.length) {
    toast(`Deck ${id}: kein Track an Position ${index + 1}.`, "warn");
    return;
  }
  /* Playlist der Engine angleichen – sonst lädt das Deck stillschweigend nichts. */
  liveDj.setPlaylist(state.playlist);
  liveDj.loadTrackToDeck(id, index, autoplay);
  syncDeckMeta(id);
}
export function djToggleDeckPlay(id: DeckId): void { liveDj.toggleDeckPlay(id); }
export function djSeekDeck(id: DeckId, sec: number): void { liveDj.seekDeck(id, sec); }
/** Eigener Cue am aktuellen Punkt des Decks (auch pausiertes Deck). */
export function djAddCustomCue(id: DeckId, sec?: number): void {
  liveDj.addCustomCue(id, sec);
  void syncDeckCuesToSong(id);
}
/** Eigenen Cue entfernen (0-basierter Index im Snapshot). */
export function djRemoveCustomCue(id: DeckId, idx: number): void { liveDj.removeCustomCue(id, idx); 
  void syncDeckCuesToSong(id);
}
export function djToggleBeatSync(id: DeckId): void { liveDj.toggleBeatSync(id); }

/* ---------------- DJ: Cues, Beatgrid, Sprünge, Loops (Phase 3 B/C/D) ---------------- */

const GRID_STORAGE_PREFIX = "muscal.grid.v1";

function deckSnapshotOf(id: DeckId) {
  const snap = liveDj.getSnapshot();
  return id === "A" ? snap.deckA : snap.deckB;
}

function trackById(trackId: string | null): PlaylistTrack | null {
  if (!trackId) return null;
  return state.playlist.find((t) => t.id === trackId) ?? null;
}

/** Manuell korrigiertes Beatgrid lesen (pro Track gespeichert). */
function loadManualGrid(trackId: string): BeatGrid | null {
  try {
    const raw = localStorage.getItem(`${GRID_STORAGE_PREFIX}:${trackId}`);
    if (!raw) return null;
    const g = JSON.parse(raw) as BeatGrid;
    if (!Number.isFinite(g?.bpm) || !Number.isFinite(g?.firstBeatSec)) return null;
    return { bpm: g.bpm, firstBeatSec: Math.max(0, g.firstBeatSec), confidence: 1 };
  } catch { return null; }
}

function persistManualGrid(trackId: string, grid: BeatGrid | null): void {
  try {
    if (!grid) localStorage.removeItem(`${GRID_STORAGE_PREFIX}:${trackId}`);
    else localStorage.setItem(`${GRID_STORAGE_PREFIX}:${trackId}`, JSON.stringify({ bpm: grid.bpm, firstBeatSec: grid.firstBeatSec }));
  } catch { /* Speicher voll – Grid bleibt für die Sitzung gültig */ }
}

function persistDeckCues(trackId: string, cues: CuePoint[]): void {
  try { localStorage.setItem(cueStorageKey(trackId), serializeCues(cues)); } catch { /* sitzungslokal */ }
}

/**
 * Beatgrid eines Titels: manuelle Korrektur hat Vorrang, sonst aus der
 * Musikanalyse. Die Konfidenz ist ehrlich – ohne Analyse gibt es kein Grid.
 */
export function deriveBeatGrid(track: PlaylistTrack | null): BeatGrid | null {
  if (!track) return null;
  const manual = loadManualGrid(track.id);
  if (manual) return manual;
  const cached = assetAnalysisCache.get(track.id);
  const music = (cached?.music ?? null) as MusicAnalysis | null;
  if (!music || !Number.isFinite(music.bpm) || music.bpm <= 0) {
    /* Kein Musik-Analyseergebnis: nur die BPM-Schätzung des Titels. Das ist
     * bewusst ein UNSICHERES Grid (Konfidenz unter der Schwelle) – Sprünge und
     * Loops werden dann nicht quantisiert, sondern ehrlich abgelehnt. */
    if (!Number.isFinite(track.bpm) || track.bpm <= 0) return null;
    return { bpm: track.bpm, firstBeatSec: Math.max(0, track.audibleStartSec ?? 0), confidence: 0.2 };
  }
  const candidateScore = music.bpmCandidates?.[0]?.score ?? 0.5;
  const confidence = Math.max(0, Math.min(1, (music.regularity ?? 0) * (0.5 + 0.5 * candidateScore)));
  return {
    bpm: music.bpm,
    firstBeatSec: Math.max(0, music.beatTimes?.[0] ?? 0),
    confidence,
  };
}

/** Lädt Cues + Grid + Loop-Zustand für den Track, der auf dem Deck liegt. */
export function syncDeckMeta(id: DeckId): void {
  const deck = deckSnapshotOf(id);
  const track = trackById(deck.trackId);
  let cues: CuePoint[] = [];
  if (track) {
    try { cues = parseCues(localStorage.getItem(cueStorageKey(track.id))); } catch { cues = []; }
  }
  set({
    deckCues: { ...state.deckCues, [id]: cues },
    deckGrids: { ...state.deckGrids, [id]: deriveBeatGrid(track) },
    deckLoops: { ...state.deckLoops, [id]: null },
  });
}

function requireDeckTrack(id: DeckId): { deck: ReturnType<typeof deckSnapshotOf>; track: PlaylistTrack } | null {
  const deck = deckSnapshotOf(id);
  const track = trackById(deck.trackId);
  if (!deck.trackId || !track) {
    toast(`Deck ${id}: zuerst einen Track laden.`, "warn");
    return null;
  }
  return { deck, track };
}

/** Hot Cue setzen (oder belegten Slot ersetzen). */
export function djSetDeckCue(id: DeckId, slot?: number): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  const { deck, track } = ctxDeck;
  const targetSlot = slot ?? nextFreeSlot(state.deckCues[id]);
  const result = setCue(state.deckCues[id], { slot: targetSlot, timeSec: deck.position }, state.deckGrids[id], deck.duration);
  if (!result.cue) return;
  persistDeckCues(track.id, result.cues);
  set({ deckCues: { ...state.deckCues, [id]: result.cues } });
  if (!result.quantized.snapped) toast("Beatgrid unsicher – Cue ohne Quantisierung gesetzt.", "warn");
  else toast(`Cue ${result.cue.slot} gesetzt (${result.cue.timeSec.toFixed(2)} s).`);
}

/** Memory Cue setzen (Sprungmarke, kein Trigger-Slot). */
export function djSetDeckMemoryCue(id: DeckId): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  const { deck, track } = ctxDeck;
  const result = setCue(state.deckCues[id], { kind: "memory", timeSec: deck.position }, state.deckGrids[id], deck.duration);
  persistDeckCues(track.id, result.cues);
  set({ deckCues: { ...state.deckCues, [id]: result.cues } });
  toast(`Memory Cue bei ${result.cue?.timeSec.toFixed(2)} s gesetzt.`);
}

export function djUpdateDeckCue(id: DeckId, cueId: string, patch: { label?: string; color?: CueColor; timeSec?: number }): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  const cues = updateCue(state.deckCues[id], cueId, patch, state.deckGrids[id], ctxDeck.deck.duration);
  persistDeckCues(ctxDeck.track.id, cues);
  set({ deckCues: { ...state.deckCues, [id]: cues } });
}

export function djDeleteDeckCue(id: DeckId, cueId: string): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  const cues = deleteCue(state.deckCues[id], cueId);
  persistDeckCues(ctxDeck.track.id, cues);
  set({ deckCues: { ...state.deckCues, [id]: cues } });
}

export function djJumpToCue(id: DeckId, cueId: string): void {
  const cue = state.deckCues[id].find((c) => c.id === cueId);
  if (!cue) return;
  liveDj.seekDeck(id, cue.timeSec);
}

/** Beat Jump (auch rückwärts, negative Beat-Zahl). */
export function djJumpBeats(id: DeckId, beats: number): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  const { deck } = ctxDeck;
  const jump = beatJump(deck.position, beats, state.deckGrids[id], deck.duration);
  if (!jump.snapped) {
    toast(jump.reason === "unsicheres-grid"
      ? "Beatgrid unsicher – kein quantisierter Sprung (Grid bitte korrigieren)."
      : "Kein Beatgrid vorhanden – Sprung nicht möglich.", "warn");
    return;
  }
  liveDj.seekDeck(id, jump.timeSec);
}

/** Phrasensprung (Standard: 4 Takte = 16 Beats). */
export function djJumpPhrase(id: DeckId, direction: 1 | -1 = 1): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  const jump = phraseJump(ctxDeck.deck.position, state.deckGrids[id], ctxDeck.deck.duration, direction);
  if (!jump.snapped) {
    toast("Ohne verlässliches Beatgrid kein Phrasensprung.", "warn");
    return;
  }
  liveDj.seekDeck(id, jump.timeSec);
}

/** Loop-In setzen (quantisiert, wenn das Grid es zulässt). */
export function djLoopIn(id: DeckId): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  const point = setLoopIn(ctxDeck.deck.position, state.deckGrids[id], ctxDeck.deck.duration);
  const active = state.deckLoops[id];
  const range = active ? setLoopOut(point.startSec, active.endSec, state.deckGrids[id], ctxDeck.deck.duration) : null;
  if (range) {
    liveDj.setDeckLoopRange(id, range.startSec, range.endSec, true);
    set({ deckLoops: { ...state.deckLoops, [id]: range } });
  } else {
    set({ deckLoops: { ...state.deckLoops, [id]: { startSec: point.startSec, endSec: point.startSec, beats: 0, quantized: point.snapped } } });
  }
  toast(`Loop-In bei ${point.startSec.toFixed(2)} s${point.snapped ? "" : " (ohne Quantisierung)"}.`);
}

/** Loop-Out setzen und Loop aktivieren. */
export function djLoopOut(id: DeckId): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  const open = state.deckLoops[id];
  const start = open?.startSec ?? ctxDeck.deck.loopStart;
  const range = setLoopOut(start, ctxDeck.deck.position, state.deckGrids[id], ctxDeck.deck.duration);
  if (!range) {
    toast("Loop-Out braucht ein verlässliches Beatgrid und einen Punkt nach Loop-In.", "warn");
    return;
  }
  const applied = liveDj.setDeckLoopRange(id, range.startSec, range.endSec, true);
  set({ deckLoops: { ...state.deckLoops, [id]: applied ? range : null } });
  toast(applied
    ? `Loop aktiv: ${range.beats} Beats (${(range.endSec - range.startSec).toFixed(2)} s).`
    : "Loop konnte nicht gesetzt werden – Deck spielt nicht.", applied ? "ok" : "warn");
}

export function djLoopOff(id: DeckId): void {
  liveDj.setDeckLoopRange(id, 0, null, false);
  djSetDeckEq(id, { loopBeats: 0 });
  set({ deckLoops: { ...state.deckLoops, [id]: null } });
}

/** Loop-Retrigger: zurück an den Loop-Anfang, Loop bleibt aktiv. */
export function djRetriggerLoop(id: DeckId): void {
  const range = state.deckLoops[id];
  if (!range) { toast("Kein Loop aktiv.", "warn"); return; }
  liveDj.seekDeck(id, range.startSec);
}

/** Auto-Loop mit fester Beat-Länge ab aktueller Position. */
export function djLoopBeats(id: DeckId, beats: number): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  if (beats === 0) { djLoopOff(id); return; }
  const range = loopAt(ctxDeck.deck.position, beats, state.deckGrids[id], ctxDeck.deck.duration);
  if (range) {
    liveDj.setDeckLoopRange(id, range.startSec, range.endSec, true);
    set({ deckLoops: { ...state.deckLoops, [id]: range } });
    djSetDeckEq(id, { loopBeats: 0 });
    return;
  }
  // Ohne verlässliches Grid: ehrlicher Fallback über die Beat-Länge des Tracks.
  djSetDeckEq(id, { loopBeats: beats as 0 | 4 | 8 | 16 });
  toast("Beatgrid unsicher – Loop nutzt die BPM-Schätzung des Titels.", "warn");
}

/** Manuelle Beatgrid-Korrektur (BPM + erste Eins). */
export function djSetManualGrid(id: DeckId, bpm: number, firstBeatSec: number): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  if (!Number.isFinite(bpm) || bpm < 40 || bpm > 220) {
    toast("BPM muss zwischen 40 und 220 liegen.", "warn");
    return;
  }
  const grid: BeatGrid = { bpm, firstBeatSec: Math.max(0, firstBeatSec), confidence: 1 };
  persistManualGrid(ctxDeck.track.id, grid);
  set({ deckGrids: { ...state.deckGrids, [id]: grid } });
  toast(`Beatgrid manuell gesetzt: ${bpm.toFixed(1)} BPM, erste Eins ${firstBeatSec.toFixed(3)} s.`);
}

export function djClearManualGrid(id: DeckId): void {
  const ctxDeck = requireDeckTrack(id);
  if (!ctxDeck) return;
  persistManualGrid(ctxDeck.track.id, null);
  set({ deckGrids: { ...state.deckGrids, [id]: deriveBeatGrid(ctxDeck.track) } });
  toast("Manuelles Beatgrid verworfen – Analysewert gilt wieder.");
}

/** Kanal-Trim (dB) und Kanal-Fader je Deck. */
export function djSetDeckGain(id: DeckId, gainDb: number): void {
  liveDj.setDeckEq(id, { gainDb: Math.max(-24, Math.min(12, gainDb)) });
}
export function djSetDeckChannelGain(id: DeckId, channelGain: number): void {
  liveDj.setDeckEq(id, { channelGain: Math.max(0, Math.min(1.5, channelGain)) });
}


/** P4 PracticePassage: freier Deck-Loop, Tempo-Rampe, Auto-Fade. */
export function djSetLoopRegion(id: DeckId, fromSec: number, toSec: number): void {
  liveDj.setLoopRegion(id, fromSec, toSec);
}
export function djClearLoopRegion(id: DeckId): void { liveDj.clearLoopRegion(id); }
export function djSetDeckRate(id: DeckId, rate: number): void { liveDj.setDeckRate(id, rate); }
export function djResetDeckRate(id: DeckId): void { liveDj.resetDeckRate(id); }
export function djFadeDeckOut(id: DeckId, durSec: number): void { liveDj.fadeDeckOut(id, durSec); }

/* ---------------- Dual Experience Layer (Party / Pro · Scenes · Master Control) ---------------- */

/**
 * ExperienceModeManager: Wechselt ausschließlich die sichtbare Bedienoberfläche.
 * Wiedergabe, aktive Audio-Engine, Tuning, EQ, Szenen & Session bleiben 100 % unterbrechungsfrei erhalten!
 */
let bannerTimer: ReturnType<typeof setTimeout> | null = null;
export function setExperienceMode(mode: ExperienceMode): void {
  if (state.experienceMode === mode) return;
  const audioLive = state.playing || state.dj.playing || state.playgroundRunning;
  const tuneNote = state.masterTuningMode !== "original" ? ` · ${state.masterTargetHz.toFixed(0)} Hz aktiv` : "";
  const banner = audioLive
    ? `1 Engine aktiv · Audio läuft nahtlos weiter${tuneNote}`
    : `1 Engine synchron${tuneNote}`;
  set({ experienceMode: mode, contextBanner: banner });
  if (typeof window !== "undefined") {
    if (bannerTimer) globalThis.clearTimeout(bannerTimer);
    bannerTimer = globalThis.setTimeout(() => set({ contextBanner: null }), 2600);
  }
}

export function setPartyLevel(level: PartyLevel): void {
  set({ partyLevel: level });
}

/**
 * ScenePresetEngine: Lädt ein dokumentiertes Klang-Szenen-Preset in die gemeinsame Audio-Engine.
 * Aktualisiert konsistent Master FX, ggf. 432-Hz-Stimmung und das korrespondierende Pro-Profil.
 */
export function applySoundScene(id: SceneId): void {
  if (id === "neutral") {
    masterBus.setFx({ ...NEUTRAL_FX });
    masterBus.setPartySafe({ fxBypass: false });
    set({ activeSceneId: "neutral", sceneBypass: false, masterFx: masterBus.getFx(), feelCounts: {} });
    toast("Klang-Szene & Feel-Controls zurückgesetzt (Neutral – linearer Durchgang).");
    return;
  }
  const scene = getScenePreset(id);
  if (!scene) return;
  masterBus.setFx({ ...scene.fx });
  masterBus.setPartySafe({ fxBypass: false });
  if (scene.suggestedTuningHz !== null) {
    setUnifiedTuning("432", scene.suggestedTuningHz);
  }
  // Pro-Profil synchron vormerken (ohne bestehende manuelle Kette zu zerstören)
  if (state.profile !== "custom") {
    setProfile(scene.proProfile, scene.proIntensity);
  }
  set({ activeSceneId: id, sceneBypass: false, masterFx: masterBus.getFx() });
  toast(`Klang-Szene „${scene.name}“ aktiviert (${scene.tagline}).`);
}

export function toggleSceneBypass(): void {
  const next = !state.partySafe.fxBypass;
  masterBus.setPartySafe({ fxBypass: next });
  set({ sceneBypass: next, partySafe: masterBus.getPartySafe() });
  toast(next ? "Master FX & Klang-Szene auf Bypass (Originalsignal)." : "Master FX & Klang-Szene wieder aktiv.");
}

export function updateMasterFx(patch: Partial<MasterFxParams>): void {
  masterBus.setFx(patch);
  set({ masterFx: masterBus.getFx() });
}

export function updatePartySafe(patch: Partial<PartySafeState>): void {
  masterBus.setPartySafe(patch);
  set({ partySafe: masterBus.getPartySafe() });
}

/**
 * Einheitliche Klangstimmung (Master Control): synchronisiert Party Live-DJ,
 * Playlist Auto-Tuning und Pro Mastering Zielstimmung ohne doppelte Zustände!
 */
export function setUnifiedTuning(mode: MasterTuningMode, customHz?: number): void {
  const hz = mode === "432" ? 432.0
    : mode === "440" ? 440.0
    : mode === "528" ? 443.994
    : customHz !== undefined ? Math.min(480, Math.max(380, customHz)) : state.masterTargetHz;
  const enabled = mode !== "original";
  liveDj.setLiveTuning(enabled, hz);
  creativeSynth.setA4(enabled ? hz : 440.0);
  set({
    masterTuningMode: mode,
    masterTargetHz: hz,
    mixConfig: { ...state.mixConfig, autoTuneEnabled: enabled, targetA4Hz: hz },
    dj: liveDj.getSnapshot(),
  });
}

/* ---------------- Frequency Playground ---------------- */

export function togglePlayground(): void {
  if (playground.isRunning()) {
    playground.stop();
  } else {
    playground.start();
  }
}
export function updatePlayground(patch: Partial<PlaygroundParams>): void {
  playground.setParams(patch);
}
export function triggerPlaygroundSweep(): void {
  if (!playground.isRunning()) playground.start();
  playground.triggerFilterSweep(160, 7400, 4.0);
  toast("Resonanz-Filter-Sweep gestartet (160 Hz → 7,4 kHz).");
}

/* ---------------- Ein-Klick-Workflow: „Mach den Sound besser“ ---------------- */

export async function runOneClickImprove(): Promise<void> {
  if (state.busy.active) return;

  // Quelle finden: Entweder geladener Studio-Track, oder aktiv spielendes DJ-Deck, oder 1. Playlist-Track!
  let targetTrack = state.track;
  if (!targetTrack && state.playlist.length > 0) {
    const snap = liveDj.getSnapshot();
    const deck = snap.activeDeck === "A" ? snap.deckA : snap.deckB;
    const idx = deck.trackIndex >= 0 ? deck.trackIndex : 0;
    const tr = state.playlist[idx];
    if (tr) {
      // Direkt synchron als Studio-Verarbeitungskopie übernehmen, damit Analyse + Mastering sauber laufen
      const cached = assetAnalysisCache.get(tr.id) ?? null;
      const analysis = cached?.analysis ?? analyzeAudio(tr.channels, tr.sampleRate);
      const tuning = cached?.tuning ?? analyzeTuning(tr.channels, tr.sampleRate);
      let music: MusicAnalysis | null = cached?.music ?? null;
      if (!cached) { try { music = analyzeMusic(tr.channels, tr.sampleRate); } catch { music = null; } }
      const findings = cached?.findings ?? mixDiagnostics(analysis, music);
      assetAnalysisCache.set(tr.id, { analysis, music, tuning, findings });
      targetTrack = {
        name: tr.name, fileSize: 0, container: "Bibliothek (32-bit Float)", bitDepth: 32,
        channels: copyForProcessing(tr.channels),
        rawOriginalChannels: copyForProcessing(tr.channels),
        processingTags: [],
        sampleRate: tr.sampleRate, duration: tr.duration,
        peaks: computeWavePeaks(tr.channels, 1600),
        analysis, music, tuning, findings,
        assetId: tr.id, sourceKind: "library", sourceLabel: "Musikbibliothek",
      };
      player.setVariantData("original", targetTrack.channels, targetTrack.sampleRate, analysis.integratedLufs);
      set({ track: targetTrack });
    }
  }

  if (!targetTrack) {
    toast("Bitte zuerst einen Song oder das Demo-Set laden.", "warn");
    return;
  }


  set({
    improveFlow: {
      open: true, running: true, trackName: targetTrack.name,
      findingsSummary: [], actionsSummary: [],
      beforeLufs: targetTrack.analysis?.integratedLufs ?? -20, afterLufs: -14,
      beforeTp: targetTrack.analysis?.truePeakDb ?? -1, afterTp: -1,
      qaStatus: "PASS",
    },
  });

  // Sicherstellen, dass Analyse vorliegt
  if (!targetTrack.analysis) {
    const a = analyzeAudio(targetTrack.channels, targetTrack.sampleRate);
    const findings = mixDiagnostics(a, targetTrack.music);
    targetTrack = { ...targetTrack, analysis: a, findings };
    set({ track: targetTrack });
  }

  // Konservatives Profil anhand der gemessenen Dynamik wählen (regelbasiert, keine KI)
  const a0 = targetTrack.analysis!;
  const chosenProfile: Exclude<ProfileId, "custom"> = a0.crestDb < 8 ? "neutral" : a0.lra > 9 ? "warm" : "powerful";
  setProfile(chosenProfile, 72);

  await startMastering();
  const m = state.master;
  if (!m) {
    set({ improveFlow: null });
    return;
  }

  // Lautheitsangepassten A/B-Vergleich vorbereiten & Vorschau starten
  player.setMatch(true);
  player.setVariant("master");
  if (liveDj.getSnapshot().playing) liveDj.togglePlay();
  void player.play(0);

  set({
    improveFlow: {
      open: true,
      running: false,
      trackName: targetTrack.name,
      findingsSummary: targetTrack.findings.length > 0
        ? targetTrack.findings.slice(0, 4).map((f) => `${f.title} (${f.measure})`)
        : ["Kein kritischer Mix-Fehler – sanfte Pegel- & Klangoptimierung vorgeschlagen."],
      actionsSummary: m.decisions.slice(0, 5).map((d) => `${d.title}: ${d.action}`),
      beforeLufs: a0.integratedLufs,
      afterLufs: m.analysis.integratedLufs,
      beforeTp: a0.truePeakDb,
      afterTp: m.analysis.truePeakDb,
      qaStatus: qaOverall(m.qa),
    },
  });
}

export function acceptOneClickImprove(): void {
  const m = state.master;
  const t = state.track;
  if (m && t) {
    // Master-Ergebnis auch in der passenden Bibliotheksspur aktualisieren, falls vorhanden
    const idx = state.playlist.findIndex((p) => p.name === t.name);
    if (idx >= 0) {
      const updated = state.playlist.map((p, i) =>
        i === idx
          ? {
            ...p,
            channels: m.channels.map((c) => new Float32Array(c)),
            duration: m.duration,
            integratedLufs: m.analysis.integratedLufs,
          }
          : p
      );
      setPlaylistSynced(updated);
    }
    toast("Verbesserung übernommen – Master steht im Player, DJ-Set & Export bereit.");
  }
  set({ improveFlow: null });
}

export function openImproveInPro(): void {
  set({ improveFlow: null, experienceMode: "pro", page: "mastering" });
  toast("In die Pro Extension gewechselt – alle DSP-Parameter & das Entscheidungsprotokoll sind geladen.");
}

export function dismissOneClickImprove(): void {
  if (player.playing) player.pause();
  set({ improveFlow: null });
}

/* ---------------- Party-Session: Live-Aufnahme & Lokale Persistenz ---------------- */

export function toggleLiveRecording(): void {
  const ctx = getAudioContext();
  if (masterBus.isRecording()) {
    const rec = masterBus.stopRecording();
    set({ recording: false, lastRecording: rec });
    if (rec) {
      toast(`Live-Mix aufgenommen (${fmtTime(rec.durationSec)} · 24-bit WAV bereit zum Download oder Mastern).`);
    }
  } else {
    masterBus.startRecording(ctx);
    set({ recording: true });
    toast("Live-Aufnahme gestartet – der gesamte Master-Ausgang wird verlustfrei mitgeschnitten.");
  }
}

export function downloadLastRecording(): void {
  const rec = state.lastRecording;
  if (!rec) return;
  downloadBlob(`Indieaner_PartySession_${Math.round(rec.durationSec)}s_24bit.wav`, rec.blob);
  toast("Aufgenommener Live-Mix als 24-bit WAV heruntergeladen.");
}

export function loadRecordingIntoStudio(): void {
  const rec = state.lastRecording;
  if (!rec) return;
  adoptSource(
    `PartySession_${Math.round(rec.durationSec)}s.wav`,
    rec.blob.size,
    "Live-Aufnahme (24-bit WAV)",
    24,
    rec.channels.map((c) => new Float32Array(c)),
    rec.sampleRate,
    undefined,
    { sourceKind: "recording", sourceLabel: "Live-Aufnahme" }
  );
  set({ experienceMode: "pro", page: "studio" });
  toast("Live-Aufnahme im Pro Studio geöffnet – bereit für Analyse, Mastering & Export.");
}

export async function refreshPartySessions(): Promise<void> {
  try {
    const list = await idb.listSessions();
    list.sort((a, b) => b.savedAt - a.savedAt);
    set({ partySessions: list });
  } catch { /* IndexedDB optional */ }
}

export async function saveCurrentPartySession(customName?: string): Promise<void> {
  if (state.playlist.length === 0) {
    toast("Keine Tracks in der Party-Session vorhanden.", "warn");
    return;
  }
  const snap = liveDj.getSnapshot();
  const activeDeck = snap.activeDeck === "A" ? snap.deckA : snap.deckB;
  const totalDur = state.playlist.reduce((s, tr) => s + tr.duration, 0);
  const ses: StoredPartySession = {
    id: `ses_${Date.now()}`,
    name: customName?.trim() || `Party-Session ${new Date().toLocaleDateString("de-DE")} ${new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`,
    savedAt: Date.now(),
    trackCount: state.playlist.length,
    totalDurationSec: totalDur,
    activeDeck: snap.activeDeck,
    activeTrackIndex: Math.max(0, activeDeck.trackIndex),
    positionSec: activeDeck.position,
    crossfader: snap.crossfader,
    activeSceneId: state.activeSceneId,
    sceneBypass: state.partySafe.fxBypass,
    masterFxJson: JSON.stringify(state.masterFx),
    liveTuneEnabled: snap.liveTuneEnabled,
    targetA4Hz: snap.liveTargetA4Hz,
    partyLevel: state.partyLevel,
    mixConfigJson: JSON.stringify(state.mixConfig),
    tracks: state.playlist.map((tr) => ({
      id: tr.id, name: tr.name, sampleRate: tr.sampleRate, channels: tr.channels,
      bpm: tr.bpm, keyPc: tr.keyPc, keyName: tr.keyName, keyMode: tr.keyMode,
      integratedLufs: tr.integratedLufs, detectedA4Hz: tr.detectedA4Hz,
      tuningConfidence: tr.tuningConfidence, transitionOut: tr.transitionOut,
      transitionSec: tr.transitionSec, favorite: tr.favorite,
      audibleStartSec: tr.audibleStartSec, audibleEndSec: tr.audibleEndSec,
      cuePoints: tr.cuePoints,
    })),
  };
  try {
    await idb.putSession(ses);
    await refreshPartySessions();
    toast(`Party-Session „${ses.name}“ gespeichert (exakte Position ${fmtTimeShort(ses.positionSec)}).`);
  } catch {
    toast("Session konnte nicht gespeichert werden (Speicher voll oder IndexedDB gesperrt).", "err");
  }
}

export async function resumePartySession(id: string, opts?: { quiet?: boolean }): Promise<void> {
  try {
    const ses = await idb.getSession(id);
    if (!ses) { toast("Session nicht gefunden.", "err"); return; }
    const tracks: PlaylistTrack[] = ses.tracks.map((t) => ({
      id: t.id, name: t.name, channels: t.channels, sampleRate: t.sampleRate,
      duration: t.channels[0].length / t.sampleRate,
      bpm: t.bpm, keyPc: t.keyPc, keyName: t.keyName, keyMode: t.keyMode,
      camelot: toCamelot(t.keyPc, t.keyMode),
      integratedLufs: t.integratedLufs, detectedA4Hz: t.detectedA4Hz,
      tuningConfidence: t.tuningConfidence,
      transitionOut: t.transitionOut as PlaylistTrack["transitionOut"],
      transitionSec: t.transitionSec,
      favorite: t.favorite, audibleStartSec: t.audibleStartSec,
      audibleEndSec: t.audibleEndSec, cuePoints: t.cuePoints,
    }));
    const fx = JSON.parse(ses.masterFxJson) as MasterFxParams;
    const mixCfg = JSON.parse(ses.mixConfigJson) as PlaylistMixConfig;
    masterBus.setFx(fx);
    masterBus.setPartySafe({ fxBypass: ses.sceneBypass });
    liveDj.setPlaylist(tracks);
    liveDj.setLiveTuning(ses.liveTuneEnabled, ses.targetA4Hz);
    liveDj.restoreSessionState(ses.activeDeck, ses.activeTrackIndex, ses.positionSec, ses.crossfader, true);
    set({
      playlist: tracks,
      mixConfig: mixCfg,
      activeSceneId: ses.activeSceneId as SceneId,
      sceneBypass: ses.sceneBypass,
      masterFx: masterBus.getFx(),
      partySafe: masterBus.getPartySafe(),
      partyLevel: ses.partyLevel,
      experienceMode: "party",
      dj: liveDj.getSnapshot(),
    });
    if (!opts?.quiet) toast(`Session „${ses.name}“ exakt bei ${fmtTimeShort(ses.positionSec)} fortgesetzt.`);
  } catch {
    toast("Session konnte nicht wiederhergestellt werden.", "err");
  }
}

/**
 * Auto-Restore: stellt die **zuletzt gespeicherte** Party-Session beim App-Start
 * wieder her, damit Reihenfolge und Position der Playlist einen Neustart
 * überleben. Ehrlich: ohne gespeicherte Session passiert nichts (kein leerer
 * Zustand, kein Raten). Fehler bleiben still – die App startet normal.
 *
 * Bewusst additiv: `resumePartySession` bleibt unverändert, diese Funktion
 * wählt nur aus und delegiert.
 */
export async function restoreLastPartySession(): Promise<boolean> {
  try {
    const list = await idb.listSessions();
    if (list.length === 0) return false;
    const newest = list.reduce((a, b) => (b.savedAt > a.savedAt ? b : a));
    if (!newest?.id) return false;
    // Die Arbeitsansicht des Users bleibt unangetastet: `resumePartySession`
    // schaltet in den Party-Modus, das darf ein automatischer Start nicht.
    const keepMode = state.experienceMode;
    // `quiet`: der eigene Startup-Hinweis unten ersetzt den Resume-Toast.
    await resumePartySession(newest.id, { quiet: true });
    if (state.experienceMode !== keepMode) set({ experienceMode: keepMode });
    // Erfolg nur melden, wenn die Playlist danach wirklich gefüllt ist.
    if (state.playlist.length === 0) return false;
    toast(tr("Letzte Session automatisch wiederhergestellt."));
    return true;
  } catch {
    return false;
  }
}

export async function deletePartySession(id: string): Promise<void> {
  await idb.deleteSession(id);
  await refreshPartySessions();
  toast("Party-Session gelöscht.");
}

export async function renderPlaylistMixAction(): Promise<void> {
  if (state.playlist.length === 0 || state.busy.active) return;
  player.stop();
  set({ busy: { active: true, label: "Playlist-Mixdown startet …", fraction: 0.02 } });
  await new Promise((r) => setTimeout(r, 20));
  try {
    const res = await renderPlaylistMix(state.playlist, state.mixConfig, (lbl, f) => progress(lbl, f));
    const a = analyzeAudio(res.channels, res.sampleRate);
    player.setVariantData("mix", res.channels, res.sampleRate, a.integratedLufs);
    set({
      mixResult: { ...res, peaks: computeWavePeaks(res.channels, 1600) },
      busy: { active: false, label: "", fraction: 1 },
    });
    player.setVariant("mix");
    toast(`DJ-Mix fertig (${fmtTime(res.duration)} · ${a.integratedLufs.toFixed(1)} LUFS · ${a.truePeakDb.toFixed(2)} dBTP).`);
  } catch (e) {
    set({ busy: { active: false, label: "", fraction: 1 } });
    toast(`Mix-Rendering fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}`, "err");
  }
}

export function exportPlaylistMixWav(bitDepth: 16 | 24 | 32): void {
  const m = state.mixResult;
  if (!m) { toast("Zuerst den Playlist-Mix rendern.", "warn"); return; }
  const blob = encodeWav(m.channels, m.sampleRate, bitDepth, bitDepth !== 32,
    ditherRngFor(["playlist-mix", m.sampleRate, bitDepth, m.duration]));
  const hzTag = state.mixConfig.autoTuneEnabled ? `_${Math.round(state.mixConfig.targetA4Hz)}Hz` : "";
  downloadBlob(`Indieaner_DJMix${hzTag}_${bitDepth}bit.wav`, blob);
  toast(`DJ-Mix als WAV (${bitDepth}-bit) exportiert.`);
}

export function exportMixCueSheet(): void {
  const m = state.mixResult;
  if (!m) return;
  const lines = [
    `# Indieaner DJ-Mix Cue-Sheet`,
    `Erstellt: ${new Date().toLocaleString("de-DE")} · Auto-Tuning: ${state.mixConfig.autoTuneEnabled ? `${state.mixConfig.targetA4Hz.toFixed(2)} Hz (${state.mixConfig.pitchMode})` : "Aus"}`,
    "",
    "| # | Start | Track | Gemessen A4 | Ziel A4 | Faktor | Übergang danach |",
    "|---|---|---|---|---|---|---|",
    ...m.cues.map((c) => `| ${c.index} | ${fmtTime(c.startSec)} | ${c.name} | ${c.sourceA4Hz.toFixed(2)} Hz | ${c.targetA4Hz.toFixed(2)} Hz | ${c.tuningRatio.toFixed(6)} | ${c.transitionOut ?? "Ende"} |`),
  ];
  downloadText("Indieaner_DJMix_CueSheet.md", lines.join("\n"));
  toast("Cue-Sheet (.md) exportiert.");
}

/* ---------------- Hook ---------------- */

export function useApp(): AppState {
  return useSyncExternalStore(subscribe, getState);
}

/** rAF-basierter Positions-Hook für flüssige Playheads. */
/* usePlayPosition entfernt: aktiver Positions-Hook ist usePlayhead aus @/ui/transport
 * (18 Nutzer); dieser tote Zwillings-Hook lieferte keine Re-Rendering-Aktualisierung. */
