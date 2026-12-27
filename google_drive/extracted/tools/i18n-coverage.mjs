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
/**
 * Erkennt deutschen Text in einem String. Ohne Umlaute bleibt die Erkennung
 * ueber eine Wortliste haeufiger deutscher Worte (sonst wuerden "Play", "Master"
 * oder "MIDI" faelschlich als deutsch gelten).
 */
const DE_WORDS = /\b(der|die|das|den|dem|des|und|oder|für|mit|kein|keine|nicht|wird|wurde|ist|sind|von|aus|auf|zu|über|nach|vor|beim|durch|hier|jetzt|noch|nur|auch|mehr|wenn|dann|weil|dass|man|kann|können|muss|müssen|soll|sollen|bitte|neue|neuer|neues|alte|alter|laden|speichern|löschen|suchen|öffnen|zurücksetzen|bearbeiten|einstellungen|hilfe|üben|fortschritt|versuch|stufe|abschnitt|abschnitte|cue|cues|notiz|notizen|übergang|übergänge|vorlage|vorlagen|bässe|mitten|höhen|tief|hoch|töne|wiedergabe|aufnahme|aufnahmen|signal|klänge|länge|lautstärke|werte|anzahl|dauer|pegel|frequenz|dynamik|ausgabe|eingang|kanal|kanäle|datei|ordner|wiederholung|wiederholungen|passage|übung|übungen|training|muster|version|versionen|entfernen|hinzufügen|starten|stoppen|anhalten|fortsetzen|abspielen|pausieren|kritisch|leer|läuft|erlaubt|verfügbar|unverändert|original|kopieren|kopie|zurücksetzen|anfrage|freigabe|erlaubnis|beispiel|hierarchie|übersicht|einstieg|ausgabe|einfach|erhöhen|senken|vergleichen|vergleich|auswählen|auswahl|bestätigen|abbrechen|schließen|öffnen|laden|sichern|teilen|drucken|ansehen|prüfen|prüfung|verständnis|erklärung|anleitung|beispiel|standard|vorlage|einstellung|ausstattung|gerät|geräte|kanal|format|auflösung|bit|khz|hz|db|prozent)\b/i;
const TECH_VALUE = /^#|^[0-9a-fA-F]{3,8}$|^\d|^https?:|^[\w.-]+\.(md|txt|json|wav|flac|mp3|mid|midi|png|svg|webmanifest)$|^[a-z][a-zA-Z0-9]*_[A-Za-z0-9_]+$/;

