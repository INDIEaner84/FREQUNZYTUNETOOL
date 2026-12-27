/**
 * Preset Manager – dokumentierte Mastering-Ketten speichern, laden, vergleichen und austauschen.
 * Alle Werte bleiben lokal (localStorage); kein Upload, keine Cloud.
 */
import { useRef, useState } from "react";
import { PROFILE_LIST, type ChainSettings } from "@/lib/audio/rules";
import type { GlossaryId } from "@/lib/glossary";
import {
  deletePreset, exportPresetsJson, importPresetsJson, loadPreset, savePreset, useApp,
} from "@/lib/store";
import { Btn, Hint, Icon, Panel } from "@/ui/components";
import { Term } from "@/ui/tooltip";
import { tr } from "@/i18n";

function chainSummary(json: string): { eq: string[]; dyn: string; lim: string } | null {
  try {
    const c = JSON.parse(json) as ChainSettings;
    const eq: string[] = [];
    if (c.highpass.on) eq.push(`HP ${c.highpass.freq} Hz`);
    if (c.lowShelf.on && Math.abs(c.lowShelf.gainDb) > 0.05) eq.push(`LowShelf ${c.lowShelf.gainDb.toFixed(1)} dB`);
    c.bands.forEach((b, i) => {
      if (b.on && Math.abs(b.gainDb) > 0.05) eq.push(`B${i + 1} ${b.freq >= 1000 ? `${(b.freq / 1000).toFixed(1)}k` : b.freq} Hz ${b.gainDb >= 0 ? "+" : ""}${b.gainDb.toFixed(1)} dB (Q ${b.q.toFixed(1)})`);
    });
    if (c.highShelf.on && Math.abs(c.highShelf.gainDb) > 0.05) eq.push(`HighShelf ${c.highShelf.gainDb.toFixed(1)} dB`);
    return {
      eq: eq.length ? eq : [tr("linear (kein EQ-Eingriff)")],
      dyn: c.comp.on ? `Kompressor ${c.comp.ratio.toFixed(1)}:1 · Threshold ${c.comp.thresholdDb} dB · Attack ${c.comp.attackMs} ms · Release ${c.comp.releaseMs} ms` : "Kompressor umgangen (Bypass)",
      lim: c.limiter.on ? `Limiter Ceiling ${c.limiter.ceilingDb.toFixed(1)} dBTP · Lookahead ${c.limiter.lookaheadMs} ms · Release ${c.limiter.releaseMs} ms` : "Limiter umgangen (Bypass)",
    };
  } catch {
    return null;
  }
}

