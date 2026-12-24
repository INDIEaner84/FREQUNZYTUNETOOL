/** Mastering Desk – Module links, Wellenform/Protokoll rechts. */
import { useState } from "react";
import { PLATFORM_PRESETS, type PlatformId } from "@/lib/audio/platforms";
import { buildChain, PROFILE_LIST, type ChainSettings } from "@/lib/audio/rules";
import { chainGainStages, chainGainTotalDb } from "@/lib/audio/gainStaging";
import {
  deletePreset, loadPreset, patchChain, resetMasteringDefaults, savePreset, seekTo, setIntensity,
  setMasterTuning, renderProfileComparison, setPlatform, setProfile, startMastering, updateSettings,
  useApp, type MasterTuningMode,
} from "@/lib/store";
import { Btn, Fader, Hint, Icon, Led, Panel, ProgressBar, StatusBadge } from "@/ui/components";
import type { GlossaryId } from "@/lib/glossary";
import { GrCanvas, SpectrumCanvas, WaveformCanvas } from "@/ui/canvas";
import { ABComparePanel } from "@/ui/ABComparePanel";
import { RackPanel } from "@/ui/RackPanel";
import { SignalFlowChain } from "@/ui/SignalFlowChain";
import { Term } from "@/ui/tooltip";
import { Transport, usePlayhead } from "@/ui/transport";
import { tr } from "@/i18n";

function ModuleHeader({ name, term, on, onToggle, onReset, fixed }: {
  name: string; term?: GlossaryId; on: boolean; onToggle?: () => void; onReset: () => void; fixed?: boolean;
}) {
  const label = (
    <>
      <Led on={on} color="amber" />
      <span className={`font-display text-[11px] font-semibold tracking-[0.14em] uppercase ${on ? "text-ink" : "text-dim line-through"}`}>
        {term ? <Term id={term}>{name}</Term> : name}
      </span>
    </>
  );
  return (
    <div className="flex items-center gap-2 px-3 h-9 border-b border-line">
      {fixed || !onToggle ? (
        /* Feste Stufe: keine Attrappen-Schaltfläche, nur ehrliche Kennzeichnung. */
        <span className="flex items-center gap-1.5" title={tr("Feste Stufe – immer im Signalweg")}>{label}</span>
      ) : (
        <button type="button" onClick={onToggle} className="flex items-center gap-1.5 group" title={on ? tr("Modul aktiv – klicken für Bypass") : tr("Bypass – klicken für Aktivierung")}>
          {label}
        </button>
      )}
      <button type="button" onClick={onReset} title={tr("Auf Profilstandard zurücksetzen")}
        className="ml-auto text-dim hover:text-ink transition"><Icon name="refresh" size={12} /></button>
    </div>
  );
}