/** CSS-Klassen (className-Attribute) sind keine uebersetzbaren Texte. */
const CSS_TOKEN = /^[a-z0-9][a-z0-9\-_./\[\]%:#()]*$/;
const CSS_PREFIX = /^(text|bg|border|flex|grid|gap|p[xytrbl]?|m[xytrbl]?|w|h|rounded|font|opacity|hover|focus|active|disabled|absolute|relative|hidden|inline|min|max|items|justify|space|shrink|truncate|overflow|leading|tracking|uppercase|italic|underline|cursor|select|pointer|z|top|bottom|left|right|inset|translate|scale|rotate|shadow|transition|duration|ease|whitespace|list|animate|backdrop|object|aspect|col|row|order|group|peer|ring|outline|fill|stroke)-/;
function isCssClass(text) {
  const t = text.trim();
  if (!/\s/.test(t)) return CSS_PREFIX.test(t);
  // Klassennamen-Liste: alle Tokens muessen CSS-foermig sein
  return t.split(/\s+/).every((tok) => CSS_TOKEN.test(tok));
}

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
  // 2a) Mehrzeilige JSX-Ausdrücke: der zeilenweise Scan sieht nur, was in
  //     EINER Zeile steht. Ein `{cond ?\n  "Text"\n  : "Text"}` über mehrere
  //     Zeilen blieb dadurch unsichtbar – genau dort lauern die Lücken.
  //     Deshalb werden zusaetzlich alle `{-Ausdruecke}` ueber Zeilengrenzen
  //     hinweg betrachtet.
  const multiLineSpans = [];
  for (const m of src.matchAll(/\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g)) {
    const expr = m[1];
    multiLineSpans.push([m.index, m.index + m[0].length]);
    if (expr.includes("tr(") || expr.includes("className")) continue;
    if (!/[\u00C4\u00D6\u00DC\u00E4\u00F6\u00FC\u00DF]/.test(expr) && !DE_WORDS.test(expr)) continue;
    // Kommentare und reine Code-Fragmente aussortieren.
    if (/^\s*\/\//.test(expr)) continue;
    const startLine = src.slice(0, m.index).split("\n").length;
    for (const sm of expr.matchAll(/"([^"]{4,})"/g)) {
      const text = sm[1].trim();
      if (!isProse(text)) continue;
      if (isCssClass(text)) continue;
      if (TECH_VALUE.test(text)) continue;
      if (enKeys.has(text)) continue;
      if (!/[\u00C4\u00D6\u00DC\u00E4\u00F6\u00FC\u00DF]/.test(text) && !DE_WORDS.test(text)) continue;
      const before = expr.slice(Math.max(0, sm.index - 8), sm.index);
      const after = expr.slice(sm.index + sm[0].length, sm.index + sm[0].length + 8);
      if (/[=!]==\s*$/.test(before) || /^\s*[=!]==/.test(after)) continue;
      // Regex-Schluckfehler: der "Ausdruck" ist Code, kein Text (z. B. wenn die
      // Klammer-Ebene nicht aufgeht). Solche Fragmente enthalten newlines.
      if (/\n/.test(text)) continue;
      // `.replace("…", …)` / `.split("…")`: das Literal ist ein Such-Muster,
      // kein sichtbarer Text (z. B. "Abschnitt " als Strip-Praefix).
      const callBefore = expr.slice(Math.max(0, sm.index - 20), sm.index);
      if (/\.(replace|split|startsWith|endsWith|includes|indexOf|trim|match)\s*\(\s*$/.test(callBefore)) continue;
      untranslated.push({ file: rel, line: startLine, text });
    }
  }
  let lineOffset = 0;
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("*") || trimmed.startsWith("//") || trimmed.startsWith("/*")) return;
    // JSX-Textknoten >Text<
    for (const m of line.matchAll(/>([^<>{}]+)</g)) {
      const text = m[1].trim();
      if (!isProse(text)) continue;
      (inTrCall(src, m.index, lineOffset) ? translated : untranslated).push({ file: rel, line: i + 1, text });
    }
    // Text-Props mit Literal
    for (const m of line.matchAll(new RegExp(TEXT_PROPS.source + '"([^"]{3,})"', "g"))) {
      const text = m[2].trim();
      if (!isProse(text)) continue;
      (inTrCall(src, m.index, lineOffset) ? translated : untranslated).push({ file: rel, line: i + 1, text });
    }
    // Strings in JSX-Ausdrücken: {cond ? "Text" : "Text"} o. ä.
    // (vom reinen Textknoten-Scan nicht erfasst – sonst bleibt die Lücke unsichtbar)
    for (const m of line.matchAll(/\{([^{}]*)\}/g)) {
      // Bereits vom Mehrzeilen-Scan erfasst? Dann hier nicht doppelt zaehlen.
      const abs = lineOffset + m.index;
      if (multiLineSpans.some(([a, b]) => abs >= a && abs < b)) continue;
      const expr = m[1];
      if (expr.includes("tr(") || expr.includes("className")) continue;
      for (const sm of expr.matchAll(/"([^"]{3,})"/g)) {
        const text = sm[1].trim();
        if (!isProse(text) || isCssClass(text)) continue;
        if (TECH_VALUE.test(text)) continue;              // Hex, Zahlen, Dateinamen
        if (enKeys.has(text)) continue;                   // dynamisch referenziert, bereits uebersetzt
        if (!/[ÄÖÜäöüß]/.test(text) && !DE_WORDS.test(text)) continue; // nur deutscher Text
        // Vergleichswerte (=== / !==) sind interne Werte, keine Anzeigetexte:
        // z. B. app.master.clipping.level === "KRITISCH"
        const before = expr.slice(Math.max(0, sm.index - 8), sm.index);
        const after = expr.slice(sm.index + sm[0].length, sm.index + sm[0].length + 8);
        if (/[=!]==\s*$/.test(before) || /^\s*[=!]==/.test(after)) continue;
        (inTrCall(src, m.index, lineOffset) ? translated : untranslated).push({ file: rel, line: i + 1, text });
      }
    }
    lineOffset += line.length + 1;
  });
}

/**
 * Liegt der Text in einem `tr(…)`-Aufruf?
 *
 * Wichtig: Der Kontext darf **ueber Zeilengrenzen** reichen – ein mehrzeiliger
 * JSX-Ausdruck wie `{cond ?\n  tr("Text")\n}` hat das `tr(` in einer anderen
 * Zeile als den Text. Sonst wuerde ein bereits uebersetzter Text faelschlich
 * als "nicht uebersetzt" gemeldet.
 */
function inTrCall(source, index, lineStart) {
  const before = source.slice(lineStart, index);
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
