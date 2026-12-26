/**
 * Minimale, aber ehrliche Web-Audio-Attrappe für Node-Tests.
 *
 * Sie ersetzt NICHT die Audio-Engine: sie erlaubt nur, den Graphen aufzubauen
 * und Zustände (Gain-Werte, Loop-Grenzen, Play/Stop) zu beobachten. Pegel-
 * Messungen laufen in den DSP-Tests direkt über die Float32-Daten.
 */

export class FakeAudioParam {
  value: number;
  constructor(value = 0) { this.value = value; }
  setValueAtTime(v: number) { this.value = v; return this; }
  linearRampToValueAtTime(v: number) { this.value = v; return this; }
  exponentialRampToValueAtTime(v: number) { this.value = v; return this; }
  setTargetAtTime(v: number) { this.value = v; return this; }
  cancelScheduledValues(_time?: number) { return this; }
  setValueCurveAtTime(curve: Float32Array | number[], startTime: number, duration: number): void {
    const values = Array.from(curve);
    void startTime; void duration;
    this.value = values[values.length - 1] ?? this.value;
  }

  cancelAndHoldAtTime(time: number): void { this.cancelScheduledValues(time); }

}

export class FakeAudioNode {
  gain = new FakeAudioParam(1);
  frequency = new FakeAudioParam(1000);
  Q = new FakeAudioParam(1);
  detune = new FakeAudioParam(0);
  pan = new FakeAudioParam(0);
  delayTime = new FakeAudioParam(0);
  playbackRate = new FakeAudioParam(1);
  threshold = new FakeAudioParam(-24);
  knee = new FakeAudioParam(30);
  ratio = new FakeAudioParam(12);
  attack = new FakeAudioParam(0.003);
  release = new FakeAudioParam(0.25);
  reduction = 0;
  type = "allpass";
  curve: Float32Array | null = null;
  oversample = "none";
  buffer: unknown = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  onended: (() => void) | null = null;
  fftSize = 2048;
  connected: FakeAudioNode[] = [];

  get frequencyBinCount() { return this.fftSize / 2; }
  connect<T>(node: T): T { if (node instanceof FakeAudioNode) this.connected.push(node); return node; }
  disconnect(): void { this.connected = []; }
  start(): void { /* Zeitsteuerung übernimmt der Test */ }
  stop(): void { this.onended?.(); }
  getByteFrequencyData(arr: Uint8Array) { arr.fill(0); }
  getByteTimeDomainData(arr: Uint8Array) { arr.fill(128); }
  getFloatFrequencyData(arr: Float32Array) { arr.fill(-120); }
  getFloatTimeDomainData(arr: Float32Array) { arr.fill(0); }
}

export class FakeAudioBuffer {
  numberOfChannels: number;
  length: number;
  sampleRate: number;
  private data: Float32Array[];
  constructor(channels: number, length: number, sampleRate: number) {
    this.numberOfChannels = channels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.data = Array.from({ length: channels }, () => new Float32Array(length));
  }
  get duration() { return this.length / this.sampleRate; }
  getChannelData(ch: number): Float32Array { return this.data[ch]; }
  copyToChannel(source: Float32Array, ch: number): void { this.data[ch].set(source.subarray(0, this.length)); }
  copyFromChannel(dest: Float32Array, ch: number): void { dest.set(this.data[ch].subarray(0, dest.length)); }
}

export class FakeAudioContext {
  sampleRate: number;
  /**
   * Echte AudioContexts führen eine eigene Uhr mit. Die Attrappe leitet sie aus
   * `Date.now()` ab – dadurch funktioniert sie auch mit `vi.useFakeTimers()`
   * (wichtig für Übergangs-/Drosselungstests: Position muss mitlaufen).
   */
  get currentTime(): number { return (Date.now() - this.createdAt) / 1000; }
  state: AudioContextState = "running";
  baseLatency = 0.004;
  outputLatency = 0.012;
  destination = new FakeAudioNode();
  audioWorklet = { addModule: async () => undefined };
  /** Wird von `getAudioContext()` gesetzt (Lebenszyklus-Tests). */
  onstatechange: (() => void) | null = null;
  /** Optionales Sink-Routing: Attrappe kann es überschreiben. */
  async setSinkId(_deviceId: string): Promise<void> { /* Standard: erlaubt */ }
  sources: FakeAudioNode[] = [];
  private createdAt = Date.now();

  constructor(opts: { sampleRate?: number; latencyHint?: unknown } = {}) {
    this.sampleRate = opts.sampleRate ?? 44100;
  }

  private tick() { /* Uhr läuft über den Getter */ }

  createGain() { return new FakeAudioNode(); }
  createBiquadFilter() { return new FakeAudioNode(); }
  createDelay(_max?: number) { return new FakeAudioNode(); }
  createDynamicsCompressor() { return new FakeAudioNode(); }
  createAnalyser() { return new FakeAudioNode(); }
  createChannelMerger(_n?: number) { return new FakeAudioNode(); }
  createChannelSplitter(_n?: number) { return new FakeAudioNode(); }
  createConvolver() { return new FakeAudioNode(); }
  createWaveShaper() { return new FakeAudioNode(); }
  createOscillator() { return new FakeAudioNode(); }
  createStereoPanner() { return new FakeAudioNode(); }
  createScriptProcessor?(_a?: number, _b?: number, _c?: number) { return new FakeAudioNode(); }
  createMediaStreamDestination() {
    const node = new FakeAudioNode() as FakeAudioNode & { stream: { id: string } };
    node.stream = { id: `stream-${Math.random().toString(36).slice(2)}` };
    return node;
  }
  createMediaStreamSource(_stream: unknown) { return new FakeAudioNode(); }
  createBuffer(channels: number, length: number, sampleRate: number) {
    return new FakeAudioBuffer(channels, length, sampleRate);
  }
  createBufferSource() {
    const node = new FakeAudioNode();
    this.sources.push(node);
    return node;
  }
  async decodeAudioData(_data: ArrayBuffer): Promise<FakeAudioBuffer> {
    return new FakeAudioBuffer(2, 4410, this.sampleRate);
  }
  async resume() { this.state = "running"; this.tick(); }
  async suspend() { this.state = "suspended"; }
  async close() { this.state = "closed"; }
  addEventListener() { /* no-op */ }
  removeEventListener() { /* no-op */ }
}

/** Setzt die globale AudioContext-Attrappe (einmal pro Testlauf aufrufen). */
export function installFakeAudio(sampleRate = 44100): void {
  const g = globalThis as unknown as Record<string, unknown>;
  class Audio extends FakeAudioContext {
    constructor(opts?: { sampleRate?: number; latencyHint?: unknown }) { super({ ...opts, sampleRate: opts?.sampleRate ?? sampleRate }); }
  }
  g.AudioContext = Audio;
  g.webkitAudioContext = Audio;
}
