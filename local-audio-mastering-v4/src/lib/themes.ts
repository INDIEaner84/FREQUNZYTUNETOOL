/**
 * MUSCAL Theme-Engine – rein deklarative Skin-Definitionen (keine externen Assets, offline-fähig).
 *
 * Ein Theme setzt:
 *  - 16 Farb-Tokens (die CSS-Variablen, die Tailwind-Utilities wie bg-panel / text-amber nutzen)
 *  - FX-Flags (scanlines, neon, grid, vignette, glitch, crt, aura, motion)
 *  - optionale CSS-Variablen für Effektfarben und Fortschritts-Akzente (--scan, --fx, --prog-a/b)
 *  - typografische Feinheiten (Ecken-Radius, Schrift-Tracking für Displays)
 *
 * Alles ist auch als reine Daten exportiert, damit Tests Themes ohne DOM prüfen können.
 */

export const THEME_IDS = [
  "studio",
  "cyberpunk",
  "neotokyo",
  "akira",
  "ghost",
  "ghosttach",
  "djbooth",
  "synthwave",
  "matrix",
  "ambercrt",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export interface ThemeTokens {
  bg: string;
  panel: string;
  panel2: string;
  panel3: string;
  line: string;
  line2: string;
  ink: string;
  mut: string;
  dim: string;
  amber: string;
  amber2: string;
  grn: string;
  rd: string;
  blu: string;
  teal: string;
}

export interface ThemeFx {
  /** feine horizontale Abtastzeilen über dem ganzen Schirm */
  scanlines: boolean;
  /** Neon-Glow an primären Flächen/Rahmen */
  neon: boolean;
  /** bewegtes Perspektiv-Gitter am unteren Rand */
  grid: boolean;
  /** abgedunkelte Ecken (Röhren-/Linsen-Look) */
  vignette: boolean;
  /** seltene RGB-Split-/Glitch-Störung */
  glitch: boolean;
  /** ruhige CRT-Flimmer-Animation */
  crt: boolean;
  /** langsame Farb-Aura hinter dem Inhalt */
  aura: boolean;
  /** dezent schwebende Partikel (Canvas) */
  particles: "none" | "dust" | "rain" | "hex" | "stars";
  /** Interface-Animationen erlaubt (Achtung: respektiert prefers-reduced-motion) */
  motion: boolean;
}

export interface ThemeDef {
  id: ThemeId;
  name: string;
  tagline: string;
  /** Inspiration / Stichwort für die Auswahl-Karte */
  vibe: string;
  /** Vorschau-Farben für die Theme-Karte [Hintergrund, Panel, Akzent A, Akzent B] */
  swatch: [string, string, string, string];
  tokens: ThemeTokens;
  fx: ThemeFx;
  /** Zusatz-Variablen: --scan, --fx (Aura), --fx2, --prog-a, --prog-b */
  vars: Record<string, string>;
  /** CSS-Selektor-Zusatzanpassungen für das Theme (z. B. Radius) */
  radius?: string;
  /** Klammer für Tailwind: bg-[var(--fx)] etc. */
  dark: boolean;
}

const baseFx: ThemeFx = {
  scanlines: false, neon: false, grid: false, vignette: false, glitch: false,
  crt: false, aura: false, particles: "none", motion: false,
};

export const THEMES: Record<ThemeId, ThemeDef> = {
  studio: {
    id: "studio",
    name: "Studio Konsole",
    tagline: "Der Standard – ruhige Studio-Hardware",
    vibe: "Neutral · aufgeräumt · Standard",
    swatch: ["#0e1116", "#151a22", "#ffb454", "#3bd6c6"],
    tokens: {
      bg: "#0e1116", panel: "#151a22", panel2: "#1a212c", panel3: "#212a37",
      line: "#2a3342", line2: "#37424f", ink: "#e8edf4", mut: "#8d99ab", dim: "#5c6778",
      amber: "#ffb454", amber2: "#d98f2e", grn: "#46d68c", rd: "#ff6161", blu: "#5aa7ff", teal: "#3bd6c6",
    },
    fx: { ...baseFx },
    vars: { "--scan": "0 0 0", "--fx": "#ffb454", "--fx2": "#3bd6c6", "--prog-a": "#ffb454", "--prog-b": "#d98f2e" },
    dark: true,
  },

  cyberpunk: {
    id: "cyberpunk",
    name: "Cyberpunk 2077",
    tagline: "Night City: Neon-Gelb, Magenta, Chrom-Glitch",
    vibe: "Neon · Gelb/Magenta · Störungen",
    swatch: ["#07080b", "#12141a", "#fcee0a", "#ff2a6d"],
    tokens: {
      bg: "#07080b", panel: "#12141a", panel2: "#191c26", panel3: "#222736",
      line: "#2b3142", line2: "#3d4560", ink: "#f2f4ff", mut: "#9aa2c0", dim: "#5f6782",
      amber: "#fcee0a", amber2: "#d4c000", grn: "#00f0ff", rd: "#ff2a6d", blu: "#00e5ff", teal: "#ff2a6d",
    },
    fx: { ...baseFx, scanlines: true, neon: true, glitch: true, vignette: true, motion: true, particles: "dust" },
    vars: {
      "--scan": "0 0.5 0", "--fx": "#fcee0a", "--fx2": "#ff2a6d",
      "--prog-a": "#fcee0a", "--prog-b": "#ff2a6d", "--glow": "rgba(252,238,10,0.35)",
      "--glow2": "rgba(255,42,109,0.35)",
    },
    radius: "0.375rem",
    dark: true,
  },

  neotokyo: {
    id: "neotokyo",
    name: "Neo-Tokyo Chrom",
    tagline: "Kathedrale aus Glas & Licht: Cyan, Violett, Pink",
    vibe: "Futuristisch · Cyan/Violett · Aura",
    swatch: ["#06070f", "#111426", "#5ff4ff", "#c084fc"],
    tokens: {
      bg: "#06070f", panel: "#111426", panel2: "#181c36", panel3: "#22274a",
      line: "#2d3460", line2: "#444c86", ink: "#eef1ff", mut: "#9aa4d0", dim: "#5d6694",
      amber: "#5ff4ff", amber2: "#2fb9d8", grn: "#62ffc8", rd: "#ff5e8a", blu: "#8b7bff", teal: "#ff7ad9",
    },
    fx: { ...baseFx, scanlines: true, neon: true, aura: true, vignette: true, motion: true, particles: "rain" },
    vars: {
      "--scan": "0 0.5 0", "--fx": "#5ff4ff", "--fx2": "#c084fc",
      "--prog-a": "#5ff4ff", "--prog-b": "#c084fc", "--glow": "rgba(95,244,255,0.35)",
      "--glow2": "rgba(192,132,252,0.35)",
    },
    radius: "0.375rem",
    dark: true,
  },

  akira: {
    id: "akira",
    name: "AKIRA – Neo-Tokyo 2019",
    tagline: "Rot, Schwarz, Weiß – Restrained & brutal gut lesbar",
    vibe: "Anime-Klassiker · Rot/Schwarz · Scanlines",
    swatch: ["#0c0a0a", "#181313", "#ff3b30", "#f0e8e0"],
    tokens: {
      bg: "#0c0a0a", panel: "#181313", panel2: "#221b1b", panel3: "#2d2424",
      line: "#3a2c2c", line2: "#554040", ink: "#f4ece4", mut: "#a99c94", dim: "#6c5f58",
      amber: "#ff4a3d", amber2: "#c22e24", grn: "#7fe3a0", rd: "#ff3b30", blu: "#ffcf6b", teal: "#ff8f6b",
    },
    fx: { ...baseFx, scanlines: true, neon: false, vignette: true, crt: true, motion: true, particles: "dust" },
    vars: {
      "--scan": "0 0.5 0", "--fx": "#ff3b30", "--fx2": "#f0e8e0",
      "--prog-a": "#ff4a3d", "--prog-b": "#c22e24", "--glow": "rgba(255,74,61,0.35)",
      "--glow2": "rgba(240,232,224,0.25)",
    },
    radius: "0.25rem",
    dark: true,
  },

  ghost: {
    id: "ghost",
    name: "Ghost in the Shell – Cyberbrain",
    tagline: "Kalte Cyan-Interfaces, tiefes Schiefer, Datenträume",
    vibe: "Sci-Fi · Cyan/Tiefblau · Schwebepartikel",
    swatch: ["#050a0e", "#0d1a22", "#22e6ff", "#7df9d0"],
    tokens: {
      bg: "#050a0e", panel: "#0d1a22", panel2: "#122530", panel3: "#193140",
      line: "#214050", line2: "#305a70", ink: "#e2f4fa", mut: "#8aaab8", dim: "#567383",
      amber: "#22e6ff", amber2: "#0fa8c4", grn: "#7df9d0", rd: "#ff5c7a", blu: "#5cc8ff", teal: "#7df9d0",
    },
    fx: { ...baseFx, scanlines: true, neon: true, grid: true, vignette: true, motion: true, particles: "hex" },
    vars: {
      "--scan": "0 0.5 0", "--fx": "#22e6ff", "--fx2": "#7df9d0",
      "--prog-a": "#22e6ff", "--prog-b": "#7df9d0", "--glow": "rgba(34,230,255,0.35)",
      "--glow2": "rgba(125,249,208,0.35)",
    },
    radius: "0.375rem",
    dark: true,
  },

  ghosttach: {
    id: "ghosttach",
    name: "Section 9 – Tachikoma",
    tagline: "Warmes Bernstein auf Nachtblau – die gelbe Denkmaschine",
    vibe: "Sci-Fi · Bernstein/Nachtblau · Aura",
    swatch: ["#060a12", "#101b2c", "#ffb000", "#4cc9f0"],
    tokens: {
      bg: "#060a12", panel: "#101b2c", panel2: "#16263c", panel3: "#1e3350",
      line: "#274264", line2: "#3a5f8c", ink: "#eaf2ff", mut: "#93aac8", dim: "#5a7092",
      amber: "#ffb000", amber2: "#cc8a00", grn: "#5ce1a5", rd: "#ff5964", blu: "#4cc9f0", teal: "#4cc9f0",
    },
    fx: { ...baseFx, scanlines: true, neon: true, aura: true, vignette: true, motion: true, particles: "dust" },
    vars: {
      "--scan": "0 0.5 0", "--fx": "#ffb000", "--fx2": "#4cc9f0",
      "--prog-a": "#ffb000", "--prog-b": "#cc8a00", "--glow": "rgba(255,176,0,0.35)",
      "--glow2": "rgba(76,201,240,0.32)",
    },
    radius: "0.5rem",
    dark: true,
  },

  djbooth: {
    id: "djbooth",
    name: "DJ Booth – Club",
    tagline: "Bloomberg-Terminal trifft Club: Bernstein, Rot, Elektrik",
    vibe: "Club · Amber/Rot · LED-Glow",
    swatch: ["#090909", "#161616", "#ff8a1f", "#ff3d5e"],
    tokens: {
      bg: "#090909", panel: "#161616", panel2: "#1f1e1e", panel3: "#2a2929",
      line: "#3b3938", line2: "#57544f", ink: "#f5efe6", mut: "#a69c8e", dim: "#6d6459",
      amber: "#ff9a2e", amber2: "#d27514", grn: "#5fe08a", rd: "#ff3d5e", blu: "#38bdf8", teal: "#f472b6",
    },
    fx: { ...baseFx, neon: true, grid: true, vignette: true, motion: true, particles: "dust" },
    vars: {
      "--scan": "0 0 0", "--fx": "#ff8a1f", "--fx2": "#ff3d5e",
      "--prog-a": "#ff8a1f", "--prog-b": "#ff3d5e", "--glow": "rgba(255,138,31,0.35)",
      "--glow2": "rgba(255,61,94,0.32)",
    },
    radius: "0.375rem",
    dark: true,
  },

  synthwave: {
    id: "synthwave",
    name: "Synthwave '84 – Outrun",
    tagline: "Magenta-Sonne, lila Horizont, Neon-Gitter",
    vibe: "Retro · Magenta/Cyan · Gitter",
    swatch: ["#0c0714", "#1a0f2b", "#ff6ac1", "#2de2e6"],
    tokens: {
      bg: "#0b0614", panel: "#170d28", panel2: "#211338", panel3: "#2c1a4a",
      line: "#3c2660", line2: "#5a3c8a", ink: "#f6ecff", mut: "#b39bd0", dim: "#755c94",
      amber: "#ff6ac1", amber2: "#d14a9c", grn: "#3cf2b0", rd: "#ff3b6b", blu: "#3aa0ff", teal: "#2de2e6",
    },
    fx: { ...baseFx, scanlines: true, neon: true, grid: true, vignette: true, motion: true, particles: "stars" },
    vars: {
      "--scan": "0 0.5 0", "--fx": "#ff6ac1", "--fx2": "#2de2e6",
      "--prog-a": "#ff6ac1", "--prog-b": "#2de2e6", "--glow": "rgba(255,106,193,0.35)",
      "--glow2": "rgba(45,226,230,0.35)",
    },
    radius: "0.375rem",
    dark: true,
  },

  matrix: {
    id: "matrix",
    name: "Matrix – Green Rain",
    tagline: "Phosphor-Grün, Regen aus Daten, tiefes Schwarz",
    vibe: "Hacker · Grün · Regen",
    swatch: ["#020604", "#08160e", "#39ff14", "#8cffb0"],
    tokens: {
      bg: "#020604", panel: "#08160e", panel2: "#0d2218", panel3: "#123021",
      line: "#1c4631", line2: "#2b6648", ink: "#dfffe9", mut: "#86b39a", dim: "#4d7a61",
      amber: "#39ff14", amber2: "#1fc400", grn: "#39ff14", rd: "#ff4d4d", blu: "#7affc4", teal: "#8cffb0",
    },
    fx: { ...baseFx, scanlines: true, neon: true, crt: true, vignette: true, motion: true, particles: "rain" },
    vars: {
      "--scan": "0 0.5 0", "--fx": "#39ff14", "--fx2": "#8cffb0",
      "--prog-a": "#39ff14", "--prog-b": "#1fc400", "--glow": "rgba(57,255,20,0.35)",
      "--glow2": "rgba(140,255,176,0.3)",
    },
    radius: "0.25rem",
    dark: true,
  },

  ambercrt: {
    id: "ambercrt",
    name: "Amber CRT – Studio 1987",
    tagline: "Bernstein-Phosphor auf Röhre, warm & entspannt",
    vibe: "Retro · Bernstein · Röhre",
    swatch: ["#0c0803", "#1a1206", "#ffb347", "#ffe1a8"],
    tokens: {
      bg: "#0c0803", panel: "#1a1206", panel2: "#241a0a", panel3: "#2f230e",
      line: "#453416", line2: "#6a4f22", ink: "#ffe9c7", mut: "#c2a274", dim: "#8a7048",
      amber: "#ffb347", amber2: "#e08a1e", grn: "#b8e986", rd: "#ff6b4a", blu: "#ffd18a", teal: "#ffcf8a",
    },
    fx: { ...baseFx, scanlines: true, neon: true, crt: true, vignette: true, motion: true, particles: "dust" },
    vars: {
      "--scan": "0 0.5 0", "--fx": "#ffb347", "--fx2": "#ffe1a8",
      "--prog-a": "#ffb347", "--prog-b": "#e08a1e", "--glow": "rgba(255,179,71,0.35)",
      "--glow2": "rgba(255,225,168,0.28)",
    },
    radius: "0.25rem",
    dark: true,
  },
};

export const THEME_LIST: ThemeDef[] = THEME_IDS.map((id) => THEMES[id]);

export const DEFAULT_THEME: ThemeId = "studio";

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === "string" && (THEME_IDS as readonly string[]).includes(v);
}

