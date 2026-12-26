/**
 * Kleiner jsdom-Harness für Verdrahtungstests: rendert echte Seiten mit echter
 * Store-Anbindung und liefert Zugriff auf DOM + Klicks.
 *
 * Bewusst kein Playwright: Es geht um die *Verdrahtung* (Klick → Store →
 * Zustand/Audio-Aufruf), nicht um Pixel, Layout oder echte Audio-Ausgabe.
 * Canvas hat keinen 2D-Kontext (jsdom), die Seiten prüfen das selbst.
 */
import { JSDOM } from "jsdom";
import { FakeAudioContext } from "./fakeAudio";

export interface RenderedPage {
  host: HTMLElement;
  text: () => string;
  buttons: () => HTMLButtonElement[];
  /** Buttons, deren Text zum Muster passt (case-insensitiv). */
  find: (pattern: string | RegExp) => HTMLButtonElement[];
  click: (el: Element) => void;
  input: (selector: string) => HTMLInputElement | null;
  setInput: (el: HTMLInputElement | HTMLTextAreaElement, value: string) => void;
  wait: (ms?: number) => Promise<void>;
  cleanup: () => void;
}

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key(i: number) { return Array.from(this.map.keys())[i] ?? null; }
  get length() { return this.map.size; }
}

const storage = new MemoryStorage();
/** Dateinamen aller Downloads, die im Test ausgelöst wurden (`<a download>`). */
export const downloads: string[] = [];
let sharedDom: JSDOM | null = null;
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(() => resolve(), ms));

/** Ein gemeinsames Fenster für den ganzen Testlauf (React lädt `document` beim Import). */
export function setupDom(): JSDOM {
  if (sharedDom) return sharedDom;
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="root"></div></body></html>',
    { url: "http://localhost/", pretendToBeVisual: true },
  );
  const win = dom.window as unknown as Record<string, unknown> & { document: Document };
  const g = globalThis as unknown as Record<string, unknown>;
  const canvasProto = (win as unknown as { HTMLCanvasElement: { prototype: Record<string, unknown> } })
    .HTMLCanvasElement.prototype;
  canvasProto.getContext = () => null;

  /* Downloads abfangen: `downloadBlob()` (render.ts) erzeugt ein <a download>
   * und klickt es. jsdom navigiert dabei nicht, also protokollieren wir nur –
   * damit ist „Klick → Datei“ nachweisbar, ohne echten Blob-Download. */
  const anchorProto = (win as unknown as { HTMLAnchorElement: { prototype: HTMLAnchorElement } })
    .HTMLAnchorElement.prototype;
  anchorProto.click = function (this: HTMLAnchorElement) { downloads.push(this.download || this.href); };
  (win as unknown as { URL: typeof URL }).URL.createObjectURL = () => "blob:jsdom/test";
  (win as unknown as { URL: typeof URL }).URL.revokeObjectURL = () => { /* noop */ };
  g.URL = win.URL;

  g.window = win;
  g.document = win.document;
  g.localStorage = storage;
  g.sessionStorage = win.sessionStorage;
  for (const key of [
    "HTMLElement", "HTMLCanvasElement", "HTMLInputElement", "HTMLTextAreaElement",
    "HTMLSelectElement", "HTMLAudioElement", "HTMLAnchorElement", "Element", "Node",
    "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "DOMRect", "getComputedStyle",
  ]) {
    g[key] = win[key];
  }
  g.PointerEvent = win.MouseEvent;
  g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 16) as unknown as number;
  g.cancelAnimationFrame = (id: number) => clearTimeout(id);
  g.devicePixelRatio = 1;
  g.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
  g.webkitAudioContext = FakeAudioContext as unknown as typeof AudioContext;
  g.MediaStream = class { } as unknown as typeof MediaStream;
  g.Worker = class {
    postMessage() { /* noop */ }
    terminate() { /* noop */ }
    addEventListener() { /* noop */ }
    removeEventListener() { /* noop */ }
  } as unknown as typeof Worker;
  /* jsdom kennt weder ResizeObserver noch matchMedia – Seiten nutzen beides
   * für Layout-Effekte. Stubs ohne Verhalten, damit die Verdrahtung prüfbar ist. */
  g.ResizeObserver = class {
    observe() { /* noop */ }
    unobserve() { /* noop */ }
    disconnect() { /* noop */ }
  };
  g.IntersectionObserver = class {
    observe() { /* noop */ }
    unobserve() { /* noop */ }
    disconnect() { /* noop */ }
    takeRecords() { return []; }
  };
  const matchMedia = (query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener() { /* noop */ }, removeEventListener() { /* noop */ },
    addListener() { /* noop */ }, removeListener() { /* noop */ }, dispatchEvent() { return false; },
  });
  (win as unknown as { matchMedia: unknown }).matchMedia = matchMedia;
  g.matchMedia = matchMedia;
  sharedDom = dom;
  return dom;
}

export function testStorage(): MemoryStorage {
  return storage;
}

export async function renderPage(
  load: () => Promise<{ default: React.ComponentType }>,
  waitMs = 200,
): Promise<RenderedPage> {
  const dom = setupDom();
  const win = dom.window;
  const React = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { default: Page } = await load();

  const host = win.document.createElement("div");
  win.document.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  root.render(React.createElement(Page));
  await wait(waitMs);

  /* Sichtbarer Text oder aria-label – beides ist Bedienbeschriftung. */
  const matches = (el: HTMLButtonElement, pattern: string | RegExp) => {
    const labels = [
      (el.textContent ?? "").replace(/\s+/g, " ").trim(),
      (el.getAttribute("aria-label") ?? "").trim(),
    ].filter(Boolean);
    return labels.some((label) => typeof pattern === "string"
      ? label.toLowerCase().includes(pattern.toLowerCase())
      : pattern.test(label));
  };

  return {
    host: host as unknown as HTMLElement,
    text: () => (host.textContent ?? "").replace(/\s+/g, " "),
    buttons: () => Array.from(host.querySelectorAll("button")) as HTMLButtonElement[],
    find: (pattern) => (Array.from(host.querySelectorAll("button")) as HTMLButtonElement[]).filter((b) => matches(b, pattern)),
    click: (el) => { (el as unknown as HTMLElement).click(); },
    input: (selector) => host.querySelector(selector) as HTMLInputElement | null,
    setInput: (el, value) => {
      const proto = el instanceof win.HTMLTextAreaElement ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
      el.dispatchEvent(new win.Event("input", { bubbles: true }));
      el.dispatchEvent(new win.Event("change", { bubbles: true }));
    },
    wait: (ms = 80) => wait(ms),
    cleanup: () => {
      try { root.unmount(); } catch { /* bereits weg */ }
      host.remove();
    },
  };
}
