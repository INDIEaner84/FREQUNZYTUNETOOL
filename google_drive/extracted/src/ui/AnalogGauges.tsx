/**
 * FUNKTIONALE ANALOG-ANZEIGEN (Studio-Line 2026)
 *
 * Alle Komponenten sind reine Darsteller: Sie zeigen AUSSCHLIESSLICH
 * übergebene Echtwerte aus vorhandenen Datenquellen (Analyser, Track-
 * Analyse, Capture-Metriken) – keine Zufallswerte, keine Deko-Bilder,
 * keine zweite Audioanalyse-Pipeline. Einheiten und Wertebereiche sind
 * an den Props dokumentiert; die Nadel-Transition respektiert
 * `html[data-motion="reduced"]` (global, siehe index.css).
 */
import type { CSSProperties } from "react";
import { tr } from "@/i18n";

const needleStyle: CSSProperties = { transition: "transform var(--hw-transition, 120ms)" };

/** dB → sicherer Winkel (Skala −20 … +3 dB). */
function vuAngle(db: number): number {
  const clamped = Math.max(-20, Math.min(3, Number.isFinite(db) ? db : -20));
  return ((clamped + 20) / 23) * 100 - 50; // −50° … +50°
}

/**
 * VU-Meter mit Peak-Marke (klassische Zeigeranzeige).
 * db / peakDb in dBFS (20·log10), Bereich −20 … +3 dB; rote Zone ab 0 dB.
 */
export function VuMeter({ db, peakDb, label = "VU" }: { db: number; peakDb: number; label?: string }) {
  const a = vuAngle(db);
  const pa = vuAngle(peakDb);
  const ticks = [-20, -14, -10, -7, -5, -3, -1, 0, 3];
  return (
    <div className="flex flex-col items-center gap-1" role="meter" aria-label={`${label} Pegelanzeige in Dezibel`}
      aria-valuemin={-20} aria-valuemax={3} aria-valuenow={Math.round(db)} aria-valuetext={`${db.toFixed(1)} dB`}>
      <svg viewBox="0 0 200 104" className="w-full max-w-[220px]">
        {/* Skalenbogen */}
        <path d="M 24 92 A 78 78 0 0 1 176 92" fill="none" stroke="var(--color-line2)" strokeWidth="1.5" />
        {/* Roter Bereich ab 0 dB */}
        <path d="M 158.5 37.5 A 78 78 0 0 1 176 92" fill="none" stroke="var(--color-rd)" strokeWidth="3.5" opacity="0.85" />
        {/* Skalenstriche + Zahlen */}
        {ticks.map((t) => {
          const ang = (vuAngle(t) - 90) * (Math.PI / 180);
          const x1 = 100 + Math.cos(ang) * 66, y1 = 94 + Math.sin(ang) * 66;
          const x2 = 100 + Math.cos(ang) * 78, y2 = 94 + Math.sin(ang) * 78;
          const tx = 100 + Math.cos(ang) * 56, ty = 94 + Math.sin(ang) * 56;
          return (
            <g key={t}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={t >= 0 ? "var(--color-rd)" : "var(--color-ink)"} strokeWidth={t >= 0 ? 2 : 1.4} opacity={t >= 0 ? 0.95 : 0.7} />
              <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fontSize="8.5" fill="var(--color-mut)" fontFamily="var(--font-mono, monospace)">{t}</text>
            </g>
          );
        })}
        {/* Peak-Marke (statisch am gemessenen Peak, kein künstlicher Fall) */}
        <g transform={`rotate(${pa} 100 94)`} style={needleStyle}>
          <line x1="100" y1="94" x2="100" y2="30" stroke="var(--color-rd)" strokeWidth="1.6" opacity="0.55" strokeDasharray="3 3" />
        </g>
        {/* Zeiger */}
        <g transform={`rotate(${a} 100 94)`} style={needleStyle}>
          <line x1="100" y1="94" x2="100" y2="24" stroke="var(--color-ink)" strokeWidth="2.2" strokeLinecap="round" />
        </g>
        <circle cx="100" cy="94" r="6" fill="var(--color-panel3)" stroke="var(--color-line2)" />
        <text x="100" y="66" textAnchor="middle" fontSize="11" fill="var(--color-amber)" fontFamily="var(--font-mono, monospace)">{db.toFixed(1)}</text>
        <text x="100" y="78" textAnchor="middle" fontSize="7.5" fill="var(--color-mut)" letterSpacing="1.5">dB</text>
      </svg>
      <span className="num text-[9.5px] text-mut">{label} · −20…+3 dB</span>
    </div>
  );
}

