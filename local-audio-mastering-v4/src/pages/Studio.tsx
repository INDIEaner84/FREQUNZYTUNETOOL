/** Studio – Hauptansicht: Import, Wellenform, Plattform- & 432-Hz-Mastering, A/B-Vergleich, Export. */
import { useRef, useState } from "react";
import { estimatePlatformPlayback, getPlatformPreset, PLATFORM_PRESETS, type PlatformId } from "@/lib/audio/platforms";
import { PROFILE_LIST, qaOverall } from "@/lib/audio/rules";
import { a4ForNoteFrequency, nearestGridPreset, SOLFEGGIO_PRESETS, type PitchMode } from "@/lib/audio/tuning";
import type { GlossaryId } from "@/lib/glossary";
import type { ExportFormat } from "@/lib/audio/encodeExport";
import {
  activateMasterVersion, addCurrentTrackToPlaylist, addDemoSetToPlaylist, addFilesToPlaylist,
  applyCustomTargetHz, effectiveTargetA4, exportMaster, exportMusicReport, fmtTime, forgetCustomHz,
  importFile, loadDemoTrack, seekTo, setIntensity, setMasterTrimSilence, setMasterTuning,
  setPage, setPlatform, setProfile, setSolfeggioTarget, startMastering, toggleTuningAudition,
  useApp, type MasterTuningMode,
} from "@/lib/store";
import { LiveReactionPanel } from "@/ui/LiveVisuals";
import { Btn, Hint, Icon, Metric, Panel, ProgressBar, Segmented, StatusBadge, Toggle } from "@/ui/components";
import { WaveformCanvas } from "@/ui/canvas";
import { Term } from "@/ui/tooltip";
import { Transport, usePlayhead } from "@/ui/transport";

