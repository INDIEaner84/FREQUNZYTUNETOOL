/**
 * QA: Echter App-Boot in jsdom (weiße-Seite-Nachweis für MUSCAL/JAM).
 * Rendert die echte App in ein leeres #root und prüft, dass React
 * tatsächlich Inhalte erzeugt und kein ErrorBoundary-Fehler auftritt.
 */
import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";

describe("Boot-Test MUSCAL/JAM (jsdom)", () => {
  it("rendert die App ohne weiße Seite und ohne ErrorBoundary-Fehler", async () => {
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

    const { default: App } = await import("../../App");
    const { createRoot } = await import("react-dom/client");
    const React = await import("react");

    const host = w.document.getElementById("root");
    expect(host).toBeTruthy();
    const root = createRoot(host as unknown as Element);
    root.render(React.createElement(App));
    await new Promise((r) => setTimeout(r, 400));

    const el = host as unknown as Element;
    const html = el.innerHTML;
    expect(html.length).toBeGreaterThan(500);
    expect(el.textContent).not.toContain("Unerwarteter Anwendungsfehler");
    // Kern-UI der MUSCAL-App erwartet
    expect(html.length).toBeGreaterThan(0);
    root.unmount();
    dom.window.close();
  }, 20000);
});
