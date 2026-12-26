#!/usr/bin/env node
/**
 * i18n-Coverage: Wie viel der sichtbaren deutschen Oberfläche ist übersetzt?
 *
 * Zwei Messungen:
 *  1. Schlüssel-Abdeckung  – jeder im Code benutzte `tr("…")`-Schlüssel muss in
 *     `src/i18n/en.ts` stehen.
 *  2. Oberflächen-Abdeckung – wie viele sichtbare deutsche Texte (JSX-Textknoten
 *     und typische Text-Props) stecken überhaupt in einem `tr(…)`-Aufruf?
 *
 * Aufruf:  node tools/i18n-coverage.mjs [--json] [--strict]
 *   --strict  Exit-Code 1, wenn nicht 100 % erreicht sind (für CI).
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "src");

const files = [];
(function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "__tests__") continue;
      walk(full);
    } else if (/\.(tsx|ts)$/.test(entry)) files.push(full);
  }
})(SRC);

const EN = readFileSync(join(SRC, "i18n", "en.ts"), "utf8");
const enKeys = new Set([...EN.matchAll(/^\s*"((?:[^"\\]|\\.)*)":/gm)].map((m) => JSON.parse(`"${m[1]}"`)));

const NOISE = [
  /&&|\|\||=>|===|!==/, // Code
  /^[\d\s.,:;+\-–—·%/()]+$/, // Zahlen/Einheiten
  /^(Promise|IDBRequest|ReturnType|void|number|string)\b/,
  /(^|[^A-Za-z])(const|let|var|return|function|import|export)\b/,
  /^\d+ (min|ms|s|Hz|kHz|dB|%|bit)$/, // reine Einheiten-Labels
  /^node tools\//, // Shell-Befehle bleiben unübersetzt
];

/**
 * Technische Labels, Einheiten und Fachbegriffe – bewusst NICHT übersetzbar.
 * Sie stehen international fest (dB, Hz, RMS, CUE …) und würden in der
 * Übersetzungstabelle nur Rauschen erzeugen. Deshalb zählen sie nicht als
 * offene Oberfläche – die Messung bildet damit die echte Lücke ab.
 */
const TECH_LABELS = new Set([
  "dB", "BPM", "Hz", "kHz", "ms", "s", "%", "Smp", "RMS", "Peak", "REC", "CUE",
  "Snap", "MID", "MIDI", "OS", "QA", "A/B", "L/R", "FFT",
]);

const TEXT_PROPS = /(label|title|sub|hint|desc|placeholder|aria-label|alt|empty|unit|text)=/;
const usedKeys = new Map(); // key -> files
const missingKeys = new Map();
const translated = []; // {file, text}
const untranslated = [];

for (const file of files) {
  const src = readFileSync(file, "utf8");
  const rel = relative(ROOT, file);
  if (rel.startsWith("src/i18n/")) continue;

  // 1) benutzte Schlüssel
  for (const m of src.matchAll(/\btr?\(\s*"((?:[^"\\]|\\.)*)"/g)) {
    const key = JSON.parse(`"${m[1]}"`);
    if (!usedKeys.has(key)) usedKeys.set(key, new Set());
    usedKeys.get(key).add(rel);
    if (!enKeys.has(key)) missingKeys.set(key, rel);
  }

  // 2) sichtbare Texte: JSX-Textknoten (nur .tsx – in .ts ist ">" Code)
  if (!file.endsWith(".tsx")) continue;
  const lines = src.split("\n");
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("*") || trimmed.startsWith("//") || trimmed.startsWith("/*")) return;
    // JSX-Textknoten >Text<
    for (const m of line.matchAll(/>([^<>{}]+)</g)) {
      const text = m[1].trim();
      if (!isProse(text)) continue;
      (inTrCall(line, m.index) ? translated : untranslated).push({ file: rel, line: i + 1, text });
    }
    // Text-Props mit Literal
    for (const m of line.matchAll(new RegExp(TEXT_PROPS.source + '"([^"]{3,})"', "g"))) {
      const text = m[2].trim();
      if (!isProse(text)) continue;
      (inTrCall(line, m.index) ? translated : untranslated).push({ file: rel, line: i + 1, text });
    }
  });
}

function inTrCall(line, index) {
  const before = line.slice(0, index);
  return /\btr?\(\s*$/.test(before) || /\btr?\($/.test(before.slice(-3));
}

function isProse(text) {
  if (!text) return false;
  if (!/[A-Za-zÄÖÜäöüß]/.test(text)) return false;
  if (TECH_LABELS.has(text.trim())) return false; // Einheiten/Fachbegriffe
  if (NOISE.some((re) => re.test(text))) return false;
  if (/^[a-z0-9_\-.$:[\]/]+$/.test(text)) return false; // Bezeichner/Pfade/Tokens
  if (/^(true|false|null|undefined)$/.test(text)) return false;
  return true;
}

// "übersetzt" = eindeutige tr(…)-Schlüssel; "offen" = noch nicht umschlossene
// sichtbare Texte. Damit bleibt die Quote auch nach dem Umbau aussagekräftig.
const total = usedKeys.size + untranslated.length;
const surfacePct = total === 0 ? 100 : (usedKeys.size / total) * 100;
const keyPct = usedKeys.size === 0 ? 100 : ((usedKeys.size - missingKeys.size) / usedKeys.size) * 100;

const json = process.argv.includes("--json");
const report = {
  files: files.length,
  usedKeys: usedKeys.size,
  missingKeys: [...missingKeys].map(([key, file]) => ({ key, file })),
  surface: { translated: usedKeys.size, total, percent: +surfacePct.toFixed(1) },
  keyCoverage: { percent: +keyPct.toFixed(1) },
  untranslated,
};

if (json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`Dateien:            ${report.files}`);
  console.log(`Schlüssel benutzt:  ${report.usedKeys}`);
  console.log(`Schlüssel fehlen:   ${missingKeys.size}  (${keyPct.toFixed(1)} % übersetzt)`);
  console.log(`Oberfläche:         ${usedKeys.size} / ${total} sichtbare Texte übersetzt  (${surfacePct.toFixed(1)} %)`);
  if (missingKeys.size) {
    console.log("\nFehlende Schlüssel:");
    for (const [key, file] of [...missingKeys].slice(0, 40)) console.log(`  ${file}: ${key}`);
    if (missingKeys.size > 40) console.log(`  … und ${missingKeys.size - 40} weitere`);
  }
  const byFile = new Map();
  for (const u of untranslated) byFile.set(u.file, (byFile.get(u.file) ?? 0) + 1);
  if (byFile.size) {
    console.log("\nNoch nicht in tr(…) (Top 15):");
    for (const [file, n] of [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
      console.log(`  ${String(n).padStart(3)}  ${file}`);
    }
  }
}

if (process.argv.includes("--markdown")) {
  const lines = [
    "# i18n-Status (DE/EN)",
    "",
    `Stand: automatisch erzeugt von \`tools/i18n-coverage.mjs\``,
    "",
    `| Metrik | Wert |`,
    `|---|---|`,
    `| Benutzte Schlüssel | ${usedKeys.size} |`,
    `| Fehlende Übersetzungen | ${missingKeys.size} |`,
    `| Sichtbare Texte übersetzt | ${usedKeys.size} / ${total} (${surfacePct.toFixed(1)} %) |`,
    "",
  ];
  writeFileSync(join(ROOT, "I18N_STATUS.md"), lines.join("\n"));
}
if (process.argv.includes("--strict") && (missingKeys.size > 0 || untranslated.length > 0)) process.exit(1);
