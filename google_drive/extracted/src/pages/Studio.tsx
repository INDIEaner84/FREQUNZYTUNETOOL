/** Studio – Hauptansicht: Import, Wellenform, Plattform- & 432-Hz-Mastering, A/B-Vergleich, Export. */
import { useEffect, useRef, useState } from "react";
import { estimatePlatformPlayback, getPlatformPreset, PLATFORM_PRESETS, type PlatformId } from "@/lib/audio/platforms";
import { PROFILE_LIST, qaOverall } from "@/lib/audio/rules";
import type { PitchMode } from "@/lib/audio/tuning";
import type { GlossaryId } from "@/lib/glossary";
import {
  activateMasterVersion, addCurrentTrackToPlaylist, addDemoSetToPlaylist, addFilesToPlaylist,
  exportMaster, exportMusicReport, exportStemMixAction, exportStemsAction, fmtTime, importFile, loadDemoTrack, seekTo, setIntensity,
  setLearningTourStep, setMasterTrimSilence, setMasterTuning, setPage, setPlatform, setProfile, setStemMixGain,
  setStemMixMode, startMastering, toggleStemMute, resetStemMix, applyStemMixAsVersion, useApp, type MasterTuningMode,
} from "@/lib/store";
import { STEM_DEFS, type StemId } from "@/lib/audio/stems";
import { Btn, Hint, Icon, Metric, Panel, ProgressBar, Segmented, StatusBadge, Toggle } from "@/ui/components";
import { detectMp3Encoder } from "@/lib/audio/mp3";
import { WaveformCanvas } from "@/ui/canvas";
import { SignalFlowChain } from "@/ui/SignalFlowChain";
import { Term } from "@/ui/tooltip";
import { Transport, usePlayhead } from "@/ui/transport";
import { tr } from "@/i18n";

type FormatOption = "wav" | "flac" | "mp3";

