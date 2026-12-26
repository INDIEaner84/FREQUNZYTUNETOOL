/**
 * Ausgabegeräte & Cue-Weg (Kopfhörer-Vorabhören) – ehrlich auf Browser-Mittel beschränkt.
 *
 * Was in Standard-Browsern geht:
 *  - Auswahl des Hauptausgangs über `AudioContext.setSinkId` (Chromium/Firefox).
 *  - Ein **zweiter** AudioContext für den Cue-Weg, dem ein eigenes Gerät zugewiesen
 *    wird. Die Brücke zwischen beiden Kontexten läuft über `MediaStreamAudioDestinationNode`
 *    → `MediaStreamAudioSourceNode` (echter Zweit-Ausgang, kein Trick).
 *
 * Was nicht geht (und deshalb nie behauptet wird):
 *  - ASIO / CoreAudio / JACK (native Treiber, nur über Desktop-Wrapper).
 *  - Sample-genaue Latenzkompensation zwischen zwei AudioContexts.
 */

import { driftPpm } from "./latency";

export interface OutputDevice {
  deviceId: string;
  label: string;
}

/** Ist die Ausgabegeräte-Wahl im aktuellen Browser grundsätzlich möglich? */
export function supportsSinkSelection(): boolean {
  return typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype;
}

/** Kann ein zweiter Ausgabeweg (Cue) gebaut werden? */
export function supportsCueOutput(): boolean {
  if (!supportsSinkSelection()) return false;
  if (typeof AudioContext === "undefined") return false;
  if (typeof MediaStream === "undefined") return false;
  // createMediaStreamDestination gibt es nur auf echten AudioContexts
  return "createMediaStreamDestination" in AudioContext.prototype;
}

export type CueBlockCode = "noWebAudio" | "noSinkId" | "noStream";

/**
 * Grund, warum der Cue-Weg nicht verfügbar ist — als *Code*, nicht als Satz:
 * die Übersetzung passiert in der UI über `tr()`, damit auch die Begründung
 * zweisprachig bleibt.
 */
export function cueBlockCode(): CueBlockCode | null {
  if (typeof AudioContext === "undefined") return "noWebAudio";
  if (!("setSinkId" in AudioContext.prototype)) return "noSinkId";
  if (!("createMediaStreamDestination" in AudioContext.prototype)) return "noStream";
  return null;
}

