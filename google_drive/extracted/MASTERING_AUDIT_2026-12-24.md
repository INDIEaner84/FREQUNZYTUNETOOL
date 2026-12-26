# Mastering-Audit & funktionale Reparatur — MUSCAL Studio (2026-12-24)

Auftrag: Architektur-Audit und funktionale Reparatur der Bereiche
**A Musikbibliothek ↔ Mastering**, **B Loudness/Übersteuerung**, **C Einstellungen**,
**D Nachweise**. Vorgehen: Bestandsaufnahme → Architekturentscheidung →
Implementierung → Tests → Integrationsnachweis.

Grundlage: Branch `arena/2119af1b-frequnzytunetool`, Basis `main@3ad13fa`.
Keine neuen Features außerhalb des Auftrags, keine Attrappen, keine stillen Pegel.

---

## 1. Kurzfassung

| Bereich | Vorher | Nachher |
|---|---|---|
| A Bibliothek → Mastering | drei getrennte Einstiege, Studio-Kopie **ohne** Bezug zum Titel, Analyse wurde neu gerechnet, Master-Status nirgends am Titel | **gemeinsame Asset-ID**, Analyse-Cache pro Asset (kein Re-Import), Original unveränderlich, Master-Status + Version am Titel |
| B Loudness | Limiter + Kompressor in „Neutral" **immer an**, Profil-Makeup **und** Limiter-Drive gleichzeitig, Regel `GAIN-01` hob den Pegel automatisch, Auto-Normalisierung standardmäßig **an** und schrieb den Korrektur-Gain **in die Kette** | Messung immer an und signalneutral, Verstärkung nur mit Freigabe, Neutral = transparent, Normalisierung standardmäßig **aus** und nur im Rendering, Clipping-/True-Peak-Meldung sichtbar |
| C Einstellungen | Kette/Profil/Plattform/Tuning nur im Speicher (Neustart-Verlust), zwei Schalter ohne Funktion | vollständig persistiert, validiert, rücksetzbar; Attrappen-Schalter entfernt |
| D Nachweise | — | **7 Pflicht-Tests**, E2E-Härtung, **Mutationstest 19/19 (100 %)**, 281 Tests / 31 Dateien grün |

---

## 2. Teil A — Musikbibliothek ↔ Mastering

### 2.1 Befund (Ist-Zustand, im Code belegt)

- **Drei Einstiege mit drei Datenwegen:** `importFile()` (`store.ts`), `loadLibraryTrackIntoStudio()` (`store.ts`), `transferLoopToStudio()`/`loadRecordingIntoStudio()`. Jeder rief `adoptSource()` auf.
- `adoptSource()` erzeugte eine **Deep-Copy** der Kanäle und setzte `masterVersions`/`activeMasterVersionId` zurück. Es gab **keine gemeinsame Kennung** zwischen `PlaylistTrack.id` und dem Studio-Track – Analyse und Master waren nach dem Wechsel nicht mehr dem Titel zuzuordnen.
- `PlaylistTrack` hält Audio nur im Speicher (Float32), `MasterVersion` liegt ausschließlich im Store (max. 6–8). Ein „Master-Status am Titel" existierte nicht.
- Öffnete man denselben Titel erneut, wurden Lautheit, Kammerton und Musik-Intelligenz **erneut** berechnet.

### 2.2 Architekturentscheidung

1. **Eine Asset-ID**: `PlaylistTrack.id` ist die Asset-ID. Sie wird in `TrackState.assetId` geführt und in jede `MasterVersion` (`assetId`) sowie in `StoredProject.assetId` geschrieben.
2. **Original unantastbar**: Übergaben laufen ausschließlich über `prepareLibraryTransfer()`/`copyForProcessing()` (`src/lib/libraryAsset.ts`) – tiefe Kopie, nie eine Referenz. Der Bibliothekstitel wird nur um Metadaten (`masterStatus`) ergänzt.
3. **Analyse hängt am Asset**: `assetAnalysisCache` (Map, Asset-ID → Analyse/Musik/Tuning/Befunde) wird beim Anlegen eines Bibliothekstitels (`makePlaylistTrack`) und beim Übernehmen ins DJ-Set gefüllt. Beim Öffnen im Studio wird sie wiederverwendet – identische Messwerte, kein zweiter Dekodier-/Analyse-Lauf.
4. **Versionen statt In-Place**: Jeder Mastering-Lauf erzeugt weiterhin eine eigene `MasterVersion` (Snapshot inkl. QA, Decisions, Gain-Staging). Die Bibliothek behält das Original; `masterStatus` verweist auf die aktive Version.

