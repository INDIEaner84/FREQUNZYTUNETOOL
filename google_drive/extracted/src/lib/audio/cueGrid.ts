/**
 * Cue-System, Beatgrid und Beat-/Phrasen-Navigation (Grossauftrag Phase 3 B/C).
 *
 * Reine Rechen- und Zustandslogik, damit sie ohne Audio-Hardware prüfbar ist.
 * Grundsätze:
 *  - Ein Beatgrid gilt nur als verlässlich, wenn BPM plausibel sind UND die
 *    Analyse Vertrauen meldet. Bei unsicherem Grid wird NICHT stillschweigend
 *    quantisiert – der Aufrufer bekommt `snapped: false` plus Grund.
 *  - Cues sind pro Asset (Track) gespeichert, nicht pro Sitzung.
 *  - Alle Sprünge bleiben innerhalb des Tracks; Loop-Grenzen sind geordnet.
 */

export type CueColor = "amber" | "red" | "green" | "blue" | "violet" | "cyan";

export const CUE_COLORS: CueColor[] = ["amber", "red", "green", "blue", "violet", "cyan"];

export interface CuePoint {
  id: string;
  /** 1–8 = Hot Cue, 0 = Memory Cue (nur Sprungmarke, kein Trigger-Slot). */
  slot: number;
  kind: "hot" | "memory";
  timeSec: number;
  label: string;
  color: CueColor;
  createdAt: number;
}

export interface BeatGrid {
  bpm: number;
  /** Zeitpunkt der ersten erkannten Eins (Downbeat). */
  firstBeatSec: number;
  /** 0..1 – Vertrauen der Analyse in BPM/Beatposition. */
  confidence: number;
}

export const BPM_MIN = 40;
export const BPM_MAX = 220;
export const GRID_MIN_CONFIDENCE = 0.35;
export const MAX_HOT_CUES = 8;

/* ---------------- Beatgrid ---------------- */

export function beatDurationSec(bpm: number): number {
  if (!Number.isFinite(bpm) || bpm <= 0) return 0;
  return 60 / bpm;
}

/** Ist das Grid belastbar genug für Quantisierung? */
export function isGridReliable(grid: BeatGrid | null | undefined): grid is BeatGrid {
  if (!grid) return false;
  if (!Number.isFinite(grid.bpm) || grid.bpm < BPM_MIN || grid.bpm > BPM_MAX) return false;
  if (!Number.isFinite(grid.firstBeatSec)) return false;
  return grid.confidence >= GRID_MIN_CONFIDENCE;
}

export function gridStatus(grid: BeatGrid | null | undefined): "verlässlich" | "unsicher" | "fehlt" {
  if (!grid) return "fehlt";
  return isGridReliable(grid) ? "verlässlich" : "unsicher";
}

export interface QuantizeResult {
  timeSec: number;
  snapped: boolean;
  reason?: "kein-grid" | "unsicheres-grid";
}

/** Rastet auf das nächste Beat ein – nur bei belastbarem Grid. */
export function quantizeToBeat(timeSec: number, grid: BeatGrid | null | undefined): QuantizeResult {
  if (!grid) return { timeSec, snapped: false, reason: "kein-grid" };
  if (!isGridReliable(grid)) return { timeSec, snapped: false, reason: "unsicheres-grid" };
  const beat = beatDurationSec(grid.bpm);
  const rel = (timeSec - grid.firstBeatSec) / beat;
  const nearest = Math.round(rel);
  return { timeSec: Math.max(0, grid.firstBeatSec + nearest * beat), snapped: true };
}

/** Beatposition innerhalb eines 4/4-Takts (0 = Downbeat). */
export function beatInBar(timeSec: number, grid: BeatGrid): number | null {
  if (!isGridReliable(grid)) return null;
  const beat = beatDurationSec(grid.bpm);
  const rel = Math.round((timeSec - grid.firstBeatSec) / beat);
  return ((rel % 4) + 4) % 4;
}

export function barIndex(timeSec: number, grid: BeatGrid): number | null {
  if (!isGridReliable(grid)) return null;
  const beat = beatDurationSec(grid.bpm);
  const rel = Math.round((timeSec - grid.firstBeatSec) / beat);
  return Math.floor(rel / 4);
}

/* ---------------- Cues ---------------- */

const clampTime = (t: number, duration: number) =>
  Math.max(0, Math.min(Number.isFinite(duration) && duration > 0 ? duration : Number.MAX_SAFE_INTEGER, t));

export interface CueInput {
  slot?: number;
  kind?: "hot" | "memory";
  timeSec: number;
  label?: string;
  color?: CueColor;
  quantize?: boolean;
}

export interface CueUpdate {
  cues: CuePoint[];
  cue: CuePoint | null;
  replacedSlot: boolean;
  quantized: QuantizeResult;
}

