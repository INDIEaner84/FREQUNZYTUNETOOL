/** Music Intelligence Dashboard (MICA) – Struktur, Harmonik, Rhythmik, Klangcharakter. */
import { useEffect, useRef } from "react";
import { exportMusicReport, fmtTime, renameSection, seekTo, selectSection, setPage, useApp } from "@/lib/store";
import { Btn, Hint, Icon, Metric, Panel } from "@/ui/components";
import { toCamelot } from "@/lib/audio/djmix";
import { ChromaBars, StructureTimeline } from "@/ui/canvas";
import { Term } from "@/ui/tooltip";
import { usePlayhead } from "@/ui/transport";

const SEC_COLORS = ["var(--color-amber)", "var(--color-teal)", "var(--color-blu)", "var(--color-rd)", "#c8a2ff", "var(--color-grn)"];

function SsmHeatmap({ ssm, size }: { ssm: Float32Array; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.parentElement?.clientWidth ?? 200;
    cv.width = w * dpr; cv.height = w * dpr;
    cv.style.height = `${w}px`;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cell = w / size;
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const v = ssm[i * size + j]; // -1..1
        const t = Math.max(0, Math.min(1, (v + 0.4) / 1.4));
        ctx.fillStyle = `rgba(59,214,198,${0.06 + t * 0.85})`;
        ctx.fillRect(j * cell, i * cell, cell + 0.5, cell + 0.5);
      }
    }
  }, [ssm, size]);
  return <canvas ref={ref} className="w-full rounded" aria-label="Self-Similarity-Matrix – wiederkehrende Muster erscheinen als helle Diagonalen" />;
}

