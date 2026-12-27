/**
 * Interactive Signal Flow Chain – Studio Generation 3.
 *
 * Macht den kompletten deterministischen Signalpfad anklickbar und transparent:
 * Import → Decoder → Audio Analysis → MICA → Tuning → EQ → Compressor → Transient → Stereo → Limiter → QA → Export
 *
 * Keine Attrappen: Jeder Knoten liest seinen Status, seine Messwerte und seine
 * Parameter direkt aus dem echten Anwendungszustand (AppState).
 */
import { useState } from "react";
import { getPlatformPreset } from "@/lib/audio/platforms";
import { isLimiterLast, normalizeRackOrder, qaOverall, RACK_STAGE_LABELS } from "@/lib/audio/rules";
import type { GlossaryId } from "@/lib/glossary";
import { patchChain, setPage, startMastering, useApp, type AppState, type PageId } from "@/lib/store";
import { Btn, Icon, Panel, Toggle } from "./components";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

export type FlowStatus = "active" | "bypass" | "ready" | "warning" | "error" | "idle";

export interface SignalFlowNode {
  id: string;
  step: number;
  label: string;
  shortValue: string;
  status: FlowStatus;
  statusText: string;
  term: GlossaryId;
  inputSummary: string;
  outputSummary: string;
  parameters: { name: string; value: string }[];
  documentation: string;
  warningText?: string;
  targetPage?: PageId;
  canBypass?: boolean;
  isBypassed?: boolean;
}