let cueCounter = 0;
const nextCueId = (slot: number) => `cue_${slot}_${Date.now().toString(36)}_${(cueCounter++).toString(36)}`;

/**
 * Setzt einen Hot-/Memory-Cue. Ein belegter Hot-Cue-Slot wird ersetzt (DJ-üblich),
 * ein Memory-Cue wird immer zusätzlich angelegt.
 */
export function setCue(
  cues: CuePoint[],
  input: CueInput,
  grid: BeatGrid | null | undefined,
  duration: number,
  now = Date.now(),
): CueUpdate {
  const kind = input.kind ?? "hot";
  const slot = kind === "memory" ? 0 : clampSlot(input.slot ?? nextFreeSlot(cues));
  const wantQuantize = input.quantize !== false;
  const q = wantQuantize ? quantizeToBeat(input.timeSec, grid) : { timeSec: input.timeSec, snapped: false } as QuantizeResult;
  const timeSec = clampTime(q.timeSec, duration);

  const hotCues = cues.filter((c) => c.kind === "hot");
  const memoryCues = cues.filter((c) => c.kind === "memory");
  const existing = kind === "hot" ? hotCues.find((c) => c.slot === slot) : undefined;

  const cue: CuePoint = {
    id: existing?.id ?? nextCueId(slot),
    slot,
    kind,
    timeSec,
    label: input.label ?? existing?.label ?? defaultLabel(kind, slot, timeSec),
    color: input.color ?? existing?.color ?? CUE_COLORS[(slot - 1 + CUE_COLORS.length) % CUE_COLORS.length],
    createdAt: existing?.createdAt ?? now,
  };

  const nextCues = kind === "hot"
    ? [...hotCues.filter((c) => c.slot !== slot), cue, ...memoryCues].sort(sortCues)
    : [...hotCues, ...memoryCues, cue].sort(sortCues);

  return { cues: nextCues, cue, replacedSlot: Boolean(existing), quantized: q };
}

function sortCues(a: CuePoint, b: CuePoint): number {
  if (a.kind !== b.kind) return a.kind === "hot" ? -1 : 1;
  return a.kind === "hot" ? a.slot - b.slot : a.timeSec - b.timeSec;
}

function clampSlot(slot: number): number {
  if (!Number.isFinite(slot)) return 1;
  return Math.min(MAX_HOT_CUES, Math.max(1, Math.round(slot)));
}

export function nextFreeSlot(cues: CuePoint[]): number {
  for (let slot = 1; slot <= MAX_HOT_CUES; slot++) {
    if (!cues.some((c) => c.kind === "hot" && c.slot === slot)) return slot;
  }
  return 1; // alle belegt → erster Slot wird ersetzt
}

function defaultLabel(kind: "hot" | "memory", slot: number, timeSec: number): string {
  const stamp = `${Math.floor(timeSec / 60)}:${String(Math.floor(timeSec % 60)).padStart(2, "0")}`;
  return kind === "hot" ? `Cue ${slot}` : `Memory ${stamp}`;
}

export function updateCue(
  cues: CuePoint[],
  id: string,
  patch: Partial<Pick<CuePoint, "label" | "color" | "timeSec">>,
  grid?: BeatGrid | null,
  duration = 0,
): CuePoint[] {
  return cues.map((c) => {
    if (c.id !== id) return c;
    const timeSec = patch.timeSec === undefined
      ? c.timeSec
      : clampTime(quantizeToBeat(patch.timeSec, grid).timeSec, duration);
    return { ...c, ...patch, timeSec };
  }).sort(sortCues);
}

export function deleteCue(cues: CuePoint[], id: string): CuePoint[] {
  return cues.filter((c) => c.id !== id);
}

export function cuesAtTime(cues: CuePoint[], timeSec: number, toleranceSec = 0.05): CuePoint[] {
  return cues.filter((c) => Math.abs(c.timeSec - timeSec) <= toleranceSec);
}

/* ---------------- Beat- und Phrasen-Navigation ---------------- */

export interface JumpResult {
  timeSec: number;
  snapped: boolean;
  reason?: "kein-grid" | "unsicheres-grid";
}

/** Beat Jump relativ zur aktuellen Position (negative Werte = rückwärts). */
export function beatJump(
  positionSec: number,
  beats: number,
  grid: BeatGrid | null | undefined,
  duration: number,
): JumpResult {
  if (!grid || !isGridReliable(grid)) {
    return { timeSec: clampTime(positionSec, duration), snapped: false, reason: grid ? "unsicheres-grid" : "kein-grid" };
  }
  const beat = beatDurationSec(grid.bpm);
  const target = positionSec + beats * beat;
  return { timeSec: clampTime(target, duration), snapped: true };
}

