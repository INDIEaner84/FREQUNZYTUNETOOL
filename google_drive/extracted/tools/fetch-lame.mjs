#!/usr/bin/env node
/**
 * Holt den optionalen MP3-Encoder (LAME, **LGPL-2.1**) nach `public/vendor/`.
 *
 * Warum nicht als npm-Abhängigkeit? Der MP3-Export ist standardmäßig AUS, weil
 * LAME unter LGPL steht und dieses Projekt bewusst ohne Copyleft-Bindung
 * ausgeliefert wird. Wer MP3 will, ruft dieses Skript einmal auf:
 *
 *     node tools/fetch-lame.mjs
 *
 * Danach liegt `public/vendor/lame.min.js` lokal (in `.gitignore`, nicht im
 * Repo) und die App zeigt im Export-Panel zusätzlich „MP3“ an. LAME wird zur
 * Laufzeit dynamisch nachgeladen – als eigene Datei, die sich jederzeit durch
 * eine andere Version ersetzen lässt (LGPL-Anforderung erfüllt).
 *
 * Lizenztext: erscheint nach dem Aufruf unter `public/vendor/LICENSE-lame.txt`.
 *
 * Abschalten: Datei `public/vendor/lame.min.js` löschen – fertig.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "public", "vendor");
const PKG = "@breezystack/lamejs";
const VERSION = "1.2.7";

function log(msg) {
  console.log(`[fetch-lame] ${msg}`);
}

const work = mkdtempSync(join(tmpdir(), "lame-"));
try {
  log(`lade ${PKG}@${VERSION} aus der npm-Registry …`);
  const tarball = execFileSync("npm", ["pack", `${PKG}@${VERSION}`, "--silent"], {
    cwd: work,
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .pop();
  execFileSync("tar", ["xzf", join(work, tarball), "-C", work]);

  const distFile = join(work, "package", "dist", "lamejs.js");
  if (!existsSync(distFile)) throw new Error("dist/lamejs.js nicht im Paket gefunden");

  mkdirSync(OUT_DIR, { recursive: true });
  cpSync(distFile, join(OUT_DIR, "lame.min.js"));
  cpSync(join(work, "package", "LICENSE"), join(OUT_DIR, "LICENSE-lame.txt"));

  const size = (readFileSync(join(OUT_DIR, "lame.min.js")).length / 1024).toFixed(0);
  log(`geschrieben: public/vendor/lame.min.js (${size} kB) + LICENSE-lame.txt`);
  log("MP3-Export ist damit in der App verfügbar (Export-Panel → Format: MP3).");
  log("Hinweis: LAME steht unter LGPL-2.1. Die Datei bleibt aus dem Repo (siehe .gitignore).");
} catch (e) {
  console.error(`[fetch-lame] Fehler: ${e instanceof Error ? e.message : e}`);
  console.error("[fetch-lame] Alternativ die Datei manuell nach public/vendor/lame.min.js kopieren.");
  process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}

// Kurzanleitung mit ausgeben, falls jemand das Skript nur überfliegt.
writeFileSync(
  join(ROOT, "public", "vendor", "README.txt"),
  [
    "Dieser Ordner enthält den optionalen MP3-Encoder (LAME, LGPL-2.1).",
    "Er wird NICHT mitgeliefert, sondern lokal erzeugt: node tools/fetch-lame.mjs",
    "Löschen der Datei lame.min.js deaktiviert den MP3-Export wieder.",
    "",
  ].join("\n"),
);