### 2.3 Umsetzung

| Datei | Änderung |
|---|---|
| `src/lib/libraryAsset.ts` | **neu** — `prepareLibraryTransfer`, `copyForProcessing`, `channelsEqual`, `buildMasterStatus` |
| `src/lib/store.ts` | `assetAnalysisCache`, `getCachedAssetAnalysis`, `SourceOrigin`; `TrackState.assetId/sourceKind/sourceLabel`; `loadLibraryTrackIntoStudio` nutzt Transfer + Cache; `analyzeCurrent` füllt den Cache; `startMastering` schreibt `masterStatus` in die Bibliothek und `assetId` in die Version |
| `src/lib/audio/djmix.ts` | `PlaylistTrack.masterStatus`, `assetOrigin` |
| `src/lib/storage.ts` | `StoredProject.assetId` |
| `src/pages/Studio.tsx` | Herkunft + Asset-ID + „Original unverändert" im Track-Kopf |
| `src/pages/PlaylistDj.tsx` | Badge „gemastert · x LUFS" am Titel (Tooltip: Zeit, Profil, QA) |

---

## 3. Teil B — Loudness & Übersteuerung

### 3.1 Ursachen (alle im Code belegt, nicht vermutet)

1. **„Neutral" war nicht neutral.** `NEUTRAL` hatte `comp.on: true` (Threshold −20, Ratio 1,4) und `limiter.on: true` (Ceiling −1,0) – jede Auswahl eines Profils brachte damit automatisch Dynamikbearbeitung und Limitierung mit. Zusätzlich kopierte `buildChain()` die Modulschalter gar nicht aus dem Profil, sondern erbte sie von Neutral.
2. **Drei Gain-Stufen gleichzeitig.** Profil-Makeup (`comp.makeupDb` 0,6–2,6 dB) **plus** Limiter-Input-Gain (`limiter.inputGainDb` 0,6–4,0 dB) **plus** teils `inputGainDb` (CLUB 0,6 dB), skaliert über die Intensität – ohne eine gemeinsame Anzeige.
3. **Regel-Engine verstärkte selbst.** Regel `GAIN-01` hob `inputGainDb` an, sobald ein Titel mehr als 1,5 LU unter dem Plattform-Ziel lag (bis `maxGainDb`, Standard 6 dB) – unabhängig davon, ob der Nutzer das wollte.
4. **Auto-Normalisierung war Standard** (`DEFAULT_SETTINGS.autoNormalize: true`) und schrieb den Korrektur-Gain dauerhaft in die Kette (`set({ chain: finalChain })`). Jeder weitere Lauf baute darauf auf – der Pegel addierte sich.
5. **Export normalisierte invertiert.** `exportMaster()` übergab `targetLufs: autoNormalize ? null : targetLufs` – bei **aus**geschalteter Normalisierung wurde also beim Export still auf das Plattform-Ziel gezogen.
6. **Clipping-Pfad:** Der Limiter ist im Rack frei verschiebbar (`moveRackStage`, nur Toasts warnen). Steht er nicht an letzter Stelle, kann `outputGainDb` das Signal nach der Limitierung über 0 dBFS heben; ohne Limiter entsteht echtes digitales Clipping an `inputGainDb`/Makeup.

### 3.2 Zielzustand und Umsetzung