export default function Mastering() {
  const app = useApp();
  const t = app.track;
  const c = app.chain;
  const time = usePlayhead(20);
  const [presetName, setPresetName] = useState("");

  if (!t) {
    return (
      <div className="max-w-xl mx-auto pt-10 text-center text-mut">
        <Icon name="sliders" size={28} className="mx-auto mb-3 text-dim" />
        <p className="text-[13px]">{tr("Kein Track geladen. Im Studio eine Datei importieren oder den Demo-Track erzeugen.")}</p>
      </div>
    );
  }

  const up = (patch: Partial<ChainSettings>) => patchChain(patch, true);
  const baseline = buildChain(app.profile !== "custom" ? app.profile : "neutral", app.intensity);
  const resetModule = (key: keyof ChainSettings) =>
    patchChain({ [key]: JSON.parse(JSON.stringify(baseline[key])) } as Partial<ChainSettings>, false);
  const isMono = (t.analysis?.channelCount ?? 2) < 2;

  return (
    <div className="grid gap-4">
      <SignalFlowChain />
      <RackPanel />

      <Panel
        title={tr("Pegel, Loudness & Clipping")}
        icon="zap"
        tone="text-blu"
        right={app.master ? <StatusBadge status={app.master.clipping.level === "KRITISCH" ? "FAIL" : app.master.clipping.level === "WARNUNG" ? "WARNUNG" : "PASS"} /> : undefined}
      >
        <div className="p-3.5 grid gap-3 lg:grid-cols-[1fr_1fr]">
          <div className="grid gap-1.5">
            <div className="text-[10px] uppercase tracking-[0.12em] text-dim">{tr("Messung (immer aktiv, signalneutral)")}</div>
            <div className="num text-[12px] text-mut">
              {t.analysis ? `${t.analysis.integratedLufs.toFixed(1)} LUFS · ${t.analysis.truePeakDb.toFixed(2)} dBTP` : "—"}
              <span className="text-dim"> → </span>
              {app.master ? `${app.master.analysis.integratedLufs.toFixed(1)} LUFS · ${app.master.analysis.truePeakDb.toFixed(2)} dBTP` : tr("noch kein Master")}
            </div>
            <div className="text-[10px] text-dim">
              {tr("Ziel")} {app.settings.targetLufs.toFixed(1)} LUFS / {app.settings.ceilingDb.toFixed(1)} dBTP ·{" "}
              {tr("Auto-Normalisierung")}: <span className={app.settings.autoNormalize ? "text-amber" : "text-grn"}>{app.settings.autoNormalize ? tr("an") : tr("aus (Standard)")}</span>
            </div>
            {app.master && (
              <div className={`text-[11px] ${app.master.clipping.level === "OK" ? "text-grn" : app.master.clipping.level === "WARNUNG" ? "text-amber" : "text-rd"}`}>
                {app.master.clipping.message}
              </div>
            )}
          </div>
          <div className="grid gap-1">
            <div className="text-[10px] uppercase tracking-[0.12em] text-dim">
              {tr("Gain-Stufen")} · {tr("Summe")} {chainGainTotalDb(c, app.master?.normalizationDb ?? 0) >= 0 ? "+" : ""}
              {chainGainTotalDb(c, app.master?.normalizationDb ?? 0).toFixed(2)} dB
            </div>
            {chainGainStages(c, app.master?.normalizationDb ?? 0).map((g) => (
              <div key={g.id} className="flex items-center justify-between text-[11px]">
                <span className={g.active && Math.abs(g.db) > 0.001 ? "text-ink" : "text-dim"}>{g.label}</span>
                <span className={`num ${!g.active || Math.abs(g.db) <= 0.001 ? "text-dim" : g.db > 0 ? "text-amber" : "text-blu"}`}>
                  {!g.active ? tr("aus") : `${g.db >= 0 ? "+" : ""}${g.db.toFixed(2)} dB`}
                </span>
              </div>
            ))}
          </div>
          <div className="lg:col-span-2 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <Btn kind="ghost" onClick={() => updateSettings({ autoNormalize: !app.settings.autoNormalize })}>
              <Icon name="refresh" size={12} /> {app.settings.autoNormalize ? tr("Auto-Normalisierung ausschalten") : tr("Auto-Normalisierung einschalten")}
            </Btn>
            <Btn kind="ghost" onClick={() => resetMasteringDefaults()} title={tr("Alle Mastering-Einstellungen auf definierte Standardwerte zurücksetzen")}>
              <Icon name="refresh" size={12} /> {tr("Mastering auf Standard zurücksetzen")}
            </Btn>
            {t.sourceKind === "library" && (
              <span className="text-[10px] text-dim">
                {tr("Asset")} {t.assetId} · {tr("Original in der Bibliothek bleibt unverändert")}
              </span>
            )}
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[355px_1fr]">
      {/* ---- Module ---- */}
      <div className="grid gap-3 content-start">
        <Panel>
          <ModuleHeader name="Input Gain" term="input_gain" on={true} fixed onReset={() => up({ inputGainDb: 0 })} />
          <div className="p-3"><Fader label={tr("Verstärkung")} term="input_gain" value={c.inputGainDb} min={-12} max={12} step={0.1} unit={tr("dB")} bipolar onChange={(v) => up({ inputGainDb: v })} /></div>
        </Panel>

        <Panel>
          <ModuleHeader name="Highpass" term="highpass" on={c.highpass.on} onToggle={() => up({ highpass: { ...c.highpass, on: !c.highpass.on } })} onReset={() => up({ highpass: { ...baseline.highpass } })} />
          <div className="p-3"><Fader label={tr("Grenzfrequenz")} term="highpass" value={c.highpass.freq} min={20} max={200} step={1} unit={tr("Hz")} onChange={(v) => up({ highpass: { ...c.highpass, freq: v } })} disabled={!c.highpass.on} /></div>
        </Panel>

        <Panel title={tr("Parametrischer EQ")} icon="wave" term="parametric_eq" right={<button type="button" className="text-dim hover:text-ink" onClick={() => resetModule("lowShelf")}><Icon name="refresh" size={12} /></button>}>
          <div className="p-3 grid gap-3">
            <div className={`grid gap-2 ${c.lowShelf.on ? "" : "opacity-45"}`}>
              <div className="flex items-center justify-between">
                <button type="button" onClick={() => up({ lowShelf: { ...c.lowShelf, on: !c.lowShelf.on } })} className="flex items-center gap-1.5 text-[11px] text-mut hover:text-ink"><Led on={c.lowShelf.on} /> <Term id="low_shelf">{tr("Low-Shelf")}</Term></button>
                <span className="num text-[10px] text-dim">{c.lowShelf.freq} Hz</span>
              </div>
              <Fader label={tr("Gain")} term="low_shelf" value={c.lowShelf.gainDb} min={-8} max={8} step={0.1} unit={tr("dB")} bipolar onChange={(v) => up({ lowShelf: { ...c.lowShelf, gainDb: v } })} disabled={!c.lowShelf.on} />
            </div>
            {c.bands.map((b, i) => (
              <div key={i} className={`grid gap-1.5 border-t border-line/60 pt-2 ${b.on ? "" : "opacity-45"}`}>
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => {
                    const bands = c.bands.map((x, xi) => xi === i ? { ...x, on: !x.on } : x);
                    up({ bands });
                  }} className="flex items-center gap-1.5 text-[11px] text-mut hover:text-ink"><Led on={b.on} /> <Term id="parametric_eq">Band {i + 1} (Bell)</Term></button>
                  <span className="num text-[10px] text-dim">{b.freq >= 1000 ? (b.freq / 1000).toFixed(1) + "k" : b.freq} Hz · Q {b.q.toFixed(1)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Fader label={tr("Freq")} term="eq_freq" value={b.freq} min={40} max={16000} step={10} unit={tr("Hz")} onChange={(v) => up({ bands: c.bands.map((x, xi) => xi === i ? { ...x, freq: v } : x) })} disabled={!b.on} />
                  <Fader label={tr("Gain")} term="eq_gain" value={b.gainDb} min={-12} max={12} step={0.1} unit={tr("dB")} bipolar onChange={(v) => up({ bands: c.bands.map((x, xi) => xi === i ? { ...x, gainDb: v } : x) })} disabled={!b.on} />
                </div>
                <Fader label="Q" term="q_factor" value={b.q} min={0.3} max={8} step={0.1} onChange={(v) => up({ bands: c.bands.map((x, xi) => xi === i ? { ...x, q: v } : x) })} disabled={!b.on} />
              </div>
            ))}
            <div className={`grid gap-2 border-t border-line/60 pt-2 ${c.highShelf.on ? "" : "opacity-45"}`}>
              <div className="flex items-center justify-between">
                <button type="button" onClick={() => up({ highShelf: { ...c.highShelf, on: !c.highShelf.on } })} className="flex items-center gap-1.5 text-[11px] text-mut hover:text-ink"><Led on={c.highShelf.on} /> <Term id="high_shelf">{tr("High-Shelf")}</Term></button>
                <span className="num text-[10px] text-dim">{(c.highShelf.freq / 1000).toFixed(1)} kHz</span>
              </div>
              <Fader label={tr("Gain")} term="high_shelf" value={c.highShelf.gainDb} min={-8} max={8} step={0.1} unit={tr("dB")} bipolar onChange={(v) => up({ highShelf: { ...c.highShelf, gainDb: v } })} disabled={!c.highShelf.on} />
            </div>
          </div>
        </Panel>

        <Panel>
          <ModuleHeader name="Compressor" term="compressor" on={c.comp.on} onToggle={() => up({ comp: { ...c.comp, on: !c.comp.on } })} onReset={() => up({ comp: { ...baseline.comp } })} />
          <div className={`p-3 grid grid-cols-2 gap-x-3 gap-y-2.5 ${c.comp.on ? "" : "opacity-45"}`}>
            <Fader label={tr("Threshold")} term="threshold" value={c.comp.thresholdDb} min={-50} max={0} step={0.5} unit={tr("dB")} onChange={(v) => up({ comp: { ...c.comp, thresholdDb: v } })} disabled={!c.comp.on} />
            <Fader label={tr("Ratio")} term="ratio" value={c.comp.ratio} min={1} max={8} step={0.1} unit=":1" onChange={(v) => up({ comp: { ...c.comp, ratio: v } })} disabled={!c.comp.on} />
            <Fader label={tr("Attack")} term="attack" value={c.comp.attackMs} min={0.5} max={100} step={0.5} unit=" ms" onChange={(v) => up({ comp: { ...c.comp, attackMs: v } })} disabled={!c.comp.on} />
            <Fader label={tr("Release")} term="release" value={c.comp.releaseMs} min={20} max={1000} step={5} unit=" ms" onChange={(v) => up({ comp: { ...c.comp, releaseMs: v } })} disabled={!c.comp.on} />
            <Fader label={tr("Knee")} term="knee" value={c.comp.kneeDb} min={0} max={24} step={0.5} unit={tr("dB")} onChange={(v) => up({ comp: { ...c.comp, kneeDb: v } })} disabled={!c.comp.on} />
            <Fader label={tr("Makeup")} term="makeup" value={c.comp.makeupDb} min={0} max={12} step={0.1} unit={tr("dB")} onChange={(v) => up({ comp: { ...c.comp, makeupDb: v } })} disabled={!c.comp.on} accent />
          </div>
        </Panel>

        <Panel>
          <ModuleHeader name="Transient" term="transient" on={c.transient.on} onToggle={() => up({ transient: { ...c.transient, on: !c.transient.on } })} onReset={() => up({ transient: { ...baseline.transient } })} />
          <div className="p-3"><Fader label={tr("Attack-Betonung")} term="transient" value={c.transient.amountDb} min={0} max={6} step={0.1} unit={tr("dB")} onChange={(v) => up({ transient: { ...c.transient, amountDb: v } })} disabled={!c.transient.on} /></div>
        </Panel>

        <Panel>
          <ModuleHeader name="Stereo" term="stereo_width" on={c.stereo.on && !isMono} onToggle={() => !isMono && up({ stereo: { ...c.stereo, on: !c.stereo.on } })} onReset={() => up({ stereo: { ...baseline.stereo } })} />
          <div className="p-3 grid gap-1.5">
            <Fader label={tr("Width (M/S)")} term="mid_side" value={c.stereo.width} min={0} max={1.5} step={0.01} onChange={(v) => up({ stereo: { ...c.stereo, width: v } })} disabled={!c.stereo.on || isMono} />
            {isMono && <p className="text-[10px] text-dim">{tr("Monomaterial – Stereoverarbeitung deaktiviert.")}</p>}
            {t.analysis && t.analysis.corrMean < 0.3 && !isMono && (
              <p className="text-[10px] text-rd"><Term id="correlation">{tr("Korrelation")}</Term> {t.analysis.corrMean.toFixed(2)} – Verbreiterung über 1,0 wird von der Regel-Engine verhindert.</p>
            )}
          </div>
        </Panel>

        <Panel>
          <ModuleHeader name="Brickwall-Limiter" term="limiter" on={c.limiter.on} onToggle={() => up({ limiter: { ...c.limiter, on: !c.limiter.on } })} onReset={() => up({ limiter: { ...baseline.limiter } })} />
          <div className={`p-3 grid grid-cols-2 gap-x-3 gap-y-2.5 ${c.limiter.on ? "" : "opacity-45"}`}>
            <Fader label={tr("Ceiling")} term="ceiling" value={c.limiter.ceilingDb} min={-14} max={-0.1} step={0.1} unit={tr("dBTP")} onChange={(v) => up({ limiter: { ...c.limiter, ceilingDb: v } })} disabled={!c.limiter.on} />
            <Fader label={tr("Input Gain")} term="limiter_drive" value={c.limiter.inputGainDb} min={0} max={12} step={0.1} unit={tr("dB")} onChange={(v) => up({ limiter: { ...c.limiter, inputGainDb: v } })} disabled={!c.limiter.on} accent />
            <Fader label={tr("Lookahead")} term="lookahead" value={c.limiter.lookaheadMs} min={0.5} max={20} step={0.5} unit=" ms" onChange={(v) => up({ limiter: { ...c.limiter, lookaheadMs: v } })} disabled={!c.limiter.on} />
            <Fader label={tr("Release")} term="release" value={c.limiter.releaseMs} min={20} max={500} step={5} unit=" ms" onChange={(v) => up({ limiter: { ...c.limiter, releaseMs: v } })} disabled={!c.limiter.on} />
          </div>
        </Panel>

        <Panel>
          <ModuleHeader name="Output Gain" term="output_gain" on={true} fixed onReset={() => up({ outputGainDb: 0 })} />
          <div className="p-3"><Fader label={tr("Verstärkung")} term="output_gain" value={c.outputGainDb} min={-12} max={12} step={0.1} unit={tr("dB")} bipolar onChange={(v) => up({ outputGainDb: v })} /></div>
        </Panel>
      </div>

      {/* ---- Mitte/Rechts ---- */}
      <div className="grid gap-4 content-start min-w-0">
        <Panel title={tr("Plattform, Ziel-Frequenz & Profil")} icon="zap" tone="text-amber" term="platform_target">
          <div className="p-3.5 grid gap-3">
            <div className="grid sm:grid-cols-2 gap-3 pb-3 border-b border-line/70">
              <label className="grid gap-1">
                <span className="text-[11px] text-mut"><Term id="platform_target">{tr("Ziel-Plattform")}</Term> ({app.settings.targetLufs} LUFS / {app.settings.ceilingDb} dBTP)</span>
                <select value={app.platformId} onChange={(e) => setPlatform(e.target.value as PlatformId)}
                  className="bg-panel2 border border-line2 rounded px-2.5 h-8 text-[12px] text-ink">
                  {PLATFORM_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.targetLufs} LUFS)</option>
                  ))}
                </select>
              </label>
              <div className="grid gap-1">
                <span className="text-[11px] text-mut"><Term id="tuning_432">{tr("Ziel-Frequenz (Kammerton A4)")}</Term></span>
                <div className="flex items-center gap-1.5">
                  <select value={app.masterTuningMode} onChange={(e) => setMasterTuning(e.target.value as MasterTuningMode)}
                    className="bg-panel2 border border-line2 rounded px-2 h-8 text-[12px] text-teal flex-1">
                    <option value="original">{tr("Original beibehalten")}</option>
                    <option value="432">{tr("432 Hz (Natur)")}</option>
                    <option value="440">{tr("440 Hz (ISO 16)")}</option>
                    <option value="528">{tr("443,99 Hz (C5 = 528 Hz)")}</option>
                    <option value="custom">{tr("Freie Hz-Eingabe")}</option>
                  </select>
                  {app.masterTuningMode !== "original" && (
                    <input type="number" step={0.01} min={380} max={480}
                      value={Number(app.masterTargetHz.toFixed(2))}
                      onChange={(e) => setMasterTuning("custom", parseFloat(e.target.value) || 432)}
                      className="num bg-bg border border-teal/60 rounded px-2 h-8 w-20 text-[12px] text-teal font-semibold" />
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap gap-1">
                {PROFILE_LIST.map((pm) => (
                  <button key={pm.id} type="button" title={pm.hint} onClick={() => setProfile(pm.id)}
                    className={`px-2.5 h-7 rounded border text-[11px] transition ${app.profile === pm.id ? "bg-panel3 border-amber text-amber font-semibold" : "bg-bg border-line text-mut hover:text-ink"}`}>
                    {pm.label}
                  </button>
                ))}
              </div>
              {app.profile === "custom" && <span className="text-[10.5px] text-amber num">{tr("MANUELL")}</span>}
              <Btn kind="ghost" onClick={() => app.profile !== "custom" ? setProfile(app.profile) : setProfile("neutral")} title={tr("Alle Module auf Profilstandard")}>
                <Icon name="refresh" size={13} /> {tr("Zurücksetzen")} </Btn>
            </div>
            <label className="block max-w-sm">
              <span className="flex justify-between text-[11px] text-mut mb-0.5"><span><Term id="master_intensity">{tr("Intensität")}</Term></span><span className="num text-ink">{app.intensity} %</span></span>
              <input type="range" className="fader amber" min={0} max={100} step={1} value={app.intensity}
                onChange={(e) => setIntensity(parseInt(e.target.value))} aria-label={tr("Intensität")} />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Btn kind="primary" disabled={app.busy.active || !t.analysis} onClick={() => void startMastering()} className="h-10 px-5 text-[13px]">
                <Icon name="zap" size={15} /> {app.master ? "Erneut rendern (Regeln + DSP)" : "Mastering starten"}
              </Btn>
              <Btn kind="blue" disabled={app.busy.active || !t.analysis}
                onClick={() => void renderProfileComparison(["neutral", "warm", "powerful"])}
                title={tr("Rendert Neutral, Warm und Powerful mit identischen Ausgangsdaten und Plattform-Zielen; alle Ergebnisse landen in der Master-Versionshistorie für A/B.")}>
                <Icon name="ab" size={13} /> {tr("Profile vergleichen (Neutral/Warm/Powerful)")} </Btn>
              {app.busy.active && <div className="flex-1 min-w-40"><ProgressBar fraction={app.busy.fraction} label={app.busy.label} /></div>}
            </div>
            <p className="text-[10.5px] text-dim">{tr("Manuelle Änderungen stellen die Kette auf „Manuell“ – die Regel-Engine wird dann umgangen und 1:1 gerendert.")}</p>
          </div>
        </Panel>

        <Panel title={tr("Wellenform, Zoom & A/B-Vergleich")} icon="wave" right={app.master ? <StatusBadge status={app.master.qa.some((q) => q.status === "FAIL") ? "FAIL" : app.master.qa.some((q) => q.status === "WARNUNG") ? "WARNUNG" : "PASS"} /> : undefined}>
          <WaveformCanvas
            peaks={app.master && app.variant === "master" ? app.master.peaks : t.peaks}
            comparePeaks={app.master && app.variant === "master" ? t.peaks : null}
            enableZoom
            playhead={(t.duration ? time / t.duration : 0)}
            height={128}
            color={app.variant === "master" ? "#46d68c" : app.variant === "reference" ? "#5aa7ff" : "#ffb454"}
            onSeek={(f) => seekTo(f * t.duration)}
          />
          <Transport />
          {app.master && (
            <div className="border-t border-line">
              <div className="px-3.5 pt-2 text-[10px] uppercase tracking-[0.12em] text-mut"><Term id="gain_reduction">{tr("Gain Reduction")}</Term> {tr("(Kompressor amber / Limiter rot)")}</div>
              <div className="px-2 pb-2"><GrCanvas comp={app.master.grCurveComp} lim={app.master.grCurveLim} step={app.master.grStep} height={84} /></div>
            </div>
          )}
        </Panel>

        <ABComparePanel />

        {t.analysis && (
          <Panel title={tr("Spektrum Vorher / Nachher (EQ- & Limiter-Wirkung)")} icon="activity" term="fft">
            <SpectrumCanvas
              spectrumDb={app.master ? app.master.analysis.spectrumDb : t.analysis.spectrumDb}
              compareDb={app.master ? t.analysis.spectrumDb : null}
              mainLabel={app.master ? "Master" : "Original"}
              compareLabel="Original"
              nyquist={t.analysis.spectrumNyquist}
              interactiveBands
              height={165}
            />
          </Panel>
        )}

        <Panel title={`Entscheidungsprotokoll (${app.master?.decisions.length ?? 0})`} icon="check" term="rule_engine"
          right={<span className="text-[10px] text-dim">{tr("regelbasiert · deterministisch · keine KI")}</span>}>
          {!app.master ? (
            <div className="px-4 py-5 text-[12px] text-mut">{tr("Noch kein Rendering durchgeführt. Das Protokoll dokumentiert nach jedem Lauf jede Regelentscheidung mit Messwert und Begründung.")}</div>
          ) : (
            <ul className="max-h-72 overflow-y-auto divide-y divide-line/60">
              {app.master.decisions.map((d, i) => (
                <li key={i} className="px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num text-[9.5px] px-1.5 py-px rounded bg-panel3 border border-line text-amber">{d.ruleId}</span>
                    <span className="text-[12.5px] font-semibold text-ink">{d.title}</span>
                    <span className={`text-[10px] num px-1.5 py-px rounded border ${d.certainty === "sicher" ? "border-[#2c6b49] text-grn" : "border-[#33507a] text-blu"}`}>{d.certainty}</span>
                    <span className="text-[10px] text-dim num ml-auto">Prio {d.priority}</span>
                  </div>
                  <p className="text-[11.5px] text-mut mt-1 leading-relaxed"><span className="text-ink/80">{tr("Weil:")}</span> {d.rationale}</p>
                  <p className="text-[11.5px] text-teal mt-0.5"><span className="text-ink/80">{tr("Aktion:")}</span> {d.action}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {app.master && (
          <Panel title={tr("Qualitätskontrolle (Post-Render-Messung)")} icon="check" tone="text-grn">
            <ul className="divide-y divide-line/60">
              {app.master.qa.map((q) => (
                <li key={q.id} className="px-3.5 py-2 flex items-start gap-3">
                  <StatusBadge status={q.status} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-ink font-medium">{q.name}</div>
                    <div className="text-[11px] text-mut"><span className="num text-ink/80">{q.value}</span> – {q.detail}</div>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        <Panel title={tr("Presets")} icon="save">
          <div className="p-3.5 flex flex-wrap items-center gap-2">
            <input value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder={tr("Preset-Name …")}
              className="bg-panel2 border border-line2 rounded px-2.5 h-8 text-[12px] w-44 placeholder:text-dim" />
            <Btn onClick={() => { if (presetName.trim()) { savePreset(presetName.trim()); setPresetName(""); } }} disabled={!presetName.trim()}>
              <Icon name="save" size={13} /> {tr("Speichern")} </Btn>
            {app.presets.length > 0 && (
              <select className="bg-panel2 border border-line2 rounded px-2 h-8 text-[12px]" defaultValue=""
                onChange={(e) => { if (e.target.value) { loadPreset(e.target.value); e.target.value = ""; } }}>
                <option value="" disabled>{tr("Laden …")}</option>
                {app.presets.map((p) => <option key={p.name} value={p.name}>{p.name} ({p.profile})</option>)}
              </select>
            )}
            {app.presets.map((p) => (
              <button key={p.name} type="button" onClick={() => deletePreset(p.name)} title={`Preset „${p.name}“ löschen`}
                className="text-dim hover:text-rd transition"><Icon name="trash" size={13} /></button>
            ))}
          </div>
        </Panel>

        <Hint> {tr("Kettenreihenfolge: Input → Highpass → EQ (Shelf/Bells) → Kompressor → Transient → Stereo (M/S) → Limiter → Output. True-Peak-Überschreitungen werden nach dem Rendern erneut gemessen und im QA-Bericht ausgewiesen.")} </Hint>
      </div>
      </div>
    </div>
  );
}
