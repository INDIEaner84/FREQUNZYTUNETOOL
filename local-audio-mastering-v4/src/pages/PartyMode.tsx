/**
 * PARTY MODE – Play · Mix · Create
 * Adaptive Oberfläche (Easy · DJ · Creative) auf derselben gemeinsamen Audio-Engine
 * wie die Pro Extension. Ein Wechsel in den Pro-Modus verändert niemals die Wiedergabe.
 */
import { useEffect, useRef, useState } from "react";
import { TRANSITION_TYPES, type TransitionType } from "@/lib/audio/djmix";
import type { DeckId, DeckSnapshot } from "@/lib/audio/liveDj";
import { masterBus } from "@/lib/audio/masterBus";
import { computePlaygroundFrequencies, type PlaygroundFilterType, type PlaygroundWave } from "@/lib/audio/playground";
import { SOUND_SCENES } from "@/lib/audio/scenes";
import {
  addDemoSetToPlaylist, addFilesToPlaylist, applySoundScene, deletePartySession,
  djLoadToDeck, djNext, djPlayTrack, djPrev, djSeekDeck, djSetAutoDj,
  djSetCrossfader, djSetDeckEq, djToggleBeatSync, djToggleDeckPlay, djTogglePlay,
  djTriggerTransitionNow, downloadLastRecording, fmtTimeShort, liveDj,
  loadRecordingIntoStudio, randomizePlaylistTransitions, refreshPartySessions,
  resumePartySession, runOneClickImprove, saveCurrentPartySession,
  setExperienceMode, setPage, setPartyLevel, sortPlaylistBy, toggleLiveRecording,
  togglePlayground, toggleSceneBypass, triggerPlaygroundSweep, updateMasterFx,
  updatePlayground, updatePlaylistTrack, useApp, type PartyLevel,
} from "@/lib/store";
import { Btn, Fader, Icon, Led, Panel, ProgressBar, Segmented } from "@/ui/components";
import { FeelControlStrip } from "@/ui/FeelControlStrip";
import { DeckWaveform, LiveReactionPanel } from "@/ui/LiveVisuals";
import { MasterControlBar } from "@/ui/MasterControlBar";
import { RotaryKnob } from "@/ui/RotaryKnob";
import { Term, Tip } from "@/ui/tooltip";

