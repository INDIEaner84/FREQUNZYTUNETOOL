/**
 * Recorder-AudioWorklet für verlustfreie PCM-Taps (Party-Session-Aufnahme & Loop-Station).
 *
 * Das Worklet wird als Blob-URL registriert – es gibt also keinen externen Asset-Pfad.
 * Das ist wichtig für die Single-File-PWA (vite-plugin-singlefile), die nur index.html
 * ausliefert, und für echten Offline-Betrieb.
 *
 * Fällt auf ScriptProcessorNode zurück, wenn AudioWorklet (noch) nicht verfügbar ist.
 */

const PROCESSOR_NAME = "muscal-recorder";

const WORKLET_SOURCE = `
class MuscalRecorderProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const chCount = input.length;
    const len = input[0].length;
    const L = new Float32Array(len);
    const R = new Float32Array(len);
    L.set(input[0]);
    R.set(chCount > 1 ? input[1] : input[0]);
    this.port.postMessage({ L, R }, [L.buffer, R.buffer]);
    return true;
  }
}
registerProcessor("${PROCESSOR_NAME}", MuscalRecorderProcessor);
`;

const registered = new WeakSet<BaseAudioContext>();
const pending = new WeakMap<BaseAudioContext, Promise<boolean>>();

export interface RecorderBlock { L: Float32Array; R: Float32Array }

export interface RecorderTap {
  node: AudioNode;
  sink: GainNode;
  /** trennt Engine-Ausgang, Worklet und Sink sauber */
  disconnect(): void;
}

/**
 * Registriert das Recorder-Worklet einmalig pro AudioContext.
 * @returns true, wenn AudioWorklet verfügbar ist; false → ScriptProcessor-Fallback.
 */
export function ensureRecorderWorklet(ctx: BaseAudioContext): Promise<boolean> {
  if (registered.has(ctx)) return Promise.resolve(true);
  const existing = pending.get(ctx);
  if (existing) return existing;
  const p = (async () => {
    try {
      const worklet = (ctx as AudioContext).audioWorklet;
      if (typeof AudioWorkletNode === "undefined" || !worklet) return false;
      const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "application/javascript" }));
      try {
        await worklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      registered.add(ctx);
      return true;
    } catch {
      return false;
    }
  })();
  pending.set(ctx, p);
  return p;
}

/**
 * Erzeugt einen PCM-Tap, der alle Ausgangsblöcke als {L, R} an `onBlock` meldet.
 * Nutzt AudioWorklet, wenn möglich – sonst ScriptProcessorNode (gleiche Schnittstelle).
 */
export async function createRecorderTap(
  ctx: AudioContext,
  source: AudioNode,
  onBlock: (block: RecorderBlock) => void,
): Promise<RecorderTap> {
  const useWorklet = await ensureRecorderWorklet(ctx);
  const sink = ctx.createGain();
  sink.gain.value = 0;
  let node: AudioNode;
  if (useWorklet) {
    const worklet = new AudioWorkletNode(ctx, PROCESSOR_NAME, {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit",
    });
    worklet.port.onmessage = (ev: MessageEvent<RecorderBlock>) => onBlock(ev.data);
    node = worklet;
  } else {
    const proc = ctx.createScriptProcessor(4096, 2, 2);
    proc.onaudioprocess = (ev) => {
      const inL = ev.inputBuffer.getChannelData(0);
      const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
      onBlock({ L: new Float32Array(inL), R: new Float32Array(inR) });
    };
    node = proc;
  }
  source.connect(node);
  node.connect(sink);
  sink.connect(ctx.destination);
  return {
    node,
    sink,
    disconnect() {
      try {
        if (node instanceof AudioWorkletNode) node.port.onmessage = null;
        source.disconnect(node);
        node.disconnect();
        sink.disconnect();
      } catch { /* bereits getrennt */ }
    },
  };
}