function EmptyState({ onPickSingle, onPickLibrary }: { onPickSingle: () => void; onPickLibrary: () => void }) {
  return (
    <div className="grid gap-4">
      <div
        className="relative border-2 border-dashed border-line2 rounded-xl bg-panel px-6 py-12 text-center overflow-hidden group hover:border-amber2/60 transition-colors"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const files = e.dataTransfer.files;
          if (!files?.length) return;
          if (files.length === 1) void importFile(files[0]);
          else { void addFilesToPlaylist(files).then(() => setPage("playlist")); }
        }}>
        <div className="pointer-events-none absolute inset-0 opacity-40"
          style={{ background: "radial-gradient(600px 160px at 50% 0%, rgba(255,180,84,0.12), transparent 70%)" }} />
        <div className="relative">
          <div className="mx-auto w-14 h-14 rounded-full border border-line2 bg-panel2 flex items-center justify-center text-amber mb-4 pulse-ring">
            <Icon name="disc" size={26} />
          </div>
          <h2 className="font-display text-[22px] font-bold tracking-tight">{tr("Mastering Studio & Live-DJ-Musikplayer")}</h2>
          <p className="text-mut text-[13px] mt-1 max-w-lg mx-auto"> {tr("Ziehe einen einzelnen Song zum Mastern (Spotify, SoundCloud, 432 Hz …) oder direkt mehrere Songs / einen ganzen Musikordner für den Live-DJ-Player hierher – 100 % lokal ohne Upload.")} </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
            <Btn kind="primary" onClick={onPickSingle}><Icon name="upload" size={14} /> {tr("Song mastern")}</Btn>
            <Btn kind="blue" onClick={onPickLibrary}><Icon name="headphones" size={14} /> {tr("Musikbibliothek / DJ-Mix laden")}</Btn>
            <Btn onClick={loadDemoTrack}><Icon name="zap" size={14} /> {tr("Demo-Track")}</Btn>
            <Btn kind="ghost" onClick={() => void addDemoSetToPlaylist().then(() => setPage("playlist"))}>
              <Icon name="shuffle" size={13} /> {tr("3-Track DJ-Demo starten")} </Btn>
            <Btn kind="ghost" onClick={() => setLearningTourStep(0)}>
              <Icon name="compass" size={13} /> {tr("Interaktiver Rundgang")} </Btn>
          </div>
          <p className="num text-[10.5px] text-dim mt-4"> {tr("WAV · FLAC · MP3 · OGG · Alle Fachbegriffe im Studio werden beim Überfahren mit der Maus erklärt.")} </p>
        </div>
      </div>

      {/* 3-Schritt-Kurzanleitung */}
      <div className="grid sm:grid-cols-3 gap-2.5">
        <div className="bg-panel border border-line rounded-lg p-3">
          <div className="num text-[10px] text-amber uppercase tracking-[0.14em] font-semibold">{tr("Schritt 1 · Laden")}</div>
          <div className="text-[12px] text-ink font-medium mt-0.5">{tr("Einzeltrack oder ganze Bibliothek")}</div>
          <p className="text-[11px] text-mut mt-1 leading-snug">{tr("Automatische Messung von")} <Term id="lufs">{tr("LUFS")}</Term>, <Term id="bpm">{tr("BPM")}</Term>, <Term id="camelot">{tr("Camelot")}</Term> & <Term id="concert_pitch">{tr("Kammerton A4")}</Term>.</p>
        </div>
        <div className="bg-panel border border-line rounded-lg p-3">
          <div className="num text-[10px] text-teal uppercase tracking-[0.14em] font-semibold">{tr("Schritt 2 · Ziel wählen")}</div>
          <div className="text-[12px] text-ink font-medium mt-0.5">{tr("Plattform & Stimmung (z. B. 432 Hz)")}</div>
          <p className="text-[11px] text-mut mt-1 leading-snug">{tr("Spotify, SoundCloud, Apple Music, Club + optionale")} <Term id="tuning_432">{tr("432-Hz-Stimmung")}</Term> oder <Term id="isochronic">{tr("Isochrone Beats")}</Term>.</p>
        </div>
        <div className="bg-panel border border-line rounded-lg p-3">
          <div className="num text-[10px] text-blu uppercase tracking-[0.14em] font-semibold">{tr("Schritt 3 · Hören & Export")}</div>
          <div className="text-[12px] text-ink font-medium mt-0.5">{tr("Live-DJ-Set oder Master-WAV")}</div>
          <p className="text-[11px] text-mut mt-1 leading-snug"><Term id="loudness_match">{tr("Lautheitsabgeglichener A/B-Check")}</Term>, <Term id="live_auto_dj">{tr("Live Auto-DJ")}</Term> {tr("oder 24-bit WAV mit")} <Term id="qa">{tr("Post-Render-QA")}</Term>.</p>
        </div>
      </div>

      <SignalFlowChain />
      <Hint> {tr("Indieaner arbeitet ohne KI: Deterministische Messanalyse (")}<Term id="lufs">{tr("ITU-R BS.1770")}</Term>, <Term id="fft">{tr("FFT")}</Term>, <Term id="true_peak">{tr("True-Peak-Oversampling")}</Term>)
        trifft auf eine dokumentierte, regelbasierte Mastering-Engine. Jede Entscheidung ist nachvollziehbar.
      </Hint>
    </div>
  );
}

