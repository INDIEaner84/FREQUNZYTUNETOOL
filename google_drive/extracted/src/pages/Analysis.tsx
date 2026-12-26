/** Audio-Analyse-Dashboard – alle Diagramme zeigen reale Messdaten. */
import type { GlossaryId } from "@/lib/glossary";
import { seekTo, setPage, useApp } from "@/lib/store";
import { Hint, Icon, Metric, Panel, SevDot } from "@/ui/components";
import { SeriesCanvas, SpectrumCanvas } from "@/ui/canvas";
import { SpectralWaterfall, StereoLabPanel } from "@/ui/StereoLab";
import { Term } from "@/ui/tooltip";
import { usePlayhead } from "@/ui/transport";
import { tr } from "@/i18n";

const BAND_TERMS: Record<string, GlossaryId> = {
  sub: "subbass", bass: "bass", lowmid: "low_mids", mid: "mids",
  highmid: "high_mids", treble: "treble", air: "air",
};

function BandBars({ bands }: { bands: { id: string; label: string; db: number }[] }) {
  const max = Math.max(...bands.map((b) => b.db), -40);
  const min = Math.min(...bands.map((b) => b.db), -90);
  return (
    <div className="grid gap-1.5">
      {bands.map((b) => (
        <div key={b.id} className="flex items-center gap-2">
          <span className="w-20 text-[10.5px] text-mut shrink-0">
            {BAND_TERMS[b.id] ? <Term id={BAND_TERMS[b.id]}>{b.label}</Term> : b.label}
          </span>
          <div className="flex-1 h-3.5 bg-panel3 rounded-sm overflow-hidden">
            <div className="h-full rounded-sm bg-gradient-to-r from-amber2 to-amber" style={{ width: `${((b.db - min) / (max - min)) * 100}%` }} />
          </div>
          <span className="num text-[10.5px] w-16 text-right text-ink">{b.db.toFixed(1)} dB</span>
        </div>
      ))}
    </div>
  );
}

