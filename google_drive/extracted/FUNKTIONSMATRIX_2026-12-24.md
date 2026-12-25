# Funktionsmatrix MUSCAL Indieaner Mastering Studio — Stand 2026-12-24

Grundsatz dieser Matrix (Auftrag Phase 1/7): **Ein Build, ein gerenderter Button oder ein
grüner Smoke-Test ist kein Funktionsnachweis.** Nachweis heißt hier: eine Aktion ändert
nachweisbar den Audio-/Datenzustand, und genau das prüft ein automatisierter Test
(DSP-Messung, Store-Zustand, Persistenz-Roundtrip) — nicht die bloße Existenz von Code.

Legende: **PASS** = vollständig, wirkt und getestet · **PARTIAL** = vorhanden, aber
eingeschränkt (Einschränkung benannt) · **FAIL** = vorhanden, wirkt aber falsch ·
**NOT IMPLEMENTED** = nicht vorhanden (bewusst nicht als „kommt bald" getarnt).

Testkürzel:
`A` = `src/lib/audio/__tests__/*` (DSP-Ebene) · `S` = `src/lib/__tests__/*` (Store/Integration)
· `W` = `src/lib/__tests__/workflows.e2e.test.ts` (8 Nutzungsworkflows)
· `M` = `tools/mutation-check.mjs` (Mutanten gegen die Regel) · `R` = Render-/UI-Test (jsdom)
· `Persist` = Nachweis über Neustart (`vi.resetModules()` + echter Speicher-Roundtrip).

## 1. Bibliothek & Projekte

| Funktion | sichtbar | bedienbar | wirkt | gespeichert | Neustart | Test | Status |
|---|---|---|---|---|---|---|---|
| Datei-Import (WAV/FLAC/MP3/AIFF) inkl. FLAC-Verify | ja | ja | ja | ja (Metadaten) | ja | S `libraryAsset` | PASS |
| Ungültige/kaputte Audiodatei wird abgelehnt | ja | ja | ja (Warnung) | – | – | W (Fall 8) | PASS |
| Analyse (BPM, Tonart, Abschnitte, Onset) | ja | ja | ja | ja | ja | A `music`, S | PASS |
| Playlist mit 3-Track-Demo-Set | ja | ja | ja | **nein** (nur Session) | **nein** | W, S | PARTIAL |
| Projekte speichern (inkl. Audiodaten optional) | ja | ja | ja | ja | ja | S `productization` | PASS |
| Presets speichern/importieren/exportieren | ja | ja | ja | ja | ja | W (Fall 6), Persist | PASS |
| Google-Drive-Sync | ja | ja | ja | ja | ja | S `driveSync` | PASS (OAuth-Berechtigung nötig) |

## 2. Player & DJ-Mix (Decks A/B)

| Funktion | sichtbar | bedienbar | wirkt | gespeichert | Neustart | Test | Status |
|---|---|---|---|---|---|---|---|
| Play/Pause/Cue je Deck | ja | ja | ja (Transport) | – | – | W (1,2) | PASS |
| Deckwechsel/Trackwechsel ohne Zustandsverlust | ja | ja | ja | – | – | W (1,2,7) | PASS |
| Laden an ungültiger Position | ja | ja | ja (Warnung, kein stilles Nichts) | – | – | W, `M DECK-SILENT` | PASS |
| Pitch/Tempo-Regler | ja | ja | ja (Wiedergaberate) | – | – | W (2) | PASS |
| Sync/Beat-Sync | ja | ja | ja (Rate folgt BPM) | – | – | W (2) | PASS |
| Beatgrid aus Analyse + Unsicherheitsangabe | ja | ja | ja | ja (`muscal.grid.v1:<id>`) | ja | A `cue_grid`, W, `M GRID-CONF/FALLBACK` | PASS |
| Manuelle Grid-Korrektur (BPM, erste Eins) | ja | ja | ja (Vorrang vor Analyse) | ja | ja | A, W | PASS |
| Hot Cues 1–8 (setzen/springen/umbenennen/Farbe/löschen) | ja | ja | ja (Sprung) | ja (`muscal.cues.v1:<id>`) | ja | A, W | PASS (UI-Ebene: jsdom-Render, kein Browser-Klicktest) |
| Memory Cues | ja | ja | ja | ja | ja | A, W | PASS (dito) |
| Quantize/Snap inkl. ehrlicher Ablehnung bei unsicherem Grid | ja | ja | ja (Toast statt Schein-Snap) | – | – | A, W | PASS |
| Beat-Jump / Phrasen-Jump (−16…+16, Phrase) | ja | ja | ja | – | – | A, W | PASS |
| Loop In/Out, Retrigger, Auto-Loop 4/8/16 B | ja | ja | ja | – | – | A, W | PASS |
| Kanal-Trim, Kanal-Fader, 3-Band-EQ/Kill, Filter, Echo | ja | ja | ja (Gain-Knoten) | – | – | W (3) | PASS |
| Crossfader (cos/sin-Kurve × Trim) | ja | ja | ja | – | – | A `engine` | PASS |
| Vorhören (Cue-Bus, zweiter Ausgang) | ja | ja | ja, nur mit konfiguriertem Ausgang | ja (Gerät) | ja | W (3), A `outputs` | PASS (ohne Ausgang ehrliche Warnung) |
| Pitch Bend | **nein** | – | – | – | – | – | NOT IMPLEMENTED |
| Keylock (Tonhöhe halten bei Tempowechsel) | nein | – | – | – | – | – | NOT IMPLEMENTED |
| Downbeat-/Drop-Erkennung als gesicherte Struktur | nein | – | – | – | – | – | NOT IMPLEMENTED (Abschnitte nur als Vorschlag mit Konfidenz) |
| Wellenform-Bedienung (Klick/Zoom/Section-Sprung) | ja | ja | ja | – | – | W (7) | PASS |

## 3. Stem-Bearbeitung

| Funktion | sichtbar | bedienbar | wirkt | gespeichert | Neustart | Test | Status |
|---|---|---|---|---|---|---|---|
| Stem-Zerlegung Bass/Mitten/Höhen (Frequenzband) | ja | ja | ja | Export | – | A `stems`, W (4) | PASS |
| Center/Side (Phantommitte/Seite) | ja | ja | ja | Export | – | A `stems` | PASS |
| Stem-Export je Kanal (24-bit WAV) | ja | ja | ja | Datei | – | S | PASS |
| Stem-Mixer: Mute + Gain je Kanal, Modus Band **oder** M/S | ja | ja | ja (Pegel messbar) | als Master-Version | ja | W (5), `M STEM-MUTE/STEM-DOUBLE` | PASS |
| Stem-Mix als neue Version + WAV-Export | ja | ja | ja | Version | ja | W (5) | PASS |
| Echte Quellentrennung (Vocals/Drums/Bass/Instruments) | **nein** | – | – | – | – | – | NOT IMPLEMENTED — bewusst, siehe `STEMS_ARCHITEKTUR_2026-12-24.md` |
| Effekt gezielt pro Stem | nein | – | – | – | – | – | NOT IMPLEMENTED (Effekte liegen auf Deck/Kanal, nicht auf Band) |
| Cue pro Stem | nein | – | – | – | – | – | NOT IMPLEMENTED |

## 4. Mastering & Export

| Funktion | sichtbar | bedienbar | wirkt | gespeichert | Neustart | Test | Status |
|---|---|---|---|---|---|---|---|
| Mastering-Kette (EQ, Kompressor, Limiter, Sättigung) | ja | ja | ja | ja | ja | A `mastering_repair`, `gain_staging` | PASS |
| Signalneutrale Loudness-Messung | ja | ja | ja (Messung greift nicht ein) | – | – | A, `M NORM-*` | PASS |
| Normalisierung nur auf Freigabe, separat schaltbar | ja | ja | ja | ja | ja | A, `M NORM-OFF/NORM-CEILING/STORAGE-NORM` | PASS |
| Auto-Gain abschaltbar (Default aus) | ja | ja | ja | ja | ja | A `GAIN-01` | PASS |
| Limiter mit kontrollierbarem Ceiling + True-Peak-Reserve | ja | ja | ja | ja | ja | A, `M DSP-LIMITER-GATE` | PASS |
| Clipping-Erkennung/Bericht | ja | ja | ja (Report) | im Master | – | A, `M CLIP-HARD` | PASS |
| Bypass je Modul (Kompressor/Limiter) | ja | ja | ja | ja | ja | A, `M DSP-COMP-GATE` | PASS |
| A/B zwischen Master-Versionen | ja | ja | ja (Vorschau-Daten) | ja | ja | S `mastering.e2e` | PASS |
| Versionierung (Original bleibt unverändert) | ja | ja | ja | ja | ja | W (5,6), `M E2E-STALE` | PASS |
| Export WAV/FLAC/MP3, 16/24/32-bit, Resampling, Dither | ja | ja | ja | Datei | – | A `flac`, S `libraryMasteringFlow` | PASS |
| Export ohne stille Normalisierung | ja | ja | ja | – | – | A `EXPORT-NORM`, W (5) | PASS |
| Clipping-Vorab-Sperre beim Export | **nein** | – | – | – | – | – | NOT IMPLEMENTED (nur Warnung im Report) |
| Limiter-Position im Rack frei verschiebbar | nein | – | – | – | – | – | PARTIAL (nur Hinweis/Warnung, Kette fest) |

## 5. Analyse, Referenz, Tuning

| Funktion | sichtbar | bedienbar | wirkt | gespeichert | Neustart | Test | Status |
|---|---|---|---|---|---|---|---|
| LUFS/True-Peak/LRA/Crest/Spektrum | ja | ja | ja | Bericht | – | A `frequency_qa` | PASS |
| Abschnittserkennung mit Konfidenz/Novelty/SSM | ja | ja | ja | im Track | ja | A `muscal_intelligence` | PASS |
| Referenzvergleich (Messwert → Ziel) | ja | ja | ja (Korrekturen auf Kette) | – | – | S | PASS |
| 432-Hz-/Tuning-Analyse + Rückweg zum Original | ja | ja | ja | Version | ja | A `tuning_brainwave_dj` | PASS |

## 6. Jam-/Party-/Creative-Modus

| Funktion | sichtbar | bedienbar | wirkt | gespeichert | Neustart | Test | Status |
|---|---|---|---|---|---|---|---|
| Live-Loop-Station (4 Slots, Sync BPM/Tonart) | ja | ja | ja | nein | nein | A `creative` (UI R) | PARTIAL (Loops nicht persistiert) |
| MIDI-CC-Zuordnung | ja | ja | ja | ja | ja | A `midiCc` | PASS |
| Party-Modus EQ-Kill/Filter/Echo | ja | ja | ja | – | – | A | PASS |

## 7. Einstellungen, Sprache, Design, Lizenz

| Funktion | sichtbar | bedienbar | wirkt | gespeichert | Neustart | Test | Status |
|---|---|---|---|---|---|---|---|
| Audio-Ausgänge/Ausgabegerät/Latenz | ja | ja | ja | ja | ja | A `outputs`, `latency` | PASS |
| Cue-Ausgang (Kopfhörer) inkl. Split-Cue | ja | ja | ja | ja | ja | A `outputs` | PASS |
| Sprache DE/EN, 938 Schlüssel | ja | ja | ja | ja | ja | `tools/i18n-coverage.mjs` 938/938 | PASS |
| 12 Themes inkl. WCAG-Kontrastmessung | ja | ja | ja | ja | ja | R `themeMatrix` | PASS |
| Lizenz/Pro-Gate | ja | ja | ja | ja | ja | S `licensing` | PASS |
| Hilfe-Center/Glossar/Touren | ja | ja | ja | Fortschritt | ja | S `productization` | PASS |

## 8. Was diese Matrix ausdrücklich NICHT behauptet

- **Keine echte Stem-Separation.** Vorhanden sind Frequenzbänder und Mid/Side. Ein
  Instrument, das im selben Band liegt, bleibt untrennbar mit den anderen verbunden.
- **Keine gesicherte Downbeat-/Drop-Erkennung.** Abschnitte sind Vorschläge mit
  Konfidenzwert; unter der Schwelle (0,35) verweigert das System Sprünge/Loops und sagt das.
- **Kein Browser-Klicktest.** Die UI-Ebene ist über jsdom-Render- und Store-Integrationstests
  abgedeckt; echte Browser-/Geräte-Interaktion (Audio-Ausgabe, MIDI-Geräte, Latenz am
  Interface) bleibt manuell zu prüfen — das ist eine offene Lücke, keine stille Annahme.
- **Kein Benchmark.** CPU-/Speicherzahlen in `STEMS_ARCHITEKTUR_2026-12-24.md` sind eine
  Messung auf dieser Maschine, kein Versprechen für andere Hardware.

## 9. Reproduktion

```bash
npm run verify     # typecheck + 302 Tests + E2E + Mutation + i18n + Build
npm test           # alle Unit-/Integrations-/Workflow-Tests
node tools/mutation-check.mjs   # 24 Mutanten (Stand heute, alle getötet)
```