| Ziel | Umsetzung |
|---|---|
| Messung default aktiv, aber signalneutral | `analyzeAudio()` bleibt rein messend (Test: Signal danach bitgleich); Anzeige im Mastering-Panel „Messung (immer aktiv, signalneutral)" |
| Normalisierung default aus | `DEFAULT_SETTINGS.autoNormalize = false`, zusätzlich `exportNormalize = false` (eigener Schalter) |
| Keine ungewollte automatische Verstärkung | neue `EngineContext.autoGain` — ohne Freigabe überspringt `GAIN-01` jede Anhebung (Absenkungen bleiben als Schutz aktiv). Eigener Schalter `settings.autoGain` (Standard aus, getrennt von der Render-Normalisierung) |
| Neutral = transparent | `NEUTRAL_CHAIN` ohne Compressor/Limiter, `buildChain()` übernimmt Modulschalter jetzt aus dem Profil (kreative Profile limitieren weiter) |
| Limiter separat schaltbar | Modulschalter im Mastering (bereits vorhanden) – jetzt in der Kette persistiert und mit Test abgesichert |
| Master-Gain manuell | `inputGainDb`/`outputGainDb` bleiben reine Nutzer-Regler; Normalisierung schreibt **nie** mehr in die Kette (`normalizationDb` lebt nur im Rendering und im Master-Snapshot) |
| True-Peak-Kontrolle + Clipping-Warnung | `clippingReport()` (KRITISCH bei harten Clips, WARNUNG über Ceiling) → QA, Master-Panel, Toast, `MasterState.clipping`; `CLIP-01`-Entscheidung im Protokoll |
| Transparenz „wo wird verstärkt" | `chainGainStages()`/`chainGainTotalDb()` → Panel „Gain-Stufen" + `GAIN-STAGE`-Entscheidung im Mastering-Protokoll |

Neue Datei `src/lib/audio/gainStaging.ts` bündelt diese Politik als reine,
testbare Funktionen (`TRANSPARENT_CHAIN`, `isSignalNeutral`, `normalizationGainDb`,
`exportNormalizationTarget`, `clippingReport`, `sanitizeChain`, `cloneChain`).

---

## 4. Teil C — Einstellungen

Prüfkriterien je sichtbarer Mastering-Einstellung: bedienbar → DSP-Parameter →
Zustandsanzeige → Persistenz → Reset.

| Einstellung | bedienbar | wirkt im DSP | Anzeige | Neustart | Reset |
|---|---|---|---|---|---|
| Input/Output Gain | Fader | `dbToLin` vor/nach dem Rack | Wert im Fader + Gain-Stufen-Panel | ✅ (`masterChain`) | ✅ Modul-Reset / „Mastering auf Standard" |
| Highpass, Low/High-Shelf, 3 Bänder (Freq/Gain/Q) | Fader + Modulschalter | `calcBiquad`/`processBiquad` | LED + Fader | ✅ | ✅ Profil-Baseline |
| Compressor (Threshold/Ratio/Attack/Release/Knee/Makeup) | Fader + Schalter | `processCompressor` | LED + Makeup im Gain-Panel | ✅ | ✅ |
| Transient | Fader + Schalter | `processTransient` | LED | ✅ | ✅ |
| Stereo M/S | Fader + Schalter (Mono-Guard) | `processWidth` | LED + Mono-Hinweis | ✅ | ✅ |
| Limiter (Ceiling/Drive/Lookahead/Release) | Fader + Schalter | `processLimiter` | LED + Drive im Gain-Panel | ✅ | ✅ |
| Rack-Reihenfolge | Pfeile + Reset | `normalizeRackOrder` im Renderer | Kette im Rack-Panel | ✅ | ✅ |
| Profil + Intensität | Auswahl + Slider | `runDecisionEngine` | aktiv hervorgehoben | ✅ | ✅ |
| Ziel-Plattform / LUFS / Ceiling / max. EQ / max. Gain | Auswahl + Zahlenfelder | Regel-Engine + QA + Export | Wert im Kopf | ✅ | Plattform-Reset |
| Tuning-Modus / Ziel-Hz / Pitch-Modus / Silence-Trim | Auswahl + Feld | `applyPrecisionTuning`, `trimSilenceChannels` | Auswahl + Hinweis | ✅ | ✅ |
| Auto-Normalisierung | Schalter | `normalizationGainDb` (nur Rendering) | „an/aus (Standard)" im Panel + Toast | ✅ | ✅ |
| Auto-Gain der Regel-Engine | **neu** Schalter in Einstellungen | `EngineContext.autoGain` → `GAIN-01` | Toggle + Beschreibung | ✅ | ✅ |
| Export-Normalisierung | **neu** Schalter in Einstellungen | `renderExport({ targetLufs })` | Toggle + Beschreibung | ✅ | ✅ |

