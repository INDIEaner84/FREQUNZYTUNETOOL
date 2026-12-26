/**
 * Render-Smoke-Test für die Seiten mit den neuesten Änderungen (Einstellungen,
 * Creative Mode). Der Boot-Test prüft nur die Startseite; hier werden die
 * Seiten gemountet, auf denen Cue-Ausgang, Latenz, Drift und MIDI-CC sitzen –
 * ein Renderfehler dort wäre sonst erst im Browser sichtbar.
 *
 * Bootstrap kommt aus `support/domHarness` (ein Fenster, ein FakeAudioContext),
 * damit es nur EINE jsdom-Konfiguration gibt.
 */
import { describe, expect, it } from "vitest";
import { installFakeAudio } from "./support/fakeAudio";
import { renderPage, setupDom } from "./support/domHarness";

describe("Seiten-Render (jsdom)", () => {
  it("rendert die Einstellungen ohne Absturz (Cue-Ausgang, Latenz, Split-Cue)", async () => {
    setupDom();
    installFakeAudio();
    const page = await renderPage(() => import("../../pages/Settings"), 400);
    try {
      expect(page.host.innerHTML.length).toBeGreaterThan(2000);
      expect(page.text()).not.toContain("Unerwarteter Anwendungsfehler");
      // Die neuen Blöcke müssen tatsächlich im DOM stehen
      // Sprache hängt an localStorage; beide Fassungen sind gültig.
      expect(page.text()).toMatch(/Latenz des Ausgabepfads|Output path latency/);
      expect(page.text()).toMatch(/Split-Cue|Split cue/);
    } finally {
      page.cleanup();
    }
  }, 20000);

  it("rendert den Creative Mode ohne Absturz (MIDI-CC-Zuordnung)", async () => {
    setupDom();
    installFakeAudio();
    const page = await renderPage(() => import("../../pages/CreativeMode"), 400);
    try {
      expect(page.host.innerHTML.length).toBeGreaterThan(2000);
      expect(page.text()).not.toContain("Unerwarteter Anwendungsfehler");
      expect(page.text()).toMatch(/MIDI-CC-Zuordnung|MIDI CC mapping/);
    } finally {
      page.cleanup();
    }
  }, 20000);
});
