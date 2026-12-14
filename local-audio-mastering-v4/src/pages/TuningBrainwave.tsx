/**
 * Tuning & Beats:
 *  1. Hochpräzise Frequenz-/Grundton-Analyse (Kammerton A4) & exaktes Pitching (432 Hz etc.)
 *  2. Isochrone Töne, Binaurale Beats & Hemi-Sync Mehrschicht-Generator + Track-Integration
 */
import { useEffect, useRef, useState } from "react";
import {
  BRAINWAVE_PRESETS, suggestHarmonicCarriers,
  type BrainwaveLayer, type IsoShape, type LayerKind,
} from "@/lib/audio/brainwave";
import {
  a4ForNoteFrequency, centsFromRatio, computePitchRatio, nearestGridPreset, noteFreqAtA4,
  ratioFromCents, SOLFEGGIO_PRESETS, TUNING_PRESETS, type PitchMode,
} from "@/lib/audio/tuning";
import {
  applyBrainwaveToTrack, applyCustomTargetHz, applyTrackTuning, effectiveTargetA4,
  exportBrainwaveWav, fmtTime, forgetCustomHz, loadDemoTrack, previewBrainwave,
  resetTrackToOriginal, setBrainwaveLayers, setBrainwaveMix, setMasterTuning, setPage,
  setSolfeggioTarget, setTuningTargetA4, stopPlayback, toggleTuningAudition, useApp,
} from "@/lib/store";
import { Btn, Fader, Hint, Icon, Led, Metric, Panel, ProgressBar, Segmented } from "@/ui/components";
import { WaveformCanvas } from "@/ui/canvas";
import { resolveCanvasColor } from "@/ui/canvasColor";
import { Term, Tip } from "@/ui/tooltip";

function CentHistogramCanvas({ hist, detectedOffset }: { hist: Float32Array; detectedOffset: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.parentElement?.clientWidth ?? 360;
    const h = 110;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#12161d";
    ctx.fillRect(0, 0, w, h);

    // Skala -50 .. +50 Cent
    const xOf = (ct: number) => ((ct + 50) / 100) * w;
    ctx.strokeStyle = "#2a3342"; ctx.fillStyle = "#8d99ab"; ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    for (const ct of [-40, -31.77, -20, 0, 20, 40]) {
      const x = xOf(ct);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h - 14); ctx.stroke();
      const lbl = ct === -31.77 ? "432" : ct === 0 ? "440" : `${ct > 0 ? "+" : ""}${ct}`;
      ctx.fillStyle = ct === -31.77 ? resolveCanvasColor("var(--color-teal)") : ct === 0 ? resolveCanvasColor("var(--color-amber)") : "#5c6778";
      ctx.fillText(lbl, x - 9, h - 3);
    }

    let max = 0;
    for (let i = 0; i < hist.length; i++) if (hist[i] > max) max = hist[i];
    if (max > 1e-9) {
      const bw = w / hist.length;
      for (let i = 0; i < hist.length; i++) {
        const bh = (hist[i] / max) * (h - 22);
        ctx.fillStyle = "rgba(90,167,255,0.65)";
        ctx.fillRect(i * bw, h - 16 - bh, Math.max(1, bw - 0.3), bh);
      }
    }
    // Gemessene Spitze
    const px = xOf(detectedOffset);
    ctx.strokeStyle = resolveCanvasColor("var(--color-amber)"); ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(px, 2); ctx.lineTo(px, h - 14); ctx.stroke();
  }, [hist, detectedOffset]);
  return <div className="w-full" style={{ height: 110 }}><canvas ref={ref} className="w-full h-full" aria-label="Cent-Verteilung relativ zu 440 Hz" /></div>;
}