/**
 * Horizontaler Peak-/RMS-Balken (Peak-Meter-Klasse).
 * rms / peak in 0…1 (lineare Samplewerte wie EaiLiveMetrics).
 */
export function PeakBar({ rms, peak, label = "Peak / RMS" }: { rms: number; peak: number; label?: string }) {
  const p = Math.max(0, Math.min(1, peak));
  const r = Math.max(0, Math.min(1, rms));
  const clip = p >= 0.999;
  return (
    <div className="flex flex-col gap-1" role="meter" aria-label={`${label} in Prozent`}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} aria-valuetext={`${(p * 100).toFixed(0)} Prozent`}>
      <div className="flex items-center gap-2">
        <span className="num text-[9.5px] text-mut w-10">{label.split(" ")[0]}</span>
        <div className="relative flex-1 h-3.5 rounded-sm overflow-hidden bg-panel3 border border-line">
          {/* RMS-Füllung */}
          <div className="absolute inset-y-0 left-0 transition-[width] duration-100" style={{ width: `${r * 100}%`, background: "linear-gradient(90deg, var(--color-grn), var(--color-amber))" }} />
          {/* Peak-Marke */}
          <div className="absolute inset-y-0 w-0.5" style={{ left: `calc(${p * 100}% - 1px)`, background: clip ? "var(--color-rd)" : "var(--color-ink)" }} />
          {/* 0-dB-Fallstrich bei 99 % (Grenzbereich) */}
          <div className="absolute inset-y-0 right-[1%] w-px bg-rd/70" />
        </div>
        <span className={`num text-[10px] w-9 text-right ${clip ? "text-rd" : "text-mut"}`}>{(p * 100).toFixed(0)}%</span>
      </div>
      <span className="num text-[9.5px] text-dim">{tr("Sample Peak & RMS aus dem laufenden Analyser-Pfad")}</span>
    </div>
  );
}

/**
 * Oszilloskop (Wellenform im Zeitbereich).
 * samples: Float32Array der Länge analyser.fftSize (±1), z. B. 2048 @ 48 kHz.
 */
