/**
 * Canvas kann CSS-Variablen (`var(--color-amber)`) NICHT parsen:
 *  - `ctx.fillStyle = "var(...)"` wird still ignoriert (Falschfarbe),
 *  - `gradient.addColorStop(0, "var(...)")` wirft `SyntaxError` und reißt die React-App mit.
 * Daher werden alle Farben, die in Canvas-Kontexte gehen, hier vorab zu konkreten Werten aufgelöst.
 */

const FALLBACKS: Record<string, string> = {
  "--color-amber": "#ffb454",
  "--color-amber2": "#d98f2e",
  "--color-teal": "#3bd6c6",
  "--color-grn": "#46d68c",
  "--color-rd": "#ff6161",
  "--color-blu": "#5aa7ff",
  "--color-ink": "#e8edf4",
  "--color-mut": "#8d99ab",
  "--color-dim": "#5c6778",
  "--color-line": "#2a3342",
  "--color-line2": "#37424f",
  "--color-bg": "#0e1116",
  "--color-panel": "#151a22",
  "--color-panel2": "#1a212c",
  "--color-panel3": "#212a37",
};

/** Liest eine CSS-Variable aus dem DOM; null, wenn kein DOM oder die Variable nicht gesetzt ist. */
function readCssVar(name: string): string | null {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return null;
  // Theme-Tokens liegen inline auf <html> und #root (siehe applyTheme) – beide abfragen.
  const el = document.getElementById("root") ?? document.documentElement;
  const v = getComputedStyle(el).getPropertyValue(name).trim()
    || getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || null;
}

/**
 * Löst eine Farbe für den Canvas-Kontext auf:
 *  - `var(--x)` → konkreter Theme-Wert (Hex)
 *  - `var(--x, fallback)` → Theme-Wert oder Fallback
 *  - andere Strings (Hex, rgb/rgba, hsl, color-mix …) bleiben unverändert.
 */
export function resolveCanvasColor(color: string | undefined | null, fallback = "#ffb454"): string {
  if (!color) return fallback;
  const c = color.trim();
  if (!c) return fallback;
  const m = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)$/.exec(c);
  if (m) {
    const name = m[1];
    // Reihenfolge: tatsächlicher CSS-Wert → expliziter var()-Fallback → Token-Fallback → Default
    return readCssVar(name) || m[2]?.trim() || FALLBACKS[name] || fallback;
  }
  return c;
}

/** Hex-Farbe mit Alpha versehen; andere Formate unverändert zurückgeben. */
export function withAlpha(color: string, alpha: number): string {
  const resolved = resolveCanvasColor(color);
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(resolved.trim());
  if (m) return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
  if (/^#[0-9a-f]{3}$/i.test(resolved.trim())) {
    const h = resolved.trim().slice(1);
    return `rgba(${parseInt(h[0] + h[0], 16)},${parseInt(h[1] + h[1], 16)},${parseInt(h[2] + h[2], 16)},${alpha})`;
  }
  return resolved;
}
