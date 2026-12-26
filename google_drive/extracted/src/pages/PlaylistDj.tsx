/**
 * MUSCAL DJ Mode & Musikbibliothek:
 *  - Bibliotheksansicht (Ordner-Import, regelbasierte Sprachsuche mit Begründung, Tags, Sterne, Play-Count, Duplikate)
 *  - Mix-Kompositionsansicht (Dramaturgie-Spannungsbogen, 7 Mix-Persönlichkeiten, 4 Bögen,
 *    erklärbare Übergänge: Harmonic / Beat / Phrase / Energy / Texture / Contrast + Confidence)
 *  - Dual-Deck Live-DJ-Player (Auto-DJ vs. Assist-DJ, Crossfader, EQ+Kill, Filter, Beat-Loops, Hot-Cues, Live 432 Hz)
 *  - Mixset-Editor (Undo/Redo, Nachbar-Übergang neu berechnen, Einzeltrack-/Einzelübergangs- & Gesamt-WAV-Export)
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  camelotDistance, TRANSITION_TYPES, type TransitionType,
} from "@/lib/audio/djmix";
import {
  analyzeTransitionPair, DRAMATURGY_ARCS, findDuplicateTracks, MIX_PERSONALITIES,
  QUICK_TAGS, runLibraryQuery, topUserTransition, type DramaturgyArcId, type MixPersonalityId,
} from "@/lib/audio/intelligence";
import type { DeckId, DeckSnapshot } from "@/lib/audio/liveDj";
import { centsFromRatio, TUNING_PRESETS, type PitchMode } from "@/lib/audio/tuning";
import type { GlossaryId } from "@/lib/glossary";
import {
  addCurrentTrackToPlaylist, addDemoSetToPlaylist, addFilesToPlaylist,
  applyDramaturgy, applyMixPersonality, applyOrderedIds, djNext, djPlayTrack,
  djAddCustomCue, djPrev, djRemoveCustomCue, djSeekDeck,
  djSetAutoDj, djSetCrossfader, djSetDeckEq, djSetLive432, toggleDeckCue,
  djSetDeckCue, djSetDeckMemoryCue, djDeleteDeckCue, djJumpToCue, djJumpBeats, djJumpPhrase,
  djLoopIn, djLoopOut, djLoopOff, djRetriggerLoop, djLoopBeats, djSetDeckGain, djSetDeckChannelGain,
  djSetManualGrid, djClearManualGrid,
  djSetShuffle, djTogglePlay, djTriggerTransitionNow, djStartLiveTransitionNow, exportMixCueSheet,
  exportPlaylistMixWav, exportSingleLibraryTrackWav, exportSingleTransitionWav,
  fmtTime, fmtTimeShort, liveDj, loadLibraryTrackIntoStudio, mergeDuplicateTracksAction,
  loadTransitionsFromStore, saveTransitionFromDecks, deleteTransition,
  exportSongLibrary, importSongLibrary,
  movePlaylistTrack, player, randomizePlaylistTransitions, recalculateTransitionAt,
  redoPlaylist, removePlaylistTrack, renderPlaylistMixAction, resetLearnedMixProfile,
  seekTo, setMixConfig, setTrackRating, sortPlaylistBy, stopPlayback, toggleFavoriteTrack,
  togglePlay, toggleTrackTag, undoPlaylist, updatePlaylistTrack, useApp,
  loadSongsFromStore, upsertSongLocal, upsertSongsForTracks, setSongContext, setPage, showSetAnalysis, snapshotSongById, restoreSongSnapshotById, saveTransitionTemplate, startFromTransitionTemplate, getTransitionTemplates,
  djLoadDeck, djClearDeck,
} from "@/lib/store";
import {
  addSongCue, addSongNote, addSongSection, removeSongCue, removeSongNote,
  removeSongSection, renameSongSection, updateSongMeta, tabDef, tabForSong,
  SONG_CONTEXT_TABS,
} from "@/lib/songLibrary";
import { snapToSongGrid } from "@/lib/audio/beatgrid";
import { TrackPicker } from "@/ui/TrackPicker";
import type { SongObject } from "@/lib/songLibrary";
import { Btn, Fader, Hint, Icon, Led, Panel, ProgressBar, Segmented, Toggle } from "@/ui/components";
import { WaveformCanvas } from "@/ui/canvas";
import { FeelControlStrip } from "@/ui/FeelControlStrip";
import { DeckWaveform } from "@/ui/LiveVisuals";
import { StereoVuMeter } from "@/ui/MusicPlayerBar";
import { Term, Tip } from "@/ui/tooltip";
import { usePlayhead } from "@/ui/transport";
import { gridStatus, type BeatGrid, type CuePoint } from "@/lib/audio/cueGrid";
import { tr } from "@/i18n";

const TRANS_TERM: Record<TransitionType, GlossaryId> = {
  equal_power: "equal_power",
  bass_swap: "bass_swap",
  filter_sweep: "filter_sweep",
  beatmatch_ramp: "beatmatch_ramp",
  echo_out: "echo_out",
  vinyl_brake: "vinyl_brake",
  hard_cut: "hard_cut",
  noise_riser: "noise_riser",
};

const QUERY_EXAMPLES = [
  "dunkel & hypnotisch",
  "steigende Energie",
  "harmonisch passend",
  "ruhiger Einstieg",
  "lange nicht gehört",
  "ohne abrupte Wechsel",
];

function DeckPanel({ id, deck, active, accentColor, cues, grid, activeSong, onRequestPick, onDropTrack, onShowInLibrary }: {
  id: DeckId; deck: DeckSnapshot; active: boolean; accentColor: "amber" | "teal";
  /** Erkannte Hot-Cues + Beatgrid des Decks (Phase 3). */
  cues: CuePoint[];
  grid: BeatGrid | null;
  /** P4.3: Song für das tempoMap-gestützte Beatgrid (null = konstanter Snap). */
  activeSong?: SongObject | null;
  /** UX: leeres Deck anklicken → Bibliothek als Track-Auswahl (Ziel = dieses Deck). */
  onRequestPick?: () => void;
  /** UX: Drag & Drop aus der Bibliothek → in dieses Deck laden (kein Auto-Play). */
  onDropTrack?: (trackIndex: number) => void;
  /** UX: „In Bibliothek anzeigen“ im Deck-Menü. */
  onShowInLibrary?: () => void;
}) {
  const [deckMenu, setDeckMenu] = useState(false);
  /* Cues: automatisch erkannte vs. selbst gesetzte („Eigene“) */
  const [deckZoom, setDeckZoom] = useState(1);
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [cueSrc, setCueSrc] = useState<"auto" | "custom">("auto");
  const rem = Math.max(0, deck.duration - deck.position);
  const accentText = accentColor === "amber" ? "text-amber" : "text-teal";
  const accentBorder = active ? (accentColor === "amber" ? "border-amber2/80" : "border-teal/70") : "border-line";

  return (
    <div className={`rounded-lg border bg-panel2/80 p-3 grid gap-2.5 transition-colors ${accentBorder}`}
      onDragOver={(e) => { if (onDropTrack) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }}
      onDrop={(e) => {
        e.preventDefault();
        const idx = Number(e.dataTransfer.getData("text/muscal-track-index"));
        if (onDropTrack && Number.isInteger(idx) && idx >= 0) onDropTrack(idx);
      }}>
      <div className="flex items-center gap-2 min-w-0">
        <Led on={deck.playing} color={accentColor === "amber" ? "amber" : ""} />
        <span className={`font-display text-[11px] font-bold tracking-[0.14em] uppercase ${accentText}`}>DECK {id}</span>
        {active && <span className="num text-[9px] px-1.5 py-px rounded bg-panel3 border border-line text-ink">{tr("AKTIV")}</span>}
        <button type="button" onClick={() => toggleDeckCue(id)}
          aria-pressed={deck.cueOn}
          title={tr("Kopfhörer-Vorabhören dieses Decks (pre-fader) – braucht einen Cue-Ausgang in den Einstellungen")}
          className={`num text-[9px] px-1.5 py-px rounded border transition ${
            deck.cueOn ? "border-amber bg-amber/20 text-amber font-semibold" : "border-line bg-bg text-dim hover:text-ink"
          }`}>
          CUE
        </button>
        <span className="ml-auto flex items-center gap-1.5">
          <span className="num text-[10.5px] text-mut">
            {deck.bpm > 0 ? `${deck.effectiveBpm || deck.bpm} BPM · ${deck.camelot}` : "bereit"}
          </span>
          <span className="flex items-center gap-0.5" title="Waveform-Zoom (P3)">
            {[1, 2, 4, 8].map((z) => (
              <button key={z} type="button" onClick={() => setDeckZoom(z)}
                className={`num text-[9px] px-1 py-0.5 rounded border transition ${
                  deckZoom === z ? "border-teal text-teal bg-[#142c2a]" : "border-line text-dim hover:text-ink"
                }`}>{z}×</button>
            ))}
          </span>
        </span>
      </div>
      <div>
        {deck.trackId ? (
          <div className="relative min-w-0 flex-1">
            <button type="button" onClick={() => setDeckMenu((v) => !v)}
              className="text-[12.5px] font-semibold text-ink truncate max-w-full hover:text-amber text-left"
              title={`${deck.name} – Aktionen`} aria-expanded={deckMenu}>
              {deck.name} <span className="text-[9px] text-dim">▾</span>
            </button>
            {deckMenu && (
              <div className="absolute z-30 left-0 top-full mt-1 bg-panel border border-line rounded shadow-xl min-w-[190px] py-1">
                <button type="button" className="w-full text-left px-3 py-1.5 text-[11.5px] text-ink hover:bg-panel2"
                  onClick={() => { setDeckMenu(false); onRequestPick?.(); }}>
                  Track ersetzen…
                </button>
                <button type="button" className="w-full text-left px-3 py-1.5 text-[11.5px] text-ink hover:bg-panel2"
                  onClick={() => { setDeckMenu(false); djClearDeck(id); }}>
                  Entfernen
                </button>
                <button type="button" className="w-full text-left px-3 py-1.5 text-[11.5px] text-ink hover:bg-panel2 disabled:text-dim"
                  disabled={!onShowInLibrary}
                  onClick={() => { setDeckMenu(false); onShowInLibrary?.(); }}>
                  In Bibliothek anzeigen
                </button>
              </div>
            )}
          </div>
        ) : (
          <button type="button" onClick={onRequestPick}
            className="flex-1 min-w-0 text-left rounded border border-dashed border-amber/50 bg-amber/5 hover:bg-amber/12 px-3 py-2 transition">
            <span className="text-[12.5px] font-semibold text-amber block">🎵 Track hier laden</span>
            <span className="text-[10px] text-dim">Klicken, um die Musikbibliothek zu öffnen · Deck {id} als Ziel</span>
          </button>
        )}
        <DeckWaveform
          peaks={deck.peaks} duration={deck.duration} position={deck.position}
          loopStart={deck.loopStart} loopEnd={deck.loopEnd}
          color={accentColor === "amber" ? "#ffb454" : "#3bd6c6"}
          /* Playhead liest die Live-Position direkt aus der Engine (rAF),
             statt auf den nächsten Store-Tick zu warten. */
          getPosition={() => liveDj.getDeckPosition(id)}
          zoom={deckZoom}
          onSeek={(s) => djSeekDeck(id, snapEnabled ? snapToSongGrid(activeSong ?? null, s, deck.effectiveBpm || deck.bpm) : s)}
        />
        <div className="flex justify-between num text-[9.5px] text-dim mt-0.5">
          <span className="text-ink">{fmtTimeShort(deck.position)}</span>
          <span>−{fmtTimeShort(rem)}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-[9.5px] text-dim uppercase tracking-wider mr-1"><Term id="hot_cue">{tr("Cues")}</Term>:</span>
        <Segmented small value={cueSrc} onChange={(v) => setCueSrc(v as "auto" | "custom")}
          options={[{ id: "auto", label: tr("Auto") }, { id: "custom", label: tr("Eigene") }]} />
        {(cueSrc === "auto"
          ? (deck.cues.length > 0 ? deck.cues : [{ label: "Start", timeSec: 0 }])
          : deck.customCues
        ).slice(0, 4).map((c, idx) => (
          <span key={`${cueSrc}-${idx}`} className="flex items-center">
            <button type="button" disabled={!deck.trackId}
              onClick={() => djSeekDeck(id, c.timeSec)}
              className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink hover:border-amber disabled:opacity-35 transition">
              {c.label}
            </button>
            {cueSrc === "custom" && (
              <button type="button" aria-label={`${c.label} entfernen`} disabled={!deck.trackId}
                onClick={() => djRemoveCustomCue(id, idx)}
                className="ml-0.5 text-[10px] px-1 py-0.5 rounded border border-line text-mut hover:text-ink hover:border-amber disabled:opacity-35 transition">×</button>
            )}
          </span>
        ))}
        {cueSrc === "custom" && (
          <button type="button" disabled={!deck.trackId} onClick={() => djAddCustomCue(id)}
            title="Cue am aktuellen Punkt setzen"
            className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink hover:border-teal disabled:opacity-35 transition">＋ Cue</button>
        )}
        <button type="button" disabled={!deck.trackId} onClick={() => setSnapEnabled(!snapEnabled)}
          title="Seeking auf den nächsten Beat runden"
          className={`num text-[10px] px-1.5 py-0.5 rounded border transition disabled:opacity-35 ${
            snapEnabled ? "border-amber text-amber bg-[#2e2512]" : "border-line bg-bg text-mut hover:text-ink"
          }`}>Snap</button>
        <span className="text-[9.5px] text-dim uppercase tracking-wider ml-auto mr-1"><Term id="beat_loop">{tr("Loop")}</Term>:</span>
        {([0, 4, 8, 16] as const).map((b) => (
          <button key={b} type="button" disabled={!deck.playing}
            onClick={() => djSetDeckEq(id, { loopBeats: b })}
            className={`num text-[10px] px-1.5 py-0.5 rounded border transition disabled:opacity-35 ${
              deck.eq.loopBeats === b && b > 0
                ? "border-teal bg-[#142c2a] text-teal font-semibold"
                : "border-line bg-bg text-mut hover:text-ink"
            }`}>
            {b === 0 ? "Aus" : `${b}B`}
          </button>
        ))}
        <span className="text-[9.5px] text-dim uppercase tracking-wider ml-1" title="Freier Loop-Bereich (P3) – ersetzt den Beat-Loop">Region:</span>
        <button type="button" disabled={!deck.trackId}
          onClick={() => liveDj.setLoopRegion(id, deck.position, Math.min(deck.duration, deck.position + 4))}
          title="Freie Loop-Region ab Playhead (4 s weit)"
          className={`num text-[10px] px-1.5 py-0.5 rounded border transition disabled:opacity-35 ${
            deck.loopEnd > deck.loopStart && deck.eq.loopBeats === 0
              ? "border-teal bg-[#142c2a] text-teal" : "border-line bg-bg text-mut hover:text-ink"
          }`}>⟲ +4s @Play</button>
        <button type="button" disabled={!(deck.loopEnd > deck.loopStart)}
          onClick={() => liveDj.setLoopRegion(id,
            deck.loopStart > 0 ? deck.loopStart : Math.max(0, deck.position - 4), deck.position)}
          title="Region-Ende am aktuellen Playhead setzen"
          className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35 transition">Ende @Play</button>
        <button type="button" disabled={!(deck.loopEnd > deck.loopStart)}
          onClick={() => liveDj.clearLoopRegion(id)}
          title="Freie Region aufheben"
          className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-red disabled:opacity-35 transition">✕</button>
      </div>
      {/* Phase 3: Beat-/Phrasensprung, Loop-In/Out, Hot Cues, Kanal-Gain */}
      <div className="grid gap-1.5 pt-2 border-t border-line/60">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[9.5px] text-dim uppercase tracking-wider mr-1">{tr("Beat Jump")}:</span>
          {([-16, -4, -1, 1, 4, 16] as const).map((b) => (
            <button key={b} type="button" disabled={!deck.trackId || !active}
              onClick={() => djJumpBeats(id, b)}
              aria-label={`Deck ${id} Beat Jump ${b}`}
              className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink hover:border-amber disabled:opacity-35 transition">
              {b > 0 ? `+${b}` : b}
            </button>
          ))}
          <button type="button" disabled={!deck.trackId || !active} onClick={() => djJumpPhrase(id, -1)}
            className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35">−{tr("Phrase")}</button>
          <button type="button" disabled={!deck.trackId || !active} onClick={() => djJumpPhrase(id, 1)}
            className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35">+{tr("Phrase")}</button>
          <span className="ml-auto num text-[9.5px] text-dim" title={tr("Beatgrid: BPM und erste Eins")}>
            {grid ? `${grid.bpm.toFixed(1)} BPM · ${gridStatus(grid) === "verlässlich" ? tr("Grid ok") : tr("Grid unsicher")}` : tr("kein Grid")}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[9.5px] text-dim uppercase tracking-wider mr-1">{tr("Loop")}:</span>
          <button type="button" disabled={!deck.trackId || !active} onClick={() => djLoopIn(id)}
            className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35">{tr("In")}</button>
          <button type="button" disabled={!deck.trackId || !active} onClick={() => djLoopOut(id)}
            className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35">{tr("Out")}</button>
          <button type="button" disabled={!deck.trackId || !active} onClick={() => djRetriggerLoop(id)}
            className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35">{tr("Retrigger")}</button>
          <button type="button" disabled={!deck.trackId} onClick={() => djLoopOff(id)}
            className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35">{tr("Loop aus")}</button>
          <span className="text-[9.5px] text-dim uppercase tracking-wider ml-2 mr-1">{tr("Auto-Loop")}:</span>
          {([4, 8, 16] as const).map((b) => (
            <button key={b} type="button" disabled={!deck.trackId || !active}
              onClick={() => djLoopBeats(id, b)}
              className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35">{b}B</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[9.5px] text-dim uppercase tracking-wider mr-1"><Term id="hot_cue">{tr("Hot Cues")}</Term>:</span>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((slot) => {
            const cue = cues.find((c) => c.kind === "hot" && c.slot === slot);
            return (
              <button key={slot} type="button" disabled={!deck.trackId || !active}
                onContextMenu={(e) => { e.preventDefault(); if (cue) djDeleteDeckCue(id, cue.id); }}
                onDoubleClick={() => djSetDeckCue(id, slot)}
                onClick={() => (cue ? djJumpToCue(id, cue.id) : djSetDeckCue(id, slot))}
                title={cue ? `${cue.label} · ${cue.timeSec.toFixed(2)} s (Doppelklick = neu setzen, Rechtsklick = löschen)` : tr("Klick = Cue setzen")}
                className={`num text-[10px] w-6 h-5 rounded border transition disabled:opacity-35 ${
                  cue ? "border-amber text-amber bg-panel3 font-semibold" : "border-line bg-bg text-dim hover:text-ink"
                }`}>
                {slot}
              </button>
            );
          })}
          <button type="button" disabled={!deck.trackId || !active} onClick={() => djSetDeckMemoryCue(id)}
            className="num text-[9.5px] px-1.5 py-0.5 rounded border border-dashed border-line2 text-dim hover:text-ink disabled:opacity-35">
            +{tr("Memory")}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Fader label={tr("Kanal-Trim")} value={deck.eq.gainDb} min={-12} max={12} step={0.5} unit={tr("dB")} bipolar
            onChange={(v) => djSetDeckGain(id, v)} />
          <Fader label={tr("Kanal-Fader")} value={deck.eq.channelGain * 100} min={0} max={150} step={1} unit=" %"
            onChange={(v) => djSetDeckChannelGain(id, v / 100)} />
        </div>
        <details className="text-[10px] text-dim">
          <summary className="cursor-pointer select-none">{tr("Beatgrid korrigieren (BPM / erste Eins)")}</summary>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <label className="flex items-center gap-1">
              <span>{tr("BPM")}</span>
              <input type="number" step={0.1} min={40} max={220} disabled={!deck.trackId}
                defaultValue={grid ? Number(grid.bpm.toFixed(2)) : deck.bpm}
                key={`bpm-${id}-${grid?.bpm ?? deck.bpm}`}
                onBlur={(e) => djSetManualGrid(id, parseFloat(e.target.value), grid?.firstBeatSec ?? 0)}
                className="w-16 bg-bg border border-line rounded px-1 py-0.5 num text-ink" />
            </label>
            <label className="flex items-center gap-1">
              <span>{tr("Erste Eins (s)")}</span>
              <input type="number" step={0.001} min={0} disabled={!deck.trackId}
                defaultValue={Number((grid?.firstBeatSec ?? 0).toFixed(3))}
                key={`beat-${id}-${grid?.firstBeatSec ?? 0}`}
                onBlur={(e) => djSetManualGrid(id, grid?.bpm ?? deck.bpm, parseFloat(e.target.value))}
                className="w-20 bg-bg border border-line rounded px-1 py-0.5 num text-ink" />
            </label>
            <button type="button" disabled={!deck.trackId} onClick={() => djClearManualGrid(id)}
              className="px-1.5 py-0.5 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-35">
              {tr("Analysewert übernehmen")}
            </button>
          </div>
        </details>
      </div>
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line/60">
        {([["lowDb", "lowKill", "Low"], ["midDb", "midKill", "Mid"], ["highDb", "highKill", "High"]] as const).map(([valKey, killKey, label]) => (
          <div key={label} className="grid gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-mut"><Term id="eq_kill">{label}</Term></span>
              <button type="button" onClick={() => djSetDeckEq(id, { [killKey]: !deck.eq[killKey] })}
                className={`num text-[9px] px-1 rounded border transition ${deck.eq[killKey] ? "bg-[#321a1e] border-rd text-rd font-semibold" : "bg-bg border-line text-dim hover:text-ink"}`}> {tr("KILL")} </button>
            </div>
            <input type="range" className="fader" min={-18} max={6} step={0.5}
              value={deck.eq[valKey]} disabled={deck.eq[killKey]}
              onChange={(e) => djSetDeckEq(id, { [valKey]: parseFloat(e.target.value) })}
              aria-label={`Deck ${id} ${label} EQ`} />
          </div>
        ))}
      </div>
      <Fader label={tr("DJ Color-Filter (LP ◀ Aus ▶ HP)")} term="color_filter"
        value={deck.eq.filter * 100} min={-100} max={100} step={2} unit=" %" bipolar
        onChange={(v) => djSetDeckEq(id, { filter: v / 100 })} />
    </div>
  );
}

/** Visuelle Dramaturgie-Kurve für die Mix-Kompositionsansicht. */
function DramaturgyChart({ energies, labels, arcId }: { energies: number[]; labels: string[]; arcId: DramaturgyArcId }) {
  const arc = DRAMATURGY_ARCS.find((a) => a.id === arcId) ?? DRAMATURGY_ARCS[0];
  const w = 720, h = 112, padX = 28, padY = 16;
  const xOf = (u: number) => padX + u * (w - padX * 2);
  const yOf = (e: number) => h - padY - Math.min(1, Math.max(0, e)) * (h - padY * 2);

  const idealPts = Array.from({ length: 28 }, (_, i) => {
    const u = i / 27;
    return `${xOf(u).toFixed(1)},${yOf(arc.targetEnergyAt(u)).toFixed(1)}`;
  }).join(" ");

  const actualPts = energies.map((e, i) => {
    const u = energies.length > 1 ? i / (energies.length - 1) : 0.5;
    return { x: xOf(u), y: yOf(e), e, label: labels[i] };
  });

  return (
    <div className="rounded-lg border border-line bg-[#10141b] p-2.5 overflow-x-auto">
      <div className="flex items-center justify-between text-[10px] mb-1 px-1">
        <span className="text-mut"><Term id="dramaturgy">{tr("Spannungsbogen")}</Term>: <strong className="text-teal">{arc.name}</strong></span>
        <span className="num text-dim">{arc.stages.join("  →  ")}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[420px] h-28" aria-label={tr("Mix-Dramaturgie Energiekurve")}>
        <line x1={padX} y1={yOf(0.25)} x2={w - padX} y2={yOf(0.25)} stroke="#1e2633" strokeDasharray="3 3" />
        <line x1={padX} y1={yOf(0.5)} x2={w - padX} y2={yOf(0.5)} stroke="#1e2633" strokeDasharray="3 3" />
        <line x1={padX} y1={yOf(0.75)} x2={w - padX} y2={yOf(0.75)} stroke="#1e2633" strokeDasharray="3 3" />
        {/* Ziel-Spannungsbogen */}
        <polyline fill="none" stroke="#3bd6c6" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="5 4" points={idealPts} />
        {/* Tatsächliche Playlist-Energie */}
        {actualPts.length > 1 && (
          <polyline fill="none" stroke="#ffb454" strokeWidth="2.4" points={actualPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} />
        )}
        {actualPts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="5.5" fill="#ffb454" stroke="#10141b" strokeWidth="2" />
            <text x={p.x} y={p.y - 9} textAnchor="middle" fill="#e8edf4" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
              {i + 1} ({Math.round(p.e * 100)}%)
            </text>
            <text x={p.x} y={h - 2} textAnchor="middle" fill="#8d99ab" fontSize="8.5" fontFamily="IBM Plex Sans, sans-serif">
              {p.label.slice(0, 12)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function PlaylistDj() {
  const app = useApp();

  /** P4.3: Song zum Deck-Track (PlaylistTrack.songId → songs), wie store:1519. */
  const songForDeck = (trackId: string | null): SongObject | null => {
    if (!trackId) return null;
    const pt = app.playlist.find((t) => t.id === trackId);
    return pt?.songId ? app.songs.find((x) => x.id === pt.songId) ?? null : null;
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);
  const cfg = app.mixConfig;
  const list = app.playlist;
  const mix = app.mixResult;
  const playTime = usePlayhead(15);

  const [viewMode, setViewMode] = useState<"library" | "composition">("composition");
  /** UX: Ziel-Deck für den Track-Picker (Deck bestimmt das Ziel). */
  const [pickerFor, setPickerFor] = useState<DeckId | null>(null);
  const [histOpen, setHistOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [transType, setTransType] = useState<TransitionType>("equal_power");
  const [transDur, setTransDur] = useState(4);
  const [transMsg, setTransMsg] = useState<string | null>(null);
  const [tplName, setTplName] = useState<string>("");

  useEffect(() => { void loadTransitionsFromStore(); }, []);
  const [exportBits, setExportBits] = useState<16 | 24 | 32>(24);
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string>("Alle");
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [editingTagTrackId, setEditingTagTrackId] = useState<string | null>(null);
  /** Phase 1 Ecosystem: aufgeklappter Song-Objekt-Bereich pro Track. */
  const [editingSongId, setEditingSongId] = useState<string | null>(null);

  useEffect(() => {
    void loadSongsFromStore();
  }, []);
  const [, liveTick] = useState(0);

  useEffect(() => {
    if (folderRef.current) {
      folderRef.current.setAttribute("webkitdirectory", "");
      folderRef.current.setAttribute("directory", "");
    }
  }, []);

  useEffect(() => {
    if (!app.dj.playing) return;
    const id = window.setInterval(() => liveTick((n) => n + 1), 160);
    return () => window.clearInterval(id);
  }, [app.dj.playing]);

  const djSnap = liveDj.getSnapshot();
  const activeDeck = djSnap.activeDeck === "A" ? djSnap.deckA : djSnap.deckB;
  const refTrack = activeDeck.trackIndex >= 0 ? list[activeDeck.trackIndex] : list[0] ?? null;

  const queryResult = useMemo(
    () => runLibraryQuery(query, list, refTrack, app.songs),
    [query, list, refTrack, app.songs]
  );
  const duplicates = useMemo(() => findDuplicateTracks(list), [list]);

  const transitionAnalyses = useMemo(
    () => list.slice(0, -1).map((track, i) => analyzeTransitionPair(track, list[i + 1], app.mixPersonality, app.userMixPrefs)),
    [list, app.mixPersonality, app.userMixPrefs]
  );

  // Assist-DJ Vorschlag für das aktive Deck
  const assistSuggestion = activeDeck.trackIndex >= 0 && activeDeck.trackIndex < transitionAnalyses.length
    ? transitionAnalyses[activeDeck.trackIndex]
    : null;

  const filteredRows = queryResult.matchedIds
    .map((id) => ({ track: list.find((x) => x.id === id)!, origIdx: list.findIndex((x) => x.id === id) }))
    .filter(({ track }) => {
      if (!track) return false;
      if (onlyFavs && !track.favorite) return false;
      if (activeTag !== "Alle" && !(track.tags ?? []).includes(activeTag)) return false;
      return true;
    });

  const togglePool = (id: TransitionType) => {
    const has = cfg.enabledRandomPool.includes(id);
    const next = has ? cfg.enabledRandomPool.filter((x) => x !== id) : [...cfg.enabledRandomPool, id];
    if (next.length === 0) return;
    setMixConfig({ enabledRandomPool: next });
  };

  const learnedTop = topUserTransition(app.userMixPrefs);

  return (
    <div className="grid gap-4">
      <input ref={fileRef} type="file" multiple accept=".wav,.wave,.flac,.mp3,.ogg,.oga,.m4a,audio/*" className="hidden"
        onChange={(e) => { if (e.target.files?.length) void addFilesToPlaylist(e.target.files); e.currentTarget.value = ""; }} />
      <input ref={folderRef} type="file" multiple accept="audio/*" className="hidden"
        onChange={(e) => { if (e.target.files?.length) void addFilesToPlaylist(e.target.files); e.currentTarget.value = ""; }} />
      <input ref={backupRef} type="file" accept="application/json,.json" className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void f.text().then(importSongLibrary).catch(() => { /* Lesefehler → store-Toast */ });
          e.currentTarget.value = "";
        }} />

      {app.busy.active && (
        <Panel className="px-4 py-3"><ProgressBar fraction={app.busy.fraction} label={app.busy.label} /></Panel>
      )}

      {/* Feel-Based Control */}
      <FeelControlStrip />

      {/* ============================================================ */}
      {/* 1. LIVE DUAL-DECK DJ-PLAYER (AUTO-DJ vs. ASSIST-DJ)          */}
      {/* ============================================================ */}
      <Panel title={tr("Live Dual-Deck DJ-Player")} icon="headphones" tone="text-amber" term="live_auto_dj"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Term id="assist_dj" underline={false}>
              <Segmented small value={djSnap.autoDj ? "auto" : "assist"} onChange={(v) => djSetAutoDj(v === "auto")} options={[
                { id: "auto", label: "Auto-DJ" },
                { id: "assist", label: "Assist-DJ" },
              ]} />
            </Term>
            <button type="button" onClick={() => djSetLive432(!djSnap.liveTuneEnabled, cfg.targetA4Hz)}
              className={`num text-[10px] px-2 h-6 rounded border transition ${djSnap.liveTuneEnabled ? "bg-[#2e2512] border-amber text-amber font-semibold" : "bg-panel2 border-line text-mut"}`}>
              <Term id="live_432" underline={false}>Live {cfg.targetA4Hz.toFixed(0)} Hz {djSnap.liveTuneEnabled ? "AN" : "AUS"}</Term>
            </button>
            <button type="button" onClick={() => showSetAnalysis()}
              className="num text-[10px] px-2 h-6 rounded border transition bg-panel2 border-line text-mut hover:text-ink hover:border-amber"
              title="Energie-, BPM- und Harmonieverlauf dieses Sets aus gespeicherten Daten">
              Set-Analyse
            </button>
            <StereoVuMeter width={80} />
          </div>
        }>
        <div className="p-3.5 grid gap-3">
          {!djSnap.autoDj && assistSuggestion && (
            <div className="rounded-md border border-teal/50 bg-[#112826]/70 px-3 py-2 flex flex-wrap items-center gap-2 text-[11.5px]">
              <span className="num text-[10px] px-1.5 py-0.5 rounded bg-teal text-[#091f1d] font-bold">{tr("ASSIST-DJ")}</span>
              <span className="text-ink font-medium">{assistSuggestion.category} ({assistSuggestion.confidence} %)</span>
              <span className="text-mut flex-1 min-w-48">{assistSuggestion.reason}</span>
              <Btn kind="primary" onClick={djTriggerTransitionNow} disabled={djSnap.transitioning} className="h-7 text-[11px]"> {tr("Übergang jetzt ausführen →")} </Btn>
              <Btn kind="ghost" onClick={() => djStartLiveTransitionNow(4)} disabled={djSnap.transitioning}
                title="P6: rampenweise Crossfade-Übergang über 4 s (equal power), ohne Auto-DJ"
                className="h-7 text-[11px]">
                XF-Rampe 4 s
              </Btn>
            </div>
          )}

          <div className="grid gap-3 lg:grid-cols-[1fr_210px_1fr] items-stretch">
            <DeckPanel id="A" deck={djSnap.deckA} active={djSnap.activeDeck === "A"} accentColor="amber"
              cues={app.deckCues.A} grid={app.deckGrids.A}
              activeSong={songForDeck(djSnap.deckA.trackId)}
              onRequestPick={() => setPickerFor("A")}
              onDropTrack={(idx) => djLoadDeck("A", idx)}
              onShowInLibrary={() => {
                const pt = app.playlist.find((t) => t.id === djSnap.deckA.trackId);
                if (pt?.songId) { setSongContext(pt.songId); setViewMode("library"); }
              }} />
            <div className="rounded-lg border border-line bg-bg/90 p-3 flex flex-col justify-between gap-3">
              <div className="text-center">
                <div className="text-[9.5px] uppercase tracking-[0.16em] text-dim font-display font-semibold">{tr("Live-Steuerung")}</div>
                <div className="flex items-center justify-center gap-2 mt-2">
                  <Btn kind="ghost" onClick={djPrev} disabled={list.length === 0} title={tr("Vorheriger Track")}><Icon name="prev" size={14} /></Btn>
                  <button type="button" onClick={djTogglePlay} disabled={list.length === 0}
                    className="w-11 h-11 rounded-full bg-amber text-[#1a1206] flex items-center justify-center hover:brightness-110 active:scale-95 transition disabled:opacity-30 shadow-[0_2px_14px_rgba(255,180,84,0.3)]"
                    aria-label={djSnap.playing ? "Pause" : "DJ-Set abspielen"}>
                    <Icon name={djSnap.playing ? "pause" : "play"} size={18} />
                  </button>
                  <Btn kind="ghost" onClick={djNext} disabled={list.length === 0} title={tr("Nächster Track")}><Icon name="next" size={14} /></Btn>
                </div>
                <Btn kind="blue" disabled={list.length < 2 || djSnap.transitioning}
                  onClick={djTriggerTransitionNow} className="w-full justify-center mt-2.5 h-8 text-[11.5px]">
                  <Icon name="shuffle" size={12} /> {djSnap.transitioning ? `Übergang (${Math.round(djSnap.transitionProgress * 100)} %)` : "Übergang jetzt!"}
                </Btn>
              </div>
              <div className="grid gap-1">
                <div className="flex justify-between text-[10px] num">
                  <span className="text-amber font-semibold">{tr("DECK A")}</span>
                  <span className="text-mut"><Term id="crossfader">{tr("Crossfader")}</Term></span>
                  <span className="text-teal font-semibold">{tr("DECK B")}</span>
                </div>
                <input type="range" className="fader amber" min={0} max={1} step={0.01}
                  value={djSnap.crossfader} onChange={(e) => djSetCrossfader(parseFloat(e.target.value))}
                  aria-label={tr("DJ Crossfader")} />
              </div>
              <div className="flex items-center justify-center gap-1.5 text-[10px]">
                <button type="button" onClick={() => djSetShuffle(!djSnap.shuffle)}
                  className={`px-2 py-1 rounded border transition ${djSnap.shuffle ? "border-amber text-amber bg-panel3" : "border-line text-dim hover:text-ink"}`}> {tr("Shuffle")} </button>
                <span className="num text-dim">
                  {djSnap.transitioning ? djSnap.transitionType : djSnap.autoDj ? "Auto-Mix aktiv" : "Assist aktiv"}
                </span>
              </div>
            </div>
            <DeckPanel id="B" deck={djSnap.deckB} active={djSnap.activeDeck === "B"} accentColor="teal"
              cues={app.deckCues.B} grid={app.deckGrids.B}
              activeSong={songForDeck(djSnap.deckB.trackId)}
              onRequestPick={() => setPickerFor("B")}
              onDropTrack={(idx) => djLoadDeck("B", idx)}
              onShowInLibrary={() => {
                const pt = app.playlist.find((t) => t.id === djSnap.deckB.trackId);
                if (pt?.songId) { setSongContext(pt.songId); setViewMode("library"); }
              }} />
          </div>
        </div>
      </Panel>

      {pickerFor && (
        <TrackPicker target={pickerFor} tracks={list}
          onPick={(idx) => { djLoadDeck(pickerFor, idx); setPickerFor(null); }}
          onClose={() => setPickerFor(null)} />
      )}

      {/* ============================================================ */}
      {/* 2. MUSCAL MIX INTELLIGENCE: PERSÖNLICHKEIT & DRAMATURGIE     */}
      {/* ============================================================ */}
      {/* Konsolidierung: Übergangsobjekte – Fakten statt „gut/schlecht“ */}
      <Panel title="Übergangsobjekte (A → B)" right={
        <div className="flex items-center gap-2">
          <select value={transType} onChange={(e) => setTransType(e.target.value as TransitionType)}
            className="bg-bg border border-line rounded px-1.5 py-1 text-[10.5px] text-ink">
            {TRANSITION_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <label className="num text-[10.5px] text-mut flex items-center gap-1">
            {transDur.toFixed(1)} s
            <input type="range" min={1} max={12} step={0.5} value={transDur}
              onChange={(e) => setTransDur(Number(e.target.value))} className="w-24" />
          </label>
          <Btn kind="primary" className="h-7 text-[11px]"
            onClick={() => {
              const ok = saveTransitionFromDecks(transType, transDur);
              setTransMsg(ok ? "gespeichert" : "beide Decks brauchen einen Track");
              window.setTimeout(() => setTransMsg(null), 2000);
            }}>
            Übergang speichern
          </Btn>
          {transMsg && <span className="num text-[10px] text-teal">{transMsg}</span>}
          <Btn kind="default" className="h-7 text-[11px]"
            onClick={() => { const n = `Vorlage ${new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`; saveTransitionTemplate(n); }}
            title="Aktuelles Übergangs-Rezept (Dauer/Typ) als Vorlage speichern">
            Als Vorlage
          </Btn>
          {getTransitionTemplates().length > 0 && (
            <select value={tplName} onChange={(e) => setTplName(e.target.value)}
              className="num text-[10px] h-7 bg-panel2 border border-line rounded px-1 text-mut"
              aria-label="Gespeicherte Übergangs-Vorlagen">
              <option value="">Vorlage wählen…</option>
              {getTransitionTemplates().map((t) => (
                <option key={t.name} value={t.name}>{t.name} ({t.durSec}s)</option>
              ))}
            </select>
          )}
          {tplName && (
            <Btn kind="primary" className="h-7 text-[11px]"
              onClick={() => { if (!startFromTransitionTemplate(tplName)) setTplName(""); }}
              title="Vorlage laden und als echten Übergang starten">
              ▶ Vorlage „{tplName}“ starten
            </Btn>
          )}
        </div>
      }>
        <div className="px-3.5 pb-3">
          {app.transitions.length === 0 ? (
            <p className="text-[11px] text-dim">
              Noch keine Übergänge gespeichert. Positionen/BPM/Tonart beider Decks werden als
              Fakten archiviert – ohne Qualitätsbehauptung.
            </p>
          ) : (
            <ul className="grid gap-1">
              {app.transitions.slice(0, 8).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2 border-t border-line/50 pt-1 text-[11px]">
                  <span className="text-ink truncate max-w-48" title={t.fromTrackName}>{t.fromTrackName}</span>
                  <span className="text-dim">→</span>
                  <span className="text-ink truncate max-w-48" title={t.toTrackName}>{t.toTrackName}</span>
                  <span className="num text-[10px] px-1.5 py-0.5 rounded border border-line text-mut">
                    {TRANSITION_TYPES.find((x) => x.id === t.type)?.short ?? t.type}
                  </span>
                  <span className="num text-[10px] text-dim">
                    Δ{Math.abs(t.bpmTo - t.bpmFrom).toFixed(1)} BPM
                    {t.keyFrom && t.keyTo && (
                      <> · Key {t.keyFrom}→{t.keyTo}
                        {t.keyDistance != null ? ` (Δ${t.keyDistance})` : ""}
                      </>
                    )}
                    · {t.fromSec.toFixed(0)}s→{t.toSec.toFixed(0)}s · {t.durSec.toFixed(1)} s
                  </span>
                  <span className="ml-auto flex gap-1.5">
                    <button type="button" disabled={djSnap.transitioning}
                      onClick={() => djStartLiveTransitionNow(t.durSec, t.type)}
                      title="Diesen Übergang jetzt als XF-Rampe ausführen"
                      className="num text-[10px] px-1.5 py-0.5 rounded border border-line text-mut hover:text-ink disabled:opacity-40">
                      Anwenden
                    </button>
                    <button type="button" onClick={() => deleteTransition(t.id)}
                      aria-label="Übergang löschen"
                      className="num text-[10px] px-1.5 py-0.5 rounded border border-line text-mut hover:text-red">
                      ×
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
      <Panel title={tr("MUSCAL Mix Intelligence – Persönlichkeit & Dramaturgie")} icon="zap" tone="text-teal" term="mix_personality"
        right={
          <div className="flex items-center gap-2 text-[10px]">
            {app.userMixPrefs.totalEdits > 0 && (
              <span className="num px-2 py-0.5 rounded border border-line bg-panel2 text-mut flex items-center gap-1.5">
                Lernprofil ({app.userMixPrefs.totalEdits}×): {learnedTop ?? "–"} · Ø {app.userMixPrefs.avgSec.toFixed(1)} s
                <button type="button" onClick={resetLearnedMixProfile} className="text-dim hover:text-rd" title={tr("Gelerntes Mixprofil zurücksetzen")}>×</button>
              </span>
            )}
          </div>
        }>
        <div className="p-3.5 grid gap-3">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-1.5">
            {MIX_PERSONALITIES.map((p) => {
              const active = app.mixPersonality === p.id;
              return (
                <Tip key={p.id} title={p.name} short={p.tagline} detail={`${p.description} · Standard ${p.defaultSec} s`} underline={false}>
                  <button type="button" onClick={() => applyMixPersonality(p.id as MixPersonalityId)}
                    className={`w-full text-left rounded-md border px-2.5 py-2 transition ${
                      active ? "border-teal bg-[#112826] text-teal" : "border-line bg-panel2 text-mut hover:text-ink"
                    }`}>
                    <div className="font-display font-semibold text-[11px] leading-tight">{p.name}</div>
                    <div className="num text-[9px] text-dim mt-0.5">{p.defaultSec} s · {p.defaultArc}</div>
                  </button>
                </Tip>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line/60">
            <span className="text-[11px] text-mut"><Term id="dramaturgy">{tr("Spannungsbogen")}</Term>:</span>
            {DRAMATURGY_ARCS.map((arc) => (
              <button key={arc.id} type="button" onClick={() => applyDramaturgy(arc.id)}
                className={`text-[11px] px-2.5 h-7 rounded border transition ${
                  app.dramaturgyArc === arc.id ? "border-amber bg-[#2e2512] text-amber font-semibold" : "border-line bg-bg text-mut hover:text-ink"
                }`}>
                {arc.name}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {/* ============================================================ */}
      {/* 3. BIBLIOTHEK ↔ MIX-KOMPOSITIONSANSICHT                      */}
      {/* ============================================================ */}
      <Panel title={`Playlist & Mix-Komposition (${list.length} Tracks)`} icon="list" tone="text-ink"
        right={
          <div className="flex flex-wrap items-center gap-1.5">
            <Segmented small value={viewMode} onChange={(v) => setViewMode(v as "library" | "composition")} options={[
              { id: "composition", label: "Mix-Komposition" },
              { id: "library", label: "Bibliothek & Suche" },
            ]} />
            <Btn kind="ghost" disabled={!app.canUndoPlaylist} onClick={undoPlaylist} title={tr("Rückgängig")}>{tr("Undo")}</Btn>
            <Btn kind="ghost" disabled={!app.canRedoPlaylist} onClick={redoPlaylist} title={tr("Wiederherstellen")}>{tr("Redo")}</Btn>
            <Btn kind="primary" onClick={() => folderRef.current?.click()}><Icon name="folder" size={12} /> {tr("Ordner")}</Btn>
            <Btn onClick={() => fileRef.current?.click()}><Icon name="upload" size={12} /> {tr("Dateien")}</Btn>
            <Btn onClick={addCurrentTrackToPlaylist} disabled={!app.track}><Icon name="plus" size={12} /> {tr("Studio-Track")}</Btn>
            <Btn kind="blue" onClick={() => void addDemoSetToPlaylist()} disabled={app.busy.active}><Icon name="zap" size={12} /> {tr("3-Track Demo")}</Btn>
            <Btn onClick={exportSongLibrary} title="Alle Songs als JSON sichern (ohne Audio)"
              className="ml-auto"><Icon name="download" size={12} /> Song-Backup</Btn>
            <Btn onClick={() => backupRef.current?.click()}
              title="Song-Backup wiederherstellen (Merge schützt eigene Änderungen)">
              <Icon name="upload" size={12} /> Restore
            </Btn>
          </div>
        }>

        {list.length === 0 ? (
          <div className="px-6 py-10 text-center text-mut text-[12.5px]"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files?.length) void addFilesToPlaylist(e.dataTransfer.files); }}>
            <Icon name="headphones" size={26} className="mx-auto mb-2 text-dim" />
            <p className="text-ink font-medium">{tr("Lade deinen lokalen Musik-Ordner oder starte das 3-Track Demo-Set")}</p>
            <p className="mt-1 text-[11.5px]">{tr("MUSCAL analysiert einmalig BPM, Camelot, Energie, Mood, Kammerton A4, Hot-Cues & ID3-Metadaten.")}</p>
          </div>
        ) : viewMode === "composition" ? (
          /* ---------------- MIX-KOMPOSITIONSANSICHT ---------------- */
          <div className="p-3.5 grid gap-3">
            <DramaturgyChart
              energies={list.map((t) => t.energy ?? 0.5)}
              labels={list.map((t) => t.name.replace(/\.[^.]+$/, ""))}
              arcId={app.dramaturgyArc}
            />
            <div className="grid gap-2">
              {list.map((row, i) => {
                const ta = i < transitionAnalyses.length ? transitionAnalyses[i] : null;
                const isOnA = djSnap.deckA.trackId === row.id && djSnap.deckA.playing;
                const isOnB = djSnap.deckB.trackId === row.id && djSnap.deckB.playing;
                return (
                  <div key={row.id} className="grid gap-1.5">
                    <div className={`rounded-lg border px-3 py-2 flex flex-wrap items-center gap-3 ${isOnA || isOnB ? "border-amber2 bg-panel3/60" : "border-line bg-panel2/80"}`}>
                      <button type="button" draggable onDragStart={(e) => e.dataTransfer.setData("text/muscal-track-index", String(i))}
                        onClick={() => djPlayTrack(i)}
                        className="w-7 h-7 rounded-full bg-amber text-[#1a1206] flex items-center justify-center shrink-0 hover:brightness-110">
                        <Icon name="play" size={11} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-[12.5px] font-semibold text-ink truncate">{i + 1}. {row.name}</div>
                        <div className="num text-[10px] text-mut flex flex-wrap gap-x-2">
                          <span>{row.artist || "Lokal"}</span>·
                          <span>{fmtTimeShort(row.duration)}</span>·
                          <span>{row.bpm} BPM</span>·
                          <span className="text-teal">{row.camelot.code} ({row.keyName} {row.keyMode})</span>·
                          <span>Energie {Math.round((row.energy ?? 0.5) * 100)} %</span>·
                          <span>{row.mood ?? "–"}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Btn kind="ghost" onClick={() => loadLibraryTrackIntoStudio(row.id)}>{tr("Mastern")}</Btn>
                        <Btn kind="ghost" onClick={() => exportSingleLibraryTrackWav(row.id)} title={tr("Einzeltrack als WAV exportieren")}>{tr("WAV")}</Btn>
                        <Btn kind="ghost" disabled={i === 0} onClick={() => movePlaylistTrack(i, -1)}><Icon name="up" size={12} /></Btn>
                        <Btn kind="ghost" disabled={i === list.length - 1} onClick={() => movePlaylistTrack(i, 1)}><Icon name="down" size={12} /></Btn>
                        <Btn kind="ghost" onClick={() => removePlaylistTrack(row.id)}><Icon name="trash" size={12} /></Btn>
                      </div>
                    </div>

                    {/* Erklärbare Übergangs-Karte zwischen Track i und i+1 */}
                    {ta && (
                      <div className="ml-6 mr-2 rounded-md border border-line2/70 bg-bg/90 px-3 py-2 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className={`num text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${
                          ta.confidence >= 70 ? "border-[#2c6b49] bg-[#12291e] text-grn"
                            : ta.confidence >= 45 ? "border-[#6e5a24] bg-[#2e2512] text-amber"
                            : "border-[#77303a] bg-[#321a1e] text-rd"
                        }`}>
                          {ta.confidence} % Match
                        </span>
                        <span className="font-display text-[10.5px] font-semibold text-teal">{ta.category}</span>
                        <select value={row.transitionOut}
                          onChange={(e) => updatePlaylistTrack(row.id, { transitionOut: e.target.value as TransitionType })}
                          className="bg-panel2 border border-line2 rounded px-1.5 h-6 text-[10.5px] text-amber">
                          {TRANSITION_TYPES.map((opt) => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
                        </select>
                        <input type="number" min={1} max={24} step={0.5} value={row.transitionSec}
                          onChange={(e) => updatePlaylistTrack(row.id, { transitionSec: Math.max(1, Math.min(24, parseFloat(e.target.value) || 6)) })}
                          className="num bg-panel2 border border-line2 rounded px-1.5 h-6 w-14 text-[10.5px] text-ink" />
                        <span className="text-[10px] text-dim">s</span>
                        <button type="button" onClick={() => recalculateTransitionAt(i)}
                          className="text-[10px] px-2 h-6 rounded border border-line bg-panel2 text-mut hover:text-teal hover:border-teal transition"
                          title={tr("Berechnet nur diesen einzelnen Übergang anhand Persönlichkeit & Lernprofil neu")}> {tr("Neu berechnen")} </button>
                        <button type="button" onClick={() => exportSingleTransitionWav(i)}
                          className="text-[10px] px-2 h-6 rounded border border-line bg-panel2 text-mut hover:text-ink transition ml-auto"
                          title={tr("Exportiert genau dieses Übergangssegment separat als 24-bit WAV")}> {tr("Übergang WAV")} </button>
                        <p className="w-full text-[10.5px] text-mut leading-snug mt-0.5">{ta.reason}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* ---------------- BIBLIOTHEKSANSICHT MIT SPRACHSUCHE ---------------- */
          <div>
            <div className="p-3 border-b border-line bg-panel2/50 grid gap-2">
              <div className="flex flex-wrap gap-2">
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr("Regelbasierte Bibliothekssuche (z. B. „dunkel & hypnotisch“, „45 min langsamer Einstieg“, „harmonisch passend“) …")}
                  className="flex-1 min-w-56 bg-bg border border-line2 rounded px-3 h-8 text-[12px] placeholder:text-dim" />
                {query.trim() && queryResult.matchedIds.length > 0 && (
                  <Btn kind="blue" onClick={() => applyOrderedIds(queryResult.matchedIds)}>{tr("Ergebnis als Queue")}</Btn>
                )}
                <button type="button" onClick={() => setOnlyFavs(!onlyFavs)}
                  className={`px-2.5 h-8 rounded border text-[11px] flex items-center gap-1 ${onlyFavs ? "border-amber bg-[#2e2512] text-amber" : "border-line bg-bg text-mut"}`}>
                  <Icon name="star" size={11} /> {tr("Favoriten")} </button>
                {duplicates.length > 0 && (
                  <Btn kind="danger" onClick={mergeDuplicateTracksAction}>
                    {duplicates.length} Duplikat-Gruppe(n) bereinigen
                  </Btn>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1 text-[10px]">
                <span className="text-dim mr-1">{tr("Beispiele:")}</span>
                {QUERY_EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => setQuery(ex)}
                    className="px-2 py-0.5 rounded-full border border-line bg-bg text-mut hover:text-teal hover:border-teal transition">
                    „{ex}“
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1 text-[10px]">
                <span className="text-dim mr-1">{tr("Tags:")}</span>
                {["Alle", ...QUICK_TAGS].map((tag) => (
                  <button key={tag} type="button" onClick={() => setActiveTag(tag)}
                    className={`px-2 py-0.5 rounded border transition ${activeTag === tag ? "border-amber bg-[#2e2512] text-amber font-semibold" : "border-line bg-bg text-dim hover:text-mut"}`}>
                    {tag}
                  </button>
                ))}
              </div>
              {query.trim() && (
                <div className="text-[10.5px] text-teal bg-bg/70 border border-line rounded px-2.5 py-1.5 flex flex-wrap gap-2">
                  <span>{queryResult.summary}</span>
                  {queryResult.appliedRules.map((r, i) => <span key={i} className="num text-mut">• {r}</span>)}
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11.5px]">
                <thead>
                  <tr className="text-mut text-[9.5px] uppercase tracking-[0.12em] bg-panel2/60">
                    <th className="text-left px-3 py-2">{tr("Play")}</th>
                    <th className="text-left px-2 py-2">{tr("Titel / Interpret / Tags")}</th>
                    <th className="text-right px-2 py-2"><Term id="bpm">{tr("BPM")}</Term></th>
                    <th className="text-center px-2 py-2"><Term id="camelot">{tr("Key")}</Term></th>
                    <th className="text-right px-2 py-2">{tr("Energie")}</th>
                    <th className="text-center px-2 py-2">{tr("Sterne")}</th>
                    <th className="text-right px-2 py-2"><Term id="concert_pitch">{tr("Ist A4")}</Term></th>
                    <th className="text-right px-3 py-2">{tr("Aktionen")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map(({ track, origIdx }) => {
                    const next = list[origIdx + 1];
                    const harmDist = next ? camelotDistance(track.camelot, next.camelot) : null;
                    const srcA4 = track.tuningConfidence >= 0.25 ? track.detectedA4Hz : 440;
                    const ct = centsFromRatio(cfg.autoTuneEnabled ? cfg.targetA4Hz / srcA4 : 1);
                    const song = track.songId ? app.songs.find((x) => x.id === track.songId) : undefined;
                    const activeTab = song && app.songContext.songId === song.id
                      ? app.songContext.tab
                      : tabForSong(app.songTabs, song?.id);
                    const openSongDetails = () => {
                      if (editingSongId === track.id) { setEditingSongId(null); return; }
                      setEditingSongId(track.id);
                      setSongContext(track.songId ?? `file:${track.name}`, undefined);
                      if (!song) {
                        // Legacy-Track ohne songId: anhand Dateiname verknüpfen (ehrlich: weniger stabil)
                        void upsertSongsForTracks([track], [`file:${track.name}`]);
                      }
                    };
                    return (
                      <>
                      <tr key={track.id} className="border-t border-line/60 hover:bg-panel2/40 align-top">
                        <td className="px-3 py-2 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <button type="button" draggable onDragStart={(e) => e.dataTransfer.setData("text/muscal-track-index", String(origIdx))}
                              onClick={() => djPlayTrack(origIdx)}
                              className="w-7 h-7 rounded-full bg-bg border border-line2 text-mut hover:text-amber hover:border-amber flex items-center justify-center">
                              <Icon name="play" size={11} />
                            </button>
                            <button type="button" onClick={() => toggleFavoriteTrack(track.id)}
                              className={`p-1 ${track.favorite ? "text-amber" : "text-dim hover:text-mut"}`}>
                              <Icon name="star" size={12} />
                            </button>
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <div className="text-ink font-medium">{track.name}</div>
                          <div className="num text-[10px] text-dim">
                            {track.artist || "Lokal"}{track.genre ? ` · ${track.genre}` : ""}{track.year ? ` (${track.year})` : ""} · {fmtTimeShort(track.duration)} · {track.playCount ?? 0}× gespielt
                          </div>
                          {query.trim() && queryResult.reasons[track.id] && (
                            <div className="text-[9.5px] text-teal mt-0.5">Begründung: {queryResult.reasons[track.id]}</div>
                          )}
                          <div className="flex flex-wrap gap-1 mt-1">
                            {(track.tags ?? []).map((t) => (
                              <span key={t} className="text-[9px] px-1.5 py-px rounded bg-panel3 border border-line text-mut">{t}</span>
                            ))}
                            <button type="button" onClick={() => setEditingTagTrackId(editingTagTrackId === track.id ? null : track.id)}
                              className="text-[9px] px-1.5 py-px rounded border border-dashed border-line2 text-dim hover:text-ink">{tr("+ Tag")}</button>
                            {track.masterStatus && (
                              <span className="text-[9px] px-1.5 py-px rounded bg-grn/12 border border-grn/40 text-grn num"
                                title={`${tr("Gemastert")}: ${new Date(track.masterStatus.at).toLocaleString()} · ${track.masterStatus.profile} · QA ${track.masterStatus.qaStatus}`}>
                                {tr("gemastert")} · {track.masterStatus.lufs.toFixed(1)} LUFS
                              </span>
                            )}
                          </div>
                          {editingTagTrackId === track.id && (
                            <div className="flex flex-wrap gap-1 mt-1.5 bg-bg border border-line rounded p-1.5">
                              {QUICK_TAGS.map((tg) => {
                                const has = (track.tags ?? []).includes(tg);
                                return (
                                  <button key={tg} type="button" onClick={() => toggleTrackTag(track.id, tg)}
                                    className={`text-[9.5px] px-1.5 py-0.5 rounded border ${has ? "border-teal text-teal bg-[#142c2a]" : "border-line text-mut"}`}>
                                    {tg}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right num">{track.bpm}</td>
                        <td className="px-2 py-2 text-center">
                          <span className={`num text-[10px] px-1.5 py-0.5 rounded border ${
                            harmDist === null ? "border-line text-mut" : harmDist <= 1 ? "border-[#2c6b49] text-grn" : "border-[#6e5a24] text-amber"
                          }`}>{track.camelot.code}</span>
                        </td>
                        <td className="px-2 py-2 text-right num text-mut">{Math.round((track.energy ?? 0.5) * 100)} %</td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          {[1, 2, 3, 4, 5].map((st) => (
                            <button key={st} type="button" onClick={() => setTrackRating(track.id, st === track.rating ? 0 : st)}
                              className={`text-[11px] px-px ${(track.rating ?? 0) >= st ? "text-amber" : "text-dim/40 hover:text-mut"}`}>★</button>
                          ))}
                        </td>
                        <td className="px-2 py-2 text-right num">
                          <div>{srcA4.toFixed(1)} Hz</div>
                          <div className="text-[9px] text-teal">{ct >= 0 ? "+" : ""}{ct.toFixed(1)} ct</div>
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <Btn kind="ghost" onClick={openSongDetails}
                            title="Song-Objekt: Metadaten, Abschnitte, Cues, Historie">
                            <Icon name="note" size={12} /> Song
                          </Btn>
                          <Btn kind="ghost" onClick={() => loadLibraryTrackIntoStudio(track.id)}>{tr("Studio")}</Btn>
                          <Btn kind="ghost" onClick={() => exportSingleLibraryTrackWav(track.id)}>{tr("WAV")}</Btn>
                          <Btn kind="ghost" onClick={() => removePlaylistTrack(track.id)}><Icon name="trash" size={12} /></Btn>
                        </td>
                      </tr>
                      {editingSongId === track.id && (
                        <tr key={`${track.id}-song`} className="border-t border-line/40 bg-bg/70">
                          <td colSpan={8} className="px-3 py-2.5">
                            {!song ? (
                              <span className="text-[10.5px] text-mut">Song-Objekt wird angelegt … (Dateiname als Wiedererkennung)</span>
                            ) : (
                              <>
                              <div className="flex flex-wrap gap-1 border-b border-line pb-1.5 mb-1">
                                {SONG_CONTEXT_TABS.map((t) => {
                                  const isActive = activeTab === t.id;
                                  return (
                                    <button key={t.id} type="button"
                                      onClick={() => {
                                        setSongContext(song.id, t.id);
                                        const def = tabDef(t.id);
                                        if (def.page && def.page !== "playlist") {
                                          setPage(def.page as Parameters<typeof setPage>[0]);
                                        }
                                      }}
                                      title={tabDef(t.id).plannedFor ? `kommt in ${tabDef(t.id).plannedFor}` : t.label}
                                      className={`num text-[10px] px-2 py-1 rounded-t border-b-2 transition ${isActive ? "border-teal text-ink bg-[#0e2b28]" : "border-transparent text-mut hover:text-ink"}`}>
                                      {t.label}{tabDef(t.id).plannedFor ? " ·" : ""}
                                    </button>
                                  );
                                })}
                              </div>
                              {activeTab === "uebersicht" && (
                                <div className="grid gap-2">
                                <div className="flex flex-wrap items-center gap-3">
                                  <span className="text-[9.5px] text-dim uppercase tracking-wider">Song-Objekt</span>
                                  <label className="flex items-center gap-1 text-[9.5px] text-dim">Titel
                                    <input key={`t-${song.id}-${song.meta.title}`} defaultValue={song.meta.title}
                                      aria-label="Songtitel" onBlur={(e) => upsertSongLocal(updateSongMeta(song, { title: e.target.value }))}
                                      className="bg-transparent border-b border-line focus:border-teal outline-none w-40 text-[10.5px] text-ink" />
                                  </label>
                                  <label className="flex items-center gap-1 text-[9.5px] text-dim">Interpret
                                    <input key={`a-${song.id}-${song.meta.artist}`} defaultValue={song.meta.artist}
                                      aria-label="Interpret" onBlur={(e) => upsertSongLocal(updateSongMeta(song, { artist: e.target.value }))}
                                      className="bg-transparent border-b border-line focus:border-teal outline-none w-28 text-[10.5px] text-ink" />
                                  </label>
                                  <label className="flex items-center gap-1 text-[9.5px] text-dim">Album
                                    <input key={`al-${song.id}-${song.meta.album}`} defaultValue={song.meta.album}
                                      aria-label="Album" onBlur={(e) => upsertSongLocal(updateSongMeta(song, { album: e.target.value }))}
                                      className="bg-transparent border-b border-line focus:border-teal outline-none w-28 text-[10.5px] text-ink" />
                                  </label>
                                  <label className="flex items-center gap-1 text-[9.5px] text-dim">Genre
                                    <input key={`g-${song.id}-${song.meta.genre}`} defaultValue={song.meta.genre}
                                      aria-label="Genre" onBlur={(e) => upsertSongLocal(updateSongMeta(song, { genre: e.target.value }))}
                                      className="bg-transparent border-b border-line focus:border-teal outline-none w-24 text-[10.5px] text-ink" />
                                      <span className="flex items-center gap-1 ml-2">
                                        <button type="button" title="Arbeitsstand als Snapshot sichern (P1.4)"
                                          onClick={() => snapshotSongById(song.id)}
                                          className="num text-[9px] px-1.5 py-0.5 rounded border border-line text-mut hover:text-amber hover:border-amber">
                                          Snapshot
                                        </button>
                                        {song.versions && song.versions.length > 0 && (
                                          <button type="button" title={`Letzten Snapshot wiederherstellen (${song.versions.length} vorhanden)`}
                                            onClick={() => restoreSongSnapshotById(song.id, (song.versions ?? []).length - 1)}
                                            className="num text-[9px] px-1.5 py-0.5 rounded border border-line text-mut hover:text-teal hover:border-teal">
                                            ↩ {song.versions.length}
                                          </button>
                                        )}
                                      </span>
                                  </label>
                                  <span className="num text-[9.5px] text-dim">
                                    {song.analysis
                                      ? `${song.analysis.bpm} BPM · ${song.analysis.camelot ?? "—"}${song.analysis.confidence != null ? ` · K ${Math.round(song.analysis.confidence * 100)} %` : ""}`
                                      : "keine Analyse gespeichert"}
                                  </span>
                                  <span className="text-[9px] text-teal">gespeichert ✓</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[9.5px] text-dim uppercase tracking-wider">Abschnitte:</span>
                                  {song.sections.length === 0 && (
                                    <span className="text-[10px] opacity-60">keine – manuell anlegen (Auto-Erkennung mit Konfidenz folgt in P3)</span>
                                  )}
                                  {song.sections.map((sec) => (
                                    <span key={sec.id} className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-0.5">
                                      <input key={`${sec.id}-${sec.label}`} defaultValue={sec.label}
                                        aria-label="Abschnittsname"
                                        onBlur={(e) => upsertSongLocal(renameSongSection(song, sec.id, e.target.value))}
                                        className="num bg-transparent outline-none w-24 text-[10px] text-ink" />
                                      <span className="num text-[9px] text-dim">
                                        {Math.round(sec.startSec)}–{Math.round(sec.endSec)}s{sec.confidence != null ? ` · ${Math.round(sec.confidence * 100)}%` : ""}
                                      </span>
                                      <button type="button" aria-label="Abschnitt löschen"
                                        onClick={() => upsertSongLocal(removeSongSection(song, sec.id))}
                                        className="text-dim hover:text-red"><Icon name="trash" size={9} /></button>
                                    </span>
                                  ))}
                                  <button type="button"
                                    onClick={() => upsertSongLocal(addSongSection(song, {
                                      startSec: Math.max(0, playTime), endSec: Math.max(0, playTime) + 8, origin: "manual",
                                    }))}
                                    className="text-[9.5px] px-1.5 py-0.5 rounded border border-dashed border-line2 text-dim hover:text-ink">
                                    ＋ Abschnitt @{Math.round(playTime)}s
                                  </button>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[9.5px] text-dim uppercase tracking-wider">Cues:</span>
                                  {song.cues.map((c) => (
                                    <span key={c.id} className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-0.5">
                                      <span className="num text-[10px] text-ink">{c.label}</span>
                                      <span className="num text-[9px] text-dim">{c.sec.toFixed(1)}s · {c.origin}</span>
                                      <button type="button" aria-label="Cue entfernen"
                                        onClick={() => upsertSongLocal(removeSongCue(song, c.id))}
                                        className="text-dim hover:text-red"><Icon name="trash" size={9} /></button>
                                    </span>
                                  ))}
                                  <button type="button"
                                    onClick={() => upsertSongLocal(addSongCue(song, { sec: Math.max(0, playTime), origin: "custom" }))}
                                    className="text-[9.5px] px-1.5 py-0.5 rounded border border-dashed border-line2 text-dim hover:text-ink">
                                    ＋ Cue @{Math.round(playTime)}s
                                  </button>
                                </div>
                                {song.chords && song.chords.length > 0 && (
                                  <div className="text-[9.5px] text-dim mt-1.5" title="Akkordfolge aus der Analyse (B-Klasse)">
                                    Akkorde: <span className="text-mut">
                                      {song.chords.slice(0, 12).map((c) => c.label).join(" – ")}
                                      {song.chords.length > 12 ? " …" : ""}
                                    </span>
                                  </div>
                                )}
                                {/* Konsolidierung: persönliche Notizen (C-Klasse) */}
                                <div className="mt-1.5">
                                  <div className="text-[9.5px] text-dim uppercase tracking-wider mb-1">Notizen</div>
                                  {(song.notes ?? []).length > 0 && (
                                    <ul className="grid gap-0.5 mb-1">
                                      {(song.notes ?? []).map((n) => (
                                        <li key={n.id} className="flex items-start gap-2 text-[10.5px]">
                                          <span className="text-mut flex-1">
                                            {n.sec != null && (
                                              <span className="num text-dim mr-1">@{Math.round(n.sec)}s</span>
                                            )}
                                            {n.text}
                                          </span>
                                          <button type="button" aria-label="Notiz entfernen"
                                            onClick={() => upsertSongLocal(removeSongNote(song, n.id))}
                                            className="text-[10px] px-1 text-dim hover:text-red">×</button>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  <div className="flex gap-1.5">
                                    <input value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && noteDraft.trim()) {
                                          upsertSongLocal(addSongNote(song, noteDraft, Math.round(playTime)));
                                          setNoteDraft("");
                                        }
                                      }}
                                      placeholder={`Notiz (optional @ ${Math.round(playTime)}s)`}
                                      className="flex-1 bg-bg border border-line rounded px-1.5 py-1 text-[10.5px] text-ink placeholder:text-dim" />
                                    <button type="button" disabled={!noteDraft.trim()}
                                      onClick={() => {
                                        upsertSongLocal(addSongNote(song, noteDraft, Math.round(playTime)));
                                        setNoteDraft("");
                                      }}
                                      className="num text-[10px] px-2 py-1 rounded border border-line bg-bg text-mut hover:text-ink disabled:opacity-40">
                                      + Notiz
                                    </button>
                                  </div>
                                </div>
                                <div className="text-[9.5px] text-dim mt-1.5">
                                  <button type="button" onClick={() => setHistOpen(!histOpen)}
                                    className="underline decoration-dotted hover:text-ink">
                                    Historie ({song.history.length} Einträge)
                                  </button>
                                  {!histOpen && (
                                    <span className="ml-1">· zuletzt: {song.history.at(-1)?.what ?? "—"}</span>
                                  )}
                                  {histOpen && (
                                    <ul className="mt-1 grid gap-0.5 max-h-40 overflow-y-auto pr-1">
                                      {[...song.history].reverse().map((h, i) => (
                                        <li key={`${h.at}-${i}`} className="flex gap-2 border-t border-line/40 pt-0.5">
                                          <span className="num text-[9px] text-dim shrink-0">
                                            {new Date(h.at).toLocaleString("de-DE")}
                                          </span>
                                          <span className="text-mut flex-1">{h.what}</span>
                                          <span className={`text-[9px] shrink-0 ${h.by === "system" ? "text-teal" : "text-dim"}`}>
                                            {h.by === "system" ? "System" : "Nutzer"}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            )}
                            {activeTab !== "uebersicht" && (
                              <div className="grid gap-2 text-[10.5px]">
                                {activeTab === "ueben" && (
                                  <span className="text-mut">
                                    Nachspielen kommt mit P4: Songabschnitt abspielen, MIDI mitlaufen lassen,
                                    Loop-Bereich und Tempo-Rampe. Der Songkontext bleibt gemerkt.
                                  </span>
                                )}
                                {activeTab === "analyse" && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-mut">BPM, Tonart, Songstruktur und Spektrum des Songs prüfen.</span>
                                    <Btn kind="ghost" onClick={() => setPage("analyse")}>Audio-Analyse öffnen</Btn>
                                  </div>
                                )}
                                {activeTab === "midi" && (
                                  <div className="grid gap-1">
                                    <span className="text-mut">
                                      Verknüpfte Patterns: {song.midiRefs.length === 0 ? "noch keine – im Composer verknüpfen." : ""}
                                    </span>
                                    {song.midiRefs.map((r, i) => (
                                      <span key={`${r.patternId}-${r.versionIdx}-${i}`} className="num text-[10px] text-ink">
                                        {r.patternId} · v{r.versionIdx + 1} · ab {r.offsetSec}s
                                      </span>
                                    ))}
                                    <div>
                                      <Btn kind="ghost" onClick={() => setPage("creative")}>Composer öffnen</Btn>
                                    </div>
                                  </div>
                                )}
                                {activeTab === "jam" && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-mut">Akkord-Engine, Progressionen und Jam-Loop für diesen Song.</span>
                                    <Btn kind="ghost" onClick={() => setPage("jam")}>Jam öffnen</Btn>
                                  </div>
                                )}
                                {activeTab === "composer" && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-mut">Loops, Takes, Patterns und Arrangement – getrennte Pattern-Bibliothek.</span>
                                    <Btn kind="ghost" onClick={() => setPage("creative")}>Composer öffnen</Btn>
                                  </div>
                                )}
                                {activeTab === "dj" && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-mut">Track in Deck A laden und mischen.</span>
                                    <Btn kind="ghost" onClick={() => djPlayTrack(origIdx)}>
                                      <Icon name="play" size={11} /> In Deck A spielen
                                    </Btn>
                                  </div>
                                )}
                                {activeTab === "lernen" && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-mut">
                                      Lern-Tour und Hilfe zu diesem Songkontext; academische Übungsspiele folgen mit P5.
                                    </span>
                                    <Btn kind="ghost" onClick={() => setPage("hilfe")}>Lernmodus öffnen</Btn>
                                  </div>
                                )}
                              </div>
                            )}
                              </>
                            )}
                          </td>
                        </tr>
                      )}
                      </>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>

      {/* ============================================================ */}
      {/* 4. AUTO-432-HZ-TUNING & ZUFALLS-ÜBERGANGS-POOL               */}
      {/* ============================================================ */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={tr("Playlist Auto-Tuning (432 Hz / Frei) & Lautheit")} icon="tune" tone="text-teal" term="tuning_432"
          right={<Toggle on={cfg.autoTuneEnabled} onChange={(v) => setMixConfig({ autoTuneEnabled: v })} label={tr("Auto-Tuning aktivieren")} />}>
          <div className={`p-3.5 grid gap-3 ${cfg.autoTuneEnabled ? "" : "opacity-50"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-mut"><Term id="concert_pitch">{tr("Ziel-A4")}</Term>:</span>
              <input type="number" step={0.01} min={380} max={480}
                value={Number(cfg.targetA4Hz.toFixed(2))} disabled={!cfg.autoTuneEnabled}
                onChange={(e) => setMixConfig({ targetA4Hz: Math.min(480, Math.max(380, parseFloat(e.target.value) || 432)) })}
                className="num bg-bg border border-teal/60 rounded px-2 h-8 w-24 text-[13px] text-teal font-semibold" />
              <div className="flex flex-wrap gap-1 ml-auto">
                {TUNING_PRESETS.slice(0, 4).map((p) => (
                  <button key={p.id} type="button" disabled={!cfg.autoTuneEnabled}
                    onClick={() => setMixConfig({ targetA4Hz: p.a4Hz })}
                    className={`num text-[10px] px-2 py-1 rounded border ${Math.abs(cfg.targetA4Hz - p.a4Hz) < 0.05 ? "border-teal text-teal bg-panel3" : "border-line text-mut"}`}>
                    {p.a4Hz.toFixed(p.id === "528" ? 2 : 0)} Hz
                  </button>
                ))}
              </div>
            </div>
            <Segmented small value={cfg.pitchMode} onChange={(v) => setMixConfig({ pitchMode: v as PitchMode })} options={[
              { id: "varispeed", label: "Vari-Speed (64-Tap Sinc)" },
              { id: "tempolock", label: "Tempo-Lock (WSOLA · BPM fix)" },
            ]} />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/60">
              <label className="flex items-center gap-2 text-[11px] text-mut">
                <Toggle on={cfg.normalizeLufs} onChange={(v) => setMixConfig({ normalizeLufs: v })} label={tr("Lautheitsangleich")} />
                <Term id="lufs">{tr("LUFS")}</Term>
                <input type="number" step={0.5} min={-24} max={-6} value={cfg.targetLufs}
                  onChange={(e) => setMixConfig({ targetLufs: parseFloat(e.target.value) || -14 })}
                  className="num bg-bg border border-line2 rounded px-1.5 h-7 w-16 text-[12px] text-ink" />
              </label>
              <label className="flex items-center gap-2 text-[11px] text-mut">
                <Term id="silence_trim">{tr("Silence-Trim")}</Term>
                <Toggle on={cfg.trimSilence ?? true} onChange={(v) => setMixConfig({ trimSilence: v })} label={tr("Stille kürzen")} />
              </label>
            </div>
          </div>
        </Panel>

        <Panel title={tr("DJ-Übergangs-Pool & Zufalls-Regeln")} icon="shuffle" tone="text-amber"
          right={
            <div className="flex gap-1.5">
              <Btn kind="ghost" disabled={list.length < 2} onClick={() => sortPlaylistBy("harmonic")}>{tr("Harmonisch")}</Btn>
              <Btn kind="blue" disabled={list.length < 2} onClick={() => randomizePlaylistTransitions()}>
                <Icon name="shuffle" size={12} /> {tr("Würfeln")} </Btn>
            </div>
          }>
          <div className="p-3.5 grid gap-3">
            <div className="grid sm:grid-cols-2 gap-3 items-center">
              <Fader label={tr("Standard-Übergangsdauer")} value={cfg.defaultTransitionSec} min={2} max={20} step={0.5} unit=" s" accent
                onChange={(v) => setMixConfig({ defaultTransitionSec: v })} />
              <div className="flex items-center justify-between gap-2 bg-panel2 border border-line rounded px-2.5 py-2 text-[11px]">
                <span>{tr("BPM-/Harmonie-Zufall")}</span>
                <Toggle on={cfg.bpmAwareRandom} onChange={(v) => setMixConfig({ bpmAwareRandom: v })} label={tr("BPM-bewusster Zufall")} />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TRANSITION_TYPES.map((track) => {
                const active = cfg.enabledRandomPool.includes(track.id);
                return (
                  <button key={track.id} type="button" onClick={() => togglePool(track.id)}
                    className={`px-2 py-1 rounded border text-[10.5px] transition ${active ? "bg-panel3 border-amber text-amber" : "bg-bg border-line text-dim"}`}>
                    <Term id={TRANS_TERM[track.id]} underline={false}>{track.label}</Term>
                  </button>
                );
              })}
            </div>
          </div>
        </Panel>
      </div>

      {/* ============================================================ */}
      {/* 5. OFFLINE MIXDOWN-EXPORT ALS WAV + CUE-SHEET                */}
      {/* ============================================================ */}
      <Panel title={tr("DJ-Mixset-Export (WAV + Tracklist/Cue-Sheet · separates DJ-Mix-Mastering)")} icon="download" tone="text-teal">
        <div className="p-3.5 grid gap-3">
          {cfg.autoTuneEnabled && (
            <div className="text-[11px] text-teal bg-[#112826]/60 border border-teal/40 rounded px-3 py-1.5 num">
              Stimmungshinweis: Export wird mathematisch exakt auf A4 = {cfg.targetA4Hz.toFixed(2)} Hz ({cfg.pitchMode}) gerendert.
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <Btn kind="primary" disabled={list.length === 0 || app.busy.active} onClick={() => void renderPlaylistMixAction()} className="h-9 px-4">
              <Icon name="zap" size={14} /> {mix ? "Offline-Mix neu rendern" : "Komplettes Mixset als WAV rendern"}
            </Btn>
            {mix && (
              <>
                <Btn kind="blue" onClick={() => { if (app.variant !== "mix") player.setVariant("mix"); togglePlay(); }}>
                  <Icon name={app.playing && app.variant === "mix" ? "pause" : "play"} size={13} />
                  {app.playing && app.variant === "mix" ? "Pause" : "Render anhören"}
                </Btn>
                {app.playing && app.variant === "mix" && <Btn onClick={stopPlayback}><Icon name="stop" size={13} /> {tr("Stopp")}</Btn>}
                <select value={exportBits} onChange={(e) => setExportBits(parseInt(e.target.value) as 16 | 24 | 32)}
                  className="num bg-bg border border-line2 rounded px-2 h-8 text-[12px] ml-auto">
                  <option value={16}>{tr("WAV 16-bit")}</option>
                  <option value={24}>{tr("WAV 24-bit")}</option>
                  <option value={32}>{tr("WAV 32-bit Float")}</option>
                </select>
                <Btn onClick={() => exportPlaylistMixWav(exportBits)}><Icon name="download" size={13} /> {tr("Mix als WAV")}</Btn>
                <Btn kind="ghost" onClick={exportMixCueSheet}><Icon name="save" size={12} /> {tr("Cue-Sheet (.md)")}</Btn>
              </>
            )}
          </div>
          {mix && (
            <div className="grid gap-2.5">
              <WaveformCanvas peaks={mix.peaks} playhead={app.variant === "mix" && mix.duration > 0 ? playTime / mix.duration : 0}
                height={95} color="#3bd6c6" duration={mix.duration} markers={mix.cues.map((c) => c.startSec)}
                onSeek={(f) => { if (app.variant !== "mix") player.setVariant("mix"); seekTo(f * mix.duration); }} />
              <div className="flex flex-wrap gap-1.5">
                {mix.cues.map((c) => (
                  <button key={c.index} type="button"
                    onClick={() => { if (app.variant !== "mix") player.setVariant("mix"); seekTo(c.startSec); }}
                    className="num text-[10px] px-2 py-1 rounded border border-line bg-panel2 hover:border-teal">
                    <span className="text-teal font-semibold">{fmtTime(c.startSec)}</span> {c.index}. {c.name.slice(0, 24)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Hint> {tr("Alle Such-, Dramaturgie- und Übergangsentscheidungen arbeiten 100 % deterministisch und nachvollziehbar über deine echten Audio-Messwerte – ohne KI, ohne Cloud. FLAC/MP3-Export und neuronale 4-Stem-Separation sind im Browser ohne fremde GPL-/ML-Modelle bewusst als nicht implementiert dokumentiert (siehe")} <span className="num text-ink">{tr("MUSCAL_ARCHITECTURE_AUDIT.md")}</span>).
          </Hint>
        </div>
      </Panel>
    </div>
  );
}
