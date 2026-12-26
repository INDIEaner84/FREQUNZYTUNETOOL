/**
 * Render-Smoke-Test über ALLE Seiten – Absicherung der Strang-Zusammenführung.
 *
 * Der Merge hat 86 neue Module und ein Dutzend Seiten aus dem Vergleichsstand
 * übernommen. `pages.render.test.ts` prüft nur die zwei Seiten mit den
 * jüngsten Änderungen; hier wird jede Seite einmal gemountet, damit ein
 * kaputter Import, ein fehlender Store-Export oder ein Renderfehler in einer
 * der übernommenen Ansichten sofort auffällt (statt erst im Browser).
 *
 * Ehrliche Grenze: jsdom ohne Canvas-2D, ohne Web-Audio-Ausgabe, ohne
 * echte Dateien. Geprüft wird „die Seite baut sich auf und wirft nicht“,
 * nicht Klang, Layout oder Hardware.
 */
import type React from "react";
import { describe, expect, it } from "vitest";
import { installFakeAudio } from "./support/fakeAudio";
import { renderPage, setupDom } from "./support/domHarness";

const PAGES: { name: string; load: () => Promise<{ default: React.ComponentType }> }[] = [
  { name: "Studio", load: () => import("../../pages/Studio") },
  { name: "Analysis", load: () => import("../../pages/Analysis") },
  { name: "MusicPage", load: () => import("../../pages/MusicPage") },
  { name: "TuningBrainwave", load: () => import("../../pages/TuningBrainwave") },
  { name: "Mastering", load: () => import("../../pages/Mastering") },
  { name: "Reference", load: () => import("../../pages/Reference") },
  { name: "PlaylistDj", load: () => import("../../pages/PlaylistDj") },
  { name: "Presets", load: () => import("../../pages/Presets") },
  { name: "Projects", load: () => import("../../pages/Projects") },
  { name: "Settings", load: () => import("../../pages/Settings") },
  { name: "HelpCenter", load: () => import("../../pages/HelpCenter") },
  { name: "Capture", load: () => import("../../pages/Capture") },
  { name: "CreativeMode", load: () => import("../../pages/CreativeMode") },
  { name: "PracticeRoom", load: () => import("../../pages/PracticeRoom") },
  { name: "Academy", load: () => import("../../pages/Academy") },
  { name: "PianoRoll", load: () => import("../../pages/PianoRoll") },
  { name: "PartyMode", load: () => import("../../pages/PartyMode") },
  { name: "JamMachine", load: () => import("../../ui/JamMachine") },
];

describe("Alle Seiten rendern ohne Absturz (Merge-Abnahme)", () => {
  for (const page of PAGES) {
    it(`rendert ${page.name}`, async () => {
      setupDom();
      installFakeAudio();
      const rendered = await renderPage(page.load, 400);
      try {
        // Kleine Seiten („kein Track geladen“) liegen bei ~480 Zeichen; alles
        // unter 200 hieße: nur ein leeres Fragment wurde gerendert.
        expect(rendered.host.innerHTML.length, `${page.name}: leeres DOM`).toBeGreaterThan(200);
        const text = rendered.text();
        expect(text, `${page.name}: Fehlergrenze ausgelöst`).not.toContain("Unerwarteter Anwendungsfehler");
        expect(text, `${page.name}: React-Fehlertext`).not.toMatch(/Cannot read|is not a function|undefined is not/);
      } finally {
        rendered.cleanup();
      }
    }, 25000);
  }
});