function PartyDeck({ id, deck, active, accent }: {
  id: DeckId; deck: DeckSnapshot; active: boolean; accent: "amber" | "teal";
}) {
  const hex = accent === "amber" ? "var(--color-amber)" : "var(--color-teal)";
  const border = active
    ? (accent === "amber" ? "border-amber2 shadow-[0_0_24px_rgba(255,180,84,0.12)]" : "border-teal/80 shadow-[0_0_24px_rgba(59,214,198,0.12)]")
    : "border-line";
  const rem = Math.max(0, deck.duration - deck.position);

  return (
    <div className={`rounded-xl border bg-panel p-3.5 grid gap-3 transition-all ${border}`}>
      {/* Deck-Kopf */}
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" onClick={() => djToggleDeckPlay(id)}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition active:scale-95 ${
            deck.playing
              ? (accent === "amber" ? "bg-amber text-bg shadow-[0_0_16px_rgba(255,180,84,0.4)]" : "bg-teal text-bg shadow-[0_0_16px_rgba(59,214,198,0.4)]")
              : "bg-panel2 border border-line2 text-ink hover:border-amber"
          }`}
          aria-label={`Deck ${id} ${deck.playing ? "Pause" : "Abspielen"}`}>
          <Icon name={deck.playing ? "pause" : "play"} size={17} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`font-display text-[11px] font-bold tracking-[0.16em] uppercase ${accent === "amber" ? "text-amber" : "text-teal"}`}>
              DECK {id}
            </span>
            <Led on={deck.playing} color={accent === "amber" ? "amber" : ""} />
            <span className="num text-[10px] text-mut ml-auto">
              {deck.effectiveBpm > 0 ? `${deck.effectiveBpm.toFixed(1)} BPM` : "–"} · <span className="text-teal">{deck.camelot}</span>
            </span>
          </div>
          <div className="text-[13px] font-semibold text-ink truncate" title={deck.name}>{deck.name}</div>
        </div>
      </div>

      {/* Echtzeit-Deck-Wellenform */}
      <div>
        <DeckWaveform
          peaks={deck.peaks}
          duration={deck.duration}
          position={deck.position}
          loopStart={deck.loopStart}
          loopEnd={deck.loopEnd}
          color={hex}
          onSeek={(sec) => djSeekDeck(id, sec)}
        />
        <div className="flex justify-between num text-[10px] text-dim mt-1">
          <span className="text-ink">{fmtTimeShort(deck.position)}</span>
          <span>−{fmtTimeShort(rem)}</span>
        </div>
      </div>

      {/* Große Drehregler: Bass · Mid · High · Filter · Echo */}
      <div className="grid grid-cols-5 gap-1.5 py-2 px-1 rounded-lg bg-bg/75 border border-line/70 justify-items-center">
        <div className="flex flex-col items-center gap-1">
          <RotaryKnob label="Bass" term="eq_kill" value={deck.eq.lowDb} min={-18} max={6} step={0.5} unit=" dB" bipolar color="var(--color-amber)" size={48}
            disabled={deck.eq.lowKill} onChange={(v) => djSetDeckEq(id, { lowDb: v })} />
          <button type="button" onClick={() => djSetDeckEq(id, { lowKill: !deck.eq.lowKill })}
            className={`num text-[8.5px] px-1.5 py-px rounded border ${deck.eq.lowKill ? "bg-rd/15 border-rd text-rd font-semibold" : "border-line text-dim hover:text-ink"}`}>
            KILL
          </button>
        </div>
        <div className="flex flex-col items-center gap-1">
          <RotaryKnob label="Mid" term="eq_kill" value={deck.eq.midDb} min={-18} max={6} step={0.5} unit=" dB" bipolar color="var(--color-teal)" size={48}
            disabled={deck.eq.midKill} onChange={(v) => djSetDeckEq(id, { midDb: v })} />
          <button type="button" onClick={() => djSetDeckEq(id, { midKill: !deck.eq.midKill })}
            className={`num text-[8.5px] px-1.5 py-px rounded border ${deck.eq.midKill ? "bg-rd/15 border-rd text-rd font-semibold" : "border-line text-dim hover:text-ink"}`}>
            KILL
          </button>
        </div>
        <div className="flex flex-col items-center gap-1">
          <RotaryKnob label="High" term="eq_kill" value={deck.eq.highDb} min={-18} max={6} step={0.5} unit=" dB" bipolar color="var(--color-blu)" size={48}
            disabled={deck.eq.highKill} onChange={(v) => djSetDeckEq(id, { highDb: v })} />
          <button type="button" onClick={() => djSetDeckEq(id, { highKill: !deck.eq.highKill })}
            className={`num text-[8.5px] px-1.5 py-px rounded border ${deck.eq.highKill ? "bg-rd/15 border-rd text-rd font-semibold" : "border-line text-dim hover:text-ink"}`}>
            KILL
          </button>
        </div>
        <RotaryKnob label="Filter" term="color_filter" value={Math.round(deck.eq.filter * 100)} min={-100} max={100} step={2} unit="%" bipolar color="#c8a2ff" size={48}
          onChange={(v) => djSetDeckEq(id, { filter: v / 100 })} />
        <RotaryKnob label="Echo" term="echo_out" value={Math.round(deck.eq.echoSend * 100)} min={0} max={75} step={1} unit="%" color="var(--color-grn)" size={48}
          onChange={(v) => djSetDeckEq(id, { echoSend: v / 100 })} />
      </div>

      {/* Loops, Beat-Sync & Hot-Cues */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" disabled={!deck.trackId} onClick={() => djToggleBeatSync(id)}
          className={`num text-[10px] px-2 h-6 rounded border font-semibold transition disabled:opacity-35 ${
            deck.eq.beatSync ? "bg-teal/10 border-teal text-teal" : "bg-bg border-line text-mut hover:text-ink"
          }`}>
          <Term id="beat_sync" underline={false}>SYNC</Term>
        </button>
        <div className="flex items-center gap-0.5 bg-bg border border-line rounded p-0.5">
          {([0, 4, 8, 16] as const).map((b) => (
            <button key={b} type="button" disabled={!deck.playing} onClick={() => djSetDeckEq(id, { loopBeats: b })}
              className={`num text-[9.5px] px-1.5 h-5 rounded transition disabled:opacity-35 ${
                deck.eq.loopBeats === b && b > 0 ? "bg-teal text-bg font-bold" : "text-mut hover:text-ink"
              }`}>
              {b === 0 ? "Loop Aus" : `${b}B`}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 ml-auto">
          {(deck.cues.length > 0 ? deck.cues : [{ label: "Start", timeSec: 0 }]).slice(0, 3).map((c, idx) => (
            <button key={idx} type="button" disabled={!deck.trackId} onClick={() => djSeekDeck(id, c.timeSec)}
              className="num text-[9.5px] px-1.5 h-6 rounded border border-line bg-bg text-mut hover:text-amber hover:border-amber disabled:opacity-35 transition">
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function FrequencyPlaygroundPanel() {
  const app = useApp();
  const p = app.playgroundParams;
  const running = app.playgroundRunning;
  const freqs = computePlaygroundFrequencies(p);

  return (
    <Panel title="Frequency Playground (Echtzeit-Synthese · Modulation · Obertöne)" icon="brain" tone="text-teal" term="frequency_playground"
      right={
        <div className="flex items-center gap-2">
          <Btn kind={running ? "danger" : "primary"} onClick={togglePlayground}>
            <Icon name={running ? "stop" : "play"} size={12} /> {running ? "Synth stoppen" : "Synth starten"}
          </Btn>
          <Btn kind="blue" onClick={triggerPlaygroundSweep}>
            <Icon name="zap" size={12} /> Filter-Sweep
          </Btn>
          <Btn kind="ghost" onClick={() => { setExperienceMode("pro"); setPage("tuning"); }} title="Erweitertes 432-Hz & Hemi-Sync Studio öffnen">
            Pro Tuning →
          </Btn>
        </div>
      }>
      <div className="p-3.5 grid gap-4">
        {/* Wellenform + Grundton (Trägerfrequenz) */}
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-line bg-panel2/70 p-3 grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber">
                1. Hörbarer Grundton (Träger)
              </span>
              <Segmented small value={p.wave} onChange={(v) => updatePlayground({ wave: v as PlaygroundWave })} options={[
                { id: "sine", label: "Sinus" },
                { id: "triangle", label: "Dreieck" },
                { id: "sawtooth", label: "Sägezahn" },
                { id: "square", label: "Rechteck" },
              ]} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[108, 144, 216, 432, 440, 528].map((hz) => (
                <button key={hz} type="button" onClick={() => updatePlayground({ carrierHz: hz })}
                  className={`num text-[10.5px] px-2 py-1 rounded border transition ${Math.abs(p.carrierHz - hz) < 0.5 ? "bg-panel3 border-amber text-amber font-semibold" : "bg-bg border-line text-mut hover:text-ink"}`}>
                  {hz} Hz
                </button>
              ))}
              <span className="ml-auto num text-[11px] text-teal self-center">
                L {freqs.leftHz.toFixed(1)} · R {freqs.rightHz.toFixed(1)} Hz
              </span>
            </div>
            <Fader label="Grundton-Frequenz (Carrier)" term="carrier_freq" value={p.carrierHz} min={48} max={880} step={0.5} unit=" Hz" accent
              onChange={(v) => updatePlayground({ carrierHz: v })} />

            {/* Subharmonische & Obertöne als Drehregler */}
            <div className="grid grid-cols-4 gap-2 pt-2 border-t border-line/60 justify-items-center">
              <RotaryKnob label="Sub (−1 Oct)" value={Math.round(p.subMix * 100)} min={0} max={100} step={1} unit="%" color="var(--color-amber)" size={46}
                onChange={(v) => updatePlayground({ subMix: v / 100 })} />
              <RotaryKnob label="2. Oberton" value={Math.round(p.overtone2Mix * 100)} min={0} max={100} step={1} unit="%" color="var(--color-teal)" size={46}
                onChange={(v) => updatePlayground({ overtone2Mix: v / 100 })} />
              <RotaryKnob label="3. Oberton" value={Math.round(p.overtone3Mix * 100)} min={0} max={100} step={1} unit="%" color="var(--color-blu)" size={46}
                onChange={(v) => updatePlayground({ overtone3Mix: v / 100 })} />
              <RotaryKnob label="5. Oberton" value={Math.round(p.overtone5Mix * 100)} min={0} max={100} step={1} unit="%" color="#c8a2ff" size={46}
                onChange={(v) => updatePlayground({ overtone5Mix: v / 100 })} />
            </div>
          </div>

          {/* Getrennte Modulation, Isochron-AM, Stereo-Phase & Resonanzfilter */}
          <div className="rounded-lg border border-line bg-panel2/70 p-3 grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-teal">
                2. Modulation · Isochron-AM · Resonanzfilter
              </span>
              <button type="button" onClick={() => updatePlayground({ isoEnabled: !p.isoEnabled })}
                className={`num text-[10px] px-2 h-6 rounded border transition ${p.isoEnabled ? "bg-teal/10 border-teal text-teal font-semibold" : "bg-bg border-line text-mut hover:text-ink"}`}>
                <Term id="isochronic" underline={false}>Isochron-Puls {p.isoEnabled ? `${p.isoRateHz.toFixed(1)} Hz` : "AUS"}</Term>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 justify-items-center">
              <RotaryKnob label="Iso-Puls" term="beat_freq" value={p.isoRateHz} min={0.5} max={40} step={0.5} unit=" Hz" color="var(--color-teal)" size={46}
                disabled={!p.isoEnabled} onChange={(v) => updatePlayground({ isoRateHz: v })} />
              <RotaryKnob label="L/R Phase" term="binaural" value={p.stereoDetuneHz} min={0} max={16} step={0.1} unit=" Hz" color="var(--color-blu)" size={46}
                onChange={(v) => updatePlayground({ stereoDetuneHz: v })} />
              <RotaryKnob label="LFO Rate" value={p.lfoRateHz} min={0.1} max={10} step={0.1} unit=" Hz" color="#c8a2ff" size={46}
                onChange={(v) => updatePlayground({ lfoRateHz: v })} />
              <RotaryKnob label="Pegel" value={Math.round(p.level * 100)} min={0} max={65} step={1} unit="%" color="var(--color-grn)" size={46}
                onChange={(v) => updatePlayground({ level: v / 100 })} />
            </div>

            <div className="grid sm:grid-cols-3 gap-2 pt-2 border-t border-line/60 items-end">
              <div className="grid gap-1">
                <span className="text-[10px] text-mut">Filtertyp</span>
                <Segmented small value={p.filterType} onChange={(v) => updatePlayground({ filterType: v as PlaygroundFilterType })} options={[
                  { id: "lowpass", label: "LP" },
                  { id: "bandpass", label: "BP" },
                  { id: "highpass", label: "HP" },
                ]} />
              </div>
              <Fader label="Cutoff" value={p.filterCutoffHz} min={100} max={10000} step={20} unit=" Hz"
                onChange={(v) => updatePlayground({ filterCutoffHz: v })} />
              <Fader label="Resonanz Q" term="q_factor" value={p.filterQ} min={0.5} max={14} step={0.2}
                onChange={(v) => updatePlayground({ filterQ: v })} />
            </div>

            <p className="text-[10px] text-dim leading-snug">
              <strong className="text-teal">Akustische Klarheit:</strong> Trägerfrequenz ({p.carrierHz.toFixed(0)} Hz = hörbarer Ton) und Modulationspuls
              ({p.isoEnabled ? `${p.isoRateHz.toFixed(1)} Hz` : "aus"} = rhythmische Lautstärkemodulation) sind streng getrennt.
              Eine 432-Hz-Stimmung ist kein 432-Hz-Amplitudenpuls!
            </p>
          </div>
        </div>
      </div>
    </Panel>
  );
}

export default function PartyMode() {
  const app = useApp();
  const folderRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [sessionName, setSessionName] = useState("");
  const [showSessions, setShowSessions] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    void refreshPartySessions();
    if (folderRef.current) {
      folderRef.current.setAttribute("webkitdirectory", "");
      folderRef.current.setAttribute("directory", "");
    }
  }, []);

  useEffect(() => {
    if (!app.dj.playing && !app.recording) return;
    const id = window.setInterval(() => tick((n) => n + 1), 150);
    return () => window.clearInterval(id);
  }, [app.dj.playing, app.recording]);

  const djSnap = liveDj.getSnapshot();
  const list = app.playlist;
  const level = app.partyLevel;
  const recSec = masterBus.recordingDurationSec();

  return (
    <div className="grid gap-4">
      <input ref={fileRef} type="file" multiple accept=".wav,.wave,.flac,.mp3,.ogg,.oga,.m4a,audio/*" className="hidden"
        onChange={(e) => { if (e.target.files?.length) void addFilesToPlaylist(e.target.files); e.currentTarget.value = ""; }} />
      <input ref={folderRef} type="file" multiple accept="audio/*" className="hidden"
        onChange={(e) => { if (e.target.files?.length) void addFilesToPlaylist(e.target.files); e.currentTarget.value = ""; }} />

      {/* Obere Party-Aktionsleiste: Adaptive Ebenen (Easy · DJ · Creative) + Ein-Klick-Verbesserung + Party-Session */}
      <div className="flex flex-wrap items-center gap-2.5 bg-panel border border-line rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase tracking-[0.14em] text-dim font-display font-semibold">
            <Term id="adaptive_levels">Ebene</Term>
          </span>
          <Segmented value={level} onChange={(v) => setPartyLevel(v as PartyLevel)} options={[
            { id: "easy", label: "Easy", hint: "Play, Musik wählen, Lautstärke, Klang-Szenen" },
            { id: "dj", label: "DJ", hint: "2 Decks, Waveforms, Crossfader, EQ, Filter, Echo, Loops & Beat-Sync" },
            { id: "creative", label: "Creative", hint: "Zusätzlich Frequency Playground, Obertöne, LFO & Resonanz" },
          ]} />
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {/* Ein-Klick-Workflow */}
          <Btn kind="primary" disabled={app.busy.active || (list.length === 0 && !app.track)} onClick={() => void runOneClickImprove()}
            title="Analysiert den Song, erkennt Probleme und bietet lautheitsangepasstes A/B">
            <Icon name="zap" size={14} /> <Term id="one_click_improve" underline={false}>Mach den Sound besser</Term>
          </Btn>

          {/* Party-Session Live-Aufnahme */}
          <Btn kind={app.recording ? "danger" : "default"} onClick={toggleLiveRecording}
            title="Schneidet den kompletten Live-Mix verlustfrei als 24-bit WAV mit">
            <span className={`w-2 h-2 rounded-full ${app.recording ? "bg-rd animate-pulse" : "bg-rd/70"}`} />
            {app.recording ? `REC ${fmtTimeShort(recSec)} · Stopp` : "Mix aufnehmen"}
          </Btn>

          <Btn kind="ghost" onClick={() => setShowSessions(!showSessions)}>
            <Icon name="save" size={13} /> <Term id="party_session" underline={false}>Sessions ({app.partySessions.length})</Term>
          </Btn>
        </div>
      </div>

      {app.busy.active && (
        <Panel className="px-4 py-3"><ProgressBar fraction={app.busy.fraction} label={app.busy.label} /></Panel>
      )}

      {/* Aufklappbare Party-Session-Verwaltung + fertige Aufnahme */}
      {(showSessions || app.lastRecording) && (
        <Panel title="Party-Session (Aufnahme, Speichern & Exakt Fortsetzen)" icon="save" tone="text-amber" term="party_session">
          <div className="p-3.5 grid gap-3">
            {app.lastRecording && (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-grn/45 bg-grn/10/60 px-3 py-2 text-[12px]">
                <Icon name="check" size={14} className="text-grn" />
                <span className="text-ink font-medium">Aufgenommener Live-Mix ({fmtTimeShort(app.lastRecording.durationSec)} · 24-bit WAV)</span>
                <div className="ml-auto flex flex-wrap gap-1.5">
                  <Btn kind="primary" onClick={downloadLastRecording}><Icon name="download" size={12} /> WAV speichern</Btn>
                  <Btn kind="blue" onClick={loadRecordingIntoStudio}><Icon name="sliders" size={12} /> Im Pro-Modus mastern</Btn>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input value={sessionName} onChange={(e) => setSessionName(e.target.value)} placeholder="Session-Name (z. B. Freitag 432 Hz Set) …"
                className="bg-bg border border-line2 rounded px-2.5 h-8 text-[12px] flex-1 min-w-48 placeholder:text-dim" />
              <Btn kind="primary" disabled={list.length === 0} onClick={() => { void saveCurrentPartySession(sessionName); setSessionName(""); }}>
                <Icon name="save" size={13} /> Aktuelle Session lokal sichern
              </Btn>
            </div>

            {app.partySessions.length > 0 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {app.partySessions.map((ses) => (
                  <div key={ses.id} className="rounded-md border border-line bg-panel2 p-2.5 flex flex-col gap-1.5">
                    <div className="text-[12px] font-semibold text-ink truncate">{ses.name}</div>
                    <div className="num text-[10px] text-mut">
                      {ses.trackCount} Tracks · Pos. {fmtTimeShort(ses.positionSec)} · {ses.liveTuneEnabled ? `${ses.targetA4Hz.toFixed(0)} Hz` : "Original"} · {ses.activeSceneId}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <Btn kind="blue" onClick={() => void resumePartySession(ses.id)} className="h-7 text-[11px]">
                        <Icon name="play" size={11} /> Exakt fortsetzen
                      </Btn>
                      <Btn kind="ghost" onClick={() => void deletePartySession(ses.id)} className="ml-auto h-7">
                        <Icon name="trash" size={12} />
                      </Btn>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      )}

      {/* MASTER CONTROL (immer erreichbar, synchron mit Pro Extension) */}
      <MasterControlBar />

      {/* Feel-Based Control: musikalische Wirkung mit einem Klick */}
      <FeelControlStrip />

      {/* Echtzeit-Visualisierung + Klang-Szenen */}
      <div className="grid gap-4 lg:grid-cols-[1.1fr_1.4fr]">
        <LiveReactionPanel />

        {/* Klang-Szenen (ScenePresetEngine) */}
        <div className="rounded-lg border border-line bg-panel overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-3.5 h-8 border-b border-line">
            <span className="font-display text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber">
              <Term id="sound_scenes">Klang-Szenen (1-Klick DSP-Presets)</Term>
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={toggleSceneBypass}
                className={`num text-[9.5px] px-2 py-0.5 rounded border transition ${app.partySafe.fxBypass ? "border-amber text-amber bg-amber/10" : "border-line text-mut hover:text-ink"}`}>
                {app.partySafe.fxBypass ? "Bypass AN" : "Bypass"}
              </button>
              <button type="button" onClick={() => applySoundScene("neutral")}
                className="num text-[9.5px] px-2 py-0.5 rounded border border-line text-mut hover:text-ink">
                Reset
              </button>
            </div>
          </div>
          <div className="p-2.5 grid sm:grid-cols-2 gap-2 flex-1">
            {SOUND_SCENES.map((sc) => {
              const active = app.activeSceneId === sc.id && !app.partySafe.fxBypass;
              const ring = sc.accent === "amber" ? "border-amber bg-amber/10"
                : sc.accent === "teal" ? "border-teal bg-teal/10"
                : sc.accent === "blue" ? "border-blu bg-blu/10"
                : "border-grn bg-grn/10";
              return (
                <Tip key={sc.id} title={`Szene: ${sc.name}`} short={sc.description} detail={sc.documentedSummary.join(" · ")} underline={false}>
                  <button type="button" onClick={() => applySoundScene(sc.id)}
                    className={`w-full text-left rounded-lg border p-2.5 transition-all ${active ? ring : "border-line bg-panel2/80 hover:border-line2"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-[12.5px] text-ink">{sc.name}</span>
                      {active && <Led on={true} color={sc.accent === "blue" ? "blue" : sc.accent === "amber" ? "amber" : ""} />}
                    </div>
                    <div className="text-[10.5px] text-mut mt-0.5">{sc.tagline}</div>
                  </button>
                </Tip>
              );
            })}
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* EASY-EBENE: Großer zentraler Sofort-Play-Einstieg            */}
      {/* ============================================================ */}
      {level === "easy" && (
        <Panel title="Schnellstart – Musik hören & direkt loslegen" icon="headphones" tone="text-amber">
          <div className="p-5 flex flex-wrap items-center gap-5">
            <button type="button" onClick={djTogglePlay} disabled={list.length === 0}
              className="w-16 h-16 rounded-full bg-amber text-bg flex items-center justify-center hover:brightness-110 active:scale-95 transition disabled:opacity-30 shadow-[0_4px_24px_rgba(255,180,84,0.35)] shrink-0"
              aria-label={djSnap.playing ? "Pause" : "Abspielen"}>
              <Icon name={djSnap.playing ? "pause" : "play"} size={28} />
            </button>
            <div className="flex-1 min-w-52">
              <div className="text-[11px] uppercase tracking-wider text-mut">
                {djSnap.playing ? "Läuft im Party Mode" : list.length > 0 ? "Bereit zum Abspielen" : "Noch keine Musik geladen"}
              </div>
              <div className="font-display text-[18px] font-bold text-ink truncate mt-0.5">
                {(djSnap.activeDeck === "A" ? djSnap.deckA : djSnap.deckB).trackId
                  ? (djSnap.activeDeck === "A" ? djSnap.deckA : djSnap.deckB).name
                  : list[0]?.name ?? "Musik-Ordner oder Demo-Set wählen"}
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <Btn kind="primary" onClick={() => folderRef.current?.click()}><Icon name="folder" size={13} /> Musik-Ordner</Btn>
                <Btn onClick={() => fileRef.current?.click()}><Icon name="upload" size={13} /> Songs wählen</Btn>
                <Btn kind="blue" onClick={() => void addDemoSetToPlaylist()} disabled={app.busy.active}><Icon name="zap" size={13} /> 3-Track Demo-Set</Btn>
                {list.length >= 2 && (
                  <Btn kind="ghost" onClick={djTriggerTransitionNow}><Icon name="shuffle" size={13} /> Nächster Übergang</Btn>
                )}
              </div>
            </div>
            {/* Große Easy-Effekt-Drehregler */}
            <div className="flex items-center gap-4 bg-bg/70 border border-line rounded-xl px-4 py-3">
              <RotaryKnob label="Bass" term="bass" value={app.masterFx.bassDb} min={-12} max={12} step={0.5} unit=" dB" bipolar color="var(--color-amber)" size={56}
                onChange={(v) => updateMasterFx({ bassDb: v })} />
              <RotaryKnob label="Filter" term="color_filter" value={Math.round(app.masterFx.filter * 100)} min={-100} max={100} step={2} unit="%" bipolar color="var(--color-teal)" size={56}
                onChange={(v) => updateMasterFx({ filter: v / 100 })} />
              <RotaryKnob label="Raum" term="reverb_send" value={Math.round(app.masterFx.reverbMix * 100)} min={0} max={65} step={1} unit="%" color="var(--color-blu)" size={56}
                onChange={(v) => updateMasterFx({ reverbMix: v / 100 })} />
              <RotaryKnob label="Wärme" term="analog_warmth" value={Math.round(app.masterFx.warmth * 100)} min={0} max={100} step={2} unit="%" color="var(--color-grn)" size={56}
                onChange={(v) => updateMasterFx({ warmth: v / 100 })} />
            </div>
          </div>
        </Panel>
      )}

      {/* ============================================================ */}
      {/* DJ- & CREATIVE-EBENE: Dual-Deck-DJ-Pult mit Crossfader       */}
      {/* ============================================================ */}
      {(level === "dj" || level === "creative") && (
        <div className="grid gap-3 xl:grid-cols-[1fr_230px_1fr] items-stretch">
          <PartyDeck id="A" deck={djSnap.deckA} active={djSnap.activeDeck === "A"} accent="amber" />

          {/* Zentrales DJ-Mischpult */}
          <div className="rounded-xl border border-line2 bg-panel p-3.5 flex flex-col justify-between gap-3">
            <div className="text-center">
              <div className="text-[10px] font-display font-bold uppercase tracking-[0.18em] text-mut">DJ-Zentrale</div>
              <div className="flex items-center justify-center gap-2 mt-2.5">
                <Btn kind="ghost" onClick={djPrev} disabled={list.length === 0}><Icon name="prev" size={14} /></Btn>
                <button type="button" onClick={djTogglePlay} disabled={list.length === 0}
                  className="w-12 h-12 rounded-full bg-amber text-bg flex items-center justify-center hover:brightness-110 active:scale-95 transition disabled:opacity-30 shadow-[0_2px_18px_rgba(255,180,84,0.35)]">
                  <Icon name={djSnap.playing ? "pause" : "play"} size={20} />
                </button>
                <Btn kind="ghost" onClick={djNext} disabled={list.length === 0}><Icon name="next" size={14} /></Btn>
              </div>
              <div className="grid grid-cols-2 gap-1.5 mt-3">
                <button type="button" onClick={() => djSetAutoDj(!djSnap.autoDj)}
                  className={`num text-[10px] h-7 rounded border font-semibold transition ${djSnap.autoDj ? "bg-teal/10 border-teal text-teal" : "bg-bg border-line text-dim"}`}>
                  AUTO-DJ {djSnap.autoDj ? "AN" : "AUS"}
                </button>
                <button type="button" disabled={list.length < 2 || djSnap.transitioning} onClick={djTriggerTransitionNow}
                  className="num text-[10px] h-7 rounded border border-amber2/70 bg-amber/12 text-amber font-semibold hover:brightness-110 disabled:opacity-35 transition">
                  {djSnap.transitioning ? `${Math.round(djSnap.transitionProgress * 100)} %` : "Übergang →"}
                </button>
              </div>
            </div>

            {/* Master FX Drehregler im Mischpult */}
            <div className="grid grid-cols-3 gap-1 py-2 border-y border-line/70 justify-items-center">
              <RotaryKnob label="Hall" term="reverb_send" value={Math.round(app.masterFx.reverbMix * 100)} min={0} max={65} step={1} unit="%" color="var(--color-blu)" size={44}
                onChange={(v) => updateMasterFx({ reverbMix: v / 100 })} />
              <RotaryKnob label="Echo" term="echo_out" value={Math.round(app.masterFx.echoMix * 100)} min={0} max={55} step={1} unit="%" color="var(--color-teal)" size={44}
                onChange={(v) => updateMasterFx({ echoMix: v / 100 })} />
              <RotaryKnob label="Wärme" term="analog_warmth" value={Math.round(app.masterFx.warmth * 100)} min={0} max={100} step={2} unit="%" color="var(--color-amber)" size={44}
                onChange={(v) => updateMasterFx({ warmth: v / 100 })} />
            </div>

            {/* Visueller Crossfader */}
            <div className="grid gap-1.5">
              <div className="flex justify-between text-[10px] num">
                <span className="text-amber font-bold">A ({Math.round((1 - djSnap.crossfader) * 100)} %)</span>
                <span className="text-mut"><Term id="crossfader">XFADER</Term></span>
                <span className="text-teal font-bold">B ({Math.round(djSnap.crossfader * 100)} %)</span>
              </div>
              <div className="relative h-2 rounded-full bg-bg border border-line overflow-hidden flex">
                <div className="h-full bg-amber/70 transition-[width] duration-75" style={{ width: `${(1 - djSnap.crossfader) * 100}%` }} />
                <div className="h-full bg-teal/70 transition-[width] duration-75" style={{ width: `${djSnap.crossfader * 100}%` }} />
              </div>
              <input type="range" className="fader amber" min={0} max={1} step={0.01}
                value={djSnap.crossfader} onChange={(e) => djSetCrossfader(parseFloat(e.target.value))}
                aria-label="DJ Crossfader" />
            </div>
          </div>

          <PartyDeck id="B" deck={djSnap.deckB} active={djSnap.activeDeck === "B"} accent="teal" />
        </div>
      )}

      {/* ============================================================ */}
      {/* CREATIVE-EBENE: Frequency Playground                         */}
      {/* ============================================================ */}
      {level === "creative" && <FrequencyPlaygroundPanel />}

      {/* ============================================================ */}
      {/* GEMEINSAME MUSIKBIBLIOTHEK & QUEUE                           */}
      {/* ============================================================ */}
      <Panel title={`Musikbibliothek & Queue (${list.length} Tracks)`} icon="list" tone="text-ink"
        right={
          <div className="flex flex-wrap items-center gap-1.5">
            <Btn kind="primary" onClick={() => folderRef.current?.click()}><Icon name="folder" size={12} /> Ordner</Btn>
            <Btn onClick={() => fileRef.current?.click()}><Icon name="upload" size={12} /> Dateien</Btn>
            <Btn kind="blue" onClick={() => void addDemoSetToPlaylist()} disabled={app.busy.active}><Icon name="zap" size={12} /> Demo-Set</Btn>
            {list.length >= 2 && (
              <>
                <Btn kind="ghost" onClick={() => sortPlaylistBy("harmonic")}><Term id="camelot" underline={false}>Harmonisch</Term></Btn>
                <Btn kind="ghost" onClick={() => randomizePlaylistTransitions()}><Icon name="shuffle" size={12} /> Würfeln</Btn>
              </>
            )}
          </div>
        }>
        {list.length === 0 ? (
          <div className="px-6 py-8 text-center text-mut text-[12.5px]"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files?.length) void addFilesToPlaylist(e.dataTransfer.files); }}>
            <p className="text-ink font-medium">Musik-Ordner oder Songs hierher ziehen – oder mit dem 3-Track Demo-Set direkt loslegen.</p>
            <p className="text-[11px] text-dim mt-1">Dieselbe Bibliothek & Queue steht auch in der Pro Extension ohne Neuladen bereit.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="text-mut text-[9.5px] uppercase tracking-[0.12em] bg-panel2/60">
                  <th className="text-left px-3 py-2">Start / Deck</th>
                  <th className="text-left px-2 py-2">Track</th>
                  <th className="text-right px-2 py-2"><Term id="bpm">BPM</Term></th>
                  <th className="text-center px-2 py-2"><Term id="camelot">Key</Term></th>
                  <th className="text-left px-2 py-2">Übergang danach</th>
                  <th className="text-right px-3 py-2">Pro</th>
                </tr>
              </thead>
              <tbody>
                {list.map((tr, idx) => {
                  const isA = djSnap.deckA.trackId === tr.id;
                  const isB = djSnap.deckB.trackId === tr.id;
                  return (
                    <tr key={tr.id} className={`border-t border-line/60 ${isA || isB ? "bg-panel3/50" : "hover:bg-panel2/40"}`}>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => djPlayTrack(idx)}
                            className="w-6 h-6 rounded-full bg-amber text-bg flex items-center justify-center hover:brightness-110"
                            title="Sofort abspielen">
                            <Icon name="play" size={10} />
                          </button>
                          {level !== "easy" && (
                            <>
                              <button type="button" onClick={() => djLoadToDeck("A", idx, true)}
                                className={`num text-[9.5px] px-1.5 h-6 rounded border ${isA ? "border-amber bg-amber/20 text-amber font-bold" : "border-line bg-bg text-mut hover:text-amber"}`}
                                title="In Deck A laden & starten">A</button>
                              <button type="button" onClick={() => djLoadToDeck("B", idx, true)}
                                className={`num text-[9.5px] px-1.5 h-6 rounded border ${isB ? "border-teal bg-teal/20 text-teal font-bold" : "border-line bg-bg text-mut hover:text-teal"}`}
                                title="In Deck B laden & starten">B</button>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="text-ink font-medium max-w-60 truncate">{idx + 1}. {tr.name}</div>
                        <div className="num text-[9.5px] text-dim">{fmtTimeShort(tr.duration)} · Ist A4 {tr.detectedA4Hz.toFixed(1)} Hz</div>
                      </td>
                      <td className="px-2 py-1.5 text-right num">{tr.bpm}</td>
                      <td className="px-2 py-1.5 text-center">
                        <span className="num text-[10px] px-1.5 py-0.5 rounded border border-line bg-bg text-teal">{tr.camelot.code}</span>
                      </td>
                      <td className="px-2 py-1.5">
                        {idx < list.length - 1 ? (
                          <select value={tr.transitionOut}
                            onChange={(e) => updatePlaylistTrack(tr.id, { transitionOut: e.target.value as TransitionType })}
                            className="bg-bg border border-line2 rounded px-1.5 h-6 text-[10.5px] text-amber">
                            {TRANSITION_TYPES.map((opt) => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
                          </select>
                        ) : <span className="text-[10px] text-dim">Set-Ende</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <button type="button" onClick={() => { setExperienceMode("pro"); setPage("playlist"); }}
                          className="text-[10.5px] text-blu hover:underline">
                          Details / Export →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
