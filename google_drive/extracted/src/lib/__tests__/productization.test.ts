/**
 * Produktisierungs-Wächter (Regressionstests für den Auslieferungszustand).
 *
 * Prüft die Punkte, die man im Code leicht wieder verliert und die im Audit
 * vom 2026-12-24 offen waren:
 *  - keine externen Font-CDNs (Offline-Versprechen)
 *  - PWA-Manifest mit echten Icon-Größen, Dateien vorhanden
 *  - Service Worker mit Update-Pfad (SKIP_WAITING + network-first Navigation)
 *  - paketierte Metadaten (Name, Version, Lizenz, Scripts)
 *  - konfigurierbare Integrationen ohne eingecheckte Secrets
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

function pngSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("Produktisierung: Auslieferungszustand", () => {
  it("lädt keine Schriften von externen CDNs", () => {
    const html = read("index.html");
    expect(html).not.toMatch(/fonts\.googleapis\.com/);
    expect(html).not.toMatch(/fonts\.gstatic\.com/);

    const css = read("src/index.css");
    expect(css).toMatch(/@import "\.\/fonts.css"/);

    const fonts = read("src/fonts.css");
    expect(fonts).toMatch(/@fontsource-variable\/unbounded/);
    expect(fonts).toMatch(/@fontsource-variable\/instrument-sans/);
    expect(fonts).toMatch(/@fontsource-variable\/jetbrains-mono/);
  });

  it("verweist in den Font-Stacks auf die lokal gebündelten Variable-Familien", () => {
    const css = read("src/index.css");
    expect(css).toMatch(/"Unbounded Variable"/);
    expect(css).toMatch(/"Instrument Sans Variable"/);
    expect(css).toMatch(/"JetBrains Mono Variable"/);
  });

  it("PWA-Manifest nennt nur Icon-Größen, die die Dateien wirklich haben", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest")) as {
      icons: { src: string; sizes: string; type: string; purpose?: string }[];
      start_url: string;
      display: string;
    };
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    for (const icon of manifest.icons) {
      const file = join(ROOT, "public", icon.src);
      expect(existsSync(file), `Icon fehlt: ${icon.src}`).toBe(true);
      const { width, height } = pngSize(file);
      expect(`${width}x${height}`, `Manifest-Größe passt nicht zu ${icon.src}`).toBe(icon.sizes);
      expect(icon.type).toBe("image/png");
    }
    expect(manifest.icons.some((i) => i.sizes === "192x192")).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
  });

  it("Service Worker kann aktualisiert werden (kein Festhängen im alten Cache)", () => {
    const sw = read("public/sw.js");
    expect(sw).toMatch(/SKIP_WAITING/);
    expect(sw).toMatch(/addEventListener\("message"/);
    // Navigation network-first → neue Version kommt an
    expect(sw).toMatch(/req\.mode === "navigate"/);
    expect(sw).toMatch(/caches\.delete/);
    expect(sw).not.toMatch(/fonts\./);
  });

  it("App-Einstieg rendert innerhalb einer ErrorBoundary", () => {
    const main = read("src/main.tsx");
    expect(main).toMatch(/<ErrorBoundary>/);
    expect(main).toMatch(/updatefound/);
    expect(existsSync(join(ROOT, "src/ui/ErrorBoundary.tsx"))).toBe(true);
    expect(existsSync(join(ROOT, "src/ui/UpdateNotice.tsx"))).toBe(true);
  });

  it("paketierte Metadaten und Prüf-Skripte sind gesetzt", () => {
    const pkg = JSON.parse(read("package.json")) as {
      name: string;
      version: string;
      license?: string;
      scripts: Record<string, string>;
      devDependencies: Record<string, string>;
      dependencies: Record<string, string>;
    };
    expect(pkg.name).toBe("indieaner-mastering-studio");
    expect(pkg.version).not.toBe("0.0.0");
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.license).toBeTruthy();
    expect(pkg.scripts.typecheck).toBeTruthy();
    expect(pkg.scripts.test).toBeTruthy();
    expect(pkg.scripts.build).toMatch(/tsc/);
    // Vite-Fix gegen GHSA-p4f5-76q4-ffq7 (Dev-Server-RCE)
    expect(pkg.devDependencies.vite).not.toBe("7.3.7");
    expect(Object.keys(pkg.dependencies)).not.toContain("lamejs");
    expect(Object.keys(pkg.dependencies)).not.toContain("@breezystack/lamejs");
  });

  it("Integrationen sind per Env konfigurierbar, ohne Secrets im Repo", () => {
    const licensing = read("src/lib/licensing.ts");
    expect(licensing).toMatch(/VITE_STRIPE_PAYMENT_LINK/);

    const drive = read("src/lib/driveSync.ts");
    expect(drive).toMatch(/VITE_GOOGLE_CLIENT_ID/);

    const envExample = read(".env.example");
    expect(envExample).toMatch(/VITE_STRIPE_PAYMENT_LINK/);
    expect(envExample).toMatch(/VITE_GOOGLE_CLIENT_ID/);
    // Keine echten Schlüssel im Beispiel
    expect(envExample).not.toMatch(/sk_live|AIza|ya29\./);
  });
});