**Entfernte Attrappen:** die Modul-Schalter von „Input Gain" und „Output Gain"
hatten `onToggle={() => undefined}`. Diese Stufen sind fest im Signalweg und werden
jetzt ohne Schaltfläche als „feste Stufe" gekennzeichnet (`ModuleHeader fixed`).
Neu: `resetMasteringDefaults()` (Kette signalneutral, Profil Neutral, Intensität 70,
Tuning original, kein Trim, beide Normalisierungen aus) – Button im Mastering-Panel.

Persistenz: `AppSettings.masterChain/masterProfile/masterIntensity/masterPlatformId/
masterTuningMode/masterTargetHz/masterPitchMode/masterTrimSilence`; geladen wird über
`sanitizeChain()` (fehlende Felder → Neutral-Werte, **keine erfundenen Pegel**),
Intensität auf 0–100 begrenzt, unbekannte Profile/Tuning-Modi fallen auf Defaults.

---

## 5. Teil D — Nachweise (die 7 Pflicht-Tests)

| # | Pflicht-Test | Test | Ergebnis |
|---|---|---|---|
| 1 | Bibliothek → Mastering ohne Re-Import | `src/lib/__tests__/libraryMasteringFlow.test.ts` (Store-Ebene) + `libraryAsset.test.ts` | ✅ Asset-ID identisch, Analyse aus Cache, `analyzing = false` |
| 2 | Originaldatei unverändert | `libraryMasteringFlow.test.ts`, `libraryAsset.test.ts`, `mastering_repair.test.ts` | ✅ Bibliothekskanäle bitgleich nach Transfer + Rendering |
| 3 | Einstellungen verändern den Klang | `mastering_repair.test.ts` (Output-Gain −6 dB → −6,0 dB RMS; Club-Profil ≠ Original) | ✅ |
| 4 | Loudness ohne Aktivierung kein verstärkender Effekt | `gain_staging.test.ts` (Neutral = 0 dB Summe, `normalizationGainDb` = 0 ohne Freigabe, `GAIN-01` gesperrt), `mastering_repair.test.ts` (RMS bitgleich) | ✅ |
| 5 | Kein unbeabsichtigtes Clipping | `mastering_repair.test.ts` (Limiter hält −3 dBTP; ohne Limiter +12 dB → Clipping erkannt), `gain_staging.test.ts` (`clippingReport`) | ✅ |
| 6 | A/B Original vs. bearbeitet | `mastering_repair.test.ts` (Rendern verändert das Quell-Array nicht; Profil-Render weicht messbar ab) + bestehende `ABComparePanel`/`MasterVersion`-Historie | ✅ |
| 7 | Einstellungen überleben Neustart | `src/lib/__tests__/settingsPersistence.test.ts` (Roundtrip, Reparatur, bewusst gesetzte Werte bleiben) | ✅ |

Reproduktion:

```bash
cd google_drive/extracted
npm run verify                     # Typecheck + Tests + E2E + Mutation + i18n + Build
npm run typecheck                  # 0 Fehler
npm test                           # 31 Dateien, 281 Tests, alle grün
npm run test:e2e                   # 9 E2E-Härtungstests
npm run mutation                   # Mutationstest, 19/19 getötet (100 %)
npm run i18n                       # 909 / 909 Schlüssel (100 %)
npm run build                      # dist/index.html 1.321,21 kB (gzip 474,18 kB)
```

Neue Testdateien: `libraryAsset.test.ts` (5), `libraryMasteringFlow.test.ts` (3),
`gain_staging.test.ts` (17), `mastering_repair.test.ts` (7),
`settingsPersistence.test.ts` (5), `mastering.e2e.test.ts` (9).

### 5.1 E2E-Härtung (`src/lib/__tests__/mastering.e2e.test.ts`)

