/**
 * PWA-Konsistenz (P7.4-Rest): Manifest, Icons, Service Worker und index.html
 * müssen zusammenpassen – sonst ist die Installation im Browser unzuverlässig.
 * Reine Datei-/Header-Prüfung: kein Browser nötig, keine Behauptung über echte Installation.
 */
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const pub = join(root, "public");

/** PNG-Header lesen (IHDR): Breite/Höhe ohne Bildbibliothek. */
function pngSize(path: string): { w: number; h: number } {
  const b = readFileSync(path);
  expect(b.subarray(0, 8).toString("hex"), `${path} ist kein PNG`).toBe("89504e470d0a1a0a");
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const manifest = JSON.parse(readFileSync(join(pub, "manifest.webmanifest"), "utf-8")) as {
  name: string;
  start_url: string;
  display: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
};

describe("PWA-Manifest", () => {
  it("ist gültiges JSON mit den Pflichtfeldern", () => {
    expect(typeof manifest.name).toBe("string");
    expect(manifest.start_url.length).toBeGreaterThan(0);
    expect(manifest.display).toBe("standalone");
  });

  it("jedes deklarierte Icon existiert und hat die behauptete Pixelgröße", () => {
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const ic of manifest.icons) {
      const file = join(pub, ic.src);
      expect(existsSync(file), `Icon fehlt: ${ic.src}`).toBe(true);
      const { w, h } = pngSize(file);
      expect(`${w}x${h}`, `Icon ${ic.src} hat andere Größe als im Manifest`).toBe(ic.sizes);
      expect(ic.type).toBe("image/png");
    }
  });

  it("liefert die für die Installation üblichen Größen 192 und 512", () => {
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });

  it("hat ein maskable Icon (Android-Adaptive-Icons)", () => {
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
  });

  it("Icons sind nicht leer (kein 0-Byte-Asset)", () => {
    for (const ic of manifest.icons) {
      expect(statSync(join(pub, ic.src)).size).toBeGreaterThan(1000);
    }
  });
});

describe("Service Worker", () => {
  const sw = readFileSync(join(pub, "sw.js"), "utf-8");

  it("hat einen eigenen Cache-Namen mit Version", () => {
    expect(sw).toMatch(/const CACHE = "indieaner-v\d+"/);
  });

  it("precacht alle Icons, die das Manifest referenziert", () => {
    for (const ic of manifest.icons) {
      expect(sw, `Icon ${ic.src} fehlt in der SW-Precache-Liste`).toContain(`"./${ic.src}"`);
    }
  });

  it("precacht die App-Shell (index.html + manifest)", () => {
    expect(sw).toContain('"./index.html"');
    expect(sw).toContain('"./manifest.webmanifest"');
  });

  it("verwendet keine externen Ressourcen (Offline-ehrlich)", () => {
    expect(sw).not.toMatch(/https?:\/\/(?!localhost)/);
  });
});

describe("index.html", () => {
  const html = readFileSync(join(root, "index.html"), "utf-8");

  it("verlinkt das Manifest", () => {
    expect(html).toMatch(/<link[^>]+rel="manifest"[^>]+href="\.\/manifest\.webmanifest"/);
  });

  it("verlinkt ein Favicon und ein Apple-Touch-Icon", () => {
    expect(html).toMatch(/<link[^>]+rel="icon"/);
    expect(html).toMatch(/<link[^>]+rel="apple-touch-icon"/);
  });

  it("verlinkt keine externen Ressourcen (100 % offline)", () => {
    expect(html).not.toMatch(/<script[^>]+src="https?:/);
    expect(html).not.toMatch(/<link[^>]+href="https?:/);
  });

  it("setzt eine restriktive Content-Security-Policy", () => {
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("default-src 'self'");
  });
});


/* ────────────────────────────────────────────────────────────────────────────
 * CSP-Wächter: jede externe Herkunft im Quellcode muss entweder von der
 * Content-Security-Policy erlaubt sein ODER mit Begründung dokumentiert sein.
 *
 * Hintergrund: `src/lib/driveSync.ts` nutzt Google-Endpunkte (Drive-API +
 * Google-Identity-Services). Unsere CSP erlaubt nur 'self' → der Jam-Upload
 * nach Google Drive wäre im ausgelieferten Build blockiert. Das ist ein
 * bestehender Widerspruch im eigenen Stand und eine **Owner-Entscheidung**
 * (CSP behalten UND minimal erweitern ODER Drive-Sync als bewusst deaktiviert
 * dokumentieren). Bis zur Entscheidung steht der Widerspruch hier sichtbar.
 *
 * Der Test schützt künftig davor, dass neue externe Ziele **stillschweigend**
 * dazukommen – genau das wäre sonst eine stille Verletzung von
 * „100 % lokal, keine externen Requests".
 * ──────────────────────────────────────────────────────────────────────────── */

/** Alle externen Origins, die im Laufzeitcode (src/, ohne Tests) vorkommen. */
function collectExternalOrigins(dir: string, acc: Map<string, string[]> = new Map()): Map<string, string[]> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      collectExternalOrigins(full, acc);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    const src = readFileSync(full, "utf-8");
    for (const m of src.matchAll(/https:\/\/([a-zA-Z0-9.-]+)(?::\d+)?/g)) {
      const origin = `https://${m[1]}`;
      const list = acc.get(origin) ?? [];
      list.push(relative(root, full));
      acc.set(origin, list);
    }
  }
  return acc;
}

