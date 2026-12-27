/**
 * Wächter für die Zweisprachigkeit (DE/EN).
 *
 * Geprüft wird nicht "irgendwas ist übersetzt", sondern die Vollständigkeit:
 *  1. jeder im Code benutzte `tr("…")`-Schlüssel hat eine englische Fassung,
 *  2. jeder Glossareintrag ist auf Englisch vorhanden (term/short/detail),
 *  3. jede Engineering-Spezifikation der Hilfe ist übersetzt,
 *  4. der Umschalter wirkt wirklich (tr() liefert Englisch, dann wieder Deutsch).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { EN } from "@/i18n/en";
import { GLOSSARY_EN } from "@/i18n/glossary.en";
import { HELP_EN } from "@/i18n/help.en";
import { HELP_CATEGORY_EN } from "@/i18n/helpCategories.en";
import { getLang, setLang, tr } from "@/i18n";
import { GLOSSARY, type GlossaryId } from "@/lib/glossary";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "__tests__") continue;
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const files = sourceFiles(join(ROOT, "src"));

function trKeys(): { key: string; file: string }[] {
  const found: { key: string; file: string }[] = [];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(/\btr\(\s*"((?:[^"\\]|\\.)*)"/g)) {
      found.push({ key: JSON.parse(`"${m[1]}"`), file: relative(ROOT, file) });
    }
  }
  return found;
}

afterEach(() => setLang("de"));

describe("i18n (DE/EN)", () => {
  it("jeder benutzte tr(…)-Schlüssel ist englisch übersetzt", () => {
    const missing = trKeys().filter(({ key }) => !(key in EN));
    expect(missing, `Fehlende Übersetzungen: ${missing.map((m) => `${m.key} (${m.file})`).join(", ")}`).toEqual([]);
  });

  it("die Übersetzungstabelle hat keine verwaisten Schlüssel", () => {
    // Diese Schlüssel werden dynamisch aufgerufen (tr(Kategorie), tr(HELP_LEVEL_LABELS…)),
    // tauchen also nie als Literal im Quelltext auf.
    const DYNAMIC = new Set([
      "Pegel & Loudness", "Frequenz & EQ", "Dynamik", "Stereo & Phase", "Musik-Intelligenz",
      "Tuning & 432 Hz", "Binaural & Isochron", "DJ-Mix & Übergänge", "Export & Technik",
      "Einsteiger", "Praxis", "DSP / Mathe", "Beginner", "Advanced", "Engineering",
      // Zielnamen der MIDI-CC-Zuordnung (kommen aus MIDI_CC_TARGETS, gerendert via tr(t.label))
      "Synth-Lautstärke", "Filter-Cutoff", "Filter-Resonanz",
      "Einfach & anschaulich ohne Fachjargon", "Misch- & Mastering-Praxis und Klangwirkung",
      "Formeln, Normen, Einheiten & Algorithmen",
      // Navigationslabels, Workspaces und Seitentitel werden über Variable gerendert
      "MUSIK", "Home · Play", "Loops · Keys", "Decks · Arc", "Master · QA", "Chords · Git", "Audio-Analyse", "Reference Matching",
      "Workflow", "Spezial-Engines", "Verwaltung", "Wissen", "Mastering Studio",
      "Musik-Intelligenz", "Mastering Desk", "Referenz-Matching", "Tuning & Hemi-Sync",
      "DJ-Mixdown", "Projekte & Sessions", "Einstellungen & OS", "Help Center & Lexikon",
      "Audio Intelligence & Stereo Lab", "Music Intelligence (MICA)",
      "Präzisions-Tuning & Brainwave Studio", "Bibliothek, Mix-Komposition & DJ-Mixdown",
      "Presets & Mastering-Ketten", "Projekte, Party-Sessions & Speicher",
      "Einstellungen, Themes, Audio-Geräte & Open Source",
      "Help Center, Parameter-Enzyklopädie & Lernmodus",
      "Interaktiver Signalfluss · Plattform-Profile · 432 Hz · Master-Versionen · QA",
      "BS.1770 Loudness · Spektrum · STFT-Wasserfall · Goniometer & Phasenanalyse",
      "Tempo · Tonart · Struktur · Klangcharakter – algorithmisch, ohne KI",
      "Kammerton-Analyse · 64-Tap Sinc / WSOLA · Isochron, Binaural & Hemi-Sync",
      "Vollständige DSP-Kette · Spektrum Vorher/Nachher · Gain Reduction · Regelprotokoll",
      "Kontrollierte Annäherung an einen Referenztrack – begrenzt & dokumentiert",
      "Auto-432-Hz · Camelot · Dramaturgie · 8 Übergänge · WAV + Cue-Sheet",
      "Gespeicherte DSP-Ketten · Export/Import (JSON) · Profilübersicht",
      "Lokale Projektverwaltung (IndexedDB) – kein Konto, kein Upload",
      "6 Themes · Hilfe-Tiefe · Reduced Motion · Ausgabegerät · Lizenz-Matrix",
      "3 Erklärungsebenen (Beginner · Advanced · Engineering) · 100 % Parameter-Coverage",
      // Status-/Busy-Texte werden als Variable durch tr() geschickt
      "Dekodierung …", "Erzeuge 3-Track-Demo-Set …", "Export wird vorbereitet …",
      "Mastering wird vorbereitet …", "Playlist-Mixdown startet …",
      "Profilvergleich: Rendering läuft …", "Referenz wird analysiert …",
      "Brainwave-Ebenen werden eingemischt …", "Start",
      // Workspace-/Navigationslabels der neuen i18n-Batch (gerendert via tr(label))
      "DJ MIX", "PRO", "External Audio", "Jam Machine",
      "Kreativ & Jam", "Kreativ Studio", "Master · QA · Kreativ · Jam",
      "Üben", "PracticePassage – Abschnitt wiederholen, Tempo-Rampe, Audio + Song-MIDI",
      // Deck-Bezeichner (intern, identisch in beiden Sprachen)
      "A", "B",
      // Sortierlabels der Playlist: interner Enum-Schluessel bleibt, die Anzeige
      // laeuft ueber tr(v) -> tauchen nie als Literal im Quelltext auf.
      "Reihenfolge", "Energie ↓", "Lautheit ↑", "Kompatibilität", "Name A–Z",
      // Rack-Stufen: Anzeige ueber tr(RACK_STAGE_LABELS[id])
      "EQ & Highpass", "Compressor", "Transient", "Stereo M/S", "Brickwall-Limiter",
      // Antwortoptionen des Klangquellen-Quizzes: interner Wert, Anzeige via tr(o)
      "Flächen / Pads", "Schlagzeug / Percussion",
      "Harmonisches Instrument (Keys/Gitarre/Synth)", "Gesang (unklar)",
    ]);
    const used = new Set(trKeys().map(({ key }) => key));
    const orphans = Object.keys(EN).filter((key) => !used.has(key) && !DYNAMIC.has(key));
    expect(orphans, `Unbenutzte Schlüssel: ${orphans.join(", ")}`).toEqual([]);
  });

  it("deckt mindestens 800 UI-Texte ab", () => {
    expect(Object.keys(EN).length).toBeGreaterThan(800);
  });

  it("jeder Glossareintrag ist vollständig übersetzt", () => {
    const ids = Object.keys(GLOSSARY) as GlossaryId[];
    const incomplete = ids.filter((id) => {
      const en = GLOSSARY_EN[id];
      return !en || !en.term || !en.short || !en.detail;
    });
    expect(incomplete, `Unübersetzt: ${incomplete.join(", ")}`).toEqual([]);
    expect(Object.keys(GLOSSARY_EN).length).toBe(ids.length);
  });

  it("alle 32 Engineering-Spezifikationen der Hilfe sind übersetzt", () => {
    const incomplete = (Object.keys(HELP_EN) as GlossaryId[]).filter((id) => {
      const en = HELP_EN[id];
      return !en?.beginner || !en?.advanced || !en?.engineering || !en?.meta;
    });
    expect(incomplete).toEqual([]);
    expect(Object.keys(HELP_EN).length).toBe(32);
  });

  it("alle neun Glossar-Kategorien haben englische Standardtexte", () => {
    const categories = new Set(Object.values(GLOSSARY).map((e) => e.category));
    for (const cat of categories) {
      expect(HELP_CATEGORY_EN[cat], `Kategorie ${cat} fehlt`).toBeTruthy();
      expect(HELP_CATEGORY_EN[cat].engPrefix.length).toBeGreaterThan(20);
    }
    expect(categories.size).toBe(9);
  });

  it("schaltet die Sprache wirklich um – und wieder zurück", () => {
    expect(getLang()).toBe("de");
    expect(tr("Mastering starten")).toBe("Mastering starten");
    setLang("en");
    expect(getLang()).toBe("en");
    expect(tr("Mastering starten")).toBe("Start mastering");
    // Platzhalter werden ersetzt
    expect(tr("Theme wechseln – aktiv: {name}", { name: "Noir" })).toBe("Change theme – active: Noir");
    // Fehlt ein Schlüssel, bleibt der deutsche Text stehen (nie leer)
    expect(tr("Nicht existierender Text")).toBe("Nicht existierender Text");
    setLang("de");
    expect(tr("Mastering starten")).toBe("Mastering starten");
  });
});