/** Listet alle Ausgabegeräte. Labels sind erst nach einer Nutzer-Erlaubnis lesbar. */
export async function listOutputDevices(): Promise<OutputDevice[]> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === "audiooutput")
      .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Audio-Ausgang ${i + 1}` }));
  } catch {
    return [];
  }
}

/** Filtert Cue-Geräte heraus, die identisch mit dem Hauptausgang sind. */
export function cueCandidates(devices: OutputDevice[], mainDeviceId: string): OutputDevice[] {
  return devices.filter((d) => !mainDeviceId || d.deviceId !== mainDeviceId);
}

/**
 * Brücke von einem Knoten des Haupt-Kontexts zu einem zweiten AudioContext mit
 * eigenem Ausgabegerät (Kopfhörer). Wird nur bei Bedarf erzeugt.
 */
export interface CueDeviceEvent {
  kind: "device-change" | "device-lost" | "sink-failed";
  /** Geräte-ID, um die es geht (leer = System-Standard). */
  deviceId: string;
  /** Anzahl der aktuell sichtbaren Ausgabegeräte (nur bei device-change/lost). */
  deviceCount: number;
  message: string;
}

export class CueRouter {
  private mainCtx: AudioContext | null = null;
  private source: AudioNode | null = null;
  private tap: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private cueCtx: AudioContext | null = null;
  private cueSource: MediaStreamAudioSourceNode | null = null;
  private cueGain: GainNode | null = null;
  private deviceId = "";
  private level = 0.8;
  private active = false;
  /** Messpunkte für die Uhren-Drift (Haupt- vs. Cue-Kontext). */
  private driftSamples: { main: number; cue: number; at: number }[] = [];
  /** Meldet Gerätewechsel/-verlust an die App (Toast + Einstellungen). */
  onEvent: ((e: CueDeviceEvent) => void) | null = null;
  private watcherInstalled = false;
  private lastError = "";

  getLastError(): string { return this.lastError; }

  private report(kind: CueDeviceEvent["kind"], deviceId: string, deviceCount: number, message: string): void {
    this.lastError = kind === "device-change" ? this.lastError : message;
    try { this.onEvent?.({ kind, deviceId, deviceCount, message }); } catch { /* Callback darf nichts blockieren */ }
  }

  /**
   * `devicechange` beobachten: Steckt der Kopfhörer nicht mehr, darf die App
   * nicht weiter „Cue aktiv" behaupten. Ohne diesen Listener blieb der Zustand
   * nach Docking/Standby stumm und falsch.
   */
  private installDeviceWatcher(): void {
    if (this.watcherInstalled) return;
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!md || typeof md.addEventListener !== "function") return;
    this.watcherInstalled = true;
    md.addEventListener("devicechange", () => { void this.handleDeviceChange(); });
  }

  /** Prüft nach einem Gerätewechsel, ob das gewählte Cue-Gerät noch existiert. */
  async handleDeviceChange(): Promise<void> {
    const devices = await listOutputDevices();
    const wanted = this.deviceId;
    if (!wanted) {
      this.report("device-change", "", devices.length, "Ausgabegeräte aktualisiert.");
      return;
    }
    if (devices.some((d) => d.deviceId === wanted)) {
      this.report("device-change", wanted, devices.length, "Cue-Gerät weiterhin vorhanden.");
      return;
    }
    // Gewähltes Gerät ist verschwunden: auf System-Standard zurückfallen,
    // aber sichtbar und ohne den Fehler zu verschlucken.
    this.deviceId = "";
    this.resetDrift();
    let fallback = false;
    if (this.active && this.cueCtx) {
      const ext = this.cueCtx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
      if (typeof ext.setSinkId === "function") {
        try { await ext.setSinkId(""); fallback = true; } catch { fallback = false; }
      }
    }
    this.report(
      "device-lost", wanted, devices.length,
      fallback
        ? "Cue-Ausgang verschwunden – auf System-Ausgang zurückgeschaltet."
        : "Cue-Ausgang verschwunden – Vorhören ist deaktiviert, bitte Gerät neu wählen.",
    );
  }

  /** Verbindet den Cue-Bus (z. B. Live-DJ-Deck) mit dem Routing. */
  attach(ctx: AudioContext, source: AudioNode): void {
    if (this.mainCtx === ctx && this.source === source && this.tap) return;
    this.dispose(false);
    this.installDeviceWatcher();
    this.mainCtx = ctx;
    this.source = source;
    const tap = ctx.createGain();
    tap.gain.value = 1;
    const dest = ctx.createMediaStreamDestination();
    source.connect(tap);
    tap.connect(dest);
    this.tap = tap;
    this.streamDest = dest;
  }

  isActive(): boolean { return this.active; }
  getDeviceId(): string { return this.deviceId; }

  /** Schaltet den Cue-Weg ein (zweiten Kontext starten) oder aus. */
  async setEnabled(enabled: boolean): Promise<boolean> {
    if (!enabled) {
      this.active = false;
      this.releaseCueContext();
      return true;
    }
    if (!this.streamDest || typeof AudioContext === "undefined") return false;
    if (!this.cueCtx) {
      this.cueCtx = new AudioContext({ latencyHint: "interactive" });
      this.cueGain = this.cueCtx.createGain();
      this.cueGain.gain.value = this.level;
      this.cueGain.connect(this.cueCtx.destination);
      this.cueSource = this.cueCtx.createMediaStreamSource(this.streamDest.stream);
      this.cueSource.connect(this.cueGain);
    }
    if (this.deviceId) await this.applyDevice(this.deviceId);
    try { await this.cueCtx.resume(); } catch { /* Autoplay-Policy */ }
    this.active = true;
    return true;
  }

  /** Weist dem Cue-Weg ein Ausgabegerät zu (leerer String = System-Standard). */
  async setDevice(deviceId: string): Promise<boolean> {
    this.deviceId = deviceId;
    if (!this.cueCtx) return true; // wird beim Aktivieren angewendet
    return this.applyDevice(deviceId);
  }

  private async applyDevice(deviceId: string): Promise<boolean> {
    if (!this.cueCtx) return false;
    const ext = this.cueCtx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (typeof ext.setSinkId !== "function") return false;
    try {
      await ext.setSinkId(deviceId);
      return true;
    } catch (e) {
      this.report("sink-failed", deviceId, 0, e instanceof Error ? e.message : "setSinkId fehlgeschlagen");
      return false;
    }
  }

  /**
   * Nimmt eine Drift-Probe (höchstens eine pro Sekunde) und liefert die relative
   * Drift der beiden Hardware-Uhren in ppm – null, solange kein belastbares
   * Fenster vorliegt. Die beiden Kontexte sind *nicht* sample-locked; das hier ist
   * die Messung dazu statt einer Behauptung.
   */
  sampleDrift(): number | null {
    if (!this.active || !this.mainCtx || !this.cueCtx) return null;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const last = this.driftSamples[this.driftSamples.length - 1];
    if (!last || now - last.at >= 1000) {
      this.driftSamples.push({ main: this.mainCtx.currentTime, cue: this.cueCtx.currentTime, at: now });
      if (this.driftSamples.length > 120) this.driftSamples.shift();
    }
    return driftPpm(this.driftSamples.map(({ main, cue }) => ({ main, cue })));
  }

  /** Setzt die Drift-Messung zurück (z. B. nach Gerätewechsel). */
  resetDrift(): void { this.driftSamples = []; }

  /** Cue-Lautstärke (0..1) im Kopfhörer. */
  setLevel(level: number): void {
    this.level = Math.max(0, Math.min(1, level));
    if (this.cueGain) this.cueGain.gain.value = this.level;
  }
  getLevel(): number { return this.level; }

  private releaseCueContext(): void {
    try { this.cueSource?.disconnect(); } catch { /* egal */ }
    try { this.cueGain?.disconnect(); } catch { /* egal */ }
    void this.cueCtx?.close().catch(() => undefined);
    this.cueSource = null;
    this.cueGain = null;
    this.cueCtx = null;
  }

  dispose(closeCue = true): void {
    try { this.tap?.disconnect(); } catch { /* egal */ }
    try { this.streamDest?.disconnect(); } catch { /* egal */ }
    this.tap = null;
    this.streamDest = null;
    this.source = null;
    this.mainCtx = null;
    this.active = false;
    if (closeCue) this.releaseCueContext();
  }
}

export const cueRouter = new CueRouter();
