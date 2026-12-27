/**
 * EAI – External Audio Capture & Intelligence (Phasen 5–7)
 * --------------------------------------------------------------------------
 * Externe Audioquelle als neue Eingangs-Quelle der Workstation:
 *  - Browser-Tab-/Fenster-Audio per Screen-Capture-API (explizite Freigabe)
 *  - Desktop-Loopback vorbereitet (PipeWire-Spezifikation, s. docs/EAI_CAPTURE.md)
 *  - Unveränderter Capture-Pfad: Original-PCM bleibt erhalten; Analyse
 *    läuft parallel und verändert das Original nicht.
 *  - Übernahme in Track Registry (Bibliothek) oder Mastering, WAV-Export
 *    (16/24/32-bit, verlustfrei) mit den tatsächlichen Aufnahmeparametern.
 */
import { useEffect, useRef, useState } from "react";
import {
  EAI_MAX_CAPTURE_SEC, EaiError, emptyMetrics, readTimeDomain,
  startBrowserCapture, type EaiPcm, type EaiSession, type EaiLiveMetrics,
} from "@/lib/audio/eaiCapture";
import { encodeWav } from "@/lib/audio/wav";
import {
  adoptCaptureAsTrack, adoptCaptureForStudio, fmtTimeShort, setEaiRecording, toast,
} from "@/lib/store";
import { Btn, Hint, Icon, Led, Metric, Panel, Segmented } from "@/ui/components";
import { Oscilloscope, TapeCounter, VuMeter } from "@/ui/AnalogGauges";
import { tr } from "@/i18n";

const SPECTRUM_BINS = 16;

