/**
 * Minimales, typsicheres i18n ohne Fremdbibliothek.
 *
 * Prinzip: Deutsch ist die Quelle. Im Code steht der deutsche Text, `t()`
 * liefert dieselbe Zeichenkette zurück – außer die Sprache ist Englisch, dann
 * kommt die Übersetzung aus `en.ts`. Ein fehlender Eintrag ist damit nie ein
 * leerer Bildschirm, sondern höchstens unübersetzt (und der Coverage-Test
 * `i18n.test.ts` schlägt an, damit das nicht unbemerkt passiert).
 */
import { useCallback, useSyncExternalStore } from "react";
import { EN } from "./en";

export type Lang = "de" | "en";

export const LANGUAGES: { id: Lang; label: string; native: string }[] = [
  { id: "de", label: "Deutsch", native: "Deutsch" },
  { id: "en", label: "English", native: "English" },
];

const STORAGE_KEY = "muscal.lang";

function readLang(): Lang {
  try {
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (v === "de" || v === "en") return v;
    if (typeof navigator !== "undefined" && navigator.language) {
      return navigator.language.toLowerCase().startsWith("de") ? "de" : "en";
    }
  } catch {
    /* Private Mode o. Ä. – dann bleibt Deutsch */
  }
  return "de";
}

let current: Lang = readLang();
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;

function applyDocumentLang(lang: Lang): void {
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

applyDocumentLang(current);

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignorieren */
  }
  applyDocumentLang(lang);
  listeners.forEach((l) => l());
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Reagiert auf Sprachwechsel (für Komponenten). */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang);
}

/** Platzhalter `{name}` ersetzen. */
function interpolate(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, key: string) =>
    key in vars ? String(vars[key]) : m,
  );
}

/**
 * Übersetzt einen deutschen Quelltext. Funktioniert auch außerhalb von React
 * (z. B. in Store-Toasts) – dort gilt die Sprache zum Aufrufzeitpunkt.
 */
export function tr(de: string, vars?: Record<string, string | number>): string {
  const text = current === "en" ? (EN[de] ?? de) : de;
  return interpolate(text, vars);
}

/**
 * Hook-Variante: rendert die Komponente bei Sprachwechsel neu. In den meisten
 * Komponenten genügt der direkte Aufruf von `tr(…)`, weil `App` den Baum beim
 * Sprachwechsel über `key={lang}` neu aufbaut. */
export function useT(): typeof tr {
  const lang = useLang();
  return useCallback(
    (de: string, vars?: Record<string, string | number>) => {
      void lang;
      return tr(de, vars);
    },
    [lang],
  );
}

/** Nur für Tests/Coverage: kennt die aktuelle Tabelle den Schlüssel? */
export function hasTranslation(de: string): boolean {
  return de in EN;
}

/** Alias für Aufrufe außerhalb von React (Store, Toast, Export). */
export const t = tr;

/** Zahlformatierung passend zur Sprache (1.234,5 vs. 1,234.5). */
export function locale(): string {
  return current === "en" ? "en-US" : "de-DE";
}
