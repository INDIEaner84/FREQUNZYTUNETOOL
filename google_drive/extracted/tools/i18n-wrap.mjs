#!/usr/bin/env node
/**
 * Autorings-Hilfe: setzt sichtbare deutsche Texte in `tr("…")`.
 *
 * Bewusst konservativ – nur eindeutige Muster:
 *    >Text<                      → >{tr("Text")}<
 *    label="Text", title="…" …   → label={tr("Text")}
 * Kommentare, Template-Strings und Ausdrücke bleiben unangetastet.
 * Danach immer `tsc` + Diff prüfen.
 *
 * Aufruf: node tools/i18n-wrap.mjs src/pages/Foo.tsx [--dry]
 */
import { readFileSync, writeFileSync } from "node:fs";

const ATTRS = "label|title|sub|hint|desc|detail|placeholder|aria-label|alt|unit|empty|text|group|summary|note";

const PROSE = /[A-Za-zÄÖÜäöüß]/;
// Wörter, die als Textknoten auftauchen, aber nie übersetzt werden dürfen
const KEEP = /^(tr|cn|clsx|className|true|false|null|undefined)$/;

function isProse(text) {
  const s = text.trim();
  if (!s || !PROSE.test(s)) return false;
  // Prosa-Plausibilität: kein Code
  if (s.includes(";") || s.includes("=>") || s.includes("=") || s.includes("&&") || s.includes("||")) return false;
  if (/^[)\]},;:.(]/.test(s)) return false;
  if (/\b(const|let|var|return|function|import|export|typeof)\b/.test(s)) return false;
  if (KEEP.test(s)) return false;
  if (!/\s/.test(s) && /^[a-z0-9_\-.$:/[\]()]+$/.test(s)) return false; // Bezeichner/Pfad/Tag
  if (!/[ÄÖÜäöüß]/.test(s) && /\s/.test(s) && /^[a-z0-9\-:./$ ]+$/.test(s)) return false; // css-artig
  return true;
}

export function wrapSource(src) {
  const lines = src.split("\n");
  // Zeilen, die Kommentar sind (Start-Offset-Bereiche)
  const commentRanges = [];
  let offset = 0;
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith("*") || t.startsWith("//") || t.startsWith("/*") || t.startsWith("{/*")) {
      commentRanges.push([offset, offset + line.length]);
    }
    offset += line.length + 1;
  }
  const inComment = (i) => commentRanges.some(([a, b]) => i >= a && i <= b);

  let out = src;

  // 1) JSX-Textknoten (auch mehrzeilig) – nur wenn das ">" wirklich ein Tag
  // schließt (nicht "=>", "->", ">=") und der Text wie Prosa aussieht.
  out = out.replace(/(["a-zA-Z0-9/}]>)([^<>{}"'`\\]+?)(<)/gs, (m, open, text, close, index) => {
    if (inComment(index)) return m;
    if (!isProse(text)) return m;
    const lead = /^\s/.test(text) ? " " : "";
    const trail = /\s$/.test(text) ? " " : "";
    const flat = text.trim().replace(/\s+/g, " ");
    return `${open}${lead}{tr("${flat}")}${trail}${close}`;
  });

  // 2) Text-Props mit Literal
  out = out.replace(new RegExp(`\\b(${ATTRS})="([^"\\\\]{2,})"`, "g"), (m, attr, text, index) => {
    if (inComment(index)) return m;
    if (!isProse(text)) return m;
    return `${attr}={tr("${text.trim()}")}`;
  });

  return out;
}

const file = process.argv[2];
if (file) {
  const src = readFileSync(file, "utf8");
  let wrapped = wrapSource(src);
  if (/\btr\(/.test(wrapped) && !/from "@\/i18n"/.test(wrapped)) {
    const importLine = 'import { tr } from "@/i18n";\n';
    const idx = wrapped.lastIndexOf("\nimport ");
    const end = wrapped.indexOf("\n", idx + 1);
    wrapped = wrapped.slice(0, end + 1) + importLine + wrapped.slice(end + 1);
  }
  if (process.argv.includes("--dry")) {
    process.stdout.write(wrapped);
  } else {
    writeFileSync(file, wrapped);
    console.log(`${file}: ${(wrapped.match(/\btr\("/g) ?? []).length} tr(…)-Aufrufe`);
  }
}