const SIGNAL_PATH = ["Import", "Analyse", "Plattform & 432 Hz", "Regel-Engine", "DSP-Kette", "Re-Analyse & QA", "Export"];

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
          <h2 className="font-display text-[22px] font-bold tracking-tight">Mastering Studio & Live-DJ-Musikplayer</h2>
          <p className="text-mut text-[13px] mt-1 max-w-lg mx-auto">
            Ziehe einen einzelnen Song zum Mastern (Spotify, SoundCloud, 432 Hz …) oder direkt mehrere Songs / einen ganzen Musikordner für den Live-DJ-Player hierher – 100 % lokal ohne Upload.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
            <Btn kind="primary" onClick={onPickSingle}><Icon name="upload" size={14} /> Song mastern</Btn>
            <Btn kind="blue" onClick={onPickLibrary}><Icon name="headphones" size={14} /> Musikbibliothek / DJ-Mix laden</Btn>
            <Btn onClick={loadDemoTrack}><Icon name="zap" size={14} /> Demo-Track</Btn>
            <Btn kind="ghost" onClick={() => void addDemoSetToPlaylist().then(() => setPage("playlist"))}>
              <Icon name="shuffle" size={13} /> 3-Track DJ-Demo starten
            </Btn>
          </div>
          <p className="num text-[10.5px] text-dim mt-4">
            WAV · FLAC · MP3 · OGG · Alle Fachbegriffe im Studio werden beim Überfahren mit der Maus erklärt.
          </p>
        </div>
      </div>

      {/* 3-Schritt-Kurzanleitung */}
      <div className="grid sm:grid-cols-3 gap-2.5">
        <div className="bg-panel border border-line rounded-lg p-3">
          <div className="num text-[10px] text-amber uppercase tracking-[0.14em] font-semibold">Schritt 1 · Laden</div>
          <div className="text-[12px] text-ink font-medium mt-0.5">Einzeltrack oder ganze Bibliothek</div>
          <p className="text-[11px] text-mut mt-1 leading-snug">Automatische Messung von <Term id="lufs">LUFS</Term>, <Term id="bpm">BPM</Term>, <Term id="camelot">Camelot</Term> & <Term id="concert_pitch">Kammerton A4</Term>.</p>
        </div>
        <div className="bg-panel border border-line rounded-lg p-3">
          <div className="num text-[10px] text-teal uppercase tracking-[0.14em] font-semibold">Schritt 2 · Ziel wählen</div>
          <div className="text-[12px] text-ink font-medium mt-0.5">Plattform & Stimmung (z. B. 432 Hz)</div>
          <p className="text-[11px] text-mut mt-1 leading-snug">Spotify, SoundCloud, Apple Music, Club + optionale <Term id="tuning_432">432-Hz-Stimmung</Term> oder <Term id="isochronic">Isochrone Beats</Term>.</p>
        </div>
        <div className="bg-panel border border-line rounded-lg p-3">
          <div className="num text-[10px] text-blu uppercase tracking-[0.14em] font-semibold">Schritt 3 · Hören & Export</div>
          <div className="text-[12px] text-ink font-medium mt-0.5">Live-DJ-Set oder Master-WAV</div>
          <p className="text-[11px] text-mut mt-1 leading-snug"><Term id="loudness_match">Lautheitsabgeglichener A/B-Check</Term>, <Term id="live_auto_dj">Live Auto-DJ</Term> oder 24-bit WAV mit <Term id="qa">Post-Render-QA</Term>.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10.5px] text-mut bg-panel border border-line rounded-lg px-4 py-2.5">
        <span className="uppercase tracking-[0.14em] text-dim mr-2 font-display font-semibold">Signalweg</span>
        {SIGNAL_PATH.map((s, i) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 bg-panel2 border border-line rounded text-ink/80">{s}</span>
            {i < SIGNAL_PATH.length - 1 && <Icon name="chevron" size={10} className="text-dim" />}
          </span>
        ))}
      </div>
      <Hint>
        Indieaner arbeitet ohne KI: Deterministische Messanalyse (<Term id="lufs">ITU-R BS.1770</Term>, <Term id="fft">FFT</Term>, <Term id="true_peak">True-Peak-Oversampling</Term>)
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
  const [expFormat, setExpFormat] = useState<ExportFormat>("wav");
  const [mp3Bitrate, setMp3Bitrate] = useState(320);
  const [oggQuality, setOggQuality] = useState(6);
  const [customInput, setCustomInput] = useState("");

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

  return (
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
              <Btn kind="ghost" onClick={addCurrentTrackToPlaylist} title="Track zur Musikbibliothek / DJ-Playlist hinzufügen">
                <Icon name="plus" size={12} /> In DJ-Set
              </Btn>
              <Btn kind="ghost" onClick={() => fileRef.current?.click()} title="Andere Datei laden">
                <Icon name="upload" size={13} /> Neu laden
              </Btn>
            </div>
          }>
          <WaveformCanvas peaks={app.master && app.variant === "master" ? app.master.peaks : app.track.peaks} playhead={playhead} height={150}
            color={app.variant === "master" ? "var(--color-grn)" : "var(--color-amber)"}
            sections={app.track.music?.sections} duration={app.track.duration}
            markers={app.track.music ? app.track.music.beatTimes.filter((_, i) => i % 4 === 0) : undefined}
            onSeek={(f) => seekTo(f * app.track!.duration)} />
          <Transport />
          <div className="p-3 border-t border-line">
            <LiveReactionPanel compact />
          </div>
        </Panel>

        {app.busy.active && (
          <Panel className="px-4 py-3"><ProgressBar fraction={app.busy.fraction} label={app.busy.label} /></Panel>
        )}

        {/* Vorher/Nachher + Plattform-Prognose */}
        <Panel title="Vorher / Nachher" icon="ab"
          right={app.master ? <StatusBadge status={qa!} /> : <span className="text-[10px] text-dim">noch kein Master</span>}>
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-mut text-[10px] uppercase tracking-[0.12em]">
                  <th className="text-left font-medium px-3.5 py-2">Messwert</th>
                  <th className="text-right font-medium px-3 py-2">Original</th>
                  <th className="text-right font-medium px-3 py-2">Master</th>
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
              playbackCheck.truePeakOk ? "bg-grn/10/60 border-grn/45 text-grn" : "bg-rd/15/60 border-rd/50 text-rd"
            }`}>
              <Icon name={playbackCheck.truePeakOk ? "check" : "warn"} size={13} className="shrink-0" />
              <span><Term id="playback_penalty">Plattform-Prognose</Term>: {playbackCheck.message}</span>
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
        <Panel title="Export" icon="download" right={<span className="num text-[10px] text-teal">{expFormat === "wav" ? `${expParams.sampleRate / 1000} kHz · ${expParams.bitDepth === 32 ? "32-bit Float" : `${expParams.bitDepth}-bit PCM`}` : expFormat === "flac" ? `${expParams.sampleRate / 1000} kHz · ${expBits === 16 ? 16 : 24}-bit verlustfrei` : expFormat === "mp3" ? `max. 48 kHz · ${mp3Bitrate} kbps CBR` : `${expParams.sampleRate / 1000} kHz · VBR Q${oggQuality}`}</span>}>
          <div className="p-3.5 grid gap-3">
            <div className="flex flex-wrap gap-2 items-center">
              <Segmented small value={expMode} onChange={setExpMode} options={[
                { id: "platform", label: `Plattform (${plat.short})` },
                { id: "cd", label: "CD (44,1/16)" },
                { id: "hires", label: "Hi-Res (24-bit)" },
                { id: "custom", label: "Custom" },
              ]} />
              {expMode === "custom" && (
                <span className="flex items-center gap-1.5">
                  <select value={String(expSr)} onChange={(e) => setExpSr(e.target.value === "original" ? "original" : parseInt(e.target.value))}
                    className="bg-panel2 border border-line2 rounded px-2 h-7 text-[12px] num">
                    <option value="original">Original-Rate</option>
                    <option value="44100">44,1 kHz</option>
                    <option value="48000">48 kHz</option>
                    <option value="96000">96 kHz</option>
                  </select>
                  <select value={expBits} onChange={(e) => setExpBits(parseInt(e.target.value) as 16 | 24 | 32)}
                    className="bg-panel2 border border-line2 rounded px-2 h-7 text-[12px] num">
                    <option value={16}>16-bit PCM</option>
                    <option value={24}>24-bit PCM</option>
                    <option value={32}>32-bit Float</option>
                  </select>
                </span>
              )}
            </div>
            {app.master && app.masterTuningMode !== "original" && (
              <div className="rounded-md border border-teal/50 bg-teal/10/60 px-3 py-1.5 text-[11px] text-teal num">
                Exporthinweis (Stimmung geändert): Dieses Master wurde auf {app.masterTuningMode === "solfeggio"
                  ? `${app.masterSolfeggioNote} = ${app.masterSolfeggioHz.toFixed(2)} Hz (A4 ≈ ${a4ForNoteFrequency(app.masterSolfeggioNote, app.masterSolfeggioHz).toFixed(2)} Hz)`
                  : `A4 = ${app.masterTargetHz.toFixed(2)} Hz`} ({app.masterPitchMode === "varispeed" ? "Vari-Speed 64-Tap Sinc" : "Tempo-Lock WSOLA"}) transponiert. Sample-Rate bleibt getrennt wählbar ({expParams.sampleRate} Hz).
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Segmented small value={expFormat} onChange={(v) => setExpFormat(v as ExportFormat)} options={[
                { id: "wav", label: "WAV (PCM)" },
                { id: "flac", label: "FLAC" },
                { id: "ogg", label: "OGG Vorbis" },
                { id: "mp3", label: "MP3" },
              ]} />
              {expFormat === "flac" && (
                <select value={expBits === 16 ? 16 : 24} onChange={(e) => setExpBits(parseInt(e.target.value) as 16 | 24)}
                  className="bg-panel2 border border-line2 rounded px-2 h-7 text-[12px] num">
                  <option value={16}>16-bit</option>
                  <option value={24}>24-bit</option>
                </select>
              )}
              {expFormat === "mp3" && (
                <select value={mp3Bitrate} onChange={(e) => setMp3Bitrate(parseInt(e.target.value))}
                  className="bg-panel2 border border-line2 rounded px-2 h-7 text-[12px] num">
                  {[128, 192, 256, 320].map((b) => <option key={b} value={b}>{b} kbps CBR</option>)}
                </select>
              )}
              {expFormat === "ogg" && (
                <select value={oggQuality} onChange={(e) => setOggQuality(parseInt(e.target.value))}
                  className="bg-panel2 border border-line2 rounded px-2 h-7 text-[12px] num">
                  {[3, 5, 6, 8, 10].map((q) => <option key={q} value={q}>VBR Q{q}</option>)}
                </select>
              )}
              <Btn kind="primary" disabled={!app.master || app.busy.active} onClick={() => {
                void exportMaster({
                  bitDepth: expParams.bitDepth,
                  sampleRate: expParams.sampleRate,
                  targetLufs: null,
                  ceilingDb: app.settings.ceilingDb,
                  format: expFormat,
                  compressed: { bitDepth: expBits === 16 ? 16 : 24, mp3Bitrate, oggQuality },
                });
              }}>
                <Icon name="download" size={14} /> {expFormat === "wav" ? "WAV" : expFormat.toUpperCase()} exportieren ({plat.short})
              </Btn>
              <Btn onClick={exportMusicReport}><Icon name="save" size={13} /> Analysebericht (.md)</Btn>
              {!app.master && <span className="text-[11px] text-dim">Zuerst rechts „Mastering starten“ klicken.</span>}
            </div>
            <p className="text-[10.5px] text-dim leading-relaxed">
              Profil <span className="num text-mut">v{plat.version} ({plat.updatedAt})</span> · Ziel {app.settings.targetLufs} <Term id="lufs">LUFS</Term> · <Term id="ceiling">Ceiling</Term> {app.settings.ceilingDb} <Term id="true_peak">dBTP</Term> ·{" "}
              <Term id="resampling">Anti-Alias-Resampling</Term> · <Term id="dither">TPDF-Dither</Term> nur bei WAV/PCM-Reduktion · finale <Term id="qa">QA</Term> ·{" "}
              FLAC/OGG/MP3 kodieren lokal (WASM, ohne Cloud).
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
        <Panel title="Mastering starten" icon="sliders" tone="text-amber" term="platform_target">
          <div className="p-3.5 grid gap-3.5">
            {/* 1. Ziel-Plattform */}
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-mut font-medium"><Term id="platform_target">1. Ziel-Plattform</Term></span>
                <span className="num text-[10px] text-amber">{app.settings.targetLufs.toFixed(1)} LUFS · {app.settings.ceilingDb.toFixed(1)} dBTP</span>
              </div>
              <select
                value={app.platformId}
                onChange={(e) => setPlatform(e.target.value as PlatformId)}
                className="bg-panel2 border border-line2 rounded-md px-2.5 h-8 text-[12px] text-ink font-medium"
                aria-label="Ziel-Plattform auswählen"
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
                <span className="text-mut font-medium"><Term id="tuning_432">2. Ziel-Frequenz (Kammerton A4 / Solfeggio)</Term></span>
                {app.track.tuning && (
                  <span className="num text-[10px] text-teal">Ist: {app.track.tuning.detectedA4Hz.toFixed(2)} Hz</span>
                )}
              </div>
              {app.track.tuning && (() => {
                const ng = nearestGridPreset(app.track.tuning.detectedA4Hz);
                return ng ? (
                  <p className="text-[10px] text-teal num leading-snug -mt-0.5">
                    Nächstes Raster: {ng.preset.label} ({ng.preset.a4Hz.toFixed(2)} Hz) · {ng.deltaHz >= 0 ? "+" : ""}{ng.deltaHz.toFixed(2)} Hz / {ng.deltaCents >= 0 ? "+" : ""}{ng.deltaCents.toFixed(1)} ct
                  </p>
                ) : null;
              })()}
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
                        ? "bg-teal/10 border-teal text-teal font-semibold"
                        : "bg-bg border-line text-mut hover:text-ink"
                    }`}>
                    {lbl}
                  </button>
                ))}
              </div>
              {app.masterTuningMode !== "solfeggio" && (
                <div className="flex flex-wrap gap-1">
                  {SOLFEGGIO_PRESETS.slice(0, 6).map((p) => (
                    <button key={p.hz} type="button" title={`${p.desc} · ${p.note} = ${p.hz} Hz`}
                      onClick={() => setSolfeggioTarget(p.hz, p.note)}
                      className="px-2 py-0.5 rounded border border-line bg-bg text-[10px] num text-mut hover:text-teal hover:border-teal transition">
                      {p.note} = {p.hz}
                    </button>
                  ))}
                  <button type="button" onClick={() => setSolfeggioTarget(963, "B5")}
                    className="px-2 py-0.5 rounded border border-line bg-bg text-[10px] num text-mut hover:text-teal hover:border-teal transition">
                    … Solfeggio 174–963
                  </button>
                </div>
              )}
              {app.masterTuningMode !== "original" && (
                <div className="grid gap-1.5 bg-panel2/80 border border-line rounded-md p-2 mt-0.5">
                  {app.masterTuningMode === "solfeggio" ? (
                    <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                      <span className="text-teal font-semibold">Solfeggio:</span>
                      <select value={app.masterSolfeggioNote}
                        onChange={(e) => setSolfeggioTarget(app.masterSolfeggioHz, e.target.value)}
                        className="bg-bg border border-teal/60 rounded px-1.5 h-7 text-[11px] num text-teal">
                        {["F3", "C#4", "G4", "G#4", "C5", "D#5", "F#5", "G#5", "B5"].map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                      <span className="text-mut">=</span>
                      <input type="number" step={0.01} min={20} max={20000}
                        value={Number(app.masterSolfeggioHz.toFixed(2))}
                        onChange={(e) => setSolfeggioTarget(parseFloat(e.target.value) || 528, app.masterSolfeggioNote)}
                        className="num bg-bg border border-teal/60 rounded px-2 h-7 w-24 text-[12px] text-teal font-semibold" />
                      <span className="text-mut">Hz → A4 ≈ {a4ForNoteFrequency(app.masterSolfeggioNote, app.masterSolfeggioHz).toFixed(2)} Hz</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] text-mut">A4 Ziel:</span>
                        <input type="number" step={0.01} min={380} max={480}
                          value={Number(effectiveTargetA4().toFixed(2))}
                          onChange={(e) => setMasterTuning("custom", parseFloat(e.target.value) || 432)}
                          className="num bg-bg border border-teal/60 rounded px-2 h-7 w-24 text-[12px] text-teal font-semibold" />
                        <span className="text-[10.5px] text-mut">Hz</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input type="number" step={0.01} min={20} max={20000} inputMode="decimal" placeholder="eigene Hz (20–20000)"
                          value={customInput}
                          onChange={(e) => setCustomInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") { const v = parseFloat(customInput.replace(",", ".")); if (Number.isFinite(v)) { applyCustomTargetHz(v); setCustomInput(""); } } }}
                          className="num bg-bg border border-line2 rounded px-2 h-7 w-36 text-[11px] text-ink" />
                        <Btn kind="ghost" className="h-7 text-[10.5px]" onClick={() => { const v = parseFloat(customInput.replace(",", ".")); if (Number.isFinite(v)) { applyCustomTargetHz(v); setCustomInput(""); } }}>
                          Übernehmen
                        </Btn>
                        {app.settings.customHzList.length > 0 && (
                          <span className="flex flex-wrap gap-1">
                            {app.settings.customHzList.map((hz) => (
                              <span key={hz} className="inline-flex items-center rounded border border-line bg-bg text-[10px] num text-mut">
                                <button type="button" onClick={() => applyCustomTargetHz(hz)} className="px-1.5 py-0.5 hover:text-ink" title="Als Ziel setzen">{hz.toFixed(2)}</button>
                                <button type="button" onClick={() => forgetCustomHz(hz)} className="px-1 py-0.5 text-dim hover:text-rd" aria-label={`${hz.toFixed(2)} Hz entfernen`}>×</button>
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                  <Segmented small value={app.masterPitchMode}
                    onChange={(pm) => setMasterTuning(app.masterTuningMode, app.masterTargetHz, pm as PitchMode)}
                    options={[
                      { id: "varispeed", label: "Vari-Speed (Sinc)" },
                      { id: "tempolock", label: "Tempo-Lock (BPM fix)" },
                    ]} />
                  <button type="button" onClick={toggleTuningAudition}
                    className="justify-self-start text-[10.5px] text-teal hover:underline flex items-center gap-1"
                    title="Wiedergabe per Vari-Speed mit dem Pitch-Faktor der Zielstimmung – ohne zu rendern (Tempo ändert sich mit).">
                    <Icon name="play" size={11} /> {Math.abs(app.playbackRate - 1) > 1e-4 ? "Hörcheck beenden" : "Hörcheck (ohne Rendern)"}
                  </button>
                </div>
              )}
            </div>

            {/* 3. Klang-Profil (6 dokumentierte Charaktere) & Intensität */}
            <div className="grid gap-2 pt-2.5 border-t border-line/70">
              <span className="text-[11px] text-mut font-medium">3. Klangcharakter & Intensität</span>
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
              {app.profile === "custom" && <p className="text-[10.5px] text-amber -mt-1">Manuelle Kette aktiv – Regel-Engine umgangen.</p>}
              <label className="block">
                <span className="flex justify-between text-[11px] text-mut mb-0.5"><span>Intensität</span><span className="num text-ink">{app.intensity} %</span></span>
                <input type="range" className="fader amber" min={0} max={100} step={1} value={app.intensity}
                  onChange={(e) => setIntensity(parseInt(e.target.value))} aria-label="Intensität" />
              </label>
              <div className="flex items-center justify-between text-[11px] text-mut">
                <Term id="silence_trim">Tote Intro-/Outro-Stille trimmen</Term>
                <Toggle on={app.masterTrimSilence} onChange={setMasterTrimSilence} label="Stille automatisch trimmen" />
              </div>
            </div>

            <Btn kind="primary" disabled={!a || app.busy.active} onClick={() => void startMastering()} className="h-10 justify-center text-[13px]">
              <Icon name="zap" size={15} /> {app.master ? `Neu mastern (${plat.short})` : `Mastering starten (${plat.short})`}
            </Btn>
            <p className="text-[10px] text-dim leading-relaxed">
              <Term id="rule_engine">Regel-Engine</Term> {app.masterTuningMode === "solfeggio" ? `→ ${app.masterSolfeggioNote} = ${app.masterSolfeggioHz.toFixed(1)} Hz ` : app.masterTuningMode !== "original" ? `→ ${app.masterTargetHz.toFixed(1)} Hz ` : ""}→ DSP → Re-Analyse → <Term id="qa">QA</Term>.
              Taste <span className="num text-mut">M</span> startet, <span className="num text-mut">B</span> schaltet A/B um.
            </p>
          </div>
        </Panel>

        <Panel title="Track-Info" icon="info">
          {(app.track.meta?.coverDataUrl || app.track.meta?.artist || app.track.meta?.album) && (
            <div className="flex items-center gap-3 px-3 pt-3">
              {app.track.meta?.coverDataUrl && (
                <img src={app.track.meta.coverDataUrl} alt="Cover aus ID3-Tag" className="w-16 h-16 rounded object-cover border border-line2 shrink-0" />
              )}
              <div className="min-w-0 text-[11.5px] leading-snug">
                {app.track.meta?.artist && <div className="text-ink font-medium truncate">{app.track.meta.artist}</div>}
                {app.track.meta?.album && <div className="text-mut truncate">{app.track.meta.album}{app.track.meta?.year ? ` (${app.track.meta.year})` : ""}</div>}
                {app.track.meta?.genre && <div className="text-dim truncate">{app.track.meta.genre}</div>}
                <div className="text-[10px] text-dim mt-0.5">ID3-Tags (lokal aus der Datei gelesen)</div>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5 p-3">
            <Metric label="Dauer" value={fmtTime(app.track.duration)} />
            <Metric label="Sample-Rate" term="sample_rate" value={`${app.track.sampleRate}`} unit="Hz" />
            <Metric label="Bit-Tiefe" term="bit_depth" value={app.track.bitDepth ? `${app.track.bitDepth}` : "–"} unit={app.track.bitDepth ? "bit" : "(Container)"} />
            <Metric label="Kammerton A4" term="concert_pitch" value={app.track.tuning ? app.track.tuning.detectedA4Hz.toFixed(2) : "…"} unit="Hz" tone="text-teal" />
            <Metric label="Sample Peak" term="sample_peak" value={a ? a.samplePeakDb.toFixed(2) : "…"} unit="dBFS" />
            <Metric label="True Peak" term="true_peak" value={a ? a.truePeakDb.toFixed(2) : "…"} unit="dBTP" tone="text-amber" />
            <Metric label="RMS" term="rms" value={a ? a.rmsDb.toFixed(2) : "…"} unit="dBFS" />
            <Metric label="Clipping" term="clipping" value={a ? `${a.clippingSamples}` : "…"} tone={a && a.clippingSamples > 0 ? "text-rd" : "text-grn"} />
          </div>
        </Panel>

        <Panel title="Analyse-Kurzbefund" icon="activity" right={
          <Btn kind="ghost" onClick={() => setPage("analyse")}>Details <Icon name="chevron" size={11} /></Btn>
        }>
          {a ? (
            <div className="p-3 grid gap-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <Metric label="Integrated" term="integrated_lufs" value={a.integratedLufs.toFixed(1)} unit="LUFS" />
                <Metric label="LRA" term="lra" value={a.lra.toFixed(1)} unit="LU" />
                <Metric label="Korrelation Ø" term="correlation" value={a.channelCount > 1 ? a.corrMean.toFixed(2) : "Mono"} tone={a.channelCount > 1 && a.corrMean < 0.2 ? "text-rd" : ""} />
                <Metric label="Crest" term="crest" value={a.crestDb.toFixed(1)} unit="dB" />
              </div>
              <div className={`text-[11.5px] rounded-md border px-2.5 py-2 ${app.track.findings.some((f) => f.severity === "kritisch") ? "border-rd/50 bg-rd/15/50 text-rd" : app.track.findings.length ? "border-amber/50 bg-amber/10/50 text-amber" : "border-grn/45 bg-grn/10/50 text-grn"}`}>
                {app.track.findings.length === 0
                  ? "Keine technischen Auffälligkeiten erkannt."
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
            <div className="p-4 text-[12px] text-mut">{app.analyzing ? "Analyse läuft …" : "–"}</div>
          )}
        </Panel>
      </div>
    </div>
  );
}