export function buildSignalFlowNodes(app: AppState): SignalFlowNode[] {
  const t = app.track;
  const a = t?.analysis ?? null;
  const m = t?.music ?? null;
  const tu = t?.tuning ?? null;
  const c = app.chain;
  const ma = app.master;
  const plat = getPlatformPreset(app.platformId);
  const qaSt = ma ? qaOverall(ma.qa) : null;

  const activeEqCount =
    (c.highpass.on ? 1 : 0) +
    (c.lowShelf.on && Math.abs(c.lowShelf.gainDb) > 0.05 ? 1 : 0) +
    c.bands.filter((b) => b.on && Math.abs(b.gainDb) > 0.05).length +
    (c.highShelf.on && Math.abs(c.highShelf.gainDb) > 0.05 ? 1 : 0);

  return [
    {
      id: "import",
      step: 1,
      label: "Import",
      shortValue: t ? t.container.split(" ")[0] : "Leer",
      status: t ? "active" : "idle",
      statusText: t ? "✓ Geladen" : "○ Wartet",
      term: "headroom",
      inputSummary: t ? `Quelldatei „${t.name}“` : "Keine Datei gewählt",
      outputSummary: t ? "Unveränderter Byte-Puffer im lokalen Browser-RAM" : "–",
      parameters: [
        { name: "Dateiname", value: t?.name ?? "–" },
        { name: "Container", value: t?.container ?? "–" },
        { name: tr("Dateigröße"), value: t?.fileSize ? `${(t.fileSize / 1e6).toFixed(2)} MB` : t ? "Synthetisch / RAM" : "–" },
      ],
      documentation: "Liest lokale Audiodateien per File-API ein, ohne das Original zu verändern oder hochzuladen.",
      targetPage: "studio",
    },
    {
      id: "decoder",
      step: 2,
      label: "Decoder",
      shortValue: t ? `${(t.sampleRate / 1000).toFixed(1)} kHz` : "–",
      status: t ? "active" : "idle",
      statusText: t ? "✓ PCM Float32" : "○ Wartet",
      term: "sample_rate",
      inputSummary: t ? t.container : "–",
      outputSummary: t ? `${t.channels.length} Kanal/Kanäle · 32-bit Float Verarbeitungskopie` : "–",
      parameters: [
        { name: "Sample-Rate", value: t ? `${t.sampleRate} Hz` : "–" },
        { name: tr("Bit-Tiefe Quelle"), value: t?.bitDepth ? `${t.bitDepth}-bit` : t ? "Browser-Codec" : "–" },
        { name: "Dauer", value: t ? `${t.duration.toFixed(2)} s` : "–" },
      ],
      documentation: "Nativer RIFF/WAVE-Parser (8/16/24/32-bit PCM & IEEE Float) bzw. lokaler Web-Audio-Decoder.",
      targetPage: "studio",
    },
    {
      id: "analysis",
      step: 3,
      label: "Audio Analysis",
      shortValue: a ? `${a.integratedLufs.toFixed(1)} LUFS` : app.analyzing ? "Misst …" : "–",
      status: !t ? "idle" : !a ? "ready" : t.findings.some((f) => f.severity === "kritisch") ? "error" : t.findings.length > 0 ? "warning" : "active",
      statusText: !t || !a ? "○ Bereit" : t.findings.some((f) => f.severity === "kritisch") ? `✕ ${t.findings.length} Befunde` : t.findings.length > 0 ? `▲ ${t.findings.length} Hinweise` : "✓ Sauber",
      term: "integrated_lufs",
      inputSummary: a ? `${a.samples.toLocaleString("de-DE")} Samples (${a.channelCount} Ch)` : "–",
      outputSummary: a ? `Messprofil + ${t?.findings.length ?? 0} Mix-Befund(e)` : "–",
      parameters: [
        { name: "Integrated LUFS", value: a ? `${a.integratedLufs.toFixed(2)} LUFS` : "–" },
        { name: "True Peak (4×)", value: a ? `${a.truePeakDb.toFixed(2)} dBTP` : "–" },
        { name: "Crest / LRA", value: a ? `${a.crestDb.toFixed(1)} dB / ${a.lra.toFixed(1)} LU` : "–" },
        { name: "Korrelation Ø", value: a ? (a.channelCount > 1 ? a.corrMean.toFixed(2) : "Mono") : "–" },
      ],
      documentation: "ITU-R BS.1770-4 Loudness mit Gating, 64-Tap-Polyphasen-True-Peak, 4096-Pt-FFT & Phasenanalyse. Manipuliert keine Audiodaten.",
      warningText: t?.findings[0] ? `${t.findings[0].title}: ${t.findings[0].measure}` : undefined,
      targetPage: "analyse",
    },
    {
      id: "mica",
      step: 4,
      label: "Music Intel",
      shortValue: m ? `${m.bpm} BPM · ${m.keyName}` : "–",
      status: m ? "active" : t ? "ready" : "idle",
      statusText: m ? "✓ Erkannt" : "○ Optional",
      term: "bpm",
      inputSummary: t ? "Mono-Downsample 22,05 kHz" : "–",
      outputSummary: m ? `${m.bpm} BPM · ${m.keyName} ${m.keyMode} · ${m.sections.length} Abschnitte` : "–",
      parameters: [
        { name: "Tempo (ACF+Grid)", value: m ? `${m.bpm} BPM (${Math.round(m.regularity * 100)} % Reg.)` : "–" },
        { name: "Tonart (Krumhansl)", value: m ? `${m.keyName} ${m.keyMode} (${Math.round(m.keyConfidence * 100)} %)` : "–" },
        { name: "Onset-Dichte", value: m ? `${m.onsetRate.toFixed(2)} /s` : "–" },
      ],
      documentation: "Algorithmische Struktur-, Tempo- und Harmonieanalyse (MICA). Speist Kontextregeln DYN-02 & DYN-03.",
      targetPage: "musik",
    },
    {
      id: "tuning",
      step: 5,
      label: "A4 Tuning",
      shortValue: app.masterTuningMode === "original" ? (tu ? `${tu.detectedA4Hz.toFixed(1)} Hz` : "Original") : `→ ${app.masterTargetHz.toFixed(1)} Hz`,
      status: app.masterTuningMode !== "original" ? "active" : "bypass",
      statusText: app.masterTuningMode !== "original" ? "✓ Aktiv" : "– Original",
      term: "concert_pitch",
      inputSummary: tu ? `Gemessen A4 = ${tu.detectedA4Hz.toFixed(2)} Hz` : "Standard 440 Hz",
      outputSummary: app.masterTuningMode !== "original" ? `Umstimmung auf ${app.masterTargetHz.toFixed(2)} Hz (${app.masterPitchMode})` : "Unveränderte Tonhöhe",
      parameters: [
        { name: tr("Ist-Kammerton"), value: tu ? `${tu.detectedA4Hz.toFixed(2)} Hz (${Math.round(tu.confidence * 100)} %)` : "–" },
        { name: "Ziel-Kammerton", value: app.masterTuningMode !== "original" ? `${app.masterTargetHz.toFixed(2)} Hz` : "Original beibehalten" },
        { name: "Verfahren", value: app.masterPitchMode === "varispeed" ? "64-Tap Blackman-Harris Sinc" : "WSOLA Tempo-Lock" },
      ],
      documentation: "Exakte Kammerton-Transposition vor der Mastering-Kette (getrennt von Sample-Rate!).",
      targetPage: "tuning",
    },
    {
      id: "eq",
      step: 6,
      label: "Gain & EQ",
      shortValue: activeEqCount > 0 || Math.abs(c.inputGainDb) > 0.05 ? `${activeEqCount} Bänder` : "Linear",
      status: activeEqCount > 0 || Math.abs(c.inputGainDb) > 0.05 ? "active" : "bypass",
      statusText: activeEqCount > 0 ? `✓ ${activeEqCount} aktiv` : "– Linear",
      term: "parametric_eq",
      inputSummary: `Input Gain ${c.inputGainDb >= 0 ? "+" : ""}${c.inputGainDb.toFixed(1)} dB`,
      outputSummary: `HP ${c.highpass.on ? `${c.highpass.freq} Hz` : "Aus"} · LowShelf ${c.lowShelf.gainDb.toFixed(1)} dB · HighShelf ${c.highShelf.gainDb.toFixed(1)} dB`,
      parameters: [
        { name: "Input Gain", value: `${c.inputGainDb >= 0 ? "+" : ""}${c.inputGainDb.toFixed(1)} dB` },
        { name: tr("Highpass (12 dB/Okt)"), value: c.highpass.on ? `${c.highpass.freq} Hz` : "Bypass" },
        { name: "Low / High Shelf", value: `${c.lowShelf.gainDb.toFixed(1)} dB / ${c.highShelf.gainDb.toFixed(1)} dB` },
        { name: "Bell-Bänder 1–3", value: c.bands.map((b) => `${b.on ? b.gainDb.toFixed(1) : tr("Aus")} dB`).join(" · ") },
      ],
      documentation: "Kaskadierte RBJ-Biquad-Filter in Transposed Direct Form II (phasenstabil, klingelfrei bei Stille).",
      targetPage: "mastering",
      canBypass: true,
      isBypassed: !c.highpass.on && !c.lowShelf.on && !c.highShelf.on && c.bands.every((b) => !b.on),
    },
    {
      id: "comp",
      step: 7,
      label: "Compressor",
      shortValue: c.comp.on ? `${c.comp.ratio.toFixed(1)}:1` : "Bypass",
      status: c.comp.on ? "active" : "bypass",
      statusText: c.comp.on ? "✓ Aktiv" : "– Bypass",
      term: "compressor",
      inputSummary: `Threshold ${c.comp.thresholdDb.toFixed(1)} dB · Knee ${c.comp.kneeDb.toFixed(1)} dB`,
      outputSummary: c.comp.on ? `Ratio ${c.comp.ratio.toFixed(1)}:1 · Makeup +${c.comp.makeupDb.toFixed(1)} dB` : "Unkomprimiert",
      parameters: [
        { name: "Threshold / Ratio", value: `${c.comp.thresholdDb.toFixed(1)} dB · ${c.comp.ratio.toFixed(1)}:1` },
        { name: "Attack / Release", value: `${c.comp.attackMs.toFixed(1)} ms / ${c.comp.releaseMs.toFixed(0)} ms` },
        { name: "Knee / Makeup", value: `${c.comp.kneeDb.toFixed(1)} dB / +${c.comp.makeupDb.toFixed(1)} dB` },
      ],
      documentation: "Stereo-gekoppelter Feed-Forward-Summenkompressor mit Soft-Knee und Echtzeit-GR-Aufzeichnung.",
      targetPage: "mastering",
      canBypass: true,
      isBypassed: !c.comp.on,
    },
    {
      id: "transient",
      step: 8,
      label: "Transient",
      shortValue: c.transient.on && c.transient.amountDb > 0.05 ? `+${c.transient.amountDb.toFixed(1)} dB` : "Bypass",
      status: c.transient.on && c.transient.amountDb > 0.05 ? "active" : "bypass",
      statusText: c.transient.on && c.transient.amountDb > 0.05 ? "✓ Aktiv" : "– Bypass",
      term: "transient",
      inputSummary: "Schnelle vs. langsame Hüllkurve (0,4 ms / 30 ms)",
      outputSummary: c.transient.on ? `Attack-Betonung +${c.transient.amountDb.toFixed(1)} dB` : "Unverändert",
      parameters: [
        { name: "Status", value: c.transient.on ? "Aktiv" : "Bypass" },
        { name: "Attack-Betonung", value: `+${c.transient.amountDb.toFixed(1)} dB` },
      ],
      documentation: "Differentielle Hüllkurven-Transientenformung zur kontrollierten Betonung von Drum-Anschlägen.",
      targetPage: "mastering",
      canBypass: true,
      isBypassed: !c.transient.on,
    },
    {
      id: "stereo",
      step: 9,
      label: "Stereo M/S",
      shortValue: c.stereo.on ? `${Math.round(c.stereo.width * 100)} %` : "Bypass",
      status: a && a.channelCount >= 2 && a.corrMean < 0.2 ? "warning" : c.stereo.on ? "active" : "bypass",
      statusText: a && a.channelCount >= 2 && a.corrMean < 0.2 ? "▲ Phase!" : c.stereo.on ? "✓ M/S" : "– Bypass",
      term: "mid_side",
      inputSummary: a ? (a.channelCount < 2 ? "Mono-Signal" : `Ø Korrelation ${a.corrMean.toFixed(2)}`) : "Stereo-Bus",
      outputSummary: c.stereo.on ? `Side-Skalierung ${(c.stereo.width * 100).toFixed(0)} %` : "Unverändert",
      parameters: [
        { name: "Width-Faktor", value: `${(c.stereo.width * 100).toFixed(0)} % (${c.stereo.width.toFixed(2)})` },
        { name: "Phasenschutz", value: a && a.corrMean < 0.3 ? "WIDTH-01 aktiv (≤ 100 %)" : "OK" },
      ],
      documentation: "Verlustfreie Mid/Side-Matrix mit automatischer Phasenschutz-Begrenzung durch Regel WIDTH-01.",
      warningText: a && a.channelCount >= 2 && a.corrMean < 0.25 ? `Niedrige Phasenkorrelation (${a.corrMean.toFixed(2)}) – Verbreiterung gesperrt.` : undefined,
      targetPage: "mastering",
      canBypass: true,
      isBypassed: !c.stereo.on,
    },
    {
      id: "limiter",
      step: 10,
      label: "Limiter",
      shortValue: c.limiter.on ? `${c.limiter.ceilingDb.toFixed(1)} dBTP` : "Bypass!",
      status: !c.limiter.on ? "warning" : !isLimiterLast(c.rackOrder) ? "warning" : "active",
      statusText: !c.limiter.on ? "▲ Aus!" : !isLimiterLast(c.rackOrder) ? "▲ Nicht letzte Stufe" : "✓ Brickwall",
      term: "limiter",
      inputSummary: `Drive +${c.limiter.inputGainDb.toFixed(1)} dB · Lookahead ${c.limiter.lookaheadMs.toFixed(1)} ms · Rack: ${normalizeRackOrder(c.rackOrder).map((id) => RACK_STAGE_LABELS[id].split(" ")[0]).join(" → ")}`,
      outputSummary: `Ceiling ${c.limiter.ceilingDb.toFixed(1)} dBTP · Output ${c.outputGainDb >= 0 ? "+" : ""}${c.outputGainDb.toFixed(1)} dB`,
      parameters: [
        { name: "Ceiling", value: `${c.limiter.ceilingDb.toFixed(1)} dBTP` },
        { name: "Input Gain / Drive", value: `+${c.limiter.inputGainDb.toFixed(1)} dB` },
        { name: "Lookahead / Release", value: `${c.limiter.lookaheadMs.toFixed(1)} ms / ${c.limiter.releaseMs.toFixed(0)} ms` },
      ],
      documentation: "Echter Lookahead-Brickwall-Limiter mit Sliding-Window-Maximum-Deque über Blockgrenzen hinweg.",
      warningText: c.limiter.on && !isLimiterLast(c.rackOrder) ? "Limiter ist im Modular Processing Rack nicht letzte Stufe – das True-Peak-Ceiling ist vor Output-Gain nicht abschließend garantiert." : undefined,
      targetPage: "mastering",
      canBypass: true,
      isBypassed: !c.limiter.on,
    },
    {
      id: "qa",
      step: 11,
      label: "Loudness & QA",
      shortValue: ma ? `${ma.analysis.integratedLufs.toFixed(1)} LUFS` : "Ausstehend",
      status: !ma ? "ready" : qaSt === "FAIL" ? "error" : qaSt === "WARNUNG" ? "warning" : "active",
      statusText: !ma ? "○ Vor Render" : qaSt === "PASS" ? "✓ PASS" : qaSt === "WARNUNG" ? "▲ WARNUNG" : "✕ FAIL",
      term: "qa",
      inputSummary: ma ? "Gerenderter 32-bit-Float-Master" : "Wartet auf Rendering",
      outputSummary: ma ? `${ma.qa.filter((q) => q.status === "PASS").length}/${ma.qa.length} Checks bestanden` : "Keine Messung ohne Render",
      parameters: [
        { name: "Master LUFS", value: ma ? `${ma.analysis.integratedLufs.toFixed(2)} LUFS (Ziel ${app.settings.targetLufs})` : "–" },
        { name: "Master True Peak", value: ma ? `${ma.analysis.truePeakDb.toFixed(2)} dBTP` : "–" },
        { name: "QA-Gesamtstatus", value: qaSt ?? tr("Noch nicht gemessen") },
      ],
      documentation: "Vollständige Nachmessung des gerenderten Masters (BS.1770, 4×-True-Peak, Clipping, DC, Korrelation).",
      targetPage: "studio",
    },
    {
      id: "export",
      step: 12,
      label: "WAV Export",
      shortValue: `${plat.bitDepth}-bit`,
      status: ma ? "active" : "idle",
      statusText: ma ? "✓ Bereit" : "○ Gesperrt",
      term: "dither",
      inputSummary: `Profil ${plat.short} (v${plat.version})`,
      outputSummary: `${plat.sampleRate === "original" ? (t?.sampleRate ?? 44100) / 1000 : plat.sampleRate / 1000} kHz · ${plat.bitDepth}-bit WAV`,
      parameters: [
        { name: "Plattform-Ziel", value: `${plat.name} (${plat.targetLufs} LUFS)` },
        { name: "Format", value: `WAV ${plat.bitDepth === 32 ? "32-bit Float" : `${plat.bitDepth}-bit PCM`}` },
        { name: "TPDF-Dither", value: plat.bitDepth === 32 ? tr("Aus (Float)") : tr("Aktiv (±1 LSB)") },
      ],
      documentation: "Bandbegrenztes Anti-Alias-Resampling (falls Rate geändert) und deterministischer TPDF-Dither bei PCM-Reduktion.",
      targetPage: "studio",
    },
  ];
}

