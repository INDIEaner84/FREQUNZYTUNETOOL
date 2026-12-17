/**
 * Studio Generation 3 – Theme- & Motion-System.
 * Liest aktuelle CSS-Tokens live für sämtliche Canvas-Visualisierungen aus
 * und unterstützt 6 kalibrierte Studio-Themes (inkl. Precision Light) ohne Neuladen.
 */
const VAR_MAP: Record<string, string> = {
  bg: "#0b0e14",
  panel: "#121722",
  panel2: "#171e2c",
  panel3: "#1e2738",
  line: "#263147",
  line2: "#34435e",
  ink: "#ebf0f8",
  mut: "#9ba7bd",
  dim: "#68758f",
  amber: "#ffb454",
  amber2: "#e0923a",
  grn: "#46d68c",
  rd: "#ff6161",
  blu: "#5aa7ff",
  teal: "#3bd6c6",
};

let cache: Record<string, string> | null = null;

export function invalidateTheme(): void {
  cache = null;
}

export function tcolor(name: string): string {
  if (typeof document === "undefined") return VAR_MAP[name] ?? "#888888";
  if (!cache) {
    cache = {};
    const cs = getComputedStyle(document.documentElement);
    for (const k of Object.keys(VAR_MAP)) {
      const v = cs.getPropertyValue(`--color-${k}`).trim();
      cache[k] = v || VAR_MAP[k];
    }
  }
  return cache[name] ?? VAR_MAP[name] ?? "#888888";
}

export type ThemeId =
  /* Globale Theme Engine (Design-Tokens: --color-*, --vst-*, --hw-*) */
  | "retro-lcd" | "amber-studio" | "cyber-synth" | "analog-pro" | "vintage-hifi" | "minimal-oled"
  /* Klassische Studio-Themes (weiterhin voll unterstützt) */
  | "noir" | "graphite" | "midnight" | "aurora" | "vinyl" | "light";
export type MotionMode = "auto" | "full" | "reduced";
export type HelpLevel = "beginner" | "advanced" | "engineering";

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  swatch: [string, string, string];
  isLight?: boolean;
}

export const THEMES: ThemeDefinition[] = [
  /* --- Globale Theme Engine (Referenz-Design zuerst) --- */
  { id: "retro-lcd", name: "Retro LCD Green", tagline: "Referenz · Dot-Matrix-Grün & Metallpanel", swatch: ["#17191d", "#83ff9d", "#ffb454"] },
  { id: "amber-studio", name: "Amber Studio", tagline: "Bernstein-LCD · Warmes Studio-Hardware", swatch: ["#191410", "#ffb454", "#ffd27d"] },
  { id: "cyber-synth", name: "Cyber Synth", tagline: "Neon-Cyan & Magenta · Futuristisch", swatch: ["#0a0714", "#4ff0ff", "#ff4fd8"] },
  { id: "analog-pro", name: "Analog Pro", tagline: "Mischpult-Grau · Signal-Orange", swatch: ["#1a1c20", "#a8c7ff", "#ff8a3c"] },
  { id: "vintage-hifi", name: "Vintage Hi-Fi", tagline: "Aluminium & Nussbaum · Warmgelb", swatch: ["#1d1812", "#ffd27d", "#e8b860"] },
  { id: "minimal-oled", name: "Minimal OLED", tagline: "Reines Schwarz · Weiß & Präzision", swatch: ["#000000", "#ffffff", "#e5e5e5"] },
  /* --- Klassische Studio-Themes --- */
  { id: "noir", name: "Studio Noir", tagline: "Tiefes Blauschwarz · Amber & Teal", swatch: ["#0b0e14", "#ffb454", "#3bd6c6"] },
  { id: "graphite", name: "Graphite Pro", tagline: "Tactile Hardware · Gebürstetes Alu & Signal-Amber", swatch: ["#111316", "#ff9f2e", "#94a3b8"] },
  { id: "midnight", name: "Midnight Neon", tagline: "Cyber-Telemetry · Tiefschwarz, Cyan & Gold", swatch: ["#070b12", "#4ff0d2", "#ffd166"] },
  { id: "aurora", name: "Aurora Studio", tagline: "Nordlicht-Smaragd · Polar-Grün & Eisblau", swatch: ["#091316", "#46e6b0", "#68b5ff"] },
  { id: "vinyl", name: "Analog Warm", tagline: "Röhren-Espresso · Honig-Orange & Salbei", swatch: ["#15100a", "#ffab5e", "#8fd0b8"] },
  { id: "light", name: "Precision Light", tagline: "Mastering-Labor Tagmodus · Hoher WCAG-Kontrast", swatch: ["#f3f6fb", "#c96a08", "#0b7a6e"], isLight: true },
];

/** Prüft, ob Animationen reduziert werden sollen (Nutzer-Einstellung oder OS prefers-reduced-motion). */
export function isReducedMotionPreferred(mode: MotionMode = "auto"): boolean {
  if (mode === "reduced") return true;
  if (mode === "full") return false;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