/** CSP-Meta aus index.html lesen und in Direktiven zerlegen. */
function parseCsp(): Map<string, string[]> {
  const html = readFileSync(join(root, "index.html"), "utf-8");
  const m = html.match(/Content-Security-Policy"\s+content="([^"]+)"/);
  const map = new Map<string, string[]>();
  if (!m) return map;
  for (const part of m[1].split(";")) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    map.set(tokens[0], tokens.slice(1));
  }
  return map;
}

/** Darf die CSP diese Herkunft in der genannten Direktive? */
function cspAllows(csp: Map<string, string[]>, origin: string, directive: string): boolean {
  const sources = csp.get(directive) ?? csp.get("default-src") ?? [];
  return sources.some((src) => {
    if (src === "'self'") return false; // externe Herkunft ≠ self
    if (src.endsWith(":")) return origin.startsWith(src.replace(":", "://").replace("//", "//"));
    return src === origin;
  });
}

/**
 * Bekannte Ausnahmen: externe Herkunft → Direktive + Begründung.
 * Eine Ausnahme **muss** eine Begründung haben – sonst schlägt der Test fehl.
 */
const DOCUMENTED_EXCEPTIONS: Record<string, { directive: string; reason: string }> = {
  "https://buy.stripe.com": {
    directive: "keine (Navigation, kein Fetch)",
    reason:
      "Stripe-Zahlungslink (src/lib/licensing.ts) wird per window.open in einem neuen Tab geöffnet. Navigation fällt nicht unter CSP; die App selbst holt dort nichts ab. Ohne hinterlegten Link (VITE_STRIPE_PAYMENT_LINK) passiert gar nichts.",
  },
  "https://www.googleapis.com": {
    directive: "connect-src",
    reason:
      "Google-Drive-API (src/lib/driveSync.ts, optionaler Jam-Upload). In der CSP von index.html ausdrücklich erlaubt; ohne VITE_GOOGLE_CLIENT_ID macht die App dort keinen Request.",
  },
  "https://accounts.google.com": {
    directive: "script-src, frame-src, connect-src",
    reason:
      "Google-Identity-Services-Client (src/lib/driveSync.ts, optionales Sign-in). In der CSP von index.html ausdrücklich erlaubt; ohne Client-ID wird das Skript nie geladen.",
  },
};

describe("CSP-Wächter (externe Herkunft vs. Content-Security-Policy)", () => {
  const origins = collectExternalOrigins(join(root, "src"));
  const csp = parseCsp();

  it("findet überhaupt externe Herkunft (sonst ist der Wächter wirkungslos)", () => {
    expect(origins.size).toBeGreaterThan(0);
  });

  it("jede externe Herkunft ist CSP-erlaubt ODER begründet dokumentiert", () => {
    const ungedeckt: string[] = [];
    for (const [origin, files] of origins) {
      const allowed = cspAllows(csp, origin, "connect-src") || cspAllows(csp, origin, "script-src");
      const documented = DOCUMENTED_EXCEPTIONS[origin];
      if (!allowed && !documented) {
        ungedeckt.push(`${origin} (${[...new Set(files)].join(", ")})`);
      }
    }
    expect(
      ungedeckt,
      `Externe Herkunft ohne CSP-Erlaubnis und ohne Begründung: ${ungedeckt.join("; ")}`,
    ).toEqual([]);
  });

  it("jede dokumentierte Ausnahme nennt eine nichtleere Begründung", () => {
    for (const [origin, entry] of Object.entries(DOCUMENTED_EXCEPTIONS)) {
      expect(entry.reason.trim().length, `Ausnahme ${origin} ohne Begründung`).toBeGreaterThan(20);
      expect(entry.directive.length).toBeGreaterThan(0);
    }
  });

  it("die Ausnahmen betreffen Herkunft, die es im Code wirklich gibt", () => {
    for (const origin of Object.keys(DOCUMENTED_EXCEPTIONS)) {
      expect(origins.has(origin), `dokumentierte Ausnahme ${origin} kommt im Code nicht mehr vor`).toBe(true);
    }
  });

  it("die CSP selbst ist vorhanden und restriktiv (default-src 'self')", () => {
    expect(csp.size).toBeGreaterThan(0);
    expect(csp.get("default-src")).toContain("'self'");
  });
});


/* ────────────────────────────────────────────────────────────────────────────
 * Verwaiste-Asset-Prüfung: in `public/` darf keine Datei liegen, die weder
 * vom Manifest deklariert, noch im Service-Worker-Precache, noch von der
 * index.html referenziert wird — es sei denn, sie ist als **Buildquelle**
 * ausdrücklich benannt.
 *
 * Hintergrund: `icon-1254.png` (987 kB) ist die Quelle für
 * `tools_make_icons.py` und das Logo des GitHub-Profil-READMEs. Sie ist
 * bewusst NICHT im Manifest und NICHT im Precache (1 MB Cache-Last ohne
 * Install-Nutzen). Ohne diese Prüfung wäre ein solches „Dauer-Drift"-Asset
 * still entstanden — genau die Klasse Fehler, die beim Zusammenführen
 * zweier Branches entsteht.
 * ──────────────────────────────────────────────────────────────────────────── */

/** Dateien in public/, die als Buildquelle dienen (mit Begründung). */
const BUILD_SOURCES: Record<string, { reason: string }> = {
  "icon-1254.png": {
    reason:
      "Originalquelle (1254x1254) fuer tools_make_icons.py (Erzeugung der 192/512-Varianten) " +
      "und Logo des GitHub-Profil-READMEs. Bewusst nicht im Manifest und nicht im SW-Precache " +
      "(987 kB Cache-Last ohne Install-Nutzen); siehe CROSS_BRANCH_INTEGRATION_REPORT.md §11/§15.",
  },
};

/** Dateien in public/, die Betriebsdateien sind und keine Assets sind. */
const PUBLIC_INFRA = new Set(["manifest.webmanifest", "sw.js"]);

describe("PWA – keine verwaisten Assets in public/", () => {
  const manifestIcons = new Set(manifest.icons.map((i) => i.src));
  const shell = new Set(
    [...readFileSync(join(pub, "sw.js"), "utf-8").matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]),
  );
  const html = readFileSync(join(root, "index.html"), "utf-8");
  const htmlRefs = new Set(
    [...html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)].map((m) => m[1]),
  );

  it("findet überhaupt Dateien in public/ (sonst waere die Pruefung wirkungslos)", () => {
    const files = readdirSync(pub).filter((f) => statSync(join(pub, f)).isFile());
    expect(files.length).toBeGreaterThan(0);
  });

  it("keine Datei in public/ ist weder Manifest-, Precache- oder HTML-Referenz noch benannte Buildquelle", () => {
    const files = readdirSync(pub).filter((f) => statSync(join(pub, f)).isFile());
    const verwaist = files.filter(
      (f) =>
        !manifestIcons.has(f) &&
        !shell.has(f) &&
        !htmlRefs.has(f) &&
        !PUBLIC_INFRA.has(f) &&
        !BUILD_SOURCES[f],
    );
    expect(
      verwaist,
      `Verwaiste Datei(en) in public/: ${verwaist.join(", ")} — entweder ins Manifest ` +
        `+ Precache aufnehmen oder als Buildquelle in BUILD_SOURCES begruenden.`,
    ).toEqual([]);
  });

  it("jede benannte Buildquelle hat eine nichtleere Begruendung und existiert wirklich", () => {
    for (const [file, entry] of Object.entries(BUILD_SOURCES)) {
      expect(entry.reason.trim().length, `Buildquelle ${file} ohne Begruendung`).toBeGreaterThan(30);
      expect(existsSync(join(pub, file)), `Buildquelle ${file} existiert nicht mehr`).toBe(true);
    }
  });

  it("Buildquellen stehen nicht im Manifest und nicht im Precache (kein Cache-Ballast)", () => {
    for (const file of Object.keys(BUILD_SOURCES)) {
      expect(manifestIcons.has(file), `${file} ist eine Buildquelle, darf aber nicht im Manifest stehen`).toBe(false);
      expect(shell.has(file), `${file} ist eine Buildquelle, darf aber nicht im Precache stehen`).toBe(false);
    }
  });
});
