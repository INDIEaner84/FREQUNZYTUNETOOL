// @vitest-environment node
/**
 * THEME-MATRIX (AUFGABE 2, T2 aus dem Ledger) – rechnerische
 * WCAG-2.1-Kontrastmessung für ALLE 12 Themes, direkt aus den
 * Token-Quelldateien (theme-tokens.css = Engine, index.css = Klassik +
 * noir-Default). Kein Browser nötig: die Messung ist deterministisch
 * und reproduzierbar; sie ersetzt NICHT die visuelle Abnahme (siehe
 * docs/THEME_ABNAHME_2026-12-16.md), liefert aber echte Zahlen statt
 * Behauptungen.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { THEMES } from "@/ui/theme";

const ENGINE = [
  "retro-lcd", "amber-studio", "cyber-synth", "analog-pro", "vintage-hifi", "minimal-oled",
  "dusty-analog", "vintage-broadcast", "tape-decay", "analog-labor", "industrial-audio", "forgotten-90s",
  "valve-glow", "flip-clock",
];

function css(file: string): string {
  return readFileSync(join(process.cwd(), "src", file), "utf8");
}

function blockOf(id: string): string {
  if (id === "noir") {
    const m = css("index.css").match(/@theme\s*\{([\s\S]*?)\}/);
    if (!m) throw new Error("kein @theme-Default-Block (noir)");
    return m[1];
  }
  const file = ENGINE.includes(id) ? "theme-tokens.css" : "index.css";
  const m = css(file).match(new RegExp(`\\[data-theme="${id}"\\]\\s*\\{([\\s\\S]*?)\\}`));
  if (!m) throw new Error(`kein [data-theme="${id}"]-Block in ${file}`);
  return m[1];
}

function token(block: string, name: string): string | null {
  const m = block.match(new RegExp(`${name}:\\s*([^;]+);`));
  return m ? m[1].trim() : null;
}

function rootVstToken(name: string): string | null {
  const m = css("index.css").match(/:root\s*\{([\s\S]*?)\}/);
  return m ? token(m[1], name) : null;
}

/** sRGB → relative luminance (WCAG 2.1). */
function luminance(hex: string): number {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (h.length === 8) h = h.slice(0, 6);
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = ch.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

interface Row {
  id: string;
  lcd: number;
  ink: number;
  mut: number;
  dim: number;
  amber: number;
}

function measure(): Row[] {
  return THEMES.map(({ id }) => {
    const b = blockOf(id);
    const isEngine = ENGINE.includes(id);
    const lcdFg = isEngine ? token(b, "--vst-lcd-fg") : rootVstToken("--vst-lcd-fg");
    const lcdBg = isEngine ? token(b, "--vst-lcd-bg") : rootVstToken("--vst-lcd-bg");
    const pair = (fg: string | null, bg: string | null): number => {
      if (!fg || !bg || !/^#[0-9a-fA-F]{3,8}$/.test(fg) || !/^#[0-9a-fA-F]{3,8}$/.test(bg)) {
        throw new Error(`${id}: ungültiges Farbpaar fg=${fg} bg=${bg}`);
      }
      return contrast(fg, bg);
    };
    return {
      id,
      lcd: pair(lcdFg, lcdBg),
      ink: pair(token(b, "--color-ink"), token(b, "--color-bg")),
      mut: pair(token(b, "--color-mut"), token(b, "--color-bg")),
      dim: pair(token(b, "--color-dim"), token(b, "--color-bg")),
      amber: pair(token(b, "--color-amber"), token(b, "--color-bg")),
    };
  });
}

describe("Theme-Matrix – WCAG-2.1-Kontrast (rechnerisch, alle 20 Themes)", () => {
  const rows = measure();

  it("hat alle 20 Themes aus THEMES vermessen (14 Engine + 5 Klassik + noir-Default)", () => {
    expect(rows).toHaveLength(20);
    expect(THEMES).toHaveLength(20);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(20);
  });

  it("LCD-Schrift auf LCD-Grund: ≥ 4,5:1 (AA) – Sollwert AAA ≥ 7:1", () => {
    for (const r of rows) {
      expect(r.lcd, `LCD-Kontrast ${r.id} = ${r.lcd.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
      expect(r.lcd, `LCD-Kontrast ${r.id} sollte AAA erreichen`).toBeGreaterThanOrEqual(7);
    }
  });

  it("Fließtext --color-ink auf --color-bg: ≥ 4,5:1 (AA)", () => {
    for (const r of rows) {
      expect(r.ink, `ink ${r.id} = ${r.ink.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("Sekundärtext --color-mut auf --color-bg: ≥ 4,5:1 (AA)", () => {
    for (const r of rows) {
      expect(r.mut, `mut ${r.id} = ${r.mut.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("Dezenttext --color-dim auf --color-bg: ≥ 3,0:1 (AA Large; bewusste Nebeninfo-Stufe)", () => {
    for (const r of rows) {
      expect(r.dim, `dim ${r.id} = ${r.dim.toFixed(2)}`).toBeGreaterThanOrEqual(3);
    }
    // Bekannter Befund (dokumentiert in THEME_ABNAHME): dim erreicht AA-NORMAL
    // nicht durchgängig – deshalb AA-Large als Gate; mindestens ein Theme muss
    // AA-normal erreichen (Referenzwert der Matrix).
    const atNormal = rows.filter((r) => r.dim >= 4.5);
    expect(atNormal.length, "mindestens ein Theme mit AA-normalem dim (Referenz)").toBeGreaterThanOrEqual(1);
  });

  it("Akzent --color-amber auf --color-bg: ≥ 3,0:1 (AA Large) – light-Theme ist knapp", () => {
    for (const r of rows) {
      expect(r.amber, `amber ${r.id} = ${r.amber.toFixed(2)}`).toBeGreaterThanOrEqual(3);
    }
    const light = rows.find((r) => r.id === "light")!;
    // Dokumentierter Befund: light amber = 3.37 (nur AA-Large, keine Kleinschrift).
    expect(light.amber).toBeGreaterThanOrEqual(3);
    expect(light.amber).toBeLessThan(4.5);
  });

  it("vollständige Messtabelle (nachvollziehbar im Testlog)", () => {
    const table = rows
      .map((r) =>
        `${r.id.padEnd(13)} LCD ${r.lcd.toFixed(2).padStart(6)} · ink ${r.ink.toFixed(2).padStart(6)} · mut ${r.mut.toFixed(2).padStart(5)} · dim ${r.dim.toFixed(2).padStart(5)} · amber ${r.amber.toFixed(2).padStart(5)}`)
      .join("\n");
    // eslint-disable-next-line no-console
    console.log("\nWCAG-2.1-Messung (Contrast Ratio, alle 20 Themes):\n" + table + "\n");
    expect(rows).toHaveLength(20);
    const worst = Math.min(...rows.map((r) => Math.min(r.lcd, r.ink, r.mut)));
    expect(worst, "schlechtester AA-normal-Wert (lcd/ink/mut)").toBeGreaterThanOrEqual(4.5);
  });
});
