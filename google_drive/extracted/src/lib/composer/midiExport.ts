/**
 * MUSCAL Composer – Paket D2: MIDI-Export (Standard-.mid, Format 1).
 *
 * Owner-Entscheidung (2026-12-21): Exportformat = Standard-MIDI-Datei
 * mit eigenem Mini-Writer – keine zusätzliche Dependency.
 *
 * Aufbau:
 *   MThd (format 1, division = PPQ Ticks/Viertel)
 *   Track 0: Tempoinformation (Microsec pro Viertel)
 *   Track 1..n: Spurname (FF 03) + NoteOn/NoteOff (Kanal 0) + Ende
 * Zeit: Events tragen ms → Ticks über das Projekt-Tempo.
 */

import type { MidiRecordEvent } from "./midiRecording";
import type { ComposerProject, PatternKind } from "./projectModel";

export const PPQ = 480; // Ticks pro Viertelnote

export interface MidiExportTrack {
  name: string;
  events: readonly MidiRecordEvent[];
}

const msToTick = (ms: number, bpm: number): number =>
  Math.max(0, Math.round((ms * bpm * PPQ) / 60000));

/** Variable-Length-Quantity (MIDI-Standard). */
export function writeVlq(value: number): number[] {
  let v = Math.max(0, Math.round(value));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

const ascii = (s: string): number[] => {
  const out: number[] = [];
  for (let i = 0; i < s.length && i < 64; i++) {
    const c = s.charCodeAt(i);
    out.push(c < 128 ? c : 63); // "?" für nicht-ASCII
  }
  return out;
};

function chunk(type: string, data: number[]): number[] {
  const len = data.length;
  return [
    ...ascii(type),
    (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff,
    ...data,
  ];
}

function tempoTrack(bpm: number): number[] {
  const usecPerQuarter = Math.round(60000000 / Math.max(1, bpm));
  const t1 = (usecPerQuarter >> 16) & 0xff;
  const t2 = (usecPerQuarter >> 8) & 0xff;
  const t3 = usecPerQuarter & 0xff;
  // Delta 0 · Meta Tempo (FF 51 03) · Delta 0 · Ende (FF 2F 00)
  return [...writeVlq(0), 0xff, 0x51, 0x03, t1, t2, t3, ...writeVlq(0), 0xff, 0x2f, 0x00];
}

function noteTrack(name: string, events: readonly MidiRecordEvent[], bpm: number): number[] {
  type Timed = { tick: number; status: number; d1: number; d2: number };
  const timed: Timed[] = [];
  for (const e of events) {
    const tick = msToTick(e.at, bpm);
    const note = Math.max(0, Math.min(127, Math.round(e.note)));
    const vel = Math.max(1, Math.min(127, Math.round(e.vel)));
    timed.push({ tick, status: 0x90, d1: note, d2: vel }); // Note On
    timed.push({ tick: tick + Math.max(1, Math.round(PPQ / 4)), status: 0x80, d1: note, d2: 0 }); // Note Off (1/16)
  }
  // Sort: Tick, dann Note Off vor Note On auf demselben Tick
  timed.sort((a, b) => a.tick - b.tick || (a.status === 0x80 ? -1 : 1) - (b.status === 0x80 ? -1 : 1));

  const nameBytes = ascii(name);
  const data: number[] = [
    ...writeVlq(0), 0xff, 0x03, nameBytes.length, ...nameBytes, // Trackname
  ];
  let lastTick = 0;
  for (const t of timed) {
    data.push(...writeVlq(t.tick - lastTick), t.status, t.d1, t.d2);
    lastTick = t.tick;
  }
  data.push(...writeVlq(0), 0xff, 0x2f, 0x00); // Ende der Spur
  return data;
}

/**
 * Baut eine gültige MIDI-Datei (Format 1) aus den Spuren.
 * Ohne Spuren entsteht nur der Tempotrack (ntracks = 1).
 */
export function exportMidi(
  tracks: readonly MidiExportTrack[],
  bpm: number,
): Uint8Array {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const ntracks = tracks.length + 1;
  const header = [
    ...ascii("MThd"), 0x00, 0x00, 0x00, 0x06,
    0x00, 0x01, // format 1
    (ntracks >> 8) & 0xff, ntracks & 0xff,
    (PPQ >> 8) & 0xff, PPQ & 0xff,
  ];
  const chunks: number[] = [...header, ...chunk("MTrk", tempoTrack(safeBpm))];
  for (const t of tracks) {
    chunks.push(...chunk("MTrk", noteTrack(t.name, t.events, safeBpm)));
  }
  return new Uint8Array(chunks); // ArrayBuffer-backed → als BlobPart verwendbar
}

const TRACK_NAMES: Record<PatternKind, string> = {
  drum: "Beat",
  harmony: "Akkorde",
  melody: "Melodie",
  bass: "Bass",
  other: "Sonstiges",
};

/**
 * D2 · Arrangement → Song-Timeline: Sections laufen nacheinander,
 * jedes platzierte Pattern wiederholt sich innerhalb seiner Section
 * (Loop-Wiederholung bis sec.bars, Events an secEnd gekappt).
 * Ein Track pro Spur-Art. Ohne platzierte Slots → null.
 */
export function buildArrangementTracks(
  project: ComposerProject,
): MidiExportTrack[] | null {
  if (project.sections.length === 0) return null;
  const bpm = project.meta.tempo > 0 ? project.meta.tempo : 120;
  const barMs = ((project.meta.timeSigNum / project.meta.timeSigDen) * 4) * (60000 / bpm);

  const byKind = new Map<PatternKind, MidiRecordEvent[]>();
  let placed = 0;
  let cursorMs = 0;

  for (const sec of project.sections) {
    const secEnd = cursorMs + sec.bars * barMs;
    for (const slot of sec.slots) {
      const pat = project.patterns.find((x) => x.id === slot.patternId);
      const version = pat?.versions[slot.versionIdx] ?? pat?.versions[pat.currentVersion];
      if (!pat || !version) continue;
      const loopMs = Math.max(1, version.meta.bars * barMs);
      const repeats = Math.max(1, Math.ceil((sec.bars * barMs) / loopMs));
      const bucket = byKind.get(slot.trackKind) ?? [];
      for (let k = 0; k < repeats; k++) {
        const offset = cursorMs + k * loopMs;
        for (const e of version.events) {
          const at = offset + e.at;
          if (at >= secEnd) continue; // an der Section-Grenze kappen
          bucket.push({ ...e, at });
        }
      }
      byKind.set(slot.trackKind, bucket);
      placed++;
    }
    cursorMs = secEnd;
  }

  if (placed === 0) return null;
  const tracks: MidiExportTrack[] = [];
  for (const [kind, events] of byKind) {
    if (events.length > 0) tracks.push({ name: TRACK_NAMES[kind], events });
  }
  return tracks.length > 0 ? tracks : null;
}

/** Arrangement als Standard-.mid (Format 1) – null, wenn nichts platziert. */
export function exportArrangement(project: ComposerProject): Uint8Array | null {
  const tracks = buildArrangementTracks(project);
  if (!tracks) return null;
  return exportMidi(tracks, project.meta.tempo);
}
