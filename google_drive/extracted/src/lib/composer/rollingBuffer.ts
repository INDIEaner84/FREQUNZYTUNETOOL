/**
 * MUSCAL Composer – Paket B1: Rolling MIDI Buffer (Retrospective Capture).
 *
 * Owner-Vision (Composer-Doku §6.2): „musikalisches Gedächtnis" –
 * der Nutzer spielt eine Idee, OHNE Record gestartet zu haben, und
 * sichert sie nachträglich per Keep.
 *
 * Design:
 *   • push() wird IMMER aufgerufen (andere Pfad als das A1-Recording),
 *     auch ohne laufende Aufnahme; O(1) amortisiert.
 *   • Fenster + Kapazität begrenzen den Speicher (Default 30 s / 4096).
 *   • keepLastMs() liefert Take-Events relativ zum frühesten Event des
 *     Ausschnitts (at = 0 am Fensteranfang) – der Aufrufer wickelt sie
 *     mit createTake() weiter (Loop-Wrap/Quantize wie gewohnt).
 *   • Kein Audio im Pfad, keine Timing-Schicht – nur Event-Zeiten.
 */

import type { MidiRecordEvent } from "./midiRecording";

interface BufferedNote {
  note: number;
  vel: number;
  wallMs: number;
}

export interface RollingBufferOptions {
  /** Maximale Eventanzahl (Default 4096 ≫ 30 s bei auch 130 Noten/s). */
  capacity?: number;
  /** Fenster in ms – ältere Events fallen raus (Default 30 s). */
  windowMs?: number;
}

export class RollingMidiBuffer {
  private ring: BufferedNote[] = [];
  private readonly capacity: number;
  private readonly windowMs: number;

  constructor(opts: RollingBufferOptions = {}) {
    this.capacity = Math.max(1, opts.capacity ?? 4096);
    this.windowMs = Math.max(100, opts.windowMs ?? 30_000);
  }

  /** Notiz mit absoluter Zeit ablegen (performance.now als wallMs). */
  push(note: number, vel: number, wallMs: number): void {
    this.ring.push({ note, vel, wallMs });
    const cutoff = wallMs - this.windowMs;
    let drop = 0;
    while (drop < this.ring.length && this.ring[drop].wallMs < cutoff) drop++;
    if (drop > 0) this.ring.splice(0, drop);
    while (this.ring.length > this.capacity) this.ring.shift();
  }

  get size(): number {
    return this.ring.length;
  }

  /**
   * Letzte `ms` Millisekunden sichern (Retro-Keep).
   * Events relativ zum frühesten Event des Ausschnitts (at = 0).
   * Leeres Fenster → [].
   */
  keepLastMs(ms: number, nowMs: number): MidiRecordEvent[] {
    const cutoff = nowMs - ms;
    const slice = this.ring.filter((e) => e.wallMs >= cutoff);
    if (slice.length === 0) return [];
    const t0 = slice[0].wallMs;
    return slice.map((e) => ({ note: e.note, vel: e.vel, at: e.wallMs - t0 }));
  }

  clear(): void {
    this.ring = [];
  }
}
