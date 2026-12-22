// @vitest-environment jsdom
/**
 * Global Theme Engine – Struktur-, Persistenz- und Fallback-Tests.
 * Prüft: alle 6 Engine-Themes mit vollständigen Tokens in theme-tokens.css,
 * eindeutige Theme-Definitionen, Persistenz der Auswahl nach „Reload"
 * (localStorage-Roundtrip) und Fallback bei ungültigen Theme-Werten.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from "@/lib/storage";
import { THEMES } from "@/ui/theme";

const ENGINE_THEME_IDS = [
  "retro-lcd", "amber-studio", "cyber-synth", "analog-pro", "vintage-hifi", "minimal-oled",
  "dusty-analog", "vintage-broadcast", "tape-decay", "analog-labor", "industrial-audio", "forgotten-90s",
] as const;

/* Pflicht-Tokens je Theme-Block – decken alle verwalteten Bereiche ab:
   Hintergrund/Panel, LCD, Hardware-Buttons, Fader, LED, Zustände, Radien. */
const REQUIRED_TOKENS = [
  "--color-bg", "--color-panel", "--color-panel2", "--color-line", "--color-ink", "--color-mut",
  "--color-dim", "--color-amber", "--color-grn", "--color-rd", "--color-blu", "--color-teal",
  "--vst-panel-a", "--vst-panel-b", "--vst-lcd-bg", "--vst-lcd-fg", "--vst-lcd-dim", "--vst-amber",
  "--hw-btn-a", "--hw-btn-b", "--hw-btn-primary-a", "--hw-btn-fg",
  "--hw-fader-track", "--hw-fader-thumb-a", "--hw-led-on", "--hw-led-off",
  "--hw-radius-panel", "--hw-radius-sm", "--hw-shadow-panel",
  "--hw-disabled-bg", "--hw-disabled-fg", "--hw-focus", "--hw-transition",
];

function themeBlock(id: string): string {
  const css = readFileSync(join(process.cwd(), "src", "theme-tokens.css"), "utf8");
  const re = new RegExp(`\\[data-theme="${id}"\\]\\s*\\{([\\s\\S]*?)\\}`);
  const m = css.match(re);
  if (!m) throw new Error(`Kein Token-Block für Theme "${id}" in theme-tokens.css`);
  return m[1];
}

describe("Global Theme Engine – Token-Struktur", () => {
  it("alle 6 Engine-Themes sind als Token-Block vorhanden", () => {
    for (const id of ENGINE_THEME_IDS) {
      expect(() => themeBlock(id), `Block fehlt: ${id}`).not.toThrow();
    }
  });

  it.each(ENGINE_THEME_IDS)("Theme %s enthält sämtliche Pflicht-Tokens", (id) => {
    const block = themeBlock(id);
    for (const token of REQUIRED_TOKENS) {
      expect(block, `${id} → ${token}`).toContain(`${token}:`);
    }
    /* LCD-Darstellung: kontrastreiche Schrift über dunklem Grund */
    const fg = block.match(/--vst-lcd-fg:\s*(#[0-9a-fA-F]{3,8})/)?.[1];
    const bg = block.match(/--vst-lcd-bg:\s*(#[0-9a-fA-F]{3,8})/)?.[1];
    expect(fg, `${id}: --vst-lcd-fg`).toBeTruthy();
    expect(bg, `${id}: --vst-lcd-bg`).toBeTruthy();
    expect(fg!.toLowerCase()).not.toBe(bg!.toLowerCase());
  });

  it("THEMES-Definitionen: alle 6 Engine-Themes mit Name, Tagline und Swatch", () => {
    for (const id of ENGINE_THEME_IDS) {
      const def = THEMES.find((t) => t.id === id);
      expect(def, `THEMES-Eintrag fehlt: ${id}`).toBeTruthy();
      expect(def!.name.length).toBeGreaterThan(2);
      expect(def!.tagline.length).toBeGreaterThan(5);
      expect(def!.swatch).toHaveLength(3);
      expect(def!.swatch[0]).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it("Theme-IDs sind eindeutig (kein doppelter Eintrag)", () => {
    const ids = THEMES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(20); // 18 + Long-Run: valve-glow, flip-clock
  });
});

describe("Global Theme Engine – Persistenz & Fallback", () => {
  it("speichert die Theme-Auswahl und stellt sie nach Reload wieder her", () => {
    const s: AppSettings = { ...DEFAULT_SETTINGS, theme: "cyber-synth" };
    saveSettings(s);
    expect(loadSettings().theme).toBe("cyber-synth");

    const s2: AppSettings = { ...DEFAULT_SETTINGS, theme: "vintage-hifi" };
    saveSettings(s2);
    expect(loadSettings().theme).toBe("vintage-hifi");
  });

  it("Fallback: ungültiger Theme-Wert → Standard-Theme (retro-lcd)", () => {
    localStorage.setItem("indieaner.settings.v1", JSON.stringify({ theme: "does-not-exist" }));
    expect(loadSettings().theme).toBe(DEFAULT_SETTINGS.theme);
    expect(loadSettings().theme).toBe("retro-lcd");
  });

  it("Fallback: korrumpiertes JSON → vollständige Defaults", () => {
    localStorage.setItem("indieaner.settings.v1", "{nicht-json");
    const s = loadSettings();
    expect(s.theme).toBe(DEFAULT_SETTINGS.theme);
    expect(s.helpLevel).toBe("beginner");
  });

  it("Legacy-Migration: alter Wert club wird zu midnight", () => {
    localStorage.setItem("indieaner.settings.v1", JSON.stringify({ theme: "club" }));
    expect(loadSettings().theme).toBe("midnight");
  });
});
