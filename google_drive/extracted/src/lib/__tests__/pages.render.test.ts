/**
 * Render-Smoke-Test für die Seiten mit den neuesten Änderungen (Einstellungen,
 * Creative Mode). Der Boot-Test prüft nur die Startseite; hier werden die
 * Seiten gemountet, auf denen Cue-Ausgang, Latenz, Drift und MIDI-CC sitzen –
 * ein Renderfehler dort wäre sonst erst im Browser sichtbar.
 */
import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";

async function renderPage(page: "settings" | "creative") {
      const dom = new JSDOM(
        '<!doctype html><html><body><div id="root"></div></body></html>',
        { url: "http://localhost/", pretendToBeVisual: true },
      );
      // jsdom kann kein Canvas rendern. Ein no-op-2D-Kontext verhindert das
      // "Not implemented: HTMLCanvasElement's getContext()"-Rauschen, ohne
      // echte Messungen vorzutäuschen (die Canvas-Pfade prüfen `if (!ctx)`).
      const canvasProto = (dom.window as unknown as {
        HTMLCanvasElement: { prototype: Record<string, unknown> };
      }).HTMLCanvasElement.prototype;
      canvasProto.getContext = () => null;

      const g = globalThis as unknown as Record<string, unknown>;
      const w = dom.window as unknown as Record<string, unknown> & { document: Document };

      // Minimal-Globals (AudioContext lazy; hier nur Sicherheits-Stub)
      class FakeAudioParam {
        value = 1;
        setValueAtTime() { return this; }
        linearRampToValueAtTime() { return this; }
        exponentialRampToValueAtTime() { return this; }
        setTargetAtTime() { return this; }
      }
      class FakeAudioNode {
        connect(n: unknown) { return n; }
        disconnect() {}
        gain = new FakeAudioParam();
        frequency = new FakeAudioParam();
        Q = new FakeAudioParam();
        detune = new FakeAudioParam();
      }
      class FakeAudioContext {
        static readonly sampleRate = 44100;
        currentTime = 0;
        state = "running";
        sampleRate = 44100;
        destination = new FakeAudioNode();
        resume() { return Promise.resolve(); }
        suspend() { return Promise.resolve(); }
        close() { return Promise.resolve(); }
        createGain() { return new FakeAudioNode(); }
        createBiquadFilter() { return new FakeAudioNode(); }
        createOscillator() {
          const n = new FakeAudioNode() as FakeAudioNode & { start(): void; stop(): void };
          n.start = () => {}; n.stop = () => {}; return n;
        }
        createAnalyser() {
          const n = new FakeAudioNode() as FakeAudioNode & Record<string, unknown>;
          n.fftSize = 2048; n.frequencyBinCount = 1024;
          n.getByteFrequencyData = () => {}; n.getFloatTimeDomainData = () => {};
          return n;
        }
        createBufferSource() {
          const n = new FakeAudioNode() as FakeAudioNode & Record<string, unknown>;
          n.buffer = null; n.start = () => {}; n.stop = () => {};
          return n;
        }
        createBuffer(c: number, len: number, sr: number) {
          return { numberOfChannels: c, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len) };
        }
        createWaveShaper() { return new FakeAudioNode(); }
        createDelay() { return new FakeAudioNode(); }
        createDynamicsCompressor() { return new FakeAudioNode(); }
        createStereoPanner() { return new FakeAudioNode(); }
        createConvolver() { return new FakeAudioNode(); }
        createScriptProcessor() { return new FakeAudioNode(); }
        createChannelSplitter() { return new FakeAudioNode(); }
        createChannelMerger() { return new FakeAudioNode(); }
        decodeAudioData() { return Promise.reject(new Error("nicht verfügbar in jsdom")); }
      }

      g.window = w;
      g.document = w.document;
      Object.defineProperty(globalThis, "navigator", { value: w.navigator, configurable: true });
      g.HTMLElement = w.HTMLElement;
      g.HTMLCanvasElement = w.HTMLCanvasElement;
      g.HTMLInputElement = w.HTMLInputElement;
      g.HTMLAudioElement = w.HTMLAudioElement;
      g.Element = w.Element;
      g.Node = w.Node;
      g.Event = w.Event;
      g.CustomEvent = w.CustomEvent;
      g.MouseEvent = w.MouseEvent;
      g.KeyboardEvent = w.KeyboardEvent;
      g.PointerEvent = w.MouseEvent;
      g.localStorage = w.localStorage;
      g.sessionStorage = w.sessionStorage;
      g.requestAnimationFrame = (w.requestAnimationFrame as typeof requestAnimationFrame)?.bind(w)
        ?? ((cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 16) as unknown as number);
      g.cancelAnimationFrame = (w.cancelAnimationFrame as typeof cancelAnimationFrame)?.bind(w)
        ?? ((id: number) => clearTimeout(id));
      g.getComputedStyle = (w.getComputedStyle as typeof getComputedStyle).bind(w);
      g.devicePixelRatio = 1;
      g.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
      g.webkitAudioContext = FakeAudioContext as unknown as typeof AudioContext;
      g.Worker = class {
        postMessage() {}
        terminate() {}
        addEventListener() {}
        removeEventListener() {}
      } as unknown as typeof Worker;

  const { default: Page } = page === "settings"
    ? await import("../../pages/Settings")
    : await import("../../pages/CreativeMode");
  const { createRoot } = await import("react-dom/client");
  const React = await import("react");

  const host = w.document.getElementById("root");
  if (!host) throw new Error("kein #root");
  const root = createRoot(host as unknown as Element);
  root.render(React.createElement(Page));
  await new Promise((r) => setTimeout(r, 400));
  const el = host as unknown as Element;
  const result = {
    html: el.innerHTML,
    text: el.textContent ?? "",
    unmount: () => { root.unmount(); dom.window.close(); },
  };
  return result;
}

describe("Seiten-Render (jsdom)", () => {
  it("rendert die Einstellungen ohne Absturz (Cue-Ausgang, Latenz, Split-Cue)", async () => {
    const r = await renderPage("settings");
    try {
      expect(r.html.length).toBeGreaterThan(2000);
      expect(r.text).not.toContain("Unerwarteter Anwendungsfehler");
      // Die neuen Blöcke müssen tatsächlich im DOM stehen
      // Sprache hängt an localStorage; beide Fassungen sind gültig.
      expect(
        r.text.includes("Latenz des Ausgabepfads") || r.text.includes("Output path latency"),
      ).toBe(true);
      expect(
        r.text.includes("Split-Cue") || r.text.includes("Split cue"),
      ).toBe(true);
    } finally {
      r.unmount();
    }
  }, 20000);

  it("rendert den Creative Mode ohne Absturz (MIDI-CC-Zuordnung)", async () => {
    const r = await renderPage("creative");
    try {
      expect(r.html.length).toBeGreaterThan(2000);
      expect(r.text).not.toContain("Unerwarteter Anwendungsfehler");
      expect(
        r.text.includes("MIDI-CC-Zuordnung") || r.text.includes("MIDI CC mapping"),
      ).toBe(true);
    } finally {
      r.unmount();
    }
  }, 20000);
});
