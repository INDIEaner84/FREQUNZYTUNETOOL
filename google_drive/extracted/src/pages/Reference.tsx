/** Reference Matching – Zieltrack vs. Referenz, regelbasierte & begrenzte Annäherung. */
import { useRef } from "react";
import { referenceDeltas } from "@/lib/audio/rules";
import { applyReferenceMatching, importReference, setRefOptions, setPage, useApp } from "@/lib/store";
import { Btn, Fader, Hint, Icon, Panel, Toggle } from "@/ui/components";
import type { GlossaryId } from "@/lib/glossary";
import { SpectrumCanvas, WaveformCanvas } from "@/ui/canvas";
import { Term } from "@/ui/tooltip";
import { usePlayhead } from "@/ui/transport";
import { tr } from "@/i18n";

function CompareRow({ label, term, a, b, unit }: { label: string; term: GlossaryId; a: string; b: string; unit: string }) {
  return (
    <tr className="border-t border-line/60 num">
      <td className="px-3.5 py-1.5 text-mut font-body text-[11.5px]"><Term id={term}>{label}</Term></td>
      <td className="text-right px-3 py-1.5 text-ink">{a}<span className="text-dim text-[10px] ml-0.5">{unit}</span></td>
      <td className="text-right px-3.5 py-1.5 text-blu">{b}<span className="text-dim text-[10px] ml-0.5">{unit}</span></td>
    </tr>
  );
}

