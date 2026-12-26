# Mutationstest-Bericht — Mastering-Reparatur

Erzeugt von `tools/mutation-check.mjs` (deterministisch, ohne Netzwerk/Dev-Abhängigkeiten).
Jede Mutation entfernt genau eine reparierte Regel; „getötet" heißt, dass ein echter
Unit-/Integrations-/E2E-Test rot wurde.

**Mutations-Score: 100 % (45/45 getötet)**

Keine überlebenden Mutanten.

| ID | Bereich | Mutierte Regel | Datei | Ergebnis |
|---|---|---|---|---|
| NORM-OFF | B | Normalisierung verstärkt auch ohne Freigabe | `src/lib/audio/gainStaging.ts` | ✅ getötet |
| NORM-CEILING | B | Normalisierung ignoriert die True-Peak-Reserve | `src/lib/audio/gainStaging.ts` | ✅ getötet |
| NORM-SILENCE | B | Stille/kein Messwert wird hochgezogen | `src/lib/audio/gainStaging.ts` | ✅ getötet |
| EXPORT-NORM | B | Export normalisiert immer, auch ohne Schalter | `src/lib/audio/gainStaging.ts` | ✅ getötet |
| CLIP-HARD | B | harte Clips werden nicht als kritisch erkannt | `src/lib/audio/gainStaging.ts` | ✅ getötet |
| NEUTRAL-COMP | B | isSignalNeutral ignoriert den Kompressor | `src/lib/audio/gainStaging.ts` | ✅ getötet |
| SANITIZE-CLAMP | C | gespeicherte Pegel werden nicht begrenzt | `src/lib/audio/gainStaging.ts` | ✅ getötet |
| GAIN01-GATE | B | Regel-Engine hebt den Pegel ohne Freigabe an | `src/lib/audio/rules.ts` | ✅ getötet |
| PROFILE-COMP | B | Profilschalter werden ignoriert, Kompressor immer an | `src/lib/audio/rules.ts` | ✅ getötet |
| PROFILE-LIMITER | B | Limiter ist immer an, auch im Neutral-Profil | `src/lib/audio/rules.ts` | ✅ getötet |
| ASSET-ID | A | Übergabe verliert die Asset-ID | `src/lib/libraryAsset.ts` | ✅ getötet |
| ASSET-COPY | A | Bibliotheks-Audio wird per Referenz statt Kopie verarbeitet | `src/lib/libraryAsset.ts` | ✅ getötet |
| ASSET-CACHE | A | Analyse-Cache wird verschwiegen (Re-Import nötig) | `src/lib/libraryAsset.ts` | ✅ getötet |
| ASSET-INVALID | A | Titel ohne Audiodaten werden durchgelassen | `src/lib/libraryAsset.ts` | ✅ getötet |
| DSP-LIMITER-GATE | B | Limiter arbeitet auch im Bypass | `src/lib/audio/render.ts` | ✅ getötet |
| DSP-COMP-GATE | B | Kompressor arbeitet auch im Bypass | `src/lib/audio/render.ts` | ✅ getötet |
| STORAGE-NORM | C | Neustart schaltet die Normalisierung wieder ein | `src/lib/storage.ts` | ✅ getötet |
| STORAGE-CHAIN | C | gespeicherte Kette wird nicht wiederhergestellt | `src/lib/storage.ts` | ✅ getötet |
| GRID-CONF | C | unsicheres Beatgrid gilt als verlässlich (Unsicherheit wird verschwiegen) | `src/lib/audio/cueGrid.ts` | ✅ getötet |
| GRID-FALLBACK | C | BPM-Schätzung ohne Musikanalyse wird als sicheres Grid ausgegeben | `src/lib/store.ts` | ✅ getötet |
| STEM-MUTE | D | Stem-Mute wirkt nicht auf den gemischten Pegel | `src/lib/store.ts` | ✅ getötet |
| STEM-DOUBLE | D | Bänder und Mitte/Seite werden gleichzeitig summiert (doppelte Energie) | `src/lib/store.ts` | ✅ getötet |
| DECK-SILENT | D | Deck lädt stillschweigend nichts bei ungültiger Position | `src/lib/store.ts` | ✅ getötet |
| DITHER-RANDOM | E | Export dithert mit Math.random (nicht reproduzierbar) | `src/lib/audio/wav.ts` | ✅ getötet |
| DITHER-FIXED-SEED | E | Dither-Seed ignoriert die Exportparameter | `src/lib/audio/render.ts` | ✅ getötet |
| CONTEXT-GATE | E | Context wird auch während Aufnahme angehalten | `src/lib/audio/render.ts` | ✅ getötet |
| DEVICE-LOST | E | verschwundenes Cue-Gerät bleibt als gültig stehen | `src/lib/audio/outputs.ts` | ✅ getötet |
| THROTTLE-OFF | E | Store-Drossel lässt jedes Update durch | `src/lib/audio/liveDj.ts` | ✅ getötet |
| PROJECT-AUDIO-DROP | F | Projekt speichert Audiodaten nur noch als leeren Puffer | `src/lib/store.ts` | ✅ getötet |
| PROJECT-OPEN-NOAUDIO | F | Projekt öffnen ignoriert gespeicherte Audiodaten | `src/lib/store.ts` | ✅ getötet |
| PRESET-IMPORT-DROP | F | Preset-Import übernimmt die Datei nicht in den Zustand | `src/lib/store.ts` | ✅ getötet |
| SESSION-POS-RESET | F | Party-Session startet immer bei Position 0 | `src/lib/store.ts` | ✅ getötet |
| PRESET-LOAD-UNCHECKED | F | Presets werden ungeprüft aus dem Speicher übernommen | `src/lib/storage.ts` | ✅ getötet |
| PRESET-PARSE-LOOSE | F | Preset-Kette ohne Strukturprüfung akzeptiert | `src/lib/storage.ts` | ✅ getötet |
| SETTINGS-NOCLAMP | F | Gespeicherte Limiter-Decke wird nicht begrenzt | `src/lib/storage.ts` | ✅ getötet |
| CLEARALL-JAMS | F | „Alle lokalen Daten löschen“ lässt Jams stehen | `src/lib/storage.ts` | ✅ getötet |
| MIXPREFS-UNCHECKED | F | Mix-Präferenzen ohne Zahlenprüfung (NaN-Kaskade) | `src/lib/audio/intelligence.ts` | ✅ getötet |
| PROJECT-PROFILE-UNCHECKED | F | Unbekanntes Profil aus einem Projekt wird übernommen | `src/lib/store.ts` | ✅ getötet |
| TUNING-RANGE | F | Stimmfrequenz ohne Bereichsprüfung (still geklemmt) | `src/lib/store.ts` | ✅ getötet |
| SPACE-BUTTON-STEAL | F | Globale Leertaste kapert fokussierte Knöpfe | `src/App.tsx` | ✅ getötet |
| TERM-SWALLOWS-CHILD | F | Glossar-Hülle fängt Leertaste verschachtelter Knöpfe ab | `src/ui/tooltip.tsx` | ✅ getötet |
| E2E-STALE | D | Ergebnis landet nach Trackwechsel am falschen Titel | `src/lib/store.ts` | ✅ getötet |
| SONGID-COLLIDE | H | Song-ID hängt nicht mehr von der Quelldatei ab (Kollisionen) | `src/lib/songLibrary.ts` | ✅ getötet |
| OPFS-ALWAYS-SUPPORTED | H | OPFS wird immer als verfügbar gemeldet (No-Op-Pfad stirbt) | `src/lib/opfsAudio.ts` | ✅ getötet |
| BEATGRID-IGNORE-TEMPOMAP | H | Snap ignoriert die Tempo-Map des Songs (nutzt nur Fallback-BPM) | `src/lib/audio/beatgrid.ts` | ✅ getötet |

Reproduktion:

```bash
cd google_drive/extracted
node tools/mutation-check.mjs --list          # Mutationen anzeigen
node tools/mutation-check.mjs                 # alle laufen lassen
node tools/mutation-check.mjs --only=GAIN01-GATE,NORM-OFF
```

Hinweis: Der Ablauf stellt jede Quelldatei in `finally` wieder her. Ein Abbruch
(Ctrl-C, Timeout) kann höchstens die gerade mutierte Datei betreffen – im Zweifel
`git diff` prüfen und `git checkout -- <datei>` ausführen.
