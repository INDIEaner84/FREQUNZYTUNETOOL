/**
 * MASTER CONTROL – Gemeinsame zentrale Steuerung für Party Mode & Pro Extension.
 * Zeigt und steuert in Echtzeit:
 *  - Wiedergabestatus (Aktiv / Bereit)
 *  - Klangstimmung (Original · 432 Hz · 440 Hz · 442 Hz · Custom + 420–450 Hz Feinslider)
 *  - Master FX (Bass, Filter, Warmth, Reverb, Echo) + sofortiger Master FX Bypass
 *  - Party-Safe Schutzebene (Ceiling −1/−3/−6 dBTP, Master-Mute, Overload-Zähler)
 */
import { useState } from "react";
import { getScenePreset } from "@/lib/audio/scenes";
import { a4ForNoteFrequency } from "@/lib/audio/tuning";
import {
  applySoundScene, setUnifiedTuning, toggleSceneBypass, updateMasterFx,
  updatePartySafe, useApp,
} from "@/lib/store";
import { Icon, Led } from "./components";
import { Term } from "./tooltip";

export function MasterControlBar({ proDetails = false }: { proDetails?: boolean }) {
  const app = useApp();
  const [expanded, setExpanded] = useState(false);

  const isPlaying = app.playing || app.dj.playing || app.playgroundRunning;
  const fx = app.masterFx;
  const safe = app.partySafe;
  const activeScene = getScenePreset(app.activeSceneId);

  const filterLabel = Math.abs(fx.filter) < 0.04
    ? "Neutral"
    : fx.filter < 0 ? `LP ${Math.round(-fx.filter * 100)} %` : `HP ${Math.round(fx.filter * 100)} %`;

  const tuningActive = app.masterTuningMode !== "original";
  const currentHz = app.masterTuningMode === "solfeggio"
    ? a4ForNoteFrequency(app.masterSolfeggioNote, app.masterSolfeggioHz)
    : tuningActive ? app.masterTargetHz : 440;

  return (
    <section className="rounded-lg border border-line2 bg-panel overflow-hidden" aria-label="Master Control">
      <div className="px-3.5 py-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* Kopf + Wiedergabestatus */}
        <div className="flex items-center gap-2 pr-3 border-r border-line">
          <Led on={isPlaying} color={safe.muted ? "red" : "amber"} />
          <div className="leading-tight">
            <div className="font-display text-[10.5px] font-bold tracking-[0.16em] uppercase text-ink">
              <Term id="master_control">Master Control</Term>
            </div>
            <div className="num text-[9.5px] text-mut">
              {safe.muted ? "STUMM (MUTE)" : isPlaying ? "Wiedergabe Aktiv" : "Bereit"}
              {activeScene && !safe.fxBypass ? ` · ${activeScene.name}` : ""}
            </div>
          </div>
        </div>

        {/* Klangstimmung: 432 Hz / 440 Hz / 442 Hz / Custom */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider text-dim mr-0.5"><Term id="concert_pitch">Stimmung</Term></span>
          {([
            ["original", "Original"],
            ["432", "432 Hz"],
            ["440", "440 Hz"],
            ["custom", "442 Hz"],
            ["solfeggio", `Solf. ${app.masterSolfeggioNote}`],
          ] as const).map(([m, lbl]) => {
            const isActive = m === "custom"
              ? app.masterTuningMode === "custom" && Math.abs(app.masterTargetHz - 442) < 0.1
              : app.masterTuningMode === m;
            return (
              <button key={lbl} type="button"
                onClick={() => setUnifiedTuning(m, m === "custom" ? 442.0 : undefined)}
                className={`num text-[10.5px] px-2 h-6 rounded border transition ${
                  isActive
                    ? "bg-teal/10 border-teal text-teal font-semibold"
                    : "bg-bg border-line text-mut hover:text-ink"
                }`}>
                {lbl}
              </button>
            );
          })}
          <div className="flex items-center gap-1.5 ml-1 bg-bg border border-line rounded px-2 h-6">
            <input type="range" min={420} max={450} step={0.1} value={Math.min(450, Math.max(420, currentHz))}
              onChange={(e) => setUnifiedTuning("custom", parseFloat(e.target.value))}
              className="w-16 accent-teal cursor-ew-resize" aria-label="Kammerton Feineinstellung 420 bis 450 Hz" />
            <span className="num text-[10px] text-teal w-16 text-right" title={app.masterTuningMode === "solfeggio" ? `Solfeggio: ${app.masterSolfeggioNote} = ${app.masterSolfeggioHz} Hz` : undefined}>
              {app.masterTuningMode === "solfeggio"
                ? `${app.masterSolfeggioNote}=${app.masterSolfeggioHz.toFixed(0)}`
                : tuningActive ? `${app.masterTargetHz.toFixed(1)}Hz` : "Auto"}
            </span>
          </div>
        </div>

        {/* Master FX Schnellübersicht */}
        <div className="flex flex-wrap items-center gap-2 text-[10.5px] pl-3 border-l border-line">
          <span className="num text-mut">
            Bass <strong className={fx.bassDb !== 0 && !safe.fxBypass ? "text-amber" : "text-ink"}>{fx.bassDb >= 0 ? "+" : ""}{fx.bassDb.toFixed(1)} dB</strong>
          </span>
          <span className="num text-mut">
            Filter <strong className={Math.abs(fx.filter) >= 0.04 && !safe.fxBypass ? "text-teal" : "text-ink"}>{filterLabel}</strong>
          </span>
          {fx.reverbMix > 0.01 && !safe.fxBypass && (
            <span className="num text-blu">Hall {Math.round(fx.reverbMix * 100)} %</span>
          )}
          <button type="button" onClick={toggleSceneBypass}
            className={`num text-[10px] px-2 h-6 rounded border transition ${
              safe.fxBypass
                ? "bg-amber/10 border-amber text-amber font-semibold"
                : "bg-panel2 border-line text-mut hover:text-ink"
            }`} title="Schaltet alle Master-FX und die aktive Klang-Szene sofort stumm (Originalsignal)">
            {safe.fxBypass ? "FX BYPASS AN" : "Master Bypass"}
          </button>
        </div>

        {/* Party-Safe Schutzebene */}
        <div className="flex items-center gap-1.5 ml-auto">
          <Term id="party_safe" underline={false}>
            <button type="button" onClick={() => updatePartySafe({ enabled: !safe.enabled })}
              className={`num text-[10px] px-2 h-6 rounded border flex items-center gap-1.5 transition ${
                safe.enabled ? "bg-grn/10 border-grn/45 text-grn" : "bg-rd/15 border-rd/50 text-rd"
              }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${safe.enabled ? "bg-grn" : "bg-rd"}`} />
              Party-Safe {safe.enabled ? `${safe.ceilingDb.toFixed(0)} dB` : "AUS"}
            </button>
          </Term>
          <button type="button" onClick={() => updatePartySafe({ muted: !safe.muted })}
            className={`num text-[10px] px-2 h-6 rounded border font-semibold transition ${
              safe.muted ? "bg-rd text-bg border-rd" : "bg-panel2 border-line text-mut hover:text-rd"
            }`} title="Sofortige Master-Stummschaltung">
            {safe.muted ? "UNMUTE" : "MUTE"}
          </button>
          <button type="button" onClick={() => setExpanded(!expanded)}
            className="text-mut hover:text-ink p-1 rounded border border-transparent hover:border-line transition"
            title="Master-FX & Party-Safe Details ein-/ausklappen" aria-expanded={expanded}>
            <Icon name={expanded ? "up" : "down"} size={13} />
          </button>
        </div>
      </div>

      {/* Erweiterter Detailbereich (aufklappbar, im Pro-Modus inkl. Messwert-Überblick) */}
      {expanded && (
        <div className="px-3.5 py-3 border-t border-line bg-bg/60 grid gap-3 lg:grid-cols-[1fr_auto]">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-[11px]">
            <label className="grid gap-1">
              <span className="flex justify-between text-mut"><span><Term id="bass">Master Bass</Term></span><span className="num text-ink">{fx.bassDb >= 0 ? "+" : ""}{fx.bassDb.toFixed(1)} dB</span></span>
              <input type="range" className="fader amber" min={-12} max={12} step={0.5} value={fx.bassDb}
                onChange={(e) => updateMasterFx({ bassDb: parseFloat(e.target.value) })} />
            </label>
            <label className="grid gap-1">
              <span className="flex justify-between text-mut"><span><Term id="mids">Master Mid</Term></span><span className="num text-ink">{fx.midDb >= 0 ? "+" : ""}{fx.midDb.toFixed(1)} dB</span></span>
              <input type="range" className="fader" min={-12} max={12} step={0.5} value={fx.midDb}
                onChange={(e) => updateMasterFx({ midDb: parseFloat(e.target.value) })} />
            </label>
            <label className="grid gap-1">
              <span className="flex justify-between text-mut"><span><Term id="treble">Master High</Term></span><span className="num text-ink">{fx.highDb >= 0 ? "+" : ""}{fx.highDb.toFixed(1)} dB</span></span>
              <input type="range" className="fader" min={-12} max={12} step={0.5} value={fx.highDb}
                onChange={(e) => updateMasterFx({ highDb: parseFloat(e.target.value) })} />
            </label>
            <label className="grid gap-1">
              <span className="flex justify-between text-mut"><span><Term id="color_filter">Master Filter</Term></span><span className="num text-teal">{filterLabel}</span></span>
              <input type="range" className="fader" min={-1} max={1} step={0.02} value={fx.filter}
                onChange={(e) => updateMasterFx({ filter: parseFloat(e.target.value) })} />
            </label>
            <label className="grid gap-1">
              <span className="flex justify-between text-mut"><span><Term id="analog_warmth">Warmth</Term></span><span className="num text-amber">{Math.round(fx.warmth * 100)} %</span></span>
              <input type="range" className="fader amber" min={0} max={1} step={0.02} value={fx.warmth}
                onChange={(e) => updateMasterFx({ warmth: parseFloat(e.target.value) })} />
            </label>
            <label className="grid gap-1">
              <span className="flex justify-between text-mut"><span><Term id="reverb_send">Stereo-Hall</Term></span><span className="num text-blu">{Math.round(fx.reverbMix * 100)} %</span></span>
              <input type="range" className="fader" min={0} max={0.65} step={0.01} value={fx.reverbMix}
                onChange={(e) => updateMasterFx({ reverbMix: parseFloat(e.target.value) })} />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t lg:border-t-0 lg:border-l border-line pt-2 lg:pt-0 lg:pl-3">
            <div className="grid gap-1">
              <span className="text-[10px] uppercase tracking-wider text-dim"><Term id="party_safe">Schutzdecke</Term></span>
              <div className="flex gap-1">
                {([-1, -3, -6] as const).map((c) => (
                  <button key={c} type="button" onClick={() => updatePartySafe({ ceilingDb: c, enabled: true })}
                    className={`num text-[10px] px-2 h-6 rounded border ${safe.ceilingDb === c ? "border-grn text-grn bg-grn/10" : "border-line text-mut bg-panel2"}`}>
                    {c} dB
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => applySoundScene("neutral")}
              className="num text-[10px] px-2.5 h-7 rounded border border-line2 bg-panel2 text-mut hover:text-ink">
              FX Reset
            </button>
            {proDetails && (
              <div className="num text-[10px] text-dim ml-1">
                Overloads: <span className={safe.overloadCount > 0 ? "text-amber" : "text-grn"}>{safe.overloadCount}</span>
                {app.track?.analysis && <> · Track {app.track.analysis.integratedLufs.toFixed(1)} LUFS</>}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
