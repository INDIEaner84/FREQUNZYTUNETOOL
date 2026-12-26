/**
 * MASTER CONTROL – Kompaktes Top-Dock mit weich animiertem Detail-Drawer.
 * Spart im eingeklappten Zustand wertvolle Bildschirmhöhe auf Laptops & Tablets
 * und zeigt dennoch live: Wiedergabe, Stimmung (432/440 Hz), FX-Status,
 * Party-Safe Limiter-Aktivität und Master-Mute.
 */
import { useEffect, useRef, useState } from "react";
import { masterBus } from "@/lib/audio/masterBus";
import { getScenePreset } from "@/lib/audio/scenes";
import {
  applySoundScene, resumeAudio, setUnifiedTuning, toggleSceneBypass, updateMasterFx,
  updatePartySafe, useApp,
} from "@/lib/store";
import { Icon, Led } from "./components";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

export function MasterControlBar({ proDetails = false }: { proDetails?: boolean }) {
  const app = useApp();
  const [expanded, setExpanded] = useState(false);
  const safeBtnRef = useRef<HTMLButtonElement>(null);

  const isPlaying = app.playing || app.dj.playing || app.playgroundRunning;
  const fx = app.masterFx;
  const safe = app.partySafe;
  const activeScene = getScenePreset(app.activeSceneId);

  const filterLabel = Math.abs(fx.filter) < 0.04
    ? "Neutral"
    : fx.filter < 0 ? `LP ${Math.round(-fx.filter * 100)} %` : `HP ${Math.round(fx.filter * 100)} %`;

  const tuningActive = app.masterTuningMode !== "original";
  const currentHz = tuningActive ? app.masterTargetHz : 440;

  // Echtzeit-Glow am Party-Safe-Chip ohne React-Re-Renders, sobald der Limiter tatsächlich arbeitet
  useEffect(() => {
    if (!safe.enabled || !isPlaying) return;
    let raf = 0;
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const btn = safeBtnRef.current;
      if (!btn) return;
      const f = masterBus.getVisualFrame();
      if (f.limitingDb > 0.25 || f.clip) {
        btn.style.boxShadow = "0 0 12px var(--color-amber)";
      } else {
        btn.style.boxShadow = "none";
      }
    };
    raf = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(raf);
      if (safeBtnRef.current) safeBtnRef.current.style.boxShadow = "none";
    };
  }, [safe.enabled, isPlaying]);

  return (
    <section className="rounded-lg border border-line2 bg-panel/94 backdrop-blur-xs overflow-hidden" aria-label={tr("Master Control")}>
      <div className="px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
        {/* Kompakte Status-Kennung */}
        <div className="flex items-center gap-2 pr-2.5 border-r border-line">
          <Led on={isPlaying} color={safe.muted ? "red" : "amber"} />
          <span className="font-display text-[10px] font-bold tracking-[0.14em] uppercase text-ink">
            <Term id="master_control">{tr("Master")}</Term>
          </span>
          <span className="num text-[10px] text-mut hidden sm:inline">
            {safe.muted ? "STUMM" : isPlaying ? "Aktiv" : "Bereit"}
            {activeScene && !safe.fxBypass ? ` · ${activeScene.name}` : ""}
          </span>
        </div>

        {/* AudioContext-Zustand: der Browser kann die Ausgabe jederzeit anhalten.
            Statt stumm zu bleiben, steht hier der Grund und ein Wiederaufnahme-Knopf. */}
        {app.audioContextState !== "running" && app.audioContextState !== "unknown" && (
          <div className="flex items-center gap-1.5" role="status">
            <Led on={false} color="red" />
            <span className="num text-[10px] text-rd">
              {app.audioContextState === "suspended"
                ? tr("Audio angehalten")
                : app.audioContextState === "interrupted"
                  ? tr("Audio unterbrochen")
                  : tr("Audio geschlossen")}
            </span>
            {app.audioContextState !== "closed" && (
              <button type="button" onClick={() => { void resumeAudio(); }}
                className="num text-[10px] px-2 h-6 rounded border border-amber bg-amber/16 text-amber hover:brightness-110 transition">
                {tr("Audio wieder aufnehmen")}
              </button>
            )}
          </div>
        )}

        {/* Kompakte Kammerton-Pills */}
        <div className="flex items-center gap-1">
          {([
            ["original", "Orig"],
            ["432", "432 Hz"],
            ["440", "440 Hz"],
          ] as const).map(([m, lbl]) => {
            const isActive = app.masterTuningMode === m;
            return (
              <button key={lbl} type="button"
                onClick={() => setUnifiedTuning(m)}
                className={`num text-[10px] px-2 h-6 rounded border transition ${
                  isActive
                    ? "bg-teal/16 border-teal text-teal font-semibold"
                    : "bg-bg border-line text-mut hover:text-ink"
                }`}>
                {lbl}
              </button>
            );
          })}
          {tuningActive && app.masterTuningMode === "custom" && (
            <span className="num text-[10px] px-1.5 py-0.5 rounded bg-teal/15 text-teal border border-teal/40">
              {app.masterTargetHz.toFixed(1)} Hz
            </span>
          )}
        </div>

        {/* Kompakte FX-Telemetrie */}
        <div className="hidden md:flex items-center gap-2 text-[10.5px] pl-2.5 border-l border-line">
          <span className="num text-mut"> {tr("Bass")} <strong className={fx.bassDb !== 0 && !safe.fxBypass ? "text-amber" : "text-ink"}>{fx.bassDb >= 0 ? "+" : ""}{fx.bassDb.toFixed(1)}dB</strong>
          </span>
          <span className="num text-mut"> {tr("Filter")} <strong className={Math.abs(fx.filter) >= 0.04 && !safe.fxBypass ? "text-teal" : "text-ink"}>{filterLabel}</strong>
          </span>
          <button type="button" onClick={toggleSceneBypass}
            className={`num text-[10px] px-2 h-6 rounded border transition ${
              safe.fxBypass
                ? "bg-amber/18 border-amber text-amber font-semibold"
                : "bg-panel2 border-line text-mut hover:text-ink"
            }`}>
            {safe.fxBypass ? "Bypass AN" : "Bypass"}
          </button>
        </div>

        {/* Party-Safe, Mute & Drawer-Toggle */}
        <div className="flex items-center gap-1.5 ml-auto">
          <Term id="party_safe" underline={false}>
            <button
              ref={safeBtnRef}
              type="button"
              onClick={() => updatePartySafe({ enabled: !safe.enabled })}
              className={`num text-[10px] px-2 h-6 rounded border flex items-center gap-1.5 transition ${
                safe.enabled ? "bg-grn/14 border-grn/55 text-grn" : "bg-rd/15 border-rd/60 text-rd"
              }`}
            >
              <span aria-hidden="true">{safe.enabled ? "✓" : "▲"}</span>
              <span>Safe {safe.enabled ? `${safe.ceilingDb.toFixed(0)}dB` : "AUS"}</span>
            </button>
          </Term>
          <button type="button" onClick={() => updatePartySafe({ muted: !safe.muted })}
            className={`num text-[10px] px-2 h-6 rounded border font-semibold transition ${
              safe.muted ? "bg-rd text-white border-rd" : "bg-panel2 border-line text-mut hover:text-rd"
            }`} title={tr("Sofortige Master-Stummschaltung")}>
            {safe.muted ? "UNMUTE" : "MUTE"}
          </button>
          <button type="button" onClick={() => setExpanded(!expanded)}
            className={`inline-flex items-center gap-1 text-[10.5px] px-2 h-6 rounded border transition ${
              expanded ? "border-amber text-amber bg-panel3" : "border-line bg-panel2 text-mut hover:text-ink"
            }`}
            aria-expanded={expanded}>
            <span className="hidden sm:inline">{tr("Regler")}</span>
            <Icon name={expanded ? "up" : "down"} size={12} />
          </button>
        </div>
      </div>

      {/* Weich animierter Detail-Drawer */}
      <div className="drawer-collapse" data-open={expanded ? "true" : "false"}>
        <div className="drawer-inner">
          <div className="px-3.5 py-3 border-t border-line bg-bg/60 grid gap-3 lg:grid-cols-[1fr_auto]">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-7 gap-3 text-[11px]">
              <label className="grid gap-1">
                <span className="flex justify-between text-mut"><span><Term id="concert_pitch">{tr("Fein A4")}</Term></span><span className="num text-teal">{currentHz.toFixed(1)} Hz</span></span>
                <input type="range" className="fader" min={420} max={450} step={0.1} value={Math.min(450, Math.max(420, currentHz))}
                  onChange={(e) => setUnifiedTuning("custom", parseFloat(e.target.value))} aria-label={tr("Kammerton A4 Feineinstellung")} />
              </label>
              <label className="grid gap-1">
                <span className="flex justify-between text-mut"><span><Term id="bass">{tr("Bass")}</Term></span><span className="num text-ink">{fx.bassDb >= 0 ? "+" : ""}{fx.bassDb.toFixed(1)} dB</span></span>
                <input type="range" className="fader amber" min={-12} max={12} step={0.5} value={fx.bassDb}
                  onChange={(e) => updateMasterFx({ bassDb: parseFloat(e.target.value) })} />
              </label>
              <label className="grid gap-1">
                <span className="flex justify-between text-mut"><span><Term id="mids">{tr("Mid")}</Term></span><span className="num text-ink">{fx.midDb >= 0 ? "+" : ""}{fx.midDb.toFixed(1)} dB</span></span>
                <input type="range" className="fader" min={-12} max={12} step={0.5} value={fx.midDb}
                  onChange={(e) => updateMasterFx({ midDb: parseFloat(e.target.value) })} />
              </label>
              <label className="grid gap-1">
                <span className="flex justify-between text-mut"><span><Term id="treble">{tr("High")}</Term></span><span className="num text-ink">{fx.highDb >= 0 ? "+" : ""}{fx.highDb.toFixed(1)} dB</span></span>
                <input type="range" className="fader" min={-12} max={12} step={0.5} value={fx.highDb}
                  onChange={(e) => updateMasterFx({ highDb: parseFloat(e.target.value) })} />
              </label>
              <label className="grid gap-1">
                <span className="flex justify-between text-mut"><span><Term id="color_filter">{tr("Filter")}</Term></span><span className="num text-teal">{filterLabel}</span></span>
                <input type="range" className="fader" min={-1} max={1} step={0.02} value={fx.filter}
                  onChange={(e) => updateMasterFx({ filter: parseFloat(e.target.value) })} />
              </label>
              <label className="grid gap-1">
                <span className="flex justify-between text-mut"><span><Term id="analog_warmth">{tr("Warmth")}</Term></span><span className="num text-amber">{Math.round(fx.warmth * 100)} %</span></span>
                <input type="range" className="fader amber" min={0} max={1} step={0.02} value={fx.warmth}
                  onChange={(e) => updateMasterFx({ warmth: parseFloat(e.target.value) })} />
              </label>
              <label className="grid gap-1">
                <span className="flex justify-between text-mut"><span><Term id="reverb_send">{tr("Hall")}</Term></span><span className="num text-blu">{Math.round(fx.reverbMix * 100)} %</span></span>
                <input type="range" className="fader" min={0} max={0.65} step={0.01} value={fx.reverbMix}
                  onChange={(e) => updateMasterFx({ reverbMix: parseFloat(e.target.value) })} />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t lg:border-t-0 lg:border-l border-line pt-2 lg:pt-0 lg:pl-3">
              <div className="grid gap-1">
                <span className="text-[10px] uppercase tracking-wider text-dim"><Term id="party_safe">{tr("Decke")}</Term></span>
                <div className="flex gap-1">
                  {([-1, -3, -6] as const).map((c) => (
                    <button key={c} type="button" onClick={() => updatePartySafe({ ceilingDb: c, enabled: true })}
                      className={`num text-[10px] px-2 h-6 rounded border ${safe.ceilingDb === c ? "border-grn text-grn bg-grn/14 font-semibold" : "border-line text-mut bg-panel2"}`}>
                      {c} dB
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" onClick={() => applySoundScene("neutral")}
                className="num text-[10px] px-2.5 h-7 rounded border border-line2 bg-panel2 text-mut hover:text-ink"> {tr("FX Reset")} </button>
              {proDetails && (
                <div className="num text-[10px] text-dim ml-1"> {tr("Overloads:")} <span className={safe.overloadCount > 0 ? "text-amber" : "text-grn"}>{safe.overloadCount}</span>
                  {app.track?.analysis && <> · Track {app.track.analysis.integratedLufs.toFixed(1)} LUFS</>}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
