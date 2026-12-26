/**
 * P4 „Nachspielen“ (MUSCAL-Ecosystem-Audit §6): PracticePassage –
 * Übergang/Abschnitt als Passage wählen und wiederholen.
 *
 * Reine Logik (kein DOM/kein Audio) – die Engine-Wirkung übernimmt
 * liveDj (freie Loop-Region aus P3, setTrackRate, setFaderGain).
 * KI-frei, keine Erfindungen: Zählung/Tempo/Rampe sind deterministisch.
 */

/** Repräsentiert die im Deck gewählte Passage. */
export interface PracticePassage {
  fromSec: number;
  toSec: number;
}

/** Gültige Passage prüfen (mind. 0.1 s, Reihenfolge egal). */
export function normalizePassage(p: PracticePassage): PracticePassage | null {
  const lo = Math.max(0, Math.min(p.fromSec, p.toSec));
  const hi = Math.max(p.fromSec, p.toSec);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo < 0.1) return null;
  return { fromSec: lo, toSec: hi };
}

/**
 * Umlauf-Erkennung: Vorherige Position war (fast) am Ende der Passage,
 * die neue deutlich näher am Anfang → eine Wiederholung.
 */
export function detectLoopWrap(
  prevSec: number,
  curSec: number,
  passage: PracticePassage,
): boolean {
  const p = normalizePassage(passage);
  if (!p) return false;
  const half = Math.max(0.5, (p.toSec - p.fromSec) * 0.5);
  const wasInside = prevSec >= p.fromSec && prevSec <= p.toSec + 0.5;
  // Landet der Sprung (nahe) am Passagen-Anfang → Loop-Umlauf;
  // ein Seek irgendwo außerhalb zählt nicht.
  return wasInside
    && curSec < prevSec - half
    && curSec >= p.fromSec - 0.5;
}

/**
 * Tempo-Rampe: Startet langsam und steigt pro Wiederholung um `step`
 * bis `cap`. Ohne Rampe immer 1.0 (normales Tempo).
 */
export function nextRampRate(
  wrapCount: number,
  enabled: boolean,
  startRate = 0.8,
  step = 0.05,
  cap = 1,
): number {
  if (!enabled) return cap;
  if (!Number.isFinite(startRate) || startRate <= 0) return cap;
  const r = startRate + step * Math.max(0, wrapCount);
  return Math.min(cap, Math.round(r * 100) / 100);
}

/**
 * Auto-Fade: Ab `stopAfterWraps` Wiederholungen wird die Stufe pro
 * Tick um `step` gesenkt (1 → 0). Vorher: 1 (kein Fade).
 */
export function fadeLevel(
  wrapCount: number,
  stopAfterWraps: number | null,
  step = 0.1,
): number {
  if (stopAfterWraps == null || stopAfterWraps <= 0 || wrapCount < stopAfterWraps) {
    return 1;
  }
  const over = wrapCount - stopAfterWraps + 1;
  return Math.max(0, Math.round((1 - over * Math.max(0.01, step)) * 100) / 100);
}

/** Default-Passage: erste Section, sonst die ersten 16 s (oder 0..duration). */
export function defaultPassage(
  sections: readonly { startSec: number; endSec: number }[],
  durationSec: number,
): PracticePassage {
  const first = sections[0];
  if (first && normalizePassage({ fromSec: first.startSec, toSec: first.endSec })) {
    return { fromSec: first.startSec, toSec: first.endSec };
  }
  const to = Math.min(durationSec > 0 ? durationSec : 16, 16);
  return { fromSec: 0, toSec: Math.max(0.1, to) };
}