/** Farbe eines Tokens als CSS-Variable, z. B. tokenVar("amber") → "var(--color-amber)" */
export function tokenVar(name: keyof ThemeTokens | string): string {
  return `var(--color-${name})`;
}

/** Liefert alle CSS-Custom-Properties eines Themes als flaches Objekt (für DOM-Anwendung & Tests). */
export function themeCssVars(theme: ThemeDef): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(theme.tokens)) out[`--color-${k}`] = v;
  for (const [k, v] of Object.entries(theme.vars)) out[k] = v;
  if (theme.radius) out["--theme-radius"] = theme.radius;
  return out;
}

/**
 * Setzt das Theme auf dem Dokument. Zwei Ebenen:
 *  - html[data-theme] + data-fx-* (Flags für die CSS-Effektschicht)
 *  - Inline-CSS-Variablen auf #root, damit die Theme-Tokens die von Tailwinds @theme
 *    (auf :root) definierten --color-* sicher überschreiben (gleiche Spezifität, später im Baum).
 */

export function applyTheme(id: ThemeId, root: HTMLElement | null = null): void {
  if (typeof document === "undefined") return;
  const el = root ?? document.documentElement;
  const theme = THEMES[id] ?? THEMES[DEFAULT_THEME];
  el.dataset.theme = theme.id;
  for (const [k, v] of Object.entries(themeCssVars(theme))) el.style.setProperty(k, v);
  const vars = themeCssVars(theme);
  const mount = document.getElementById("root");
  if (mount) for (const [k, v] of Object.entries(vars)) mount.style.setProperty(k, v);
  // FX-Flags als data-Attribute, damit CSS sie ohne JS-Klassen abfragen kann
  el.dataset.fxScan = theme.fx.scanlines ? "1" : "0";
  el.dataset.fxNeon = theme.fx.neon ? "1" : "0";
  el.dataset.fxGrid = theme.fx.grid ? "1" : "0";
  el.dataset.fxVignette = theme.fx.vignette ? "1" : "0";
  el.dataset.fxGlitch = theme.fx.glitch ? "1" : "0";
  el.dataset.fxCrt = theme.fx.crt ? "1" : "0";
  el.dataset.fxAura = theme.fx.aura ? "1" : "0";
  el.dataset.fxMotion = theme.fx.motion ? "1" : "0";
  el.dataset.fxParticles = theme.fx.particles;
  // Farb-Schema für native Controls (Scrollbars, Formulare)
  el.style.colorScheme = theme.dark ? "dark" : "light";
  // Canvas-Diagramme & andere Listener über den Wechsel informieren
  try { window.dispatchEvent(new Event("muscal:theme")); } catch { /* SSR/Node */ }
}

/** Theme aus einer freien Eingabe (Case-insensitive Name oder ID) auflösen. */
export function resolveTheme(input: string | undefined | null): ThemeId {
  if (!input) return DEFAULT_THEME;
  const q = input.trim().toLowerCase();
  if (isThemeId(q)) return q;
  const hit = THEME_LIST.find((t) => t.name.toLowerCase() === q || t.name.toLowerCase().startsWith(q));
  return hit?.id ?? DEFAULT_THEME;
}
