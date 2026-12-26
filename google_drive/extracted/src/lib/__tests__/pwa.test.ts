/**
 * PWA-Konsistenz (P7.4-Rest): Manifest, Icons, Service Worker und index.html
 * müssen zusammenpassen – sonst ist die Installation im Browser unzuverlässig.
 * Reine Datei-/Header-Prüfung: kein Browser nötig, keine Behauptung über echte Installation.
 */
import { readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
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