export default function Capture() {
  const [session, setSession] = useState<EaiSession | null>(null);
  const [metrics, setMetrics] = useState<EaiLiveMetrics>(emptyMetrics());
  const [pcm, setPcm] = useState<EaiPcm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wavDepth, setWavDepth] = useState<"16" | "24" | "32">("24");
  const [trackName, setTrackName] = useState("");
  const [bins, setBins] = useState<number[]>(() => new Array(SPECTRUM_BINS).fill(0));
  /* Analoge Studio-Anzeigen: letzte Zeitbereichswelle + dominante Frequenz
     (beide aus demselben Analyser wie das Spektrum – eine Pipeline). */
  const [wave, setWave] = useState<Float32Array | null>(null);
  const [domHz, setDomHz] = useState<number | null>(null);
  const waveRef = useRef<Float32Array>(new Float32Array(2048));
  const sessionRef = useRef<EaiSession | null>(null);

  /* Live-Polling: Metriken + Spektrum (Analyseread-only, destruktiv-frei). */
  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(() => {
      setMetrics(session.metrics());
      if (session.analyser) {
        const arr = new Float32Array(session.analyser.frequencyBinCount);
        session.analyser.getFloatFrequencyData(arr);
        const perBin = Math.floor(arr.length / SPECTRUM_BINS);
        const next: number[] = [];
        for (let b = 0; b < SPECTRUM_BINS; b++) {
          let max = -140;
          for (let i = b * perBin; i < (b + 1) * perBin; i++) max = Math.max(max, arr[i]);
          // dBFS (-140..0) → 0..1
          next.push(Math.max(0, Math.min(1, (max + 100) / 100)));
        }
        setBins(next);
        // Dominante Frequenz (Frequency Meter): argmax derselben FFT-Bins.
        let arg = 0;
        for (let i = 1; i < arr.length; i++) if (arr[i] > arr[arg]) arg = i;
        setDomHz(arg * session.info.sampleRate / session.analyser.fftSize);
        // Zeitbereichswelle fürs Oszilloskop (gleicher Analyser).
        if (waveRef.current.length !== session.analyser.fftSize) waveRef.current = new Float32Array(session.analyser.fftSize);
        readTimeDomain(session.analyser, waveRef.current);
        setWave(waveRef.current.slice());
      }
      if (session.stopped) finish(session);
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  function finish(s: EaiSession): void {
    const taken = s.takePcm();
    setPcm(taken);
    setSession(null);
    sessionRef.current = null;
    setEaiRecording(null);
    setTrackName(`EAI_Capture_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.wav`);
    if (!taken.channels.length || !taken.channels[0].length) {
      setError(tr("Aufnahme enthielt keine Audiodaten."));
    }
  }

  async function start(): Promise<void> {
    setBusy(true);
    setError(null);
    setPcm(null);
    try {
      const s = await startBrowserCapture();
      sessionRef.current = s;
      setSession(s);
      setMetrics(s.metrics());
      setEaiRecording({ startedAt: s.info.startedAt });
      toast(`Capture gestartet · ${s.info.sampleRate} Hz · ${s.info.channelCount} Kanal(e).`);
    } catch (e) {
      const msg = e instanceof EaiError ? e.message : `Unbekannter Fehler: ${String(e)}`;
      setError(msg);
      if (!(e instanceof EaiError && (e.code === "denied" || e.code === "cancelled"))) toast(msg, "warn");
    } finally {
      setBusy(false);
    }
  }

  function stop(): void {
    const s = sessionRef.current;
    if (!s) return;
    s.stop();
    finish(s);
    toast("Capture beendet – alle Audio-Ressourcen freigegeben.");
  }

  function downloadWav(): void {
    if (!pcm || !pcm.channels.length) return;
    const blob = encodeWav(pcm.channels, pcm.sampleRate, Number(wavDepth) as 16 | 24 | 32, false);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = trackName.replace(/\.wav$/, "") + `_${wavDepth}bit.wav`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`WAV exportiert (${wavDepth} bit · ${pcm.sampleRate} Hz · ${pcm.channelCount} Kanal).`);
  }

  const recording = session !== null;
  const peakPct = Math.min(100, Math.round(metrics.samplePeak * 100));
  const rmsPct = Math.min(100, Math.round(metrics.rms * 100));
  const durLabel = fmtTimeShort(metrics.durationSec);
  const totalSec = pcm ? pcm.channels[0].length / pcm.sampleRate : 0;

  return (
    <div className="grid gap-4">
      <Panel title={tr("External Audio Capture (EAI)")} icon="wave" tone="text-amber"
        right={<span className="num text-[10.5px] text-mut">{tr("Digital · kein Mikrofon · unveränderter Pfad")}</span>}>
        <div className="p-3.5 grid gap-3">
          {/* Quelle */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="num text-[10.5px] text-mut">{tr("Quelle")}</span>
            <Segmented small value="browser-tab" onChange={() => { /* Desktop folgt (Spec) */ }}
              options={[
                { id: "browser-tab", label: "Browser-Tab / Fenster" },
                { id: "desktop-loopback", label: "Desktop-Loopback (bald)" },
              ]} />
            <span className="ml-auto flex items-center gap-2 num text-[11px]">
              <Led on={recording} color="red" />
              {recording ? <span className="text-rd font-bold">REC</span> : <span className="text-dim">{tr("BEREIT")}</span>}
            </span>
          </div>

          {/* Steuerung */}
          <div className="flex flex-wrap items-center gap-2">
            {!recording ? (
              <Btn kind="primary" onClick={() => void start()} disabled={busy}>
                <Icon name="play" size={13} className="inline mr-1.5 -mt-0.5" />
                {busy ? tr("Freigabe wird angefordert…") : tr("Capture starten")}
              </Btn>
            ) : (
              <Btn kind="danger" onClick={stop}>
                <Icon name="pause" size={13} className="inline mr-1.5 -mt-0.5" />
                Stop &amp; verarbeiten
              </Btn>
            )}
            <span className="num text-[10.5px] text-mut">
              {recording
                ? `nimmt auf · Limit ${fmtTimeShort(EAI_MAX_CAPTURE_SEC)}`
                : pcm
                  ? `letztes Capture: ${fmtTimeShort(totalSec)}`
                  : tr("Browser-Freigabe erforderlich (expliziter Klick, kein Hintergrund)")}
            </span>
          </div>

          {error && (
            <div className="rounded-md border border-rd/50 bg-rd/10 px-3 py-2 text-[11.5px] text-rd">
              {error}
            </div>
          )}

          {/* Live-Metriken (analytisch, destruktiv-frei) */}
          {(recording || !!pcm) && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <Metric label={tr("Sample-Rate")} value={String(recording ? session!.info.sampleRate : (pcm?.sampleRate ?? 0))} unit="Hz" />
                <Metric label={tr("Kanäle")} value={String(recording ? session!.info.channelCount : (pcm?.channelCount ?? 0))} />
                <Metric label={tr("Dauer")} value={durLabel || fmtTimeShort(totalSec)} />
                <Metric label={tr("Sample Peak")} value={(recording ? metrics.samplePeak : 1).toFixed(3)} tone={metrics.samplePeak >= 0.999 ? "text-rd" : "text-grn"} />
                <Metric label="RMS" value={(recording ? metrics.rms : 0).toFixed(3)} />
                <Metric label={tr("Clipping")} value={String(metrics.clippedSamples)} unit="Smp" tone={metrics.clippedSamples > 0 ? "text-amber" : ""} />
              </div>

              {/* Pegel */}
              <div className="grid gap-1.5">
                <div className="flex items-center gap-2 num text-[10px]">
                  <span className="w-10 text-mut">Peak</span>
                  <div className="flex-1 h-2 rounded-full bg-panel3 overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${peakPct}%`, background: peakPct >= 99 ? "var(--color-rd)" : "var(--color-grn)" }} />
                  </div>
                  <span className="w-9 text-right">{peakPct}%</span>
                </div>
                <div className="flex items-center gap-2 num text-[10px]">
                  <span className="w-10 text-mut">RMS</span>
                  <div className="flex-1 h-2 rounded-full bg-panel3 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${rmsPct}%`, background: "var(--color-amber)" }} />
                  </div>
                  <span className="w-9 text-right">{rmsPct}%</span>
                </div>
              </div>

              {/* Spektrum (16 Bins, Live) */}
              <div className="flex items-end gap-1 h-12 pt-1" aria-label={tr("Live-Frequenzanzeige")}>
                {bins.map((v, i) => (
                  <div key={i} className="flex-1 rounded-t-sm" style={{ height: `${Math.max(4, v * 100)}%`, background: "var(--color-teal)", opacity: 0.85 }} />
                ))}
              </div>
              {/* Frequency Meter: dominante Frequenz aus derselben FFT */}
              <div className="num text-[10px] text-mut" aria-live="off">
                Dominant:{" "}
                <span className="text-amber">{domHz != null && recording ? `${Math.round(domHz)} Hz` : "– –"}</span>
                <span className="text-dim"> · Binbreite {(session?.info.sampleRate ?? 48000) / 2048} Hz</span>
              </div>

              {/* Analoge Studio-Anzeigen – echte Werte desselben Analyser-Pfads
                  (VU/Scope/Tape: dB aus RMS-Peak, fftSize-Welle, Aufnahmezeit) */}
              <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_170px] gap-3 items-start pt-1 border-t border-line">
                <VuMeter
                  db={20 * Math.log10(Math.max(metrics.rms, 1e-6))}
                  peakDb={20 * Math.log10(Math.max(metrics.samplePeak, 1e-6))}
                />
                <Oscilloscope samples={wave} />
                <TapeCounter seconds={recording ? metrics.durationSec : totalSec} />
              </div>

              <div className="num text-[10px] text-dim flex flex-wrap gap-x-4">
                <span>Dropouts: {metrics.droppedBlocks}</span>
                <span>Ungültige Samples: {metrics.invalidSamples}</span>
                <span>Frames: {metrics.positionSamples.toLocaleString("de-DE")}</span>
                {recording && <span className="text-amber">{tr("Analyse läuft parallel – Original bleibt unverändert")}</span>}
              </div>
            </>
          )}
        </div>
      </Panel>

      {/* Auf nach dem Stop: Übernahme & Export */}
      {pcm && !recording && (
        <Panel title={tr("Capture übernehmen & exportieren")} icon="save" tone="text-teal">
          <div className="p-3.5 grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input value={trackName} onChange={(e) => setTrackName(e.target.value)}
                aria-label={tr("Dateiname des Captures")}
                className="h-8 px-2 rounded border border-black/60 bg-bg text-[11.5px] text-ink outline-none focus:border-amber/60 min-w-56 flex-1" />
              <Btn kind="primary" onClick={() => {
                adoptCaptureAsTrack(trackName || "EAI_Capture.wav", pcm.channels, pcm.sampleRate);
              }}>
                <Icon name="note" size={13} className="inline mr-1.5 -mt-0.5" /> {tr("In Bibliothek (Track-Registry)")} </Btn>
              <Btn onClick={() => {
                adoptCaptureForStudio(trackName || "EAI_Capture.wav", pcm.channels, pcm.sampleRate);
              }}>
                <Icon name="sliders" size={13} className="inline mr-1.5 -mt-0.5" /> {tr("Für Mastering laden")} </Btn>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-line/60 pt-3">
              <span className="num text-[10.5px] text-mut">{tr("WAV-Export")}</span>
              <Segmented small value={wavDepth} onChange={(v) => setWavDepth(v as "16" | "24" | "32")}
                options={[{ id: "16", label: "16 bit" }, { id: "24", label: "24 bit" }, { id: "32", label: "32-float" }]} />
              <Btn onClick={downloadWav}>
                <Icon name="folder" size={13} className="inline mr-1.5 -mt-0.5" /> {tr("WAV laden")} </Btn>
              <span className="num text-[10px] text-dim">
                {pcm.sampleRate} Hz · {pcm.channelCount} Kanal · {fmtTimeShort(totalSec)} · verlustfreier PCM-Pfad
              </span>
            </div>

            <Hint> {tr("Metadaten des Exports entsprechen den tatsächlichen Aufnahmeparametern (Capture-Rate, Kanalzahl, Dauer). In der Bibliothek wird der volle Analyse-Befund (BPM, Tonart, LUFS, Stimmung) wie bei jedem Import erzeugt.")} </Hint>
          </div>
        </Panel>
      )}

      {/* Desktop-Loopback: Spezifikation statt leerer Versprechen */}
      <Panel title={tr("Desktop-Loopback (PipeWire) – vorbereitet")} icon="headphones" tone="text-mut">
        <div className="p-3.5 grid gap-2 text-[11.5px] text-mut">
          <p> {tr("Der systemweite Modus (Spotify, Spiele, andere Fenster) benötigt eine native PipeWire-Monitor-Quelle und liegt außerhalb einer reinen Browser-PWA – es werden")} <b className="text-ink">{tr("keine Systemrechte vorausgesetzt und keine Systemänderungen vorgenommen")}</b>.
          </p>
          <p className="num text-[10.5px] text-dim">
            Spezifikation &amp; Schnittstellenplan: docs/EAI_CAPTURE.md · Beide Modi teilen
            dieselbe Capture-Schnittstelle (EaiSession), es gibt nur EINE Aufnahme-Pipeline.
          </p>
        </div>
      </Panel>
    </div>
  );
}
