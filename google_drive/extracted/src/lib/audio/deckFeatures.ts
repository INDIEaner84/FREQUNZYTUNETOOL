/**
 * MUSCAL Music Ecosystem – Phase 3: DJ-Pult-Funktionen (reine Logik).
 *
 * Audit §5: Waveform-Zoom, beatgenaues Seeking, Auto-Abschnitte mit
 * Konfidenz. Alles ohne DOM/Engine-Abhängigkeit (testbar); die
 * Heuristiken sind ausdrücklich KEIN ML und werden so benannt.
 */

/** Fenster-Ansicht der Wellenform bei gegebener Zoomstufe (1×–16×). */
export interface WaveformView {
  startSec: number;
  endSec: number;
  zoom: number;
}

/**
 * Playhead-zentriertes Fenster: `duration / zoom` breit, am Rand
 * geclamped. zoom 1 = ganze Wellenform.
 */
export function waveformView(
  durationSec: number,
  positionSec: number,
  zoom: number,
): WaveformView {
  const dur = Math.max(0, durationSec);
  const z = Math.max(1, Math.min(16, Math.round(zoom)));
  const span = dur / z;
  if (dur <= 0 || span >= dur) {
    return { startSec: 0, endSec: dur, zoom: 1 };
  }
  const start = Math.max(0, Math.min(dur - span, positionSec - span / 2));
  return { startSec: start, endSec: start + span, zoom: z };
}

/** Fraktion (0..1) innerhalb der Ansicht → absolute Sekunden (präzises Seeking). */
export function viewSeekSec(view: WaveformView, frac: number): number {
  const f = Math.max(0, Math.min(1, frac));
  return view.startSec + f * (view.endSec - view.startSec);
}

/**
 * Beatgenaues Seeking: runded auf den nächsten Schlag
 * (`60/bpm`, optionaler Grid-Offset). bpm ungültig → unverändert.
 */
export function snapToBeat(sec: number, bpm: number, offsetSec = 0): number {
  if (!(bpm > 0) || !Number.isFinite(sec)) return sec;
  const beatSec = 60 / bpm;
  return offsetSec + Math.round((sec - offsetSec) / beatSec) * beatSec;
}

/**
 * HEURISTische Konfidenz für automatisch erkannte Abschnitte (0..1).
 * Basis 0.55; Energie-Sprung (dB) hebt bis +0.25, Onset-Sprung bis +0.2.
 * KEIN ML, keine Musiktheorie-Behauptung – nur die vorhandenen
 * Metriken aus music.ts (rmsDb/onsetRate), ehrlich als Heuristik.
 */
export function sectionConfidence(
  sec: { rmsDb: number; onsetRate: number },
  prev: { rmsDb: number; onsetRate: number } | null,
): number {
  if (!prev) return 0.55; // erstes Segment ohne Vergleich: Basis
  const energyJump = Math.max(0, sec.rmsDb - prev.rmsDb);
  const onsetJump = prev.onsetRate > 0
    ? Math.max(0, (sec.onsetRate - prev.onsetRate) / prev.onsetRate)
    : sec.onsetRate >= 1 ? 1 : 0;
  const c = 0.55 + Math.min(0.25, energyJump / 12) + Math.min(0.2, onsetJump * 0.4);
  return Math.max(0, Math.min(1, c));
}
