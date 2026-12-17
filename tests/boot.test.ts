/**
 * QA: Echter App-Boot in jsdom (weiße-Seite-Nachweis).
 * Rendert die echte FREQUNZY-App in ein jsdom-Dokument und prüft,
 * dass React tatsächlich Inhalte erzeugt und kein ErrorBoundary greift.
 */
import { describe, it } from 'node:test'
import * as assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'

describe('Boot-Test FREQUNZY (jsdom)', () => {
  it('rendert die App in ein leeres #root ohne weiße Seite und ohne ErrorBoundary-Fehler', async () => {
    const dom = new JSDOM(
      '<!doctype html><html><body><div id="root"></div></body></html>',
      { url: 'http://localhost/', pretendToBeVisual: true },
    )
    const g = globalThis as Record<string, unknown>
    const w = dom.window as unknown as Record<string, unknown> & { document: Document }
    // Minimal-Globals für React-DOM + App (lazy AudioContext wird gestubbt)
    class FakeAudioParam {
      value = 1
      setValueAtTime() { return this }
      linearRampToValueAtTime() { return this }
      exponentialRampToValueAtTime() { return this }
      setTargetAtTime() { return this }
    }
    class FakeAudioNode {
      connect(n: unknown) { return n }
      disconnect() {}
      gain = new FakeAudioParam()
      frequency = new FakeAudioParam()
      Q = new FakeAudioParam()
      detune = new FakeAudioParam()
    }
    class FakeAudioContext {
      static readonly sampleRate = 44100
      currentTime = 0
      state = 'running'
      sampleRate = 44100
      destination = new FakeAudioNode()
      resume() { return Promise.resolve() }
      suspend() { return Promise.resolve() }
      close() { return Promise.resolve() }
      createGain() { return new FakeAudioNode() }
      createBiquadFilter() { return new FakeAudioNode() }
      createOscillator() { const n = new FakeAudioNode() as unknown as Record<string, unknown>; n.start = () => {}; n.stop = () => {}; return n }
      createAnalyser() { const n = new FakeAudioNode() as unknown as Record<string, unknown>; n.fftSize = 2048; n.frequencyBinCount = 1024; n.getByteFrequencyData = () => {}; n.getFloatTimeDomainData = () => {}; return n }
      createBufferSource() { const n = new FakeAudioNode() as unknown as Record<string, unknown>; n.buffer = null; n.start = () => {}; n.stop = () => {}; return n }
      createBuffer(_c: number, len: number, sr: number) { return { numberOfChannels: _c, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len) } }
      createWaveShaper() { return new FakeAudioNode() }
      createDelay() { return new FakeAudioNode() }
      createDynamicsCompressor() { return new FakeAudioNode() }
      createStereoPanner() { return new FakeAudioNode() }
      createConvolver() { return new FakeAudioNode() }
      createScriptProcessor() { return new FakeAudioNode() }
      decodeAudioData() { return Promise.reject(new Error('nicht verfügbar in jsdom')) }
    }
    g.window = w
    g.document = w.document
    Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true })
    g.HTMLElement = w.HTMLElement
    g.HTMLCanvasElement = w.HTMLCanvasElement
    g.HTMLAudioElement = w.HTMLAudioElement
    g.HTMLInputElement = w.HTMLInputElement
    g.Element = w.Element
    g.Node = w.Node
    g.Event = w.Event
    g.CustomEvent = w.CustomEvent
    g.MouseEvent = w.MouseEvent
    g.KeyboardEvent = w.KeyboardEvent
    g.localStorage = w.localStorage
    g.sessionStorage = w.sessionStorage
    g.requestAnimationFrame = (w.requestAnimationFrame as typeof requestAnimationFrame)?.bind(w) ?? ((cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 16))
    g.cancelAnimationFrame = (w.cancelAnimationFrame as typeof cancelAnimationFrame)?.bind(w) ?? ((id: number) => clearTimeout(id))
    g.getComputedStyle = (w.getComputedStyle as typeof getComputedStyle).bind(w)
    g.devicePixelRatio = 1
    g.AudioContext = FakeAudioContext as unknown as typeof AudioContext
    g.webkitAudioContext = FakeAudioContext as unknown as typeof AudioContext
    g.Worker = class {
      postMessage() {}
      terminate() {}
      addEventListener() {}
      removeEventListener() {}
    } as unknown as typeof Worker

    const { default: App } = await import('../src/App')
    const { createRoot } = await import('react-dom/client')
    const React = await import('react')

    const host = w.document.getElementById('root')
    assert.ok(host, '#root existiert')
    const root = createRoot(host as unknown as Element)
    root.render(React.createElement(App))
    await new Promise((r) => setTimeout(r, 250))

    const html = (host as unknown as Element).innerHTML
    assert.ok(html.length > 500, `App hat gerendert (innerHTML ${html.length} Bytes)`)
    assert.ok(!(host as unknown as Element).textContent?.includes('Unerwarteter Anwendungsfehler'), 'kein ErrorBoundary-Fehler')
    // Erwartete Kern-UI der FREQUNZY-App
    assert.ok(html.includes('FREQUNZY'), 'Titel/Logo ist sichtbar')
    root.unmount()
    dom.window.close()
  })
})