Der Test fährt die echte Store-API durch: Demo → Bibliothek → Studio →
`startMastering()` → Master-Version + `masterStatus` am Titel → A/B-Varianten im
Player → `renderExport()` → simulierter Neustart (`vi.resetModules()` + derselbe
`localStorage`). Zusätzlich die Fehlerpfade: Trackwechsel während des Renderns,
unbekannter Bibliothekstitel, leerer Master, ungültige Titel ohne Audiodaten.

Dafür zusätzlich im Produktivcode gehärtet:

| Stelle | Härtung |
|---|---|
| `startMastering()` | Quelle (Asset-ID + Name) wird festgehalten; wechselt der Track während des Renderns, wird das Ergebnis **verworfen** (Toast) statt am falschen Titel zu landen; Track ohne Audiodaten → klare Meldung |
| `exportMaster()` | leerer Master → Abbruch mit Meldung statt leerer Datei |
| `loadLibraryTrackIntoStudio()` | unbekannter Titel / Titel ohne Audiodaten → übersetzte Meldung statt stiller No-Op |
| `prepareLibraryTransfer()` | wirft bei fehlenden Kanälen/Rate; `isValidLibraryAsset()` prüft vorher |
| `normalizationGainDb()` | ignoriert nicht-endliche Ziele und Stille (≤ −70 LUFS) |
| `clippingReport()` | NaN/fehlende Werte werden als „kein Messwert" behandelt, nicht als OK |
| `sanitizeChain()` | begrenzt gespeicherte Werte (Gains ±24 dB, Ceiling −24…−0,1 dBTP, Ratio ≤ 20, Width 0…2) |
| `Player.variantInfo()` | A/B-Nachweis: welche Variante mit welcher Lautheit im Player liegt |

### 5.2 Mutationstest (`tools/mutation-check.mjs`, Bericht `MUTATION_REPORT.md`)

19 Mutationen, jede entfernt genau eine reparierte Regel (Asset-ID, Kopie statt
Referenz, Analyse-Cache, Neutralität, `GAIN-01`-Freigabe, Limiter-/Kompressor-
Bypass, Normalisierung, Export-Normalisierung, Clipping-Erkennung, Ketten-
Begrenzung, Persistenz, Stale-Guard). Ergebnis: **19/19 getötet (100 %)**.

Bewusst ohne Stryker: keine zusätzliche Dev-Abhängigkeit, kein Netzinstall, und
der Umfang ist fachlich begrenzt statt flächig. Die drei zuerst **überlebenden**
Mutanten waren echte Testlücken (Stille-Gain, reiner Kompressor-Mutant,
gespeicherte „Normalisierung aus") und wurden mit gezielten Tests geschlossen –
der Score ist damit belegt, nicht behauptet. Ablauf: `node tools/mutation-check.mjs`
(`--list`, `--only=…`), jede Datei wird im `finally` wiederhergestellt.

---

## 6. Restpunkte (bewusst offen, nicht Teil dieses Auftrags)

1. **Profil-Design:** „Warm/Powerful/Club/Cinematic/Hypnotic" verstärken absichtlich
   über Makeup + Limiter-Drive. Das ist jetzt sichtbar (Gain-Stufen-Panel) und
   dokumentiert, aber nicht abgeschaltet – es ist die klangliche Identität der Profile.
2. **Rack-Reihenfolge:** Der Limiter darf weiterhin verschoben werden; ein Verschieben
   an das Ende der Kette wird lediglich per Toast gewarnt. Eine harte Sperre wäre eine
   Produktentscheidung, keine Reparatur.
3. **Clipping-Erkennung** arbeitet auf dem gerenderten Master (Sample- und True-Peak).
   Eine Warnung *vor* dem Rendern (Prognose aus Gain-Summe + Ceiling) existiert nur als
   Gain-Stufen-Anzeige, nicht als Vorab-Sperre.
4. **Bibliotheks-Persistenz:** `masterStatus` und Analyse-Cache leben in der Sitzung
   (wie die Playlist selbst). Eine dauerhafte IndexedDB-Ablage der Bibliothek ist ein
   eigener Auftrag.
5. **Multi-Channel:** Die Kette bleibt stereo-orientiert (FLAC/MP3-Guard unverändert).