export default function Presets() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");

  return (
    <div className="grid gap-4 max-w-5xl">
      <Panel title={tr("Aktuelle Mastering-Kette & Preset speichern")} icon="save" tone="text-amber">
        <div className="p-3.5 grid gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 num text-[11px]">
            <div className="rounded border border-line bg-panel2 px-2.5 py-1.5">
              <div className="text-[9.5px] text-dim uppercase">{tr("Klangcharakter")}</div>
              <div className="text-ink font-semibold">{PROFILE_LIST.find((p) => p.id === app.profile)?.label ?? "Manuell"}</div>
            </div>
            <div className="rounded border border-line bg-panel2 px-2.5 py-1.5">
              <div className="text-[9.5px] text-dim uppercase">{tr("Intensität")}</div>
              <div className="text-ink font-semibold">{app.intensity} %</div>
            </div>
            <div className="rounded border border-line bg-panel2 px-2.5 py-1.5">
              <div className="text-[9.5px] text-dim uppercase">{tr("Plattform-Ziel")}</div>
              <div className="text-ink font-semibold">{app.settings.targetLufs} LUFS · {app.settings.ceilingDb} dBTP</div>
            </div>
            <div className="rounded border border-line bg-panel2 px-2.5 py-1.5">
              <div className="text-[9.5px] text-dim uppercase">{tr("Gespeicherte Presets")}</div>
              <div className="text-ink font-semibold">{app.presets.length}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)}
              placeholder={tr("Preset-Name (z. B. „Spotify 432 Hz Warm“) …")}
              className="flex-1 min-w-52 bg-panel2 border border-line2 rounded px-2.5 h-8 text-[12px] placeholder:text-dim" />
            <Btn kind="primary" disabled={!name.trim()} onClick={() => { savePreset(name.trim()); setName(""); }}>
              <Icon name="save" size={13} /> {tr("Preset speichern")} </Btn>
            <Btn onClick={exportPresetsJson}><Icon name="download" size={12} /> {tr("Alle exportieren (.json)")}</Btn>
            <Btn onClick={() => fileRef.current?.click()}><Icon name="upload" size={12} /> {tr("Importieren")}</Btn>
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) importPresetsJson(await f.text());
                e.currentTarget.value = "";
              }} />
          </div>
          <p className="text-[10.5px] text-dim"> {tr("Presets enthalten ausschließlich DSP-Parameter (EQ-Bänder, Kompressor, Transient, Stereo, Limiter) – keine Audiodaten und keine Messwert-Fälschungen.")} <Term id="dither"> {tr("Dither")}</Term> & <Term id="bit_depth">{tr("Bit-Tiefe")}</Term> {tr("werden erst beim Export angewendet.")} </p>
        </div>
      </Panel>

      <Panel title={`Preset-Bibliothek (${app.presets.length})`} icon="folder">
        {app.presets.length === 0 ? (
          <div className="px-4 py-8 text-center text-mut text-[12.5px]"> {tr("Noch keine eigenen Presets gespeichert. Stelle im Mastering Desk eine Kette ein und speichere sie hier mit einem Namen.")} </div>
        ) : (
          <ul className="divide-y divide-line/60">
            {app.presets.map((p) => {
              const sum = chainSummary(p.settingsJson);
              return (
                <li key={p.name} className="px-3.5 py-3 grid gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display font-semibold text-[12.5px] text-ink">{p.name}</span>
                    <span className="num text-[10px] px-1.5 py-px rounded border border-line bg-panel3 text-amber">{p.profile}</span>
                    <span className="num text-[10px] text-mut">{p.intensity} %</span>
                    <span className="num text-[10px] text-dim ml-auto">{new Date(p.savedAt).toLocaleString("de-DE")}</span>
                    <Btn kind="blue" onClick={() => loadPreset(p.name)} className="h-7 text-[11px]">{tr("Laden")}</Btn>
                    <Btn kind="ghost" onClick={() => deletePreset(p.name)} className="h-7"><Icon name="trash" size={12} /></Btn>
                  </div>
                  {sum && (
                    <div className="grid sm:grid-cols-3 gap-2 text-[10.5px]">
                      <div className="rounded border border-line bg-panel2/70 px-2 py-1.5">
                        <div className="text-[9px] text-dim uppercase mb-0.5">{tr("EQ")}</div>
                        {sum.eq.map((e) => <div key={e} className="num text-muted text-mut">{e}</div>)}
                      </div>
                      <div className="rounded border border-line bg-panel2/70 px-2 py-1.5">
                        <div className="text-[9px] text-dim uppercase mb-0.5">{tr("Dynamik")}</div>
                        <div className="num text-mut">{sum.dyn}</div>
                      </div>
                      <div className="rounded border border-line bg-panel2/70 px-2 py-1.5">
                        <div className="text-[9px] text-dim uppercase mb-0.5">{tr("Limiter")}</div>
                        <div className="num text-mut">{sum.lim}</div>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title={tr("Dokumentierte Klangcharakter-Profile")} icon="layers" tone="text-teal">
        <ul className="divide-y divide-line/60 text-[11.5px]">
          {PROFILE_LIST.map((p) => (
            <li key={p.id} className="px-3.5 py-2 flex flex-wrap items-center gap-2">
              <span className="font-display font-semibold text-ink w-32">{p.label}</span>
              <span className="num text-[10px] text-amber w-36">{p.beginnerLabel}</span>
              <span className="text-mut flex-1 min-w-48">{p.hint}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Hint> {tr("Die Presets sind zwischen Party Mode, Creative Mode, DJ Mix und Pro Extension identisch nutzbar – ein Preset verändert nie die Audio-Engine oder die geladenen Dateien, sondern nur die nachvollziehbare DSP-Kette.")} </Hint>
    </div>
  );
}

// Type-only helper to satisfy explicit glossary typing in this module.
export type PresetGlossary = GlossaryId;