export function Oscilloscope({ samples, label = "OSC" }: { samples: Float32Array | null; label?: string }) {
  const W = 240, H = 72, MID = H / 2;
  const pts: string[] = [];
  if (samples && samples.length > 1) {
    const stride = Math.max(1, Math.floor(samples.length / 140));
    const n = Math.floor(samples.length / stride);
    for (let i = 0; i < n; i++) {
      const v = Math.max(-1, Math.min(1, samples[i * stride]));
      const x = (i / (n - 1 || 1)) * W;
      const y = MID - v * (MID - 6);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
  }
  return (
    <div className="flex flex-col gap-1" role="img" aria-label={samples ? "Oszilloskop: aktuelle Wellenform" : tr("Oszilloskop: keine Daten")}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-md border border-line" style={{ background: "var(--vst-lcd-bg)" }}>
        {/* Raster + Mittellinie */}
        <line x1="0" y1={MID} x2={W} y2={MID} stroke="var(--vst-lcd-dim)" strokeWidth="1" strokeDasharray="4 5" />
        <line x1="0" y1={MID - 24} x2={W} y2={MID - 24} stroke="var(--vst-lcd-dim)" strokeWidth="0.5" opacity="0.5" />
        <line x1="0" y1={MID + 24} x2={W} y2={MID + 24} stroke="var(--vst-lcd-dim)" strokeWidth="0.5" opacity="0.5" />
        {pts.length > 1 && (
          <polyline points={pts.join(" ")} fill="none" stroke="var(--vst-lcd-fg)" strokeWidth="1.7" strokeLinejoin="round" />
        )}
        {!pts.length && (
          <text x={W / 2} y={MID + 3} textAnchor="middle" fontSize="9" fill="var(--vst-lcd-dim)" fontFamily="var(--font-mono, monospace)">{tr("kein Signal")}</text>
        )}
      </svg>
      <span className="num text-[9.5px] text-mut">{label} · Zeitbereich ±1 · fftSize-Samples</span>
    </div>
  );
}

/** Band-Zählwerk: Aufnahme-/Laufzeit als HH:MM:SS (Sekunden, echt). */
export function TapeCounter({ seconds, label = "TAPE" }: { seconds: number; label?: string }) {
  const s = Math.max(0, Math.floor(seconds));
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return (
    <div className="flex flex-col gap-1 items-stretch" role="timer" aria-label={`Aufnahmezeit ${hh} Stunden ${mm} Minuten ${ss} Sekunden`}>
      <div className="vst-lcd px-2.5 py-1.5 text-center">
        <span className="num font-bold tracking-[0.18em] text-[17px]">{hh}:{mm}:{ss}</span>
      </div>
      <span className="num text-[9.5px] text-mut text-center">{label} · Aufnahmezeit (hh:mm:ss)</span>
    </div>
  );
}

/** BPM-Zähler aus Track-Analyse (Ganzzahl-BPM, echte Quelle). */
export function BpmCounter({ bpm, label = "TEMPO" }: { bpm: number | null | undefined; label?: string }) {
  const shown = bpm && Number.isFinite(bpm) && bpm > 0 ? Math.round(bpm) : null;
  return (
    <div className="flex flex-col gap-1 items-stretch" role="status" aria-label={shown ? `Tempo ${shown} BPM` : tr("Tempo nicht analysiert")}>
      <div className="vst-lcd px-2.5 py-1.5 text-center">
        <span className="num font-bold tracking-[0.14em] text-[17px]">{shown ? String(shown).padStart(3, "0") : "---"}</span>
        <span className="num text-[9px] ml-1 opacity-80">BPM</span>
      </div>
      <span className="num text-[9.5px] text-mut text-center">{label} · aus Track-Analyse</span>
    </div>
  );
}

/**
 * Stimmungsnadel (Pitch Tuning Meter): Abweichung in Cent um die
 * Referenz-A4-Frequenz (±50 ct Skala). Quelle: TuningAnalysis.offsetFrom440Cents.
 */
export function TuningNeedle({ cents, label = "TUNING" }: { cents: number | null | undefined; label?: string }) {
  const has = cents != null && Number.isFinite(cents);
  const c = has ? Math.max(-50, Math.min(50, cents as number)) : 0;
  const tone = !has ? "var(--color-mut)" : Math.abs(c) <= 5 ? "var(--color-grn)" : Math.abs(c) <= 15 ? "var(--color-amber)" : "var(--color-rd)";
  const angle = (c / 50) * 46; // ±46°
  return (
    <div className="flex flex-col gap-1" role="meter" aria-label={tr("Stimmung in Cent")}
      aria-valuemin={-50} aria-valuemax={50} aria-valuenow={has ? Math.round(c) : undefined}
      aria-valuetext={has ? `${c > 0 ? "+" : ""}${c.toFixed(1)} Cent` : "keine Analyse"}>
      <svg viewBox="0 0 200 74" className="w-full max-w-[220px]">
        {/* Skalenbogen */}
        <path d="M 26 62 A 74 74 0 0 1 174 62" fill="none" stroke="var(--color-line2)" strokeWidth="1.5" />
        {/* Nullpunkt grün */}
        <line x1="100" y1="14" x2="100" y2="24" stroke="var(--color-grn)" strokeWidth="2.5" />
        {[-50, -25, 25, 50].map((t) => {
          const ang = ((t / 50) * 46 - 90) * (Math.PI / 180);
          const x1 = 100 + Math.cos(ang) * 62, y1 = 64 + Math.sin(ang) * 62;
          const x2 = 100 + Math.cos(ang) * 74, y2 = 64 + Math.sin(ang) * 74;
          const tx = 100 + Math.cos(ang) * 52, ty = 64 + Math.sin(ang) * 52;
          return (
            <g key={t}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--color-ink)" strokeWidth="1.2" opacity="0.65" />
              <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fontSize="8" fill="var(--color-mut)" fontFamily="var(--font-mono, monospace)">{t}</text>
            </g>
          );
        })}
        {has && (
          <g transform={`rotate(${angle} 100 64)`} style={needleStyle}>
            <line x1="100" y1="64" x2="100" y2="16" stroke={tone} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        )}
        <circle cx="100" cy="64" r="5" fill="var(--color-panel3)" stroke="var(--color-line2)" />
        <text x="100" y="44" textAnchor="middle" fontSize="10.5" fill={tone} fontFamily="var(--font-mono, monospace)">
          {has ? `${c > 0 ? "+" : ""}${c.toFixed(1)}` : "– –"}
        </text>
        <text x="100" y="55" textAnchor="middle" fontSize="7" fill="var(--color-mut)" letterSpacing="1">ct</text>
      </svg>
      <span className="num text-[9.5px] text-mut">{label} · A4-Referenz ±50 ct</span>
    </div>
  );
}
