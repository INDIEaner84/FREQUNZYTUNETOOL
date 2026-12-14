import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "../../storage";
import { DEFAULT_THEME, THEMES, THEME_IDS, THEME_LIST, isThemeId, resolveTheme, themeCssVars } from "../../themes";

describe("Theme-Engine", () => {
  it("enthält alle 10 Themes inkl. Cyberpunk, Akira, Ghost in the Shell und DJ", () => {
    expect(THEME_IDS.length).toBeGreaterThanOrEqual(10);
    for (const id of ["cyberpunk", "akira", "ghost", "ghosttach", "djbooth"] as const) {
      expect(THEME_LIST.find((t) => t.id === id)).toBeTruthy();
    }
  });

  it("jedes Theme hat vollständige, gültige Farb-Tokens und FX-Flags", () => {
    const hex = /^#[0-9a-f]{6}$/i;
    for (const t of THEME_LIST) {
      expect(t.id).toBe((t.id as string).toLowerCase());
      for (const [k, v] of Object.entries(t.tokens)) {
        expect(hex.test(v), `${t.id}.${k} = ${v}`).toBe(true);
      }
      expect(t.swatch).toHaveLength(4);
      for (const c of t.swatch) expect(hex.test(c)).toBe(true);
      expect(typeof t.fx.scanlines).toBe("boolean");
      expect(["none", "dust", "rain", "hex", "stars"]).toContain(t.fx.particles);
      // Hex-Farben auch in den var-Einträgen gültig
      for (const v of Object.values(t.vars)) expect(hex.test(v) || v.startsWith("rgba(") || v === "0 0.5 0" || v === "0 0 0").toBe(true);
    }
  });

  it("Theme-IDs sind eindeutig und deckungsgleich mit dem Mapping", () => {
    expect(new Set(THEME_LIST.map((t) => t.id)).size).toBe(THEME_LIST.length);
    expect(THEME_LIST.map((t) => t.id)).toEqual([...THEME_IDS]);
    for (const id of THEME_IDS) expect(THEMES[id].id).toBe(id);
  });

  it("Kontrast: Textfarbe (ink) hebt sich vom Hintergrund ab (≥ 7:1)", () => {
    const lum = (h: string) => {
      const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    for (const t of THEME_LIST) {
      const a = lum(t.tokens.ink), b = lum(t.tokens.bg);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      expect(ratio, `${t.id} Kontrast ${ratio.toFixed(1)}`).toBeGreaterThanOrEqual(7);
      // Panel muss sich vom Hintergrund unterscheiden
      expect(lum(t.tokens.panel)).not.toBeCloseTo(lum(t.tokens.bg), 4);
    }
  });

  it("themeCssVars liefert --color-* Tokens und FX-Variablen", () => {
    const v = themeCssVars(THEMES.cyberpunk);
    expect(v["--color-amber"]).toBe("#fcee0a");
    expect(v["--color-teal"]).toBe("#ff2a6d");
    expect(v["--fx"]).toBe("#fcee0a");
    expect(v["--prog-b"]).toBe("#ff2a6d");
  });

  it("resolveTheme akzeptiert IDs und Namen, fällt sonst auf studio zurück", () => {
    expect(resolveTheme("akira")).toBe("akira");
    expect(resolveTheme("AKIRA")).toBe("akira");
    expect(resolveTheme("ghost in the shell – cyberbrain")).toBe("ghost");
    expect(resolveTheme("Matrix – Green Rain")).toBe("matrix");
    expect(resolveTheme("gibt es nicht")).toBe(DEFAULT_THEME);
    expect(resolveTheme(undefined)).toBe("studio");
    expect(isThemeId("cyberpunk")).toBe(true);
    expect(isThemeId("nope")).toBe(false);
  });

  it("Einstellungen persistieren das Theme (Default: studio)", () => {
    expect(DEFAULT_SETTINGS.theme).toBe("studio");
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => store.clear(), length: 0, key: () => null,
    } as Storage;
    saveSettings({ ...DEFAULT_SETTINGS, theme: "ghost" });
    expect(loadSettings().theme).toBe("ghost");
  });
});