export default function TuningBrainwave() {
  const app = useApp();
  const t = app.track;
  const tu = t?.tuning ?? null;

  /* --- Tuning-State --- */
  const [useDetectedSource, setUseDetectedSource] = useState(true);
  const [manualSourceHz, setManualSourceHz] = useState(440.0);
  const [pitchMode, setPitchMode] = useState<PitchMode>(app.masterPitchMode);
  const [customInput, setCustomInput] = useState("");
  const customList = app.settings.customHzList;
  /* Zielstimmung kommt aus dem globalen Store (identisch zu Master Control / Mastering Desk) */
  const solfeggioMode = app.masterTuningMode === "solfeggio";
  const solfNote = app.masterSolfeggioNote;
  const solfHz = app.masterSolfeggioHz;
  const solfA4 = a4ForNoteFrequency(solfNote, solfHz);
  const targetA4Hz = effectiveTargetA4();
  const setTargetA4Hz = (hz: number) => setTuningTargetA4(hz);
  const nearestGrid = nearestGridPreset(tu?.detectedA4Hz ?? NaN);

  /* --- Brainwave-State --- */
  const [standaloneDur, setStandaloneDur] = useState(30);
  const [standaloneBits, setStandaloneBits] = useState<16 | 24 | 32>(24);

  const sourceA4 = useDetectedSource && tu && tu.confidence >= 0.2 ? tu.detectedA4Hz : manualSourceHz;
  const ratio = solfeggioMode
    ? computePitchRatio(sourceA4, solfHz, "solfeggio", solfNote)
    : targetA4Hz / Math.max(200, sourceA4);
  const deltaCents = centsFromRatio(ratio);
  const newDur = t ? (pitchMode === "varispeed" ? t.duration / ratio : t.duration) : 0;
  const solfNoteAtSource = noteFreqAtA4(solfNote, Math.max(200, sourceA4));

  const layers = app.brainwaveLayers;
  const updateLayer = (id: string, patch: Partial<BrainwaveLayer>) =>
    setBrainwaveLayers(layers.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const removeLayer = (id: string) => setBrainwaveLayers(layers.filter((l) => l.id !== id));
  const addLayer = (kind: LayerKind) => {
    const carrier = suggestHarmonicCarriers(t?.music?.keyPc ?? 9, targetA4Hz);
    const next: BrainwaveLayer = {
      id: `bw_${Date.now()}`,
      label: kind === "binaural" ? "Binaural-Ebene" : kind === "isochronic" ? "Isochron-Ebene" : kind === "pink" ? "Rosa Rauschen" : "Braunes Rauschen",
      kind,
      on: true,
      carrierHz: kind === "binaural" ? carrier.rootHz : kind === "isochronic" ? carrier.octaveHz : 0,
      beatStartHz: kind === "isochronic" ? 10 : 7.83,
      beatEndHz: kind === "isochronic" ? 10 : 7.83,
      isoShape: "smooth",
      dutyCycle: 0.5,
      gainDb: kind === "pink" || kind === "brown" ? -22 : -10,
    };
    setBrainwaveLayers([...layers, next]);
  };

  const coupleHarmonic = () => {
    const keyPc = t?.music?.keyPc ?? 9; // Standard A
    const a4 = tu && tu.confidence >= 0.25 ? tu.detectedA4Hz : targetA4Hz;
    const h = suggestHarmonicCarriers(keyPc, a4);
    const tones = [h.rootHz, h.fifthHz, h.octaveHz];
    let idx = 0;
    const updated = layers.map((l) => {
      if (l.kind === "binaural" || l.kind === "isochronic") {
        const hz = tones[idx % tones.length];
        idx++;
        return { ...l, carrierHz: hz };
      }
      return l;
    });
    setBrainwaveLayers(updated);
  };

  return (
    <div className="grid gap-5">
      {app.busy.active && (
        <Panel className="px-4 py-3"><ProgressBar fraction={app.busy.fraction} label={app.busy.label} /></Panel>
      )}

      {/* ============================================================ */}
      {/* TEIL 1: Kammerton-Analyse & Hochpräzises Pitching (432 Hz)   */}
      {/* ============================================================ */}
      <div className="grid gap-4 xl:grid-cols-[1.05fr_1fr]">
        <Panel title="Frequenz- & Grundton-Analyse (Kammerton A4)" icon="tune" tone="text-teal" term="concert_pitch"
          right={t && t.processingTags.length > 0 && (
            <Btn kind="ghost" onClick={() => void resetTrackToOriginal()} title="Unverändertes Original wiederherstellen">
              <Icon name="refresh" size={12} /> Original wiederherstellen
            </Btn>
          )}>
          {!t ? (
            <div className="p-5 text-center text-mut text-[12.5px] grid gap-3">
              <p>Kein Track geladen. Lade im Studio eine Audiodatei oder starte den Demo-Track, um den exakten <Term id="concert_pitch">Kammerton A4</Term> und <Term id="fundamental">Grundton</Term> zu messen.</p>
              <div className="flex justify-center gap-2">
                <Btn kind="primary" onClick={() => setPage("studio")}>Zum Studio</Btn>
                <Btn kind="blue" onClick={loadDemoTrack}><Icon name="zap" size={13} /> Demo-Track laden</Btn>
              </div>
            </div>
          ) : !tu ? (
            <div className="p-5 text-[12.5px] text-mut">Kammerton-Analyse läuft …</div>
          ) : (
            <div className="p-3.5 grid gap-3">
              {t.processingTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <span className="text-dim uppercase tracking-wider">Aktive Verarbeitungskopie:</span>
                  {t.processingTags.map((tag) => (
                    <span key={tag} className="num px-2 py-0.5 rounded bg-teal/10 border border-teal/40 text-teal">{tag}</span>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Metric label="Gemessen A4" term="concert_pitch" value={tu.detectedA4Hz.toFixed(2)} unit="Hz" tone="text-amber"
                  sub={tu.semitoneAmbiguous ? `Konfidenz ${(tu.confidence * 100).toFixed(0)} % · ±1 Halbton offen` : `Konfidenz ${(tu.confidence * 100).toFixed(0)} %`} />
                <Metric label="Abweichung" term="cent" value={`${tu.offsetFrom440Cents >= 0 ? "+" : ""}${tu.offsetFrom440Cents.toFixed(2)}`} unit="ct"
                  sub="relativ zu 440,00 Hz" />
                <Metric label="Grundton" term="fundamental" value={tu.fundamentalHz > 0 ? tu.fundamentalHz.toFixed(2) : "–"} unit="Hz" tone="text-teal"
                  sub={`Note ${tu.fundamentalNote}`} />
                <Metric label="Peaks" term="fft" value={`${tu.peakCount}`} sub="16384-Pt FFT + Parabel" />
              </div>

              {nearestGrid && (
                <div className="rounded-md border border-teal/40 bg-teal/10 px-3 py-1.5 text-[11px] text-teal leading-snug num">
                  Nächstes Raster: <strong>{nearestGrid.preset.label}</strong> ({nearestGrid.preset.a4Hz.toFixed(2)} Hz) · Abweichung {nearestGrid.deltaHz >= 0 ? "+" : ""}{nearestGrid.deltaHz.toFixed(2)} Hz ({nearestGrid.deltaCents >= 0 ? "+" : ""}{nearestGrid.deltaCents.toFixed(1)} ct)
                </div>
              )}

              {tu.semitoneAmbiguous && (
                <div className="rounded-md border border-amber/40 bg-amber/10 px-3 py-2 text-[11px] text-amber leading-snug">
                  <strong>Mehrdeutig (Halbton/Raster):</strong> Die Messung bestimmt exakt das <em>Tonhöhen-Raster</em>, aber nicht den absoluten Kammerton.
                  {tu.alternates.length > 0 && (
                    <> Gleichwertig möglich: {tu.alternates.map((a) => `${a.a4Hz.toFixed(2)} Hz (${a.semitones > 0 ? "+" : ""}${a.semitones} Halbton)`).join(" · ")}. Bitte passenden Kammerton wählen.</>
                  )}
                </div>
              )}

              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-mut mb-1">
                  <Term id="cent">Cent-Verteilung</Term> aller tonalen Partialtöne (−50 bis +50 ct vs. 440 Hz)
                </div>
                <CentHistogramCanvas hist={tu.centHistogram} detectedOffset={tu.offsetFrom440Cents} />
              </div>

              {tu.topPartials.length > 0 && (
                <div>
                  <div className="text-[10px] uppercase tracking-[0.12em] text-mut mb-1">Dominante Partialtöne / Grundfrequenzen</div>
                  <div className="overflow-x-auto border border-line rounded">
                    <table className="w-full text-[11px] num">
                      <thead>
                        <tr className="text-mut text-[9.5px] uppercase bg-panel2">
                          <th className="text-left px-2.5 py-1">Frequenz</th>
                          <th className="text-left px-2 py-1">Note (440)</th>
                          <th className="text-right px-2 py-1"><Term id="cent">Δ Cent</Term></th>
                          <th className="text-right px-2.5 py-1">Rel. Pegel</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tu.topPartials.slice(0, 6).map((p, i) => (
                          <tr key={i} className="border-t border-line/60">
                            <td className="px-2.5 py-1 text-ink">{p.hz.toFixed(2)} Hz</td>
                            <td className="px-2 py-1 text-teal">{p.note}</td>
                            <td className="text-right px-2 py-1 text-amber">{p.centsFrom440 >= 0 ? "+" : ""}{p.centsFrom440.toFixed(1)} ct</td>
                            <td className="text-right px-2.5 py-1 text-mut">{p.relDb.toFixed(1)} dB</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </Panel>

        <Panel title="Präzisions-Pitching & Umstimmung (432 Hz / Frei)" icon="sliders" tone="text-amber" term="tuning_432">
          <div className="p-3.5 grid gap-3.5">
            {/* Presets */}
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-mut mb-1.5">Kammerton-Presets (A4)</div>
              <div className="flex flex-wrap gap-1.5">
                {TUNING_PRESETS.map((p) => (
                  <button key={p.id} type="button" onClick={() => setTargetA4Hz(p.a4Hz)} title={`${p.label} – ${p.desc} (${p.note})`}
                    className={`px-2.5 py-1 rounded border text-[11px] transition-colors ${
                      !solfeggioMode && Math.abs(targetA4Hz - p.a4Hz) < 0.05
                        ? "bg-panel3 border-amber text-amber"
                        : "bg-panel2 border-line text-mut hover:text-ink"
                    }`}>
                    <span className="font-medium">{p.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Solfeggio: Note = Frequenz */}
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-mut mb-1.5">Solfeggio-Frequenzen (Note = Hz, z. B. C5 = 528 Hz)</div>
              <div className="flex flex-wrap gap-1.5">
                {SOLFEGGIO_PRESETS.map((p) => {
                  const active = solfeggioMode && Math.abs(solfHz - p.hz) < 0.05 && solfNote === p.note;
                  return (
                    <button key={p.hz} type="button" title={`${p.desc} · ${p.note} = ${p.hz} Hz (entspricht A4 = ${a4ForNoteFrequency(p.note, p.hz).toFixed(2)} Hz)`}
                      onClick={() => setSolfeggioTarget(p.hz, p.note)}
                      className={`px-2.5 py-1 rounded border text-[11px] transition-colors text-left ${
                        active ? "bg-panel3 border-teal text-teal" : "bg-panel2 border-line text-mut hover:text-ink"
                      }`}>
                      <span className="font-medium num">{p.hz} Hz</span> <span className="opacity-80">· {p.note}</span>
                    </button>
                  );
                })}
              </div>
              {solfeggioMode && (
                <p className="text-[10.5px] text-teal mt-1.5 leading-snug">
                  Ziel: <strong>{solfNote}</strong> liegt danach exakt auf <strong className="num">{solfHz.toFixed(2)} Hz</strong> (aktuell {solfNoteAtSource.toFixed(2)} Hz) – das entspricht A4 = <span className="num">{solfA4.toFixed(2)} Hz</span>. Der ganze Track wird gleichstufig verschoben.
                </p>
              )}
            </div>

            {/* Eigene Frequenz mit Historie */}
            <div className="grid gap-1.5">
              <span className="text-[10px] uppercase tracking-[0.12em] text-mut">Eigene Frequenz (bleibt gespeichert)</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <input type="number" step={0.01} min={20} max={20000} inputMode="decimal" placeholder="z. B. 436 oder 528"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const v = parseFloat(customInput);
                      if (Number.isFinite(v)) { applyCustomTargetHz(v); setCustomInput(""); }
                    }
                  }}
                  className="num bg-bg border border-line2 rounded px-2 h-8 w-32 text-[12px] text-ink" />
                <Btn kind="ghost" onClick={() => {
                  const v = parseFloat(customInput.replace(",", "."));
                  if (Number.isFinite(v)) { applyCustomTargetHz(v); setCustomInput(""); }
                }}>Übernehmen</Btn>
                <span className="text-[10px] text-dim">380–480 Hz = Kammerton A4 · andere Werte = Solfeggio-Ziel für die gewählte Note</span>
              </div>
              {customList.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {customList.map((hz) => {
                    const isA4 = hz >= 380 && hz <= 480;
                    const active = isA4
                      ? !solfeggioMode && Math.abs(targetA4Hz - hz) < 0.05
                      : solfeggioMode && Math.abs(solfHz - hz) < 0.05;
                    return (
                      <span key={hz} className={`inline-flex items-center rounded border text-[10.5px] num transition-colors ${
                        active ? "bg-panel3 border-amber text-amber" : "bg-panel2 border-line text-mut"
                      }`}>
                        <button type="button" onClick={() => applyCustomTargetHz(hz)} className="px-2 py-1 hover:text-ink" title={isA4 ? "Als Kammerton A4 setzen" : "Als Solfeggio-Ziel setzen"}>
                          {hz.toFixed(2)} Hz
                        </button>
                        <button type="button" onClick={() => forgetCustomHz(hz)} className="px-1.5 py-1 text-dim hover:text-rd" aria-label={`Frequenz ${hz.toFixed(2)} Hz entfernen`}>×</button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quelle & Ziel exakt in Hz */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="bg-panel2 border border-line rounded-md p-2.5 grid gap-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-mut"><Term id="concert_pitch">Ausgangs-A4</Term></span>
                  <button type="button" onClick={() => setUseDetectedSource(!useDetectedSource)}
                    className="text-[10px] text-teal hover:underline">
                    {useDetectedSource ? "Auto-Messung aktiv" : "Manuell"}
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <input type="number" step={0.01} min={380} max={480}
                    value={Number(sourceA4.toFixed(2))}
                    disabled={useDetectedSource && !!tu && tu.confidence >= 0.2}
                    onChange={(e) => { setUseDetectedSource(false); setManualSourceHz(parseFloat(e.target.value) || 440); }}
                    className="num bg-bg border border-line2 rounded px-2 h-8 w-28 text-[13px] text-ink disabled:opacity-60" />
                  <span className="text-[11px] text-mut">Hz</span>
                </div>
              </div>

              <div className="bg-panel2 border border-line rounded-md p-2.5 grid gap-1.5">
                <span className="text-[11px] text-amber"><Term id="tuning_432">Ziel-Kammerton A4</Term> (0,01 Hz)</span>
                <div className="flex items-center gap-1.5">
                  <input type="number" step={0.01} min={380} max={480}
                    value={Number(targetA4Hz.toFixed(2))}
                    onChange={(e) => setTargetA4Hz(Math.min(480, Math.max(380, parseFloat(e.target.value) || 432)))}
                    className="num bg-bg border border-amber2 rounded px-2 h-8 w-28 text-[13px] text-amber font-semibold" />
                  <span className="text-[11px] text-mut">Hz</span>
                  {solfeggioMode && <span className="text-[10px] text-dim">(abgeleitet aus {solfNote} = {solfHz.toFixed(2)} Hz)</span>}
                </div>
              </div>
            </div>

            {/* Feineinstellung über Cent-Fader */}
            <Fader
              label="Direkte Fein-Verschiebung"
              term="cent"
              value={deltaCents}
              min={-150}
              max={150}
              step={0.1}
              unit=" ct"
              bipolar
              accent
              onChange={(ct) => {
                const nextA4 = Math.round(sourceA4 * ratioFromCents(ct) * 100) / 100;
                if (solfeggioMode) {
                  // Solfeggio-Modus: Ziel-Note trifft die aus dem Cent-Versatz folgende Frequenz
                  setSolfeggioTarget(Math.round(noteFreqAtA4(solfNote, nextA4) * 100) / 100, solfNote);
                } else setTargetA4Hz(nextA4);
              }}
            />

            {/* Verfahren */}
            <div className="grid gap-1.5">
              <span className="text-[11px] text-mut">
                DSP-Verfahren (<Term id="varispeed_sinc">Vari-Speed</Term> vs. <Term id="tempo_lock_wsola">Tempo-Lock</Term>)
              </span>
              <Segmented value={pitchMode} onChange={(pm) => { const next = pm as PitchMode; setPitchMode(next); setMasterTuning(app.masterTuningMode, app.masterTuningMode === "custom" ? app.masterTargetHz : undefined, next); }} options={[
                { id: "varispeed", label: "Vari-Speed (64-Tap Sinc · Studio-Reinstform)" },
                { id: "tempolock", label: "Tempo-Lock (WSOLA · BPM bleibt exakt)" },
              ]} />
            </div>

            {/* Mathematische Zusammenfassung */}
            <div className="grid grid-cols-3 gap-2 num text-[11px] bg-bg border border-line rounded-md p-2.5">
              <div>
                <div className="text-[9.5px] text-dim uppercase">Exakter Faktor</div>
                <div className="text-ink font-semibold">{ratio.toFixed(6)}×</div>
              </div>
              <div>
                <div className="text-[9.5px] text-dim uppercase"><Term id="cent">Versatz</Term></div>
                <div className={deltaCents < 0 ? "text-teal font-semibold" : "text-amber font-semibold"}>
                  {deltaCents >= 0 ? "+" : ""}{deltaCents.toFixed(3)} ct
                </div>
              </div>
              <div>
                <div className="text-[9.5px] text-dim uppercase">Neue Dauer</div>
                <div className="text-ink font-semibold">{t ? fmtTime(newDur) : "–"}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Btn kind="primary" disabled={!t || app.busy.active}
                onClick={() => void applyTrackTuning(
                  targetA4Hz, sourceA4, pitchMode,
                  solfeggioMode ? { hz: solfHz, note: solfNote } : undefined,
                )}>
                <Icon name="tune" size={14} /> {solfeggioMode
                  ? `Track präzise auf ${solfNote} = ${solfHz.toFixed(2)} Hz stimmen`
                  : `Track präzise auf ${targetA4Hz.toFixed(2)} Hz stimmen`}
              </Btn>
              <Btn kind="blue" onClick={() => setPage("playlist")}>
                <Icon name="list" size={13} /> Ganze Playlist auf 432 Hz →
              </Btn>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Btn kind="ghost" disabled={app.masterTuningMode === "original"} onClick={toggleTuningAudition}
                title="Spielt die aktuelle Wiedergabe per Vari-Speed mit dem Pitch-Faktor der Zielstimmung ab – ohne zu rendern. Das Tempo ändert sich dabei mit; das gerenderte Mastering bleibt unberührt.">
                <Icon name="play" size={12} /> {Math.abs(app.playbackRate - 1) > 1e-4
                  ? `Hörcheck beenden (${app.playbackRate.toFixed(3)}×)`
                  : "Hörcheck der Zielstimmung (ohne Rendern)"}
              </Btn>
              {app.masterTuningMode !== "original" && (
                <span className="text-[10px] text-dim">
                  Wirkt auch im Mastering Desk: dort gilt {solfeggioMode ? `Solfeggio ${solfNote} = ${solfHz.toFixed(2)} Hz` : `A4 = ${targetA4Hz.toFixed(2)} Hz`}.
                </span>
              )}
            </div>

            <Hint>
              Bei 440 → 432 Hz (−31,767 ct) ist <Term id="varispeed_sinc">Vari-Speed Sinc</Term> mathematisch artefaktfrei und im Mastering erste Wahl
              (Tempo sinkt nur um 1,82 %). Für DJ-Sets mit festem Raster wähle <Term id="tempo_lock_wsola">Tempo-Lock (WSOLA)</Term>.
              Das Original bleibt immer unangetastet.
            </Hint>
          </div>
        </Panel>
      </div>

      {/* ============================================================ */}
      {/* TEIL 2: Isochrone Töne, Binaurale Beats & Hemi-Sync          */}
      {/* ============================================================ */}
      <Panel title="Isochrone Töne, Binaurale Beats & Hemi-Sync Studio" icon="brain" tone="text-amber" term="hemisync"
        right={
          <div className="flex items-center gap-2">
            <Btn kind="ghost" onClick={coupleHarmonic} title="Stimmt alle Trägerfrequenzen exakt auf die Tonart und den Kammerton des geladenen Tracks ab">
              <Icon name="note" size={12} /> Harmonisch an Track koppeln
            </Btn>
          </div>
        }>
        <div className="p-3.5 grid gap-4">
          {/* Presets */}
          <div className="grid gap-1.5">
            <div className="text-[10px] uppercase tracking-[0.12em] text-mut">
              Schnell-Presets (<Term id="isochronic">Isochron</Term> · <Term id="binaural">Binaural</Term> · <Term id="hemisync">Hemi-Sync</Term>)
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {BRAINWAVE_PRESETS.map((pr) => (
                <button key={pr.id} type="button"
                  onClick={() => setBrainwaveLayers(JSON.parse(JSON.stringify(pr.layers)))}
                  className="text-left p-2.5 rounded-md border border-line bg-panel2 hover:border-amber2/70 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-ink">{pr.name}</span>
                    <span className={`num text-[9px] px-1.5 py-px rounded border ${pr.headphonesRequired ? "border-blu/45 text-blu" : "border-grn/45 text-grn"}`}>
                      {pr.headphonesRequired ? "Kopfhörer" : "Lautsprecher OK"}
                    </span>
                  </div>
                  <div className="num text-[10px] text-teal mt-0.5">{pr.band}</div>
                  <div className="text-[10.5px] text-mut mt-1 leading-snug">{pr.summary}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Layer-Editor */}
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.12em] text-mut">Aktive Synthese-Ebenen ({layers.length})</span>
              <div className="ml-auto flex flex-wrap gap-1.5">
                <Btn onClick={() => addLayer("isochronic")}><Icon name="plus" size={12} /> <Term id="isochronic" underline={false}>Isochron</Term></Btn>
                <Btn onClick={() => addLayer("binaural")}><Icon name="plus" size={12} /> <Term id="binaural" underline={false}>Binaural</Term></Btn>
                <Btn onClick={() => addLayer("pink")}><Icon name="plus" size={12} /> <Term id="pink_brown_noise" underline={false}>Rosa Rauschen</Term></Btn>
                <Btn onClick={() => addLayer("brown")}><Icon name="plus" size={12} /> Braunes Rauschen</Btn>
              </div>
            </div>

            <div className="grid gap-2.5">
              {layers.map((layer) => {
                const isNoise = layer.kind === "pink" || layer.kind === "brown";
                return (
                  <div key={layer.id} className={`rounded-md border p-3 transition-opacity ${layer.on ? "border-line2 bg-panel2" : "border-line bg-bg opacity-55"}`}>
                    <div className="flex flex-wrap items-center gap-2 mb-2.5">
                      <button type="button" onClick={() => updateLayer(layer.id, { on: !layer.on })} className="flex items-center gap-1.5">
                        <Led on={layer.on} color={layer.kind === "binaural" ? "blue" : "amber"} />
                        <span className="font-display text-[11.5px] font-semibold uppercase tracking-wider text-ink">{layer.label}</span>
                      </button>
                      <span className="num text-[10px] px-1.5 py-px rounded bg-panel3 border border-line text-mut">
                        {layer.kind === "binaural" ? <Term id="binaural">Binaural</Term>
                          : layer.kind === "isochronic" ? <Term id="isochronic">Isochron</Term>
                          : <Term id="pink_brown_noise">{layer.kind === "pink" ? "Rosa Rauschen" : "Braunes Rauschen"}</Term>}
                      </span>
                      {!isNoise && (
                        <span className="num text-[10.5px] text-teal ml-2">
                          {layer.kind === "binaural"
                            ? `L ${(layer.carrierHz - layer.beatStartHz / 2).toFixed(2)} Hz · R ${(layer.carrierHz + layer.beatStartHz / 2).toFixed(2)} Hz`
                            : `${layer.carrierHz.toFixed(1)} Hz · Puls ${layer.beatStartHz.toFixed(2)}→${layer.beatEndHz.toFixed(2)} Hz`}
                        </span>
                      )}
                      <button type="button" onClick={() => removeLayer(layer.id)} title="Ebene entfernen" className="ml-auto text-dim hover:text-rd">
                        <Icon name="trash" size={13} />
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {!isNoise && (
                        <>
                          <Fader label="Trägerfrequenz" term="carrier_freq" value={layer.carrierHz} min={60} max={600} step={0.5} unit=" Hz"
                            onChange={(v) => updateLayer(layer.id, { carrierHz: v })} disabled={!layer.on} />
                          <Fader label="Beat-Start" term="beat_freq" value={layer.beatStartHz} min={0.5} max={45} step={0.1} unit=" Hz"
                            onChange={(v) => updateLayer(layer.id, { beatStartHz: v })} disabled={!layer.on} accent />
                          <Fader label="Beat-Ende (Rampe)" term="beat_freq" value={layer.beatEndHz} min={0.5} max={45} step={0.1} unit=" Hz"
                            onChange={(v) => updateLayer(layer.id, { beatEndHz: v })} disabled={!layer.on} />
                        </>
                      )}
                      <Fader label="Ebenen-Pegel" value={layer.gainDb} min={-36} max={0} step={0.5} unit=" dB"
                        onChange={(v) => updateLayer(layer.id, { gainDb: v })} disabled={!layer.on} />
                    </div>

                    {layer.kind === "isochronic" && (
                      <div className="mt-2.5 pt-2.5 border-t border-line/60 grid sm:grid-cols-2 gap-3 items-center">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-mut">Pulsform:</span>
                          <Segmented small value={layer.isoShape} onChange={(v) => updateLayer(layer.id, { isoShape: v as IsoShape })} options={[
                            { id: "smooth", label: "Weich (Raised-Cos)" },
                            { id: "trapezoid", label: "Scharf (Trapez)" },
                            { id: "sine", label: "Sinus-AM" },
                          ]} />
                        </div>
                        <Fader label="Tastgrad (Duty Cycle)" term="duty_cycle" value={layer.dutyCycle * 100} min={20} max={80} step={1} unit=" %"
                          onChange={(v) => updateLayer(layer.id, { dutyCycle: v / 100 })} disabled={!layer.on} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Zwei Ausgabemodi: Stand-Alone vs. Track-Integration */}
          <div className="grid lg:grid-cols-2 gap-4 pt-2 border-t border-line">
            <div className="bg-panel2 border border-line rounded-md p-3.5 grid gap-3 content-start">
              <div className="font-display text-[11.5px] font-semibold uppercase tracking-[0.12em] text-teal">
                1. Eigenständig erzeugen & anhören / exportieren
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-[11px] text-mut flex items-center gap-1.5">
                  Dauer (s):
                  <input type="number" min={5} max={1800} step={5} value={standaloneDur}
                    onChange={(e) => setStandaloneDur(Math.min(1800, Math.max(5, parseInt(e.target.value) || 30)))}
                    className="num bg-bg border border-line2 rounded px-2 h-8 w-20 text-ink" />
                </label>
                <select value={standaloneBits} onChange={(e) => setStandaloneBits(parseInt(e.target.value) as 16 | 24 | 32)}
                  className="num bg-bg border border-line2 rounded px-2 h-8 text-[12px]">
                  <option value={16}>WAV 16-bit</option>
                  <option value={24}>WAV 24-bit</option>
                  <option value={32}>WAV 32-bit Float</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn kind="blue" onClick={() => previewBrainwave(Math.min(standaloneDur, 60))}>
                  <Icon name="play" size={13} /> Vorschau abspielen
                </Btn>
                {app.playing && app.variant === "brainwave" && (
                  <Btn onClick={stopPlayback}><Icon name="stop" size={13} /> Stopp</Btn>
                )}
                <Btn onClick={() => exportBrainwaveWav(standaloneDur, standaloneBits)}>
                  <Icon name="download" size={13} /> Als WAV exportieren
                </Btn>
              </div>
              {app.brainwavePreviewPeaks && (
                <WaveformCanvas peaks={app.brainwavePreviewPeaks} playhead={0} height={62} color="var(--color-teal)" />
              )}
            </div>

            <div className="bg-panel2 border border-line rounded-md p-3.5 grid gap-3 content-start">
              <div className="font-display text-[11.5px] font-semibold uppercase tracking-[0.12em] text-amber">
                2. In geladenen Musik-Track integrieren (einmischen)
              </div>
              <Fader label="Mischpegel unter dem Musik-Track" value={app.brainwaveMixDb} min={-36} max={-3} step={0.5} unit=" dB" accent
                onChange={(v) => setBrainwaveMix(v, app.brainwaveFadeSec)} />
              <Fader label="Sanftes Ein-/Ausblenden" value={app.brainwaveFadeSec} min={0.2} max={15} step={0.2} unit=" s"
                onChange={(v) => setBrainwaveMix(app.brainwaveMixDb, v)} />
              <div className="flex flex-wrap items-center gap-2">
                <Btn kind="primary" disabled={!t || app.busy.active} onClick={() => void applyBrainwaveToTrack()}>
                  <Icon name="zap" size={14} /> In Track einmischen
                </Btn>
                {!t && <span className="text-[11px] text-dim">Zuerst im Studio einen Track laden.</span>}
              </div>
              <p className="text-[10.5px] text-dim leading-relaxed">
                Empfehlung: −18 bis −24 dB für unauffällige Einbettung; danach normal im <Term id="rule_engine">Mastering</Term> weiterverarbeiten.
                Bei <Term id="binaural">Binauralen Beats</Term> sinkt naturbedingt die <Term id="correlation">Stereo-Korrelation</Term> – nutze <Term id="isochronic">Isochrone Töne</Term> für 100 % Mono-Kompatibilität.
              </p>
            </div>
          </div>

          <Hint>
            <Tip title="Open-Source-Inspiration (SBaGen & Gnaural)" short="Unsere Engine überträgt das Mehrschicht- und Frequenzrampen-Prinzip von SBaGen (GPL-2.0) und Gnaural (GPL-2.0) in eine eigenständige, lizenzfreie Browser-DSP." detail="Es wird kein GPL-Quellcode übernommen. Alle Generatoren rechnen phasenkontinuierlich in 32-bit Float lokal im Browser.">
              Open-Source-Basis (SBaGen / Gnaural / Hemi-Sync)
            </Tip>
            {" "}– Sachlicher Hinweis: Isochrone Töne, Binaurale Beats und Hemi-Sync sind akustische Stimulationsverfahren und ersetzen keine medizinische Behandlung.
          </Hint>
        </div>
      </Panel>
    </div>
  );
}