export default function MusicPage() {
  const app = useApp();
  const t = app.track;
  const m = t?.music;
  const time = usePlayhead(6);

  if (!t) {
    return (
      <div className="max-w-xl mx-auto pt-10 text-center text-mut">
        <Icon name="note" size={28} className="mx-auto mb-3 text-dim" />
        <p className="text-[13px]">Kein Track geladen. Im Studio eine Datei importieren oder den Demo-Track erzeugen.</p>
      </div>
    );
  }
  if (!m) {
    return (
      <div className="max-w-xl mx-auto pt-10 text-center text-mut">
        <Icon name="note" size={28} className="mx-auto mb-3 text-dim" />
        <p className="text-[13px]">{app.analyzing ? "Musik-Analyse läuft …" : "Für diesen Track liegt keine Musikanalyse vor."}</p>
      </div>
    );
  }

  const sel = app.selectedSection >= 0 ? m.sections[app.selectedSection] : null;

  return (
    <div className="grid gap-4">
      {(t.meta?.coverDataUrl || t.meta?.artist || t.meta?.album) && (
        <div className="flex items-center gap-3">
          {t.meta?.coverDataUrl && (
            <img src={t.meta.coverDataUrl} alt="Cover aus ID3-Tag" className="w-14 h-14 rounded object-cover border border-line2 shrink-0" />
          )}
          <div className="min-w-0 text-[12px] leading-snug">
            <div className="text-ink font-medium truncate">{t.meta?.artist || t.name}</div>
            <div className="text-mut truncate">{t.meta?.album}{t.meta?.year ? ` (${t.meta.year})` : ""}{t.meta?.genre ? ` · ${t.meta.genre}` : ""}</div>
            <div className="text-[10px] text-dim">ID3-Tags aus der Datei (lokal gelesen)</div>
          </div>
        </div>
      )}
      {/* Kopfzeile */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <Metric label="Tempo" term="bpm" value={`${m.bpm}`} unit="BPM" tone="text-teal"
          sub={m.bpmCandidates.map((c) => c.bpm).join(" / ")} />
        <Metric label="Tonart" term="krumhansl" value={`${m.keyName} ${m.keyMode}`} tone="text-amber"
          sub={`Konfidenz ${(m.keyConfidence * 100).toFixed(0)} % · Alt.: ${m.keyRunnerUp}`} />
        <Metric label="Camelot-Code" term="camelot" value={toCamelot(m.keyPc, m.keyMode).code} tone="text-teal" sub="Harmonic Mixing" />
        <Metric label="Onset-Dichte" term="onset" value={m.onsetRate.toFixed(2)} unit="/s" sub={`${m.onsets.length} Onsets · Reg. ${(m.regularity * 100).toFixed(0)} %`} />
        <Metric label="Abschnitte" term="novelty" value={`${m.sections.length}`} sub={`${new Set(m.sections.map((s) => s.cluster)).size} Cluster`} />
        <Metric label="Kammerton A4" term="concert_pitch" value={t.tuning ? t.tuning.detectedA4Hz.toFixed(2) : "–"} unit="Hz" sub="4/4 angenommen" />
      </div>

      {/* Struktur */}
      <Panel title="Songstruktur (Self-Similarity + Novelty-Segmentierung)" icon="layers" term="novelty"
        right={<Btn kind="ghost" onClick={exportMusicReport}><Icon name="download" size={12} /> Bericht (.md)</Btn>}>
        <div className="p-3.5 grid gap-3">
          <StructureTimeline sections={m.sections} duration={t.duration} playhead={t.duration ? time / t.duration : 0}
            selected={app.selectedSection}
            onSelect={(idx, timeSec) => {
              seekTo(timeSec);
              selectSection(idx);
            }} />
          <div className="flex flex-wrap gap-1.5">
            {m.sections.map((s, i) => (
              <button key={i} type="button" onClick={() => { seekTo(s.start); selectSection(i); }}
                className={`text-[10.5px] num px-2 py-1 rounded border transition-colors ${app.selectedSection === i ? "border-ink/60 text-ink" : "border-line text-mut hover:text-ink"}`}
                style={{ borderLeftColor: SEC_COLORS[s.cluster % SEC_COLORS.length], borderLeftWidth: 3 }}>
                {s.label} · {fmtTime(s.start)} · {s.occurrences}×
              </button>
            ))}
          </div>
          {sel ? (
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center gap-2 bg-panel2 border border-line rounded-md px-2.5 py-1.5">
                <span className="text-[10.5px] text-mut">Abschnittsbezeichnung manuell korrigieren (MICA-Vorschlag):</span>
                <input key={app.selectedSection} defaultValue={sel.label} onBlur={(e) => renameSection(app.selectedSection, e.target.value)}
                  className="bg-bg border border-line2 rounded px-2 h-7 text-[11.5px] w-48" aria-label="Abschnitt umbenennen" />
                <span className="num text-[10px] text-dim">{fmtTime(sel.start)} – {fmtTime(sel.end)}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <Metric label={`${sel.label} – Dauer`} value={fmtTime(sel.end - sel.start)} sub={`${fmtTime(sel.start)} – ${fmtTime(sel.end)}`} />
              <Metric label="Energie" term="rms" value={sel.rmsDb.toFixed(1)} unit="dB RMS" />
              <Metric label="Spektr. Schwerpunkt" term="spectral_centroid" value={sel.centroid.toFixed(0)} unit="Hz" />
              <Metric label="Onset-Rate" term="onset" value={sel.onsetRate.toFixed(2)} unit="/s" />
            </div>
            </div>
          ) : (
            <p className="text-[11px] text-dim">Abschnitt anklicken, um die Wiedergabe dorthin zu setzen und Details zu sehen. Bezeichnungen sind neutral – ob ein Abschnitt „Chorus“ ist, entscheidet die Anwendung nicht.</p>
          )}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Harmonik */}
        <Panel title="Tonart & Harmonik (Chroma / Krumhansl-Schmuckler)" icon="note" term="chroma">
          <div className="p-3.5 grid gap-3">
            <ChromaBars chroma={m.chroma} keyPc={m.keyPc} />
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-mut mb-1.5">Akkordverlauf (Schätzung je Takt)</div>
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-1">
                {m.chords.map((c, i) => (
                  <button key={i} type="button" onClick={() => seekTo(c.t)} title={`Alt.: ${c.alt} · Konfidenz ${(c.conf * 100).toFixed(0)} %`}
                    className={`num text-[10.5px] px-1.5 py-0.5 rounded border transition-colors hover:border-amber ${c.conf > 0.55 ? "border-grn/45 text-grn" : c.conf > 0.35 ? "border-amber/50 text-amber" : "border-line text-mut"}`}>
                    {c.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-dim mt-1.5">Farbe = Konfidenz. Klick springt zur Position. Bei Mehrdeutigkeit zeigt der Tooltip den Zweitkandidaten.</p>
            </div>
          </div>
        </Panel>

        {/* SSM */}
        <Panel title="Wiederholungsstruktur (Self-Similarity-Matrix)" icon="activity" term="ssm">
          <div className="p-3.5">
            <SsmHeatmap ssm={m.ssm} size={m.ssmSize} />
            <p className="text-[10px] text-dim mt-2">
              Helle Diagonalen = wiederkehrende musikalische Passage. Achse: Zeit (1 Raster ≈ 1 s).
              Die Segmentierung oben basiert auf Novelty-Peaks entlang dieser Matrix.
            </p>
          </div>
        </Panel>

        {/* Klangcharakter */}
        <Panel title="Klangcharakter (messbasiert)" icon="sliders">
          <div className="p-3.5 grid gap-2.5">
            {m.character.map((c) => (
              <div key={c.id}>
                <div className="flex justify-between text-[10.5px] text-mut mb-0.5">
                  <span>{c.low}</span><span>{c.high}</span>
                </div>
                <div className="relative h-2.5 bg-panel3 rounded-full">
                  <div className="absolute top-0 bottom-0 left-1/2 w-px bg-line2" />
                  <div className={`absolute top-0 bottom-0 rounded-full ${c.value >= 0 ? "bg-amber/80" : "bg-teal/80"}`}
                    style={c.value >= 0
                      ? { left: "50%", width: `${(c.value * 50)}%` }
                      : { left: `${50 + c.value * 50}%`, width: `${-c.value * 50}%` }} />
                </div>
                <div className="num text-[9.5px] text-dim mt-0.5">{c.measure}</div>
              </div>
            ))}
          </div>
        </Panel>

        {/* Klangquellen */}
        <Panel title="Klangquellen-Hypothesen" icon="mic">
          <ul className="p-3.5 grid gap-2">
            {m.instruments.map((i) => (
              <li key={i.name}>
                <div className="flex justify-between text-[11.5px] mb-0.5">
                  <span className="text-ink">{i.name}</span>
                  <span className="num text-mut">{(i.confidence * 100).toFixed(0)} %</span>
                </div>
                <div className="h-1.5 bg-panel3 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-teal/60 to-teal rounded-full" style={{ width: `${i.confidence * 100}%` }} />
                </div>
                <div className="text-[10px] text-dim mt-0.5">{i.basis}</div>
              </li>
            ))}
          </ul>
          <div className="px-3.5 pb-3">
            <Hint>
              Ohne trainierte Modelle ist eine sichere Instrumentenerkennung nicht möglich – deshalb kennzeichnet Indieaner
              alle Klangquellen als <span className="text-teal">Hypothese</span> mit nachvollziehbarer Messgrundlage.
              Emotionale Einschätzung (getrennt von Fakten): <span className="text-mut">{m.emotionHeuristic}</span>
            </Hint>
          </div>
        </Panel>
      </div>

      <Hint>
        <Term id="bpm">Tempo</Term>-, <Term id="krumhansl">Tonart</Term>- und <Term id="novelty">Struktur-Erkennung</Term> sind algorithmische Schätzungen
        (Spectral Flux, Autokorrelation, <Term id="chroma">Chroma</Term>-Korrelation, <Term id="ssm">SSM</Term>). Mehrdeutige Ergebnisse werden als Kandidaten angezeigt –
        z. B. halbes/doppeltes Tempo: {m.bpmCandidates.map((c) => `${c.bpm} BPM`).join(" · ")}.
        <button type="button" className="text-blu hover:underline ml-1" onClick={() => setPage("mastering")}>Weiter zum Mastering →</button>
      </Hint>
    </div>
  );
}