export default function Studio() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const libRef = useRef<HTMLInputElement>(null);
  const t = usePlayhead(20);
  const [expMode, setExpMode] = useState<"platform" | "cd" | "hires" | "custom">("platform");
  const [expSr, setExpSr] = useState<number | "original">("original");
  const [expBits, setExpBits] = useState<16 | 24 | 32>(24);
  const [expFormat, setExpFormat] = useState<FormatOption>("flac");
  // MP3 nur anbieten, wenn der optionale LAME-Encoder lokal liegt (LGPL-Opt-in).
  const [mp3Available, setMp3Available] = useState(false);
  useEffect(() => {
    let alive = true;
    void detectMp3Encoder().then((r) => { if (alive) setMp3Available(r.available); });
    return () => { alive = false; };
  }, []);

  if (!app.track) {
    return (
      <div className="max-w-4xl mx-auto pt-4">
        <input ref={fileRef} type="file" accept=".wav,.wave,.flac,.mp3,.ogg,.oga,.m4a,audio/*" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.currentTarget.value = ""; }} />
        <input ref={libRef} type="file" multiple accept=".wav,.wave,.flac,.mp3,.ogg,.oga,.m4a,audio/*" className="hidden"
          onChange={(e) => { if (e.target.files?.length) void addFilesToPlaylist(e.target.files).then(() => setPage("playlist")); e.currentTarget.value = ""; }} />
        <EmptyState onPickSingle={() => fileRef.current?.click()} onPickLibrary={() => libRef.current?.click()} />
      </div>
    );
  }

  const a = app.track.analysis;
  const playhead = app.track.duration > 0 ? t / app.track.duration : 0;
  const qa = app.master ? qaOverall(app.master.qa) : null;
  const plat = getPlatformPreset(app.platformId);
  const playbackCheck = app.master
    ? estimatePlatformPlayback(app.master.analysis.integratedLufs, app.master.analysis.truePeakDb, plat)
    : null;

  const resolveExportParams = () => {
    const srcSr = app.track!.sampleRate;
    if (expMode === "platform") {
      return {
        sampleRate: plat.sampleRate === "original" ? srcSr : plat.sampleRate,
        bitDepth: plat.bitDepth,
      };
    }
    if (expMode === "cd") return { sampleRate: 44100, bitDepth: 16 as const };
    if (expMode === "hires") return { sampleRate: srcSr >= 48000 ? 96000 : 48000, bitDepth: 24 as const };
    return { sampleRate: expSr === "original" ? srcSr : expSr, bitDepth: expBits };
  };
  const expParams = resolveExportParams();
  const formatOptions: { id: FormatOption; label: string; hint?: string }[] = [
    { id: "flac", label: "FLAC (verlustfrei, klein)", hint: "Verlustfrei, ca. 30–60 % kleiner als WAV" },
    { id: "wav", label: "WAV (unkomprimiert)", hint: tr("Maximale Kompatibilität, größte Datei") },
    ...(mp3Available
      ? [{ id: "mp3" as const, label: "MP3 (320 kbit/s)", hint: tr("Verlustbehaftet – für Hörproben/Uploads") }]
      : []),
  ];

  return (
    <div className="grid gap-4">
      <SignalFlowChain />

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
      <input ref={fileRef} type="file" accept=".wav,.wave,.flac,.mp3,.ogg,.oga,.m4a,audio/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.currentTarget.value = ""; }} />

      {/* linke Spalte */}
      <div className="grid gap-4 min-w-0">
        <Panel title={app.track.name} icon="wave" tone="text-amber"
          right={
            <div className="flex items-center gap-1.5">
              <span className="num text-[10px] text-mut hidden sm:inline">
                {app.track.container} · {app.track.sampleRate / 1000} kHz · {a?.channelCount === 1 ? "Mono" : "Stereo"}
              </span>
              <span className="text-[10px] text-dim hidden md:inline" title={tr("Herkunft des Materials – das Original wird nie verändert")}>
                {app.track.sourceLabel}{app.track.assetId ? ` · ${app.track.assetId}` : ""} · {tr("Original unverändert")}
              </span>
              <Btn kind="ghost" onClick={addCurrentTrackToPlaylist} title={tr("Track zur Musikbibliothek / DJ-Playlist hinzufügen")}>
                <Icon name="plus" size={12} /> {tr("In DJ-Set")} </Btn>
              <Btn kind="ghost" onClick={() => fileRef.current?.click()} title={tr("Andere Datei laden")}>
                <Icon name="upload" size={13} /> {tr("Neu laden")} </Btn>
            </div>
          }>
          <WaveformCanvas
            peaks={app.master && app.variant === "master" ? app.master.peaks : app.track.peaks}
            comparePeaks={app.master && app.variant === "master" ? app.track.peaks : null}
            enableZoom
            playhead={playhead}
            height={150}
            color={app.variant === "master" ? "#46d68c" : "#ffb454"}
            sections={app.track.music?.sections}
            duration={app.track.duration}
            markers={app.track.music ? app.track.music.beatTimes.filter((_, i) => i % 4 === 0) : undefined}
            onSeek={(f) => seekTo(f * app.track!.duration)}
          />
          <Transport />
        </Panel>

        {app.busy.active && (
          <Panel className="px-4 py-3"><ProgressBar fraction={app.busy.fraction} label={app.busy.label} /></Panel>
        )}

        {/* Vorher/Nachher + Plattform-Prognose */}
        <Panel title={tr("Vorher / Nachher")} icon="ab"
          right={app.master ? <StatusBadge status={qa!} /> : <span className="text-[10px] text-dim">{tr("noch kein Master")}</span>}>
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-mut text-[10px] uppercase tracking-[0.12em]">
                  <th className="text-left font-medium px-3.5 py-2">{tr("Messwert")}</th>
                  <th className="text-right font-medium px-3 py-2">{tr("Original")}</th>
                  <th className="text-right font-medium px-3 py-2">{tr("Master")}</th>
                  <th className="text-right font-medium px-3.5 py-2">Δ</th>
                </tr>
              </thead>
              <tbody className="num">
                {a && ([
                  ["Integrated Loudness", "integrated_lufs", a.integratedLufs, app.master?.analysis.integratedLufs, " LUFS"],
                  ["True Peak", "true_peak", a.truePeakDb, app.master?.analysis.truePeakDb, " dBTP"],
                  ["Loudness Range", "lra", a.lra, app.master?.analysis.lra, " LU"],
                  ["Crest-Faktor", "crest", a.crestDb, app.master?.analysis.crestDb, " dB"],
                  ["Stereo-Korrelation Ø", "correlation", a.corrMean, app.master?.analysis.corrMean, ""],
                  ...(app.track.tuning ? [["Kammerton A4", "concert_pitch", app.track.tuning.detectedA4Hz, app.master?.tuning?.detectedA4Hz, " Hz"] as [string, GlossaryId, number, number | undefined, string]] : []),
                ] as [string, GlossaryId, number, number | undefined, string][]).map(([label, tid, b, af, unit]) => {
                  const d = af !== undefined ? af - b : null;
                  return (
                    <tr key={label} className="border-t border-line/60">
                      <td className="px-3.5 py-1.5 text-mut font-body"><Term id={tid}>{label}</Term></td>
                      <td className="text-right px-3 py-1.5">{b.toFixed(2)}{unit}</td>
                      <td className="text-right px-3 py-1.5 text-amber">{af !== undefined ? af.toFixed(2) + unit : "–"}</td>
                      <td className={`text-right px-3.5 py-1.5 ${d === null ? "text-dim" : Math.abs(d) < 0.05 ? "text-dim" : d > 0 ? "text-grn" : "text-teal"}`}>
                        {d === null ? "–" : `${d >= 0 ? "+" : ""}${d.toFixed(2)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {playbackCheck && (
            <div className={`mx-3.5 my-2.5 px-3 py-2 rounded-md border text-[11.5px] flex items-center gap-2 ${
              playbackCheck.truePeakOk ? "bg-[#12291e]/60 border-[#2c6b49] text-grn" : "bg-[#321a1e]/60 border-[#77303a] text-rd"
            }`}>
              <Icon name={playbackCheck.truePeakOk ? "check" : "warn"} size={13} className="shrink-0" />
              <span><Term id="playback_penalty">{tr("Plattform-Prognose")}</Term>: {playbackCheck.message}</span>
            </div>
          )}
          {app.master && (
            <div className="flex flex-wrap gap-1.5 px-3.5 py-2.5 border-t border-line">
              {app.master.qa.map((c) => (
                <span key={c.id} className="flex items-center gap-1.5 text-[10.5px] text-mut bg-panel2 border border-line rounded px-2 py-0.5" title={`${c.value} – ${c.detail}`}>
                  <StatusBadge status={c.status} /> {c.name}
                </span>
              ))}
            </div>
          )}
        </Panel>

        {/* Export */}
        <Panel title={tr("Export")} icon="download" right={<span className="num text-[10px] text-teal">{expParams.sampleRate / 1000} kHz · {expFormat === "flac" ? `${expParams.bitDepth === 32 ? 24 : expParams.bitDepth}-bit FLAC` : expFormat === "mp3" ? "MP3 320 kbit/s" : expParams.bitDepth === 32 ? "32-bit Float" : `${expParams.bitDepth}-bit PCM`}</span>}>
          <div className="p-3.5 grid gap-3">
            <div className="flex flex-wrap gap-2 items-center">
              <Segmented<FormatOption> small value={expFormat} onChange={setExpFormat} options={formatOptions} />
              {!mp3Available && (
                <span className="text-[10px] text-dim"> {tr("MP3 optional:")} <span className="num">node tools/fetch-lame.mjs</span> (LAME, LGPL – nicht im Repo)
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <Segmented small value={expMode} onChange={setExpMode} options={[
                { id: "platform", label: `Plattform (${plat.short})` },
                { id: "cd", label: "CD (44,1/16)" },
                { id: "hires", label: tr("Hi-Res (24-bit)") },
                { id: "custom", label: "Custom" },
              ]} />
              {expMode === "custom" && (
                <span className="flex items-center gap-1.5">
                  <select value={String(expSr)} onChange={(e) => setExpSr(e.target.value === "original" ? "original" : parseInt(e.target.value))}
                    className="bg-panel2 border border-line2 rounded px-2 h-7 text-[12px] num">
                    <option value="original">{tr("Original-Rate")}</option>
                    <option value="44100">{tr("44,1 kHz")}</option>
                    <option value="48000">{tr("48 kHz")}</option>
                    <option value="96000">{tr("96 kHz")}</option>
                  </select>
                  <select value={expBits} onChange={(e) => setExpBits(parseInt(e.target.value) as 16 | 24 | 32)}
                    className="bg-panel2 border border-line2 rounded px-2 h-7 text-[12px] num">
                    <option value={16}>{tr("16-bit PCM")}</option>
                    <option value={24}>{tr("24-bit PCM")}</option>
                    <option value={32}>{tr("32-bit Float")}</option>
                  </select>
                </span>
              )}
            </div>
            {app.master && app.masterTuningMode !== "original" && (
              <div className="rounded-md border border-teal/50 bg-[#112826]/60 px-3 py-1.5 text-[11px] text-teal num">
                Exporthinweis (Stimmung geändert): Dieses Master wurde auf A4 = {app.masterTargetHz.toFixed(2)} Hz ({app.masterPitchMode === "varispeed" ? "Vari-Speed 64-Tap Sinc" : "Tempo-Lock WSOLA"}) transponiert. Sample-Rate bleibt getrennt wählbar ({expParams.sampleRate} Hz).
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Btn kind="primary" disabled={!app.master || app.busy.active} onClick={() => {
                void exportMaster({
                  format: expFormat,
                  bitDepth: expParams.bitDepth,
                  sampleRate: expParams.sampleRate,
                  targetLufs: null,
                  ceilingDb: app.settings.ceilingDb,
                });
              }}>
                <Icon name="download" size={14} /> {expFormat === "flac" ? "FLAC" : expFormat === "mp3" ? "MP3" : "WAV"} exportieren ({plat.short})
              </Btn>
              <Btn onClick={exportMusicReport}><Icon name="save" size={13} /> {tr("Analysebericht (.md)")}</Btn>
              <Btn disabled={!app.master || app.busy.active} onClick={() => exportStemsAction()}
                title={tr("Bänder (Bass/Mitten/Höhen) und Phantommitte/Seiten als einzelne WAV-Dateien – keine neuronale Trennung")}>
                <Icon name="layers" size={13} /> {tr("Stems (Band/Center-Side)")}
              </Btn>
              {!app.master && <span className="text-[11px] text-dim">{tr("Zuerst rechts „Mastering starten“ klicken.")}</span>}
            </div>
            {app.master && (
              <details className="mt-2 rounded-md border border-line/60 bg-panel-2/40 px-2.5 py-2">
                <summary className="cursor-pointer text-[11.5px] text-mut">
                  {tr("Stem-Mixer – Kanalzüge pro Band bzw. Mitte/Seite")}
                </summary>
                <p className="mt-1 text-[10.5px] text-dim leading-relaxed">
                  {tr("Ehrliche Einordnung: Das ist eine Frequenzband- bzw. Mitte/Seite-Zerlegung, keine Quellentrennung. Instrumente im selben Band bleiben zusammen. Die beiden Zerlegungen werden nie gleichzeitig summiert.")}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Segmented
                    value={app.stemMix.mode}
                    options={[{ id: "bands", label: tr("Frequenzbänder") }, { id: "ms", label: tr("Mitte/Seite") }]}
                    onChange={(v) => setStemMixMode(v as "bands" | "ms")}
                  />
                  <Btn onClick={() => resetStemMix()}><Icon name="reset" size={12} /> {tr("Zurücksetzen")}</Btn>
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {STEM_DEFS.map((def) => {
                    const dim = def.id === "center" || def.id === "side" ? app.stemMix.mode !== "ms" : app.stemMix.mode !== "bands";
                    return (
                      <div key={def.id} className={`flex items-center gap-2 rounded border border-line/50 px-2 py-1 ${dim ? "opacity-40" : ""}`}>
                        <button
                          type="button"
                          disabled={dim}
                          onClick={() => toggleStemMute(def.id as StemId)}
                          title={def.description}
                          className={`w-10 shrink-0 rounded px-1 py-0.5 text-[10.5px] ${app.stemMix.mute[def.id as StemId] ? "bg-red-500/30 text-red-200" : "bg-panel-2 text-mut"}`}>
                          {app.stemMix.mute[def.id as StemId] ? tr("stumm") : tr("an")}
                        </button>
                        <span className="min-w-0 flex-1 truncate text-[11px]" title={def.description}>{tr(def.label)}</span>
                        <input
                          type="range" min={-24} max={12} step={0.5}
                          value={app.stemMix.gainDb[def.id as StemId]}
                          disabled={dim}
                          aria-label={`${tr(def.label)} ${tr("Gain")}`}
                          onChange={(e) => setStemMixGain(def.id as StemId, Number(e.target.value))}
                          className="w-24 accent-amber"
                        />
                        <span className="num w-12 shrink-0 text-right text-[10.5px] text-mut">{app.stemMix.gainDb[def.id as StemId].toFixed(1)} dB</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Btn disabled={app.busy.active} onClick={() => applyStemMixAsVersion()}>
                    <Icon name="save" size={12} /> {tr("Als neue Master-Version")}
                  </Btn>
                  <Btn disabled={app.busy.active} onClick={() => exportStemMixAction()}>
                    <Icon name="download" size={12} /> {tr("Stem-Mix als WAV (24-bit)")}
                  </Btn>
                </div>
              </details>
            )}
            <p className="text-[10.5px] text-dim leading-relaxed"> {tr("Profil")} <span className="num text-mut">v{plat.version} ({plat.updatedAt})</span> · Ziel {app.settings.targetLufs} <Term id="lufs">{tr("LUFS")}</Term> · <Term id="ceiling">{tr("Ceiling")}</Term> {app.settings.ceilingDb} <Term id="true_peak">{tr("dBTP")}</Term> ·{" "}
              <Term id="resampling">{tr("Anti-Alias-Resampling")}</Term> · <Term id="dither">{tr("TPDF-Dither")}</Term> {tr("nur bei PCM-Reduktion · finale")} <Term id="qa">{tr("QA")}</Term>.
            </p>
          </div>
        </Panel>

        {/* Master-Versionen (A/B zwischen Durchläufen) */}
        {app.masterVersions.length > 0 && (
          <Panel title={`Master-Versionen (${app.masterVersions.length}) – A/B-Vergleich`} icon="layers" term="master_versions">
            <ul className="divide-y divide-line/60">
              {app.masterVersions.map((v) => {
                const active = app.activeMasterVersionId === v.id;
                return (
                  <li key={v.id} className={`px-3.5 py-2 flex flex-wrap items-center gap-2 text-[11.5px] ${active ? "bg-panel3/60" : "hover:bg-panel2/50"}`}>
                    <StatusBadge status={v.qaStatus} />
                    <span className="font-medium text-ink">{v.label}</span>
                    <span className="num text-[10.5px] text-mut">{v.lufs.toFixed(1)} LUFS · {v.truePeakDb.toFixed(2)} dBTP</span>
                    <span className="num text-[10px] text-dim ml-auto">{new Date(v.createdAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                    <Btn kind={active ? "blue" : "ghost"} onClick={() => activateMasterVersion(v.id)} className="h-6 text-[10.5px]">
                      {active ? "Aktiv (A/B)" : "Laden"}
                    </Btn>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </div>

      {/* rechte Spalte: Direktes Mastering mit Plattform + Frequenz (432 Hz) */}
      <div className="grid gap-4 content-start">
        <Panel title={tr("Mastering starten")} icon="sliders" tone="text-amber" term="platform_target">
          <div className="p-3.5 grid gap-3.5">
            {/* 1. Ziel-Plattform */}
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-mut font-medium"><Term id="platform_target">{tr("1. Ziel-Plattform")}</Term></span>
                <span className="num text-[10px] text-amber">{app.settings.targetLufs.toFixed(1)} LUFS · {app.settings.ceilingDb.toFixed(1)} dBTP</span>
              </div>
              <select
                value={app.platformId}
                onChange={(e) => setPlatform(e.target.value as PlatformId)}
                className="bg-panel2 border border-line2 rounded-md px-2.5 h-8 text-[12px] text-ink font-medium"
                aria-label={tr("Ziel-Plattform auswählen")}
              >
                {PLATFORM_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.targetLufs} LUFS / {p.ceilingDb} dBTP)
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-1">
                {(["spotify", "soundcloud", "soundcloud_dj", "apple", "youtube", "amazon", "tidal", "deezer", "club", "cd"] as PlatformId[]).map((id) => {
                  const p = getPlatformPreset(id);
                  return (
                    <button key={id} type="button" onClick={() => setPlatform(id)}
                      className={`px-2 py-0.5 rounded border text-[10px] transition ${app.platformId === id ? "bg-panel3 border-amber text-amber font-semibold" : "bg-bg border-line text-mut hover:text-ink"}`}>
                      {p.short}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-dim leading-snug">
                <span className="num text-mut">v{plat.version} · {plat.sourceLabel}:</span> {plat.summary}
              </p>
            </div>

            {/* 2. Ziel-Frequenz / Stimmung (z. B. 432 Hz) */}
            <div className="grid gap-1.5 pt-2.5 border-t border-line/70">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-mut font-medium"><Term id="tuning_432">{tr("2. Ziel-Frequenz (Kammerton A4)")}</Term></span>
                {app.track.tuning && (
                  <span className="num text-[10px] text-teal">Ist: {app.track.tuning.detectedA4Hz.toFixed(2)} Hz</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {([
                  ["original", "Original"],
                  ["432", "432 Hz"],
                  ["440", "440 Hz"],
                  ["528", "528 Hz (C5)"],
                  ["custom", "Frei …"],
                ] as [MasterTuningMode, string][]).map(([m, lbl]) => (
                  <button key={m} type="button" onClick={() => setMasterTuning(m)}
                    className={`px-2 py-1 rounded border text-[10.5px] num transition ${
                      app.masterTuningMode === m
                        ? "bg-[#142c2a] border-teal text-teal font-semibold"
                        : "bg-bg border-line text-mut hover:text-ink"
                    }`}>
                    {lbl}
                  </button>
                ))}
              </div>
              {app.masterTuningMode !== "original" && (
                <div className="grid gap-1.5 bg-panel2/80 border border-line rounded-md p-2 mt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] text-mut">{tr("A4 Ziel:")}</span>
                    <input type="number" step={0.01} min={380} max={480}
                      value={Number(app.masterTargetHz.toFixed(2))}
                      onChange={(e) => setMasterTuning("custom", parseFloat(e.target.value) || 432)}
                      className="num bg-bg border border-teal/60 rounded px-2 h-7 w-24 text-[12px] text-teal font-semibold" />
                    <span className="text-[10.5px] text-mut">{tr("Hz")}</span>
                  </div>
                  <Segmented small value={app.masterPitchMode}
                    onChange={(pm) => setMasterTuning(app.masterTuningMode, app.masterTargetHz, pm as PitchMode)}
                    options={[
                      { id: "varispeed", label: "Vari-Speed (Sinc)" },
                      { id: "tempolock", label: "Tempo-Lock (BPM fix)" },
                    ]} />
                </div>
              )}
            </div>

            {/* 3. Klang-Profil (6 dokumentierte Charaktere) & Intensität */}
            <div className="grid gap-2 pt-2.5 border-t border-line/70">
              <span className="text-[11px] text-mut font-medium">{tr("3. Klangcharakter & Intensität")}</span>
              <div className="grid grid-cols-2 gap-1">
                {PROFILE_LIST.map((pm) => (
                  <button key={pm.id} type="button" title={pm.hint} onClick={() => setProfile(pm.id)}
                    className={`text-left px-2 py-1.5 rounded border text-[10.5px] transition ${
                      app.profile === pm.id ? "bg-panel3 border-amber text-amber font-semibold" : "bg-bg border-line text-mut hover:text-ink"
                    }`}>
                    {pm.beginnerLabel}
                  </button>
                ))}
              </div>
              {app.profile === "custom" && <p className="text-[10.5px] text-amber -mt-1">{tr("Manuelle Kette aktiv – Regel-Engine umgangen.")}</p>}
              <label className="block">
                <span className="flex justify-between text-[11px] text-mut mb-0.5"><span><Term id="master_intensity">{tr("Intensität")}</Term></span><span className="num text-ink">{app.intensity} %</span></span>
                <input type="range" className="fader amber" min={0} max={100} step={1} value={app.intensity}
                  onChange={(e) => setIntensity(parseInt(e.target.value))} aria-label={tr("Intensität")} />
              </label>
              <div className="flex items-center justify-between text-[11px] text-mut">
                <Term id="silence_trim">{tr("Tote Intro-/Outro-Stille trimmen")}</Term>
                <Toggle on={app.masterTrimSilence} onChange={setMasterTrimSilence} label={tr("Stille automatisch trimmen")} />
              </div>
            </div>

            <Btn kind="primary" disabled={!a || app.busy.active} onClick={() => void startMastering()} className="h-10 justify-center text-[13px]">
              <Icon name="zap" size={15} /> {app.master ? `Neu mastern (${plat.short})` : `Mastering starten (${plat.short})`}
            </Btn>
            <p className="text-[10px] text-dim leading-relaxed">
              <Term id="rule_engine">{tr("Regel-Engine")}</Term> {app.masterTuningMode !== "original" ? `→ ${app.masterTargetHz.toFixed(1)} Hz ` : ""}→ DSP → Re-Analyse → <Term id="qa">{tr("QA")}</Term>.
              Taste <span className="num text-mut">{tr("M")}</span> {tr("startet,")} <span className="num text-mut">{"B"}</span> {tr("schaltet A/B um.")} </p>
          </div>
        </Panel>

        <Panel title={tr("Track-Info")} icon="info">
          <div className="grid grid-cols-2 gap-1.5 p-3">
            <Metric label={tr("Dauer")} value={fmtTime(app.track.duration)} />
            <Metric label={tr("Sample-Rate")} term="sample_rate" value={`${app.track.sampleRate}`} unit={tr("Hz")} />
            <Metric label={tr("Bit-Tiefe")} term="bit_depth" value={app.track.bitDepth ? `${app.track.bitDepth}` : "–"} unit={app.track.bitDepth ? "bit" : "(Container)"} />
            <Metric label={tr("Kammerton A4")} term="concert_pitch" value={app.track.tuning ? app.track.tuning.detectedA4Hz.toFixed(2) : "…"} unit={tr("Hz")} tone="text-teal" />
            <Metric label={tr("Sample Peak")} term="sample_peak" value={a ? a.samplePeakDb.toFixed(2) : "…"} unit={tr("dBFS")} />
            <Metric label={tr("True Peak")} term="true_peak" value={a ? a.truePeakDb.toFixed(2) : "…"} unit={tr("dBTP")} tone="text-amber" />
            <Metric label={tr("RMS")} term="rms" value={a ? a.rmsDb.toFixed(2) : "…"} unit={tr("dBFS")} />
            <Metric label={tr("Clipping")} term="clipping" value={a ? `${a.clippingSamples}` : "…"} tone={a && a.clippingSamples > 0 ? "text-rd" : "text-grn"} />
          </div>
        </Panel>

        <Panel title={tr("Analyse-Kurzbefund")} icon="activity" right={
          <Btn kind="ghost" onClick={() => setPage("analyse")}>{tr("Details")} <Icon name="chevron" size={11} /></Btn>
        }>
          {a ? (
            <div className="p-3 grid gap-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <Metric label={tr("Integrated")} term="integrated_lufs" value={a.integratedLufs.toFixed(1)} unit={tr("LUFS")} />
                <Metric label={tr("LRA")} term="lra" value={a.lra.toFixed(1)} unit={tr("LU")} />
                <Metric label={tr("Korrelation Ø")} term="correlation" value={a.channelCount > 1 ? a.corrMean.toFixed(2) : "Mono"} tone={a.channelCount > 1 && a.corrMean < 0.2 ? "text-rd" : ""} />
                <Metric label={tr("Crest")} term="crest" value={a.crestDb.toFixed(1)} unit={tr("dB")} />
              </div>
              <div className={`text-[11.5px] rounded-md border px-2.5 py-2 ${app.track.findings.some((f) => f.severity === "kritisch") ? "border-[#77303a] bg-[#321a1e]/50 text-rd" : app.track.findings.length ? "border-[#6e5a24] bg-[#2e2512]/50 text-amber" : "border-[#2c6b49] bg-[#12291e]/50 text-grn"}`}>
                {app.track.findings.length === 0
                  ? tr("Keine technischen Auffälligkeiten erkannt.")
                  : `${app.track.findings.length} Befund(e): ${app.track.findings.slice(0, 2).map((f) => f.title).join(" · ")}${app.track.findings.length > 2 ? " …" : ""}`}
              </div>
              {app.track.music && (
                <button type="button" onClick={() => setPage("musik")} className="text-left text-[11.5px] text-teal hover:underline flex items-center gap-1.5">
                  <Icon name="note" size={12} />
                  {app.track.music.bpm} BPM · {app.track.music.keyName} {app.track.music.keyMode} · {app.track.music.sections.length} Abschnitte – Musik-Intelligenz öffnen
                </button>
              )}
            </div>
          ) : (
            <div className="p-4 text-[12px] text-mut">{app.analyzing ? tr("Analyse läuft …") : "–"}</div>
          )}
        </Panel>
      </div>
      </div>
    </div>
  );
}