/** Phrasensprung: 16 Beats = 4 Takte (Standard-Phrase). */
export function phraseJump(
  positionSec: number,
  grid: BeatGrid | null | undefined,
  duration: number,
  direction: 1 | -1 = 1,
  phraseBeats = 16,
): JumpResult {
  return beatJump(positionSec, direction * phraseBeats, grid, duration);
}

/** Freie Sprungziele für die UI (in Beats). */
export const BEAT_JUMP_SIZES = [0.25, 0.5, 1, 2, 4, 8, 16, 32] as const;

/* ---------------- Loops ---------------- */

export interface LoopRange {
  startSec: number;
  endSec: number;
  beats: number;
  quantized: boolean;
}

/** Erzeugt einen Loop ab `positionSec` mit fester Beat-Länge. */
export function loopAt(
  positionSec: number,
  beats: number,
  grid: BeatGrid | null | undefined,
  duration: number,
): LoopRange | null {
  if (!grid || !isGridReliable(grid) || beats <= 0) return null;
  const beat = beatDurationSec(grid.bpm);
  const start = clampTime(quantizeToBeat(positionSec, grid).timeSec, duration);
  const end = clampTime(start + beats * beat, duration);
  if (end - start < beat * 0.25) return null;
  return { startSec: start, endSec: end, beats, quantized: true };
}

/** Loop-In setzen (quantisiert), Endpunkt bleibt offen. */
export function setLoopIn(
  positionSec: number,
  grid: BeatGrid | null | undefined,
  duration: number,
): { startSec: number; snapped: boolean } {
  const q = quantizeToBeat(positionSec, grid);
  return { startSec: clampTime(q.timeSec, duration), snapped: q.snapped };
}

/** Loop-Out setzen; erbt die Länge des offenen Loops, wenn ein In-Punkt existiert. */
export function setLoopOut(
  startSec: number,
  positionSec: number,
  grid: BeatGrid | null | undefined,
  duration: number,
): LoopRange | null {
  if (!grid || !isGridReliable(grid)) return null;
  const beat = beatDurationSec(grid.bpm);
  const qEnd = clampTime(quantizeToBeat(positionSec, grid).timeSec, duration);
  if (qEnd <= startSec) return null;
  const beats = Math.max(1, Math.round((qEnd - startSec) / beat));
  return { startSec, endSec: clampTime(startSec + beats * beat, duration), beats, quantized: true };
}

/** Loop-Retrigger: Position auf den Loop-Anfang setzen (Loop bleibt aktiv). */
export function retriggerLoop(range: LoopRange | null, active: boolean): { active: boolean; timeSec: number | null } {
  if (!range) return { active: false, timeSec: null };
  return { active: active, timeSec: range.startSec };
}

export function isInsideLoop(range: LoopRange | null, positionSec: number): boolean {
  if (!range) return false;
  return positionSec >= range.startSec && positionSec < range.endSec;
}

/* ---------------- Persistenz (pro Track/Asset) ---------------- */

export const CUE_STORAGE_PREFIX = "muscal.cues.v1";

export function cueStorageKey(trackId: string): string {
  return `${CUE_STORAGE_PREFIX}:${trackId}`;
}

/** Serialisiert Cues robust (nur gültige Einträge, sortiert). */
export function serializeCues(cues: CuePoint[]): string {
  return JSON.stringify(cues.map((c) => ({
    id: c.id, slot: c.slot, kind: c.kind, timeSec: c.timeSec,
    label: c.label, color: c.color, createdAt: c.createdAt,
  })));
}

/** Liest gespeicherte Cues; kaputte Daten ergeben eine leere Liste (kein Rate-Spiel). */
export function parseCues(raw: string | null | undefined): CuePoint[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const out: CuePoint[] = [];
    for (const item of data) {
      if (!item || typeof item !== "object") continue;
      const timeSec = Number((item as CuePoint).timeSec);
      if (!Number.isFinite(timeSec) || timeSec < 0) continue;
      const kind = (item as CuePoint).kind === "memory" ? "memory" : "hot";
      const slot = kind === "hot" ? clampSlot(Number((item as CuePoint).slot)) : 0;
      out.push({
        id: typeof (item as CuePoint).id === "string" ? (item as CuePoint).id : `cue_${slot}_${out.length}`,
        slot,
        kind,
        timeSec,
        label: typeof (item as CuePoint).label === "string" ? (item as CuePoint).label : defaultLabel(kind, slot, timeSec),
        color: CUE_COLORS.includes((item as CuePoint).color) ? (item as CuePoint).color : CUE_COLORS[0],
        createdAt: Number.isFinite((item as CuePoint).createdAt) ? (item as CuePoint).createdAt : 0,
      });
    }
    return out.sort(sortCues);
  } catch {
    return [];
  }
}