const STATUS_STYLE: Record<FlowStatus, string> = {
  active: "border-teal/60 bg-teal/10 text-ink",
  bypass: "border-line bg-panel2/60 text-mut",
  ready: "border-blu/45 bg-blu/10 text-ink",
  warning: "border-amber/70 bg-amber/14 text-ink",
  error: "border-rd/70 bg-rd/14 text-ink",
  idle: "border-line bg-bg/60 text-dim",
};

export function SignalFlowChain() {
  const app = useApp();
  const nodes = buildSignalFlowNodes(app);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sel = nodes.find((n) => n.id === selectedId) ?? null;

  const toggleNodeBypass = (node: SignalFlowNode) => {
    const c = app.chain;
    if (node.id === "eq") {
      const nextOn = node.isBypassed ?? false;
      patchChain({
        highpass: { ...c.highpass, on: nextOn },
        lowShelf: { ...c.lowShelf, on: nextOn },
        highShelf: { ...c.highShelf, on: nextOn },
        bands: c.bands.map((b) => ({ ...b, on: nextOn })),
      }, true);
    } else if (node.id === "comp") {
      patchChain({ comp: { ...c.comp, on: !c.comp.on } }, true);
    } else if (node.id === "transient") {
      patchChain({ transient: { ...c.transient, on: !c.transient.on } }, true);
    } else if (node.id === "stereo") {
      patchChain({ stereo: { ...c.stereo, on: !c.stereo.on } }, true);
    } else if (node.id === "limiter") {
      patchChain({ limiter: { ...c.limiter, on: !c.limiter.on } }, true);
    }
  };

  return (
    <Panel
      title={tr("Interaktiver Signalfluss (Klick auf beliebige Stufe für Parameter & Ein-/Ausgang)")}
      icon="activity"
      term="signal_flow"
      right={
        selectedId && (
          <button type="button" onClick={() => setSelectedId(null)} className="text-[10.5px] text-mut hover:text-ink"> {tr("Inspektor schließen ×")} </button>
        )
      }
    >
      <div className="p-3 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {nodes.map((n, idx) => {
            const isSel = n.id === selectedId;
            return (
              <div key={n.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedId(isSel ? null : n.id)}
                  aria-expanded={isSel}
                  className={`text-left rounded-lg border px-2.5 py-1.5 min-w-[96px] transition-all hover:-translate-y-0.5 ${STATUS_STYLE[n.status]} ${
                    isSel ? "ring-2 ring-amber shadow-md" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[9px] num text-mut">
                    <span>{String(n.step).padStart(2, "0")}</span>
                    <span className={
                      n.status === "active" ? "text-teal font-semibold"
                        : n.status === "warning" ? "text-amber font-semibold"
                        : n.status === "error" ? "text-rd font-bold"
                        : "text-dim"
                    }>{n.statusText}</span>
                  </div>
                  <div className="font-display font-bold text-[10.5px] tracking-tight truncate mt-0.5">{n.label}</div>
                  <div className="num text-[10px] text-amber truncate">{n.shortValue}</div>
                </button>

                {idx < nodes.length - 1 && (
                  <svg width="16" height="12" viewBox="0 0 16 12" className="shrink-0 text-line2" aria-hidden="true">
                    <line x1="0" y1="6" x2="12" y2="6" stroke="currentColor" strokeWidth="1.5"
                      className={app.track ? "signal-flow-edge text-teal/70" : ""} />
                    <polygon points="11,3 16,6 11,9" fill="currentColor" />
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Aufklappbarer Stufen-Inspektor */}
      <div className="drawer-collapse" data-open={sel ? "true" : "false"}>
        <div className="drawer-inner">
          {sel && (
            <div className="px-3.5 py-3 border-t border-line bg-bg/65 grid gap-3 lg:grid-cols-[1.2fr_1fr]">
              <div className="grid gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="num text-[10px] px-1.5 py-0.5 rounded bg-panel3 border border-line text-amber">
                    Stufe {sel.step}/12
                  </span>
                  <span className="font-display font-bold text-[13px] text-ink">
                    <Term id={sel.term}>{sel.label}</Term>
                  </span>
                  {sel.canBypass && (
                    <label className="ml-auto flex items-center gap-1.5 text-[11px] text-mut">
                      <span>{tr("Aktiv")}</span>
                      <Toggle on={!sel.isBypassed} onChange={() => toggleNodeBypass(sel)} label={`${sel.label} aktivieren oder umgehen`} />
                    </label>
                  )}
                </div>
                <p className="text-[11.5px] text-mut leading-relaxed">{sel.documentation}</p>
                <div className="grid sm:grid-cols-2 gap-2 text-[10.5px] mt-1">
                  <div className="rounded border border-line bg-panel2 px-2.5 py-1.5">
                    <div className="text-[9px] uppercase tracking-wider text-dim">{tr("Eingang")}</div>
                    <div className="num text-ink mt-0.5">{sel.inputSummary}</div>
                  </div>
                  <div className="rounded border border-line bg-panel2 px-2.5 py-1.5">
                    <div className="text-[9px] uppercase tracking-wider text-dim">{tr("Ausgang")}</div>
                    <div className="num text-teal mt-0.5">{sel.outputSummary}</div>
                  </div>
                </div>
                {sel.warningText && (
                  <div className="rounded border border-amber/50 bg-amber/12 px-2.5 py-1.5 text-[11px] text-amber">
                    ▲ {sel.warningText}
                  </div>
                )}
              </div>

              <div className="grid gap-2 content-between">
                <div className="rounded border border-line bg-panel2 divide-y divide-line/60 text-[11px]">
                  {sel.parameters.map((p) => (
                    <div key={p.name} className="px-2.5 py-1.5 flex justify-between gap-2">
                      <span className="text-mut">{p.name}</span>
                      <span className="num text-ink font-medium text-right">{p.value}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  {sel.id === "qa" && app.track && !app.master && (
                    <Btn kind="primary" disabled={app.busy.active} onClick={() => void startMastering()}>
                      <Icon name="zap" size={12} /> {tr("Jetzt rendern & messen")} </Btn>
                  )}
                  {sel.targetPage && app.page !== sel.targetPage && (
                    <Btn kind="blue" onClick={() => setPage(sel.targetPage!)}>
                      Zur Detailansicht ({sel.label}) →
                    </Btn>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