export default function Reference() {
  const app = useApp();
  const ref = app.reference;
  const t = app.track;
  const fileRef = useRef<HTMLInputElement>(null);
  const time = usePlayhead(10);

  const deltas = t?.analysis && ref ? referenceDeltas(t.analysis, ref.analysis) : null;

  return (
    <div className="grid gap-4">
      <input ref={fileRef} type="file" accept=".wav,.wave,.flac,.mp3,.ogg,.oga,.m4a,audio/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void importReference(f); e.currentTarget.value = ""; }} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tr("Zieltrack")} icon="wave" tone="text-amber">
          {t ? (
            <>
              <WaveformCanvas peaks={t.peaks} playhead={app.variant === "original" && t.duration ? time / t.duration : 0} height={90} onSeek={() => undefined} />
              <div className="px-3.5 py-2 text-[11.5px] text-mut border-t border-line">{t.name}</div>
            </>
          ) : (
            <div className="px-4 py-8 text-center text-mut text-[12.5px]">
              <p>{tr("Kein Zieltrack geladen.")}</p>
              <Btn kind="primary" className="mt-3" onClick={() => setPage("studio")}>{tr("Zum Studio")}</Btn>
            </div>
          )}
        </Panel>

        <Panel title={tr("Referenztrack")} icon="disc" tone="text-blu"
          right={<Btn kind="blue" onClick={() => fileRef.current?.click()}><Icon name="upload" size={13} /> {ref ? tr("Neue Referenz") : tr("Referenz laden")}</Btn>}>
          {ref ? (
            <>
              <WaveformCanvas peaks={ref.peaks} playhead={app.variant === "reference" && t?.duration ? time / t.duration : 0} height={90} color="#5aa7ff" onSeek={() => undefined} />
              <div className="px-3.5 py-2 text-[11.5px] text-mut border-t border-line">{ref.name} · {ref.analysis.integratedLufs.toFixed(1)} LUFS · {ref.analysis.truePeakDb.toFixed(1)} dBTP</div>
            </>
          ) : (
            <div className="px-4 py-8 text-center text-mut text-[12.5px]"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) void importReference(f); }}>
              <Icon name="disc" size={22} className="mx-auto mb-2 text-dim" />
              <p>{tr("Referenz hierher ziehen oder laden (fertiges Master aus demselben Genre).")}</p>
              <p className="text-[10.5px] text-dim mt-2">{tr("Der Referenzmodus bleibt auch ohne Referenz vollständig nutzbar – Matching ist optional.")}</p>
            </div>
          )}
        </Panel>
      </div>

      {t?.analysis && ref && deltas && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={tr("Messvergleich (Ziel → Referenz)")} icon="ab">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="text-mut text-[10px] uppercase tracking-[0.12em]">
                    <th className="text-left font-medium px-3.5 py-2">{tr("Messwert")}</th>
                    <th className="text-right font-medium px-3 py-2 text-amber">{tr("Ziel")}</th>
                    <th className="text-right font-medium px-3.5 py-2 text-blu">{tr("Referenz")}</th>
                  </tr>
                </thead>
                <tbody>
                  <CompareRow label={tr("Integrated Loudness")} term="integrated_lufs" a={t.analysis.integratedLufs.toFixed(2)} b={ref.analysis.integratedLufs.toFixed(2)} unit={tr("LUFS")} />
                  <CompareRow label={tr("True Peak")} term="true_peak" a={t.analysis.truePeakDb.toFixed(2)} b={ref.analysis.truePeakDb.toFixed(2)} unit={tr("dBTP")} />
                  <CompareRow label={tr("RMS")} term="rms" a={t.analysis.rmsDb.toFixed(2)} b={ref.analysis.rmsDb.toFixed(2)} unit={tr("dBFS")} />
                  <CompareRow label={tr("Crest-Faktor")} term="crest" a={t.analysis.crestDb.toFixed(2)} b={ref.analysis.crestDb.toFixed(2)} unit={tr("dB")} />
                  <CompareRow label={tr("LRA")} term="lra" a={t.analysis.lra.toFixed(2)} b={ref.analysis.lra.toFixed(2)} unit={tr("LU")} />
                  <CompareRow label={tr("Stereo-Breite (S/M)")} term="stereo_width" a={(t.analysis.widthEstimate * 100).toFixed(0)} b={(ref.analysis.widthEstimate * 100).toFixed(0)} unit=" %" />
                  <CompareRow label={tr("Korrelation Ø")} term="correlation" a={t.analysis.corrMean.toFixed(2)} b={ref.analysis.corrMean.toFixed(2)} unit="" />
                </tbody>
              </table>
            </Panel>

            <Panel title={tr("Spektrum im Vergleich (amber = Ziel, blau = Referenz)")} icon="wave">
              <SpectrumCanvas spectrumDb={t.analysis.spectrumDb} nyquist={t.analysis.spectrumNyquist} compareDb={ref.analysis.spectrumDb} />
            </Panel>
          </div>

          <Panel title={tr("Band-Differenzen & Matching-Optionen")} icon="sliders">
            <div className="p-3.5 grid gap-4 lg:grid-cols-2">
              <div className="grid gap-1.5 content-start">
                {deltas.map((d) => (
                  <div key={d.id} className="flex items-center gap-2">
                    <span className="w-20 text-[10.5px] text-mut shrink-0">{d.label}</span>
                    <div className="flex-1 relative h-3.5 bg-panel3 rounded-sm">
                      <div className="absolute top-0 bottom-0 left-1/2 w-px bg-line2" />
                      <div className={`absolute top-0 bottom-0 ${d.deltaDb >= 0 ? "bg-blu/80" : "bg-amber/80"}`}
                        style={d.deltaDb >= 0
                          ? { left: "50%", width: `${Math.min(50, (d.deltaDb / 12) * 50)}%` }
                          : { left: `${50 - Math.min(50, (-d.deltaDb / 12) * 50)}%`, width: `${Math.min(50, (-d.deltaDb / 12) * 50)}%` }} />
                    </div>
                    <span className={`num text-[10.5px] w-16 text-right ${d.deltaDb >= 0 ? "text-blu" : "text-amber"}`}>{d.deltaDb >= 0 ? "+" : ""}{d.deltaDb.toFixed(1)} dB</span>
                  </div>
                ))}
                <p className="text-[10px] text-dim mt-1">{tr("Positive Werte: der Referenz fehlt Energie gegenüber dem Ziel (bzw. umgekehrt).")}</p>
              </div>
              <div className="grid gap-3 content-start">
                <div className="flex items-center justify-between text-[12px]">
                  <span>{tr("Frequenz-Matching")}</span><Toggle on={app.refOptions.matchFreq} onChange={(v) => setRefOptions({ ...app.refOptions, matchFreq: v })} label={tr("Frequenz-Matching")} />
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span>{tr("Loudness-Matching")}</span><Toggle on={app.refOptions.matchLoudness} onChange={(v) => setRefOptions({ ...app.refOptions, matchLoudness: v })} label={tr("Loudness-Matching")} />
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span>{tr("Stereo-Matching")}</span><Toggle on={app.refOptions.matchStereo} onChange={(v) => setRefOptions({ ...app.refOptions, matchStereo: v })} label={tr("Stereo-Matching")} />
                </div>
                <Fader label={tr("Max. EQ-Korrektur je Band")} value={app.refOptions.maxEqDb} min={0.5} max={6} step={0.5} unit={tr("dB")} onChange={(v) => setRefOptions({ ...app.refOptions, maxEqDb: v })} />
                <Fader label={tr("Max. Gain-Anpassung")} value={app.refOptions.maxGainDb} min={1} max={12} step={0.5} unit={tr("dB")} onChange={(v) => setRefOptions({ ...app.refOptions, maxGainDb: v })} />
                <Btn kind="primary" disabled={!t} onClick={() => { applyReferenceMatching(); setPage("mastering"); }}>
                  <Icon name="zap" size={14} /> {tr("Korrekturvorschlag anwenden → Mastering")} </Btn>
              </div>
            </div>
          </Panel>

          <Hint> {tr("Die Referenz ist ein")} <span className="text-blu">{tr("klanglicher Vergleich, keine absolute Wahrheit")}</span>: Korrekturen nutzen nur 50 % der
            gemessenen Differenz und sind hart begrenzt (EQ ±{app.refOptions.maxEqDb} dB, Gain ±{app.refOptions.maxGainDb} dB, Breite ±25 %),
            damit der Charakter des Zieltracks erhalten bleibt. Blindes Kopieren von Lautstärke oder Frequenzgang findet nicht statt.
          </Hint>
        </>
      )}

      {!t && (
        <Hint>{tr("Zuerst einen Zieltrack im Studio importieren oder dort den Demo-Track erzeugen – dann stehen Vergleich und Matching hier vollständig zur Verfügung.")}</Hint>
      )}
    </div>
  );
}