export default function Analysis() {
  const app = useApp();
  const t = app.track;
  const a = t?.analysis;
  const playSec = usePlayhead(12);

  if (!t || !a) {
    return (
      <div className="max-w-xl mx-auto pt-10 text-center text-mut">
        <Icon name="activity" size={28} className="mx-auto mb-3 text-dim" />
        <p className="text-[13px]">{tr("Kein Track analysiert. Zuerst im Studio eine Datei importieren oder den Demo-Track erzeugen.")}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {/* Kennzahlen */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <Metric label={tr("Integrated")} term="integrated_lufs" value={a.integratedLufs.toFixed(2)} unit={tr("LUFS")} tone="text-amber" sub={tr("ITU-R BS.1770, gegatet")} />
        <Metric label={tr("Short-Term max")} term="short_term_lufs" value={a.shortTermMaxLufs.toFixed(2)} unit={tr("LUFS")} sub={tr("3-s-Fenster")} />
        <Metric label={tr("LRA")} term="lra" value={a.lra.toFixed(2)} unit={tr("LU")} sub={tr("EBU Tech 3342 (P10–P95)")} />
        <Metric label={tr("True Peak")} term="true_peak" value={a.truePeakDb.toFixed(2)} unit={tr("dBTP")} tone={a.truePeakDb > -1 ? "text-rd" : "text-ink"} sub={tr("4x-Oversampling")} />
        <Metric label={tr("Crest-Faktor")} term="crest" value={a.crestDb.toFixed(2)} unit={tr("dB")} sub={tr("Peak/RMS-Verhältnis")} />
        <Metric label={tr("Korrelation Ø")} term="correlation" value={a.channelCount > 1 ? a.corrMean.toFixed(2) : "Mono"} tone={a.channelCount > 1 && a.corrMean < 0.2 ? "text-rd" : "text-grn"} sub={a.channelCount > 1 ? `Minimum ${a.corrMin.toFixed(2)}` : "einkanalig"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tr("Frequenzspektrum (Bandauswahl & Cursor-Inspektor)")} icon="wave" term="fft">
          <SpectrumCanvas
            spectrumDb={app.master ? app.master.analysis.spectrumDb : a.spectrumDb}
            compareDb={app.master ? a.spectrumDb : null}
            mainLabel={app.master ? "Master" : "Original"}
            compareLabel="Original"
            nyquist={a.spectrumNyquist}
            interactiveBands
          />
          <div className="px-3.5 py-2 border-t border-line text-[10.5px] text-dim flex flex-wrap gap-x-2">
            <span><Term id="spectral_centroid">{tr("Spektraler Zentroid")}</Term> {a.spectralCentroid.toFixed(0)} Hz</span>·
            <span><Term id="spectral_flatness">{tr("Flatness")}</Term> {a.spectralFlatnessDb.toFixed(1)} dB</span>·
            <span><Term id="fft">{tr("FFT 4096 / Hann")}</Term></span>
          </div>
        </Panel>

        <Panel title={tr("Spektrale Energieverteilung")} icon="layers" term="pink_noise_ref">
          <div className="p-3.5"><BandBars bands={a.bands} /></div>
          <div className="px-3.5 py-2 border-t border-line text-[10.5px] text-dim">
            Bandenergie relativ zum Vollpegel; Referenz für Auffälligkeiten ist eine <Term id="pink_noise_ref">{tr("Rosa-Rauschen-Referenz (−3 dB/Oktave)")}</Term>.
          </div>
        </Panel>

        <Panel title={tr("Loudness-Verlauf")} icon="activity" term="lufs">
          <SeriesCanvas
            series={[
              { data: a.loudnessShort, step: a.shortStep, color: "#ffb454", label: "Short-Term", fill: true },
              { data: a.loudnessMomentary, step: a.momentaryStep, color: "#5aa7ff", label: "Momentary" },
            ]}
            yMin={-50} yMax={0} duration={a.duration} playhead={undefined}
            lines={[
              { y: a.integratedLufs, label: `Integrated ${a.integratedLufs.toFixed(1)}`, color: "#46d68c" },
              { y: -70, label: "abs. Gate −70", color: "#5c6778" },
            ]}
            height={150}
            onSeek={(time) => seekTo(time)} />
          <div className="flex gap-4 px-3.5 py-2 border-t border-line text-[10.5px] text-dim">
            <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-amber inline-block" /> <Term id="short_term_lufs">{tr("Short-Term (3 s)")}</Term></span>
            <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-blu inline-block" /> <Term id="momentary_lufs">{tr("Momentary (400 ms)")}</Term></span>
            <span className="ml-auto">{tr("Klicken springt zur Position")}</span>
          </div>
        </Panel>

        <Panel title={tr("Dynamik & Stereo")} icon="split" term="mid_side">
          <SeriesCanvas
            series={[{ data: a.energyCurve, step: a.energyStep, color: "#3bd6c6", label: "RMS", fill: true }]}
            yMin={-60} yMax={0} duration={a.duration} height={110}
            onSeek={(time) => seekTo(time)} />
          <div className="px-3.5 py-1.5 border-t border-line">
            <SeriesCanvas
              series={[{ data: a.corrCurve, step: a.corrStep, color: "#5aa7ff", label: "Korrelation" }]}
              yMin={-1} yMax={1} duration={a.duration} height={70}
              lines={[{ y: 0, label: "0 (seitenvertauscht mono-kritisch)", color: "#ff6161" }]} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 px-3.5 py-2 border-t border-line text-[10.5px] text-dim">
            <span><Term id="rms">{tr("RMS-Energie")}</Term> {tr("(oben)")} · <Term id="correlation">{tr("L/R-Korrelation")}</Term> {tr("(unten)")}</span>
            <span className="ml-auto num"><Term id="mid_side">{tr("S/M-Verhältnis")}</Term> {a.msRatioDb > -100 ? a.msRatioDb.toFixed(1) + " dB" : "–"} · <Term id="balance">{tr("Balance")}</Term> {a.channelCount > 1 ? (a.balanceDb >= 0 ? "L" : "R") + " +" + Math.abs(a.balanceDb).toFixed(2) + " dB" : "Mono"}</span>
          </div>
        </Panel>
      </div>

      {/* Spektral-Wasserfall & Stereo Lab (Goniometer) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <SpectralWaterfall
          channels={t.channels}
          sampleRate={t.sampleRate}
          duration={a.duration}
          playheadSec={playSec}
          onSeek={(sec) => seekTo(sec)}
        />
        <StereoLabPanel channels={t.channels} analysis={app.master ? app.master.analysis : a} />
      </div>

      {/* Mix-Intelligence-Befunde */}
      <Panel title={`Mix Intelligence – Befunde (${t.findings.length})`} icon="warn" tone="text-amber"
        right={<button type="button" onClick={() => setPage("musik")} className="text-[11px] text-teal hover:underline flex items-center gap-1">{tr("Klangcharakter & Struktur")} <Icon name="chevron" size={10} /></button>}>
        {t.findings.length === 0 ? (
          <div className="px-4 py-5 text-[12.5px] text-grn flex items-center gap-2"><Icon name="check" size={15} /> {tr("Keine Auffälligkeiten erkannt – der Mix liefert eine saubere Mastering-Grundlage.")}</div>
        ) : (
          <ul className="divide-y divide-line/60">
            {t.findings.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => f.timeSec !== undefined && seekTo(f.timeSec)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-panel2/70 transition-colors grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 items-start">
                  <SevDot sev={f.severity} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12.5px] font-semibold text-ink">{f.title}</span>
                      <span className="num text-[9.5px] px-1.5 py-px rounded bg-panel3 border border-line text-mut">{f.id}</span>
                      <span className="text-[10px] text-dim uppercase tracking-wider">{f.category}</span>
                      <span className={`text-[10px] num px-1.5 py-px rounded border ${f.certainty === "sicher" ? "border-[#2c6b49] text-grn" : "border-[#33507a] text-blu"}`}>{f.certainty}</span>
                      <span className={`text-[10px] num px-1.5 py-px rounded border ${f.fixableInMastering ? "border-[#6e5a24] text-amber" : "border-[#77303a] text-rd"}`}>
                        {f.fixableInMastering ? "im Mastering korrigierbar" : tr("Mix-Revision nötig")}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-mut mt-0.5 leading-relaxed">
                      <span className="num text-ink/80">{f.measure}</span> · Bereich {f.range} · {f.cause} <span className="text-teal">{f.suggestion}</span>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Hint> {tr("Alle Werte sind echte Messungen am importierten Signal. Als")} <span className="text-blu">{tr("Hypothese")}</span> {tr("markierte Befunde beruhen auf Heuristiken (z. B. Pumping-Erkennung) und ersetzen keine manuelle Beurteilung. Ein Mastering-Programm kann Mix-Probleme lindern, aber keine Spuren neu abmischen.")} </Hint>
    </div>
  );
}
