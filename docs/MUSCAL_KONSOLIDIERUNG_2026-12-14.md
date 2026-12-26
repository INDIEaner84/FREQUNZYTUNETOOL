# MUSCAL MUSIC — Architektur-Konsolidierung & Integrations-Proof

> Stand: 2026-12-14 · Branch `arena/c973f30b-frequnzytunetool` · HEAD `66bcdd8`
> Auftrag: Konsolidierung bestehender Musikfunktionen + begrenzter Integrations-Proof.
> Governance: Owner-Freigabe je Commit (ask_user) bleibt verbindlich; keine Merge-Freigabe aus eigener Initiative.

---

## 1 · Repository-Baseline (Phase 0)

| Feld | Wert |
|---|---|
| Branch | `arena/c973f30b-frequnzytunetool` (Session-Branch, nicht umbenennen) |
| HEAD | `66bcdd8` (Ecosystem P6), gepusht nach `origin` |
| Remote | `https://github.com/INDIEaner84/FREQUNZYTUNETOOL.git` |
| Merge-Basis `origin/main` | `3ad13fa` — **main ist 0 Commits voraus, dieser Branch 25 voraus** |
| PR-Zuordnung | **Kein PR für diesen Branch** (weder offen noch gemerged). PR #5/#3/#1 = andere Branches, merged; PR #4/#2 = offen, andere Branches |
| Offene Änderungen (Working Tree) | nur §13.3-Block (`composer/library.ts`, `library.test.ts`, `CreativeMode.tsx`, `docs/COMPOSER_ARCHITEKTUR.md`) — Owner-Entscheid: **„liegen lassen (später)"**, selektives `git add` in allen Commits |
| CI | 8 letzte Läufe = **success**, zuletzt `66bcdd8` |
| Offene Issues | keine (`gh issue list` leer) |
| Academy-Stand `acb9990` | CI success; 7 Dateien (+535/−3): `learning/catalog.ts`+Test, `pages/Academy.tsx`, `App.tsx`, `store.ts`, `storage.ts` (DB v7), `songLibrary.ts` (Tab `lernen → academy`) |

### Konfliktpotenzial (andere Sessions/PRs)
- **PR #4** (`arena/v4-audit-themes`, offen): ändert fast nur `local-audio-mastering-v4/**` + `.gitignore` → **kein Datei-Overlap** mit `google_drive/extracted/**` oder `docs/`.
- **PR #2** (`arena/f0047d98`, offen): ändert Root-`src/**`, `package.json` → unsere Arbeit liegt in `google_drive/extracted/**` (eigenes `package.json`) → **kein Datei-Overlap**; Restrisiko nur bei Root-Paketdateien.
- **STOP-Kriterium nicht erfüllt**: kein fremder Arbeitsstand wird angerührt; alle Änderungen ausschließlich im Session-Branch.

### Nachgewiesen vs. nicht nachgewiesen
- **Nachgewiesen (automatisiert):** 364/364 Tests (33 Dateien), tsc 0, Build ~1,09 MB, CI success je Commit der Ecosystem-Kette `1396ed7 → 5eeddcd → a6b3fb0 → 7a3fe25 → acb9990 → 66bcdd8`.
- **Nicht nachgewiesen (ehrlich):** Audio-Ausgabe, Seek-Verhalten im Browser, Academy-Töne/Klicks, MIDI-Hardware, Echtzeit-Latenz unter Last, Sichtbarkeit der UI — **kein Browser in dieser Umgebung**; Preview-Abnahme bleibt Owner-Aufgabe.

---

## 2 · Funktionsmatrix Ist-Stand (Phase 1)

Statuswerte: **1** implementiert+getestet · **2** implementiert, nicht vollständig getestet · **3** vorhanden, nicht korrekt integriert · **4** teilweise · **5** Konzept/Roadmap · **6** nicht vorhanden · **7** unklar/Nachweis fehlt.

| Bereich | Status | Beleg |
|---|---|---|
| Musikbibliothek/Playlist | **1** | `songLibrary.ts` + `__tests__/songLibrary.test.ts` (21 Tests: Roundtrip, Merge, Tabs, ChangeEvents); Store `songs` (IDB v6, `storage.ts`) |
| Song-Metadaten | **1** | `SongObject.meta` (title/artist/album/genre/durationSec/sampleRate), `updateSongMeta`, Tests |
| Globales Player-Setz-/Halteverhalten | **1** (Daten) / **2** (Hörverhalten) | `store.ts` `songContext`/`songTabs` + P2-Test (Wechsel A→B→A); Audio-Wiedergabe ohne Browser nicht abnehmbar |
| DJ Deck A/B unabhängig | **2** | `liveDj.ts` `loadTrackToDeck/toggleDeckPlay/seekDeck/auch pausiert seekbar` (Code + `djmix.test`); Live-Verhalten = Preview offen |
| Waveform/Seek (+Zoom/Snap) | **1** (Mathematik) / **2** (UI) | `deckFeatures.test.ts` (9); `DeckWaveform` mit `zoom`/`viewSeekSec` in `LiveVisuals.tsx` |
| Auto-Cues | **1** | `music.ts deriveAutoCues` + `autoCues.test` |
| Eigene Cues + Auto/Eigen-Trennung | **1** (Modell) / **2** (Live) | `DeckSnapshot.customCues`, Toggle im UI, `djAddCustomCue` + `syncDeckCuesToSong` (P3) |
| Abschnitte/Struktur + Konfidenz | **1** (Modell) / **4** (Klassifikation) | `PlaylistTrack.structure` mit `sectionConfidence` (Heuristik!); **Labels sind neutrale Cluster/„Intro/Part“ — KEIN Chorus/Drop-Nachweis** (`music.ts:37–55`) |
| Manuelle Abschnittskorrektur | **1** | `renameSongSection/trim/remove` in `songLibrary.ts` + Tests; Re-Analyse-Merge behält Eigene (Merge-Regel) |
| Composer/Pattern | **1** | `composer/projectModel.test` (15), `midiExport.test` (11), `library.test` (10+2), Arrangement-Export |
| MIDI-Aufnahme/-Wiedergabe | **2** | `audio/midi.ts` + `midi.test`, LoopStation-Recording (`creative.ts`), Transport im Composer |
| MIDI-Keyboard-Eingabe | **3** | Tastatur-/Controller-Eingabe existiert (`CreativeMode`, Controller-Mapping `26a5158`) — **in der Academy nicht angebunden** (Academy spielt nur Maus-Tasten) |
| Piano Roll | **6** | kein `PianoRoll`-Baustein (grep = 0); Composer nutzt Pattern-/Arrangement-View (`SheetMini`-Bereich in CreativeMode) |
| Harmony Builder | **1** | `composer/harmony.ts recognizeChord` + `harmony.test` (20 Tests), UI in CreativeMode (C1) |
| Academy spielbar | **1** (3 Spiele) | `learning/catalog.ts` (6 Tests): `timing_beat`, `pitch_match`, `seq_memory` = spielbar; **`sounddesign_recon` = nur Bewertungskern** (`reconstruction.ts`), UI fehlt — ehrlich als „Kern da“ markiert |
| Academy: adaptive Lernpfade | **1** (Logik) / **2** (Effekt) | `applyAttempt/adaptiveNextLevel` (`engine.test`), Persistenz IDB v7 (`storage.ts`); Hörfestigung der Spiele offen |
| Academy: Song-Verankerung | **1** | `recordLearningAttempt → recordSongLearning` (P5) + Test `songLibrary` (learning.lastResult) |
| Song-Nachspielen (PracticePassage) | **1** (Logik) / **2** (UI) | `practiceFeatures.test` (8), `PracticeRoom.tsx`, Tab `ueben → page:"ueben"` |
| Instrumente/Synthesizer | **1** | `creative.ts creativeSynth` (4 Voices), `metronome`, LoopStation; Tests `creative`-Neben? (A2-Dual-Experience) |
| Song-Verankerung/persistente Speicherung | **1** | IDB v6 `songs`, `fileSourceRef`-Wiedererkennung, `upsertSongsForTracks` |
| Akkorde im Song-Objekt | **6** | `ChordEstimate` existiert nur in der Analyse (`music.ts:9`), **wird nicht ins SongObject übernommen** (Lücke, s. §4) |
| Timeline-Vertrag (ein Marker → Song+Position) | **4** | Sections/Cues tragen Sekunden + `songId` am Track — **kein gemeinsamer Marker-Typ über Domänen** (Lücke, s. §5) |
| Übergangsobjekte persistent | **4** | `TransitionPool`+`recordUserMixPref` (Präferenzen) und `transitionOut/transitionSec` am Track; **kein volles Übergangsobjekt (Abschnitt A→B, Kurve, Verlauf)** |

**Academy-Einordnung (Auftrag):** Der Katalog umfasst **3 spielbare Übungen + 1 Bewertungskern** — keine umfangreiche Lernspiel-Sammlung. MIDI-Keyboard in der Academy: **nicht integriert** (Status 3). Song-Nachspielen: **eigene Seite + Logik, getestet** (Status 1/2). Adaptive Pfade: **Engine + Persistenz da**, in der Preview ungeprüft.

---

## 3 · Architektur-Ist-Zustand (Kurzfassung)

- **Eine Songdatenbank:** `SongObject` in IDB v6 (`songs`), stabile `id` via `songIdFor(fileSourceRef(...))`; Playlist-Tracks tragen `songId` (Sicht auf dieselben Songs, keine zweite Bibliothek).
- **Ein Player-Kontext:** `songContext`+`songTabs` (sessionlokal) überlebt Seitenwechsel; globaler Player in `App.tsx`/`MusicPlayerBar` unabhängig vom Werkzeug.
- **Eine Analyse-Pipeline:** `analyzeMusic` (BPM/Key/Sections/Chords) — wird von Library-Import und MusicPage genutzt; Konfidenzen nur dort, wo sie berechnet werden (Section-Heuristik `sectionConfidence`, Analyse `confidence`).
- **Eine Learning-Engine:** `learning/engine.ts` (Scoring/Adaptive) — Academy-UI und Song-Verankerung hängen daran; keine zweite Scoring-Instanz.
- **Ein DJ-Deck-Paar:** `liveDj.ts` als einzige Deck-Engine (Cues, Loops, XF, Transition-Typen); PracticePassage nutzt dieselbe freie Loop-Region.
- **Getrennt, aber verankert:** Composer-Pattern-Bibliothek (eigenes `projectModel`) — verlinkt über `midiRefs`, kein Ersatz für Song-Audio.

---

## 4 · Zielarchitektur: Song als zentrales Wissensobjekt (Phase 2)

### 4.1 Datenklassen (strenge Trennung)

| Klasse | Inhalte | Wohin |
|---|---|---|
| **A. Originaldaten** | Audio-Datei (nie im Speicher/Store), importierte MIDI-Dateien, Meta-Tags der Quelle | Quelle + `source.ref`; **nie** von Analysen geschrieben |
| **B. Analysedaten** | BPM/Confidence, Key/Confidence, Taktart, Dauer, Sections + `method/confidence/analyseVersion`, Chords, Energie/Onset | `SongObject.analysis` + `sections[]` (nur `origin:"auto"`) |
| **C. Nutzerobjekte** | Cues (`origin:"user"`), manuelle Sections (`origin:"user"`), Notizen, Loop-Regionen, eigene Übergänge, Arrangements | `cues[]`, `sections[]` (user), `notes[]`*, Arrangement im Composer |
| **D. Abgeleitete Objekte** | Lernstände, DJ-Präferenzen, Vorschläge | `learning`, `userMixPrefs`, Academy-Store |

\* = neues Feld (siehe 4.2).

### 4.2 Ist-Modell vs. Zielmodell (`SongObject`)

| Ziel-Feld (Auftrag) | Ist | Aktion |
|---|---|---|
| stabile Song-ID | ✅ `id` | — |
| Audio-Quelle/Asset-Ref | ✅ `source {kind, ref}` (Audio nie gespeichert) | — |
| Metadaten/Urheber | ⚠️ `meta` ohne Komponist/Texter | optional erweiterbar (`composer?`), nicht blockierend |
| BPM + Konfidenz | ⚠️ `analysis.bpm`, Konfidenz global (`confidence`) | präziser: `bpmConfidence?` bei nächster Iteration |
| Tonart + Konfidenz | ⚠️ `keyPc/keyMode/camelot` | dito `keyConfidence?` |
| Taktart | ❌ nicht vorhanden | **offen** (Analyse liefert keine Time-Signature) |
| Dauer | ✅ `meta.durationSec` | — |
| Audio-/Analyseversion | ⚠️ `analyzedAt`, aber **keine Analyse-Version** | `analysisVersion?` ergänzen (Schema-Version des Analyse-Outputs) |
| Abschnitte/Zeitmarker | ✅ `sections` inkl. `method/confidence/origin` | — |
| Akkorde/Harmoniefolgen | ❌ nur Analyse-lokal (`ChordEstimate`) | **Lücke:** `chords?: {t,dur,label,conf}[]` übernehmen (B-Klasse) |
| MIDI-Referenzen | ✅ `midiRefs` (Pattern-IDs + `offsetSec`) | — |
| Instrumente/Arrangement | ⚠️ nur im Composer-Projekt | via `midiRefs`/Projekt-Verweis ok, kein Duplikat |
| eigene Marker/Cues | ✅ `cues` | — |
| Lernfortschritt/Übungen | ✅ `learning` + IDB v7 | — |
| persönliche Notizen | ❌ | **Lücke:** `notes?: {at, text, sec?}[]` (C-Klasse) |

**Versionierung/Migration:** IDB-Versionen v4→v7 kumulativ (`storage.ts onupgradeneeded` mit `if (!contains)`); Felder sind **optional** → bestehende Songs brauchen keine Migration (Abwärtskompatibel, `validateSong` toleriert Zusätze).
**Referenzstabilität:** `fileSourceRef(name,size,lastModified)` als Wiedererkennung; `songId` unveränderlich; Pattern-Verweise über `midiRefs` (kein Hard-Copy).

---

## 5 · Unified Musical Timeline (Phase 3) — Integrationsvertrag

### 5.1 Vertrag (technisch umgesetzt als `TimeMarker`-Semantik)

```
Zeitmarker = { songId, startSec, endSec?, kind, origin, method?, confidence?, analysisVersion? }
kind ∈ section | cue | loop | transition | note | midi | chord | learning
origin ∈ auto | user
```

**Im Code heute:** `SongSection {startSec,endSec,label,origin,method,confidence}`, `SongCue {sec,origin}`, Track-Loop (`loopStart/loopEnd`), `midiRefs.offsetSec`, PracticePassage `{fromSec,toSec}` — alle in **Sekunden relative zumselben Song** über `songId` referenziert. Der gemeinsame Nenner ist damit **faktisch gegeben**, aber **nicht als eigener Typ formalisiert** (Status 4 → Proof unter §8 formalisiert die Referenz über die eine ID).

### 5.2 Ehrlichkeitsregel für Klassifikation (umgesetzt)
- Erkannte Sprünge erzeugen **neutrale Cluster-Labels** (`Part N`, Sektionen) bzw. `Intro` nur am Anfang (`music.ts deriveAutoCues`).
- **Kein Chorus/Drop/Verse-Claim** ohne Nachweis; `sectionConfidence` nennt die Heuristik (Basis 0.55, +Energie, +Onset) — ausdrücklich **kein ML**.
- **Manuelle Korrekturen:** `origin:"user"` wird bei Merge/Re-Analyse **nie überschrieben** (Merge-Regel: Auto-Übernahme nur, wenn keine eigenen Einträge) — getestet (`songLibrary.test` P1/P3).

### 5.3 Offene Vertragslücken
1. Kein `analysisVersion`-Feld (Re-Analyse-Nachweis).
2. Kein `timeSignature`.
3. Chords nicht im SongObject.
4. Marker-Typ nicht als gemeinsame Klasse exportiert (nur konvergente Felder).

---

## 6 · DJ, MIDI, Composer, Jam, Academy — Integrationsstatus (Phasen 4–6)

- **Deck-Unabhängigkeit:** beide Decks eigenständig (laden/pausieren/seeken, auch pausiert seekbar) — Code in `liveDj.ts`; Waveform-Klicks wirken auf das jeweilige Deck (Deck-lokaler `onSeek`), Cues deck-lokal (`customCues` je Deck, Track-Wechsel setzt zurück) — **getestet auf Modellebene, Live-Preview offen**.
- **Abschnitte auf der Timeline:** Sections im Song-Details-Panel (anklickbar → Position) + Deck-Loop-Region — **teilweise** (kein Marker-Overlay auf dem Deck-Waveform-Canvas).
- **Übergangsobjekte:** `transitionOut/transitionSec` je Track + Pool-Präferenzen + P6-XF-Rampe — **kein** vollständiges A→B-Übergangsobjekt mit Kurve/Verlauf (offen, ehrlich).
- **MIDI↔Audio-Zeitachse:** `midiRefs.offsetSec` + PracticePassage-Bezug zeigen dieselben Sekunden; **keine** gekoppelte Audio/MIDI-Clock-Wiedergabe (Echtzeit-Sync = offene Architekturfrage; Latenz-Gate `b0e97e0` misst Timer-Jitter, ehrliche Grenze).
- **KI-Regel:** alle Analysen deterministisch, keine KI im Echtzeitpfad (Prinzip im Code eingehalten: `analyzeMusic` läuft beim Import/Trigger, nicht im Audio-Tick).
- **Bibliothek als Einstieg:** Song-Details mit Metadaten/Analyse/MIDI/Lern-Referenz + 8 kontextuelle Tabs; globale Player-Position bleibt erhalten (P2-Test) — **keine** parallelen Player/Bibliotheken eingeführt.

---

## 7 · Open-Source-Benchmark & Lizenzen (Phase 7)

| Projekt | Lizenz | Relevanz | Übernahme? |
|---|---|---|---|
| Mixxx | GPL-2.0+ | Deck-Modell, XF/Transition-Presets, Crate-Logik | **Inspiration UX/Architektur nur** (Copyleft: keine Codeübernahme in proprietären Kontext) |
| Ardour | GPL-2.0+ (Binaries kommerziell) | Session/Region-Timeline, Marker-Typen | Inspiration für Marker-Modell (§5) |
| LMMS | GPL-2.0+ | Pattern/Arrangement, Song-Objekt-Trennung | Inspiration Composer-UI |
| MuseScore Studio | GPL-3.0 | Notendarstellung, Style-Export | Inspiration MIDI-Export/Notation |
| KDE Minuet | GPL-2.0 | Gehörtraining-Übungsaufbau | Inspiration Academy-Struktur |
| LenMus Phonascus | GPL-3.0 | Theorie-/Gehör-Drills | Inspiration Lernpfade |

**Empfehlung:** 1) UX/Architektur-Inspiration überall zulässig; 2) Algorithmen-Übernahme nur nach Einzelfall-Lizenzprüfung (GPL-kompatibel nur bei GPL-Abgabe unseres Codes — **bewusst nicht**); 3) direkte Codeübernahme: **keine**; 4) externe Komponenten: **keine** (Audit-Regel: neue Deps erst nach Lizenzverifikation; bestehende Palette/React bleiben). Ergebnis: MUSCAL bleibt eigenständig, konvergiert konzeptionell (Marker, Crates→Playlists, Gehörtraining).

---

## 8 · Integrations-Proof (Phase 8)

**Gewählter Proof:** *Ein Song wird einmal geladen und über mehrere Werkzeuge hinweg konsistent referenziert* — automatisiert in `src/lib/__tests__/integrationProof.test.ts`:

1. Song in der Bibliothek anlegen (`SongObject` mit Meta+Analyse+Sections+Cues+MidiRefs) → Store `songs`.
2. Metadaten/Analyse lesbar (`getState().songs`, `analysis`-Felder).
3. Gemeinsame Timeline: Sections als Zeitmarker derselben `songId`.
4. Passage markieren (eine Section = Passage) + Zeitkonvertierung `viewSeekSec` (DJ-Zoom) auf dieselbe Passage.
5. DJ-Bezug: Playlist-Track mit **derselben `songId`**, Passage-Seek-Ziel = `section.startSec`.
6. MIDI-Bezug an derselben Position: `midiRefs.offsetSec` innerhalb der Passage.
7. Übung mit derselben Song-ID: `recordLearningAttempt` bei gesetztem `songContext` → `learningState` **und** `song.learning.lastResult` (P1-Vertrag).
8. Zurück zur Bibliothek: `rememberSongTab/tabForSong`-Roundtrip + Kontext bleibt erhalten.

**Nicht abgedeckt (dokumentiert, keine Attrappe):** tatsächliche Audio-Wiedergabe/Seek-Klang, MIDI-Clock-Echtzeit, Browser-UI — manuelle Preview-Abnahme (§11).

---

## 9 · Qualität, Sicherheit, Effizienz (Phase 9)

- **Typ-/Datenintegrität:** `validateSong` (Reihenfolge/IDs), optionale Felder abwärtskompatibel, tsc 0.
- **Persistenz/Migration:** IDB v4→v7 kumulativ; Reload-Verhalten nur rechnerisch geprüft (kein Browser).
- **Fehlerbehandlung:** IDB-Aufrufe `catch` (ohne indexedDB still), Analyse-Try/Catch mit Fallback.
- **Performance:** Analyse beim Import (nicht im Tick); Waveform-Canvas rendert nur das Zoom-Fenster; Academy-Ticker 200 ms; **große Bibliotheken:** lineare Suche (`find`) — ab ~10k Songs optimierungswürdig (offen, nicht kritisch).
- **Speicher:** Audio nie im Store; Peaks je Deck gecacht.
- **Offline:** reine Client-App, kein Server-Zwang; keine externen Calls im Musikpfad.
- **Barrierefreiheit:** Buttons mit `title`/`aria-label` teilweise vorhanden — **nicht** durchgängig (offen).
- **Resource-Efficiency-Layer:** deterministische Analysen mit Konfidenz-Ausweis, kein ML im Live-Pfad; Token-/KI-Kosten: **nicht einschlägig** (KI-frei).
- **Testabdeckung:** 33 Dateien / 364 Tests (nach Proof: 365+); Domänen mit Tests: SongLibrary, deckFeatures, practiceFeatures, learning, composer, djmix, harmony, midiExport, latencyGate.

---

## 10 · Umgesetzte Änderungen dieses Auftrags

- `docs/MUSCAL_KONSOLIDIERUNG_2026-12-14.md` (dieses Dokument) — Baseline, Matrix, Zielmodell, Timeline-Vertrag, OSS-Benchmark, Proof-Beschreibung.
- `src/lib/__tests__/integrationProof.test.ts` — automatisierter Integrations-Proof (8 Schritte, eine Song-ID).

### Long-Run-Nachschlag („alles was offen ist", gleicher Tag)

| Paket | Umgesetzt |
|---|---|
| **A Datenmodell** | `SongObject.chords[]` (B-Klasse, aus `music.chords` über `makePlaylistTrack → buildSongFromTrack`, Merge nur wenn leer), `SongObject.notes[]` + `addSongNote/removeSongNote` (C-Klasse, UI im Song-Details: Notizfeld @ Position, Liste, Löschen), `analysisVersion` (`ANALYSIS_VERSION = analyzeMusic-v1` in `SongAnalysisRef`, default in `setSongAnalysis`), `validateSong` prüft chords/notes; Chords-Anzeige im Song-Details |
| **B Timeline-Vertrag** | `TimeMarker`/`TimeMarkerKind` + `toTimeMarkers(song)` in `songLibrary.ts` — sections/cues/chords/notes/midiRefs als eine sortierte Marker-Liste mit `songId`, `origin`, `method`, `confidence`, `analysisVersion`; Tests belegen Auto/user-Trennung |
| **C Academy-MIDI** | MIDI-Keyboard-Eingabe über die **bestehende** `MidiEngine` (`audio/midi.ts`, keine zweite Quelle): „MIDI verbinden"-Button mit ehrlichem Status, `midiNote$`-Dispatcher; Pitch/Sequenz/Timing spielen auf echte Noten (fold auf C4..B4) |
| **D Übergangsobjekte** | `TransitionRecipe` (Positionen, BPM, Camelot + `camelotDistance`, Typ, Dauer — **Fakten, keine Gut/Böse-Behauptung**), IDB **v8** Store `transitions`, `saveTransitionFromDecks/delete/load`, DJ-Panel „Übergangsobjekte (A → B)" mit Anwenden (= XF-Rampe) und Löschen; `parseCamelotCode` getestet |

**Teststand nach Long-Run: 373/373 (34 Dateien) · tsc 0 · Build 1.096,87 kB.**

### Retro-/Analog-Nachschlag (zweiter Durchgang, „was noch fehlt/übersehen")

| Paket | Umgesetzt |
|---|---|
| **E Taktart** | `analyzeMusic.assumedMeter` → `meta.timeSignature` (Text mit „angenommen", nie als Fakt behauptet), `PlaylistTrack.timeSignature`, Merge übernimmt nur wenn leer, UI/Tests |
| **F Retro/Analog-Themes** | 2 neue Themes: **`valve-glow`** (Vakuumröhren-Glühen, Kupfer/Bernstein) und **`flip-clock`** (Flip-Clock, hell, `isLight`) — vollständige Tokens in `theme-tokens.css`; **WCAG-2.1-Kontrast-Matrix (themeMatrix) bestanden**; alle Theme-Tests auf 20 angepasst (themeSystem/themeMatrix/studio_gen3) |
| **G Song-Backup** | `exportSongLibrary` (JSON v1, ohne Audio) + `importSongLibrary` (Format-/Validierungsprüfung, **Merge schützt eigene Änderungen**, ehrliche Zusammenfassung), Buttons „Song-Backup/Restore" in der Bibliothek |
| **I Song-Wissen in der Suche** | `runLibraryQuery(..., songs?)`: Notizen/Cues/Abschnitte des zugehörigen Songs treffen zusätzlich (Grund im `appliedRules`-Log ausgewiesen); Aufrufer mit `app.songs` angereichert |

**Bereits vorhanden, geprüft (nicht offen):** HelpCenter-Volltextsuche, regelbasierte Sprachsuche der Bibliothek, Drive-Sync für Jams (`driveSync.ts`), Home/PartyMode auf derselben Engine,19+2 Themes.

**Teststand nach Retro-Nachschlag: 377/377 (34 Dateien) · tsc 0 · Build 1.102,82 kB.**

> **ARENA ITERATION 1/5 (Architekturphase):** vollständige Long-Run-Dokumentation
> Phasen 0–20 mit frischer Baseline, Lücken-Matrix und gebündeltem Coding-Arena-
> Umsetzungsauftrag (Pakete A–G) in **`docs/ARENA_ITERATION_1_5_MUSCAL_ARCHITEKTUR.md`**
> — dieses Dokument bleibt Architektur-SSOT, dort die Ausarbeitung. **Kernkorrekturen:**
> `playbackPositionRef`/`makeWaveformCues` existieren nicht (Realnamen: `usePlayPosition`
> [ungenutzt] bzw. Deck-Cues = `track.cuePoints`); `triggerTransitionTo` = private
> LiveDJ-Methode (externe Steuerung = `djTriggerTransitionNow`).

## 12 · Empfohlene nächste Meilensteine (aktualisiert)

- ~~SongObject `chords[]`/`notes[]`/`analysisVersion`~~ ✅ erledigt (Paket A)
- ~~Marker-Typ als exportierten Vertrag~~ ✅ erledigt (Paket B)
- ~~Academy-MIDI-Eingabe~~ ✅ erledigt (Paket C, Geräte-Test = Preview offen)
- ~~Übergangsobjekt A→B~~ ✅ erledigt (Paket D, „Anwenden" = bestehende XF-Rampe)
- ~~Taktart~~ ✅ als ehrliche Annahme übernommen (Paket E); **offen:** bessere Meter-Erkennung (Analyse-Ausbau)
- ~~Retro/Analog-Themes~~ ✅ (valve-glow, flip-clock; WCAG-Matrix grün)
- ~~Song-Backup/Restore~~ ✅ (JSON offline; Drive-Sync für Songs bewusst nicht, da OAuth-Setup des Owners nötig)
- ~~Song-Wissen in der Suche~~ ✅ (Notizen/Cues/Abschnitte)
- **Weiter offen:** Piano Roll, Preview-Abnahme (Owner), MIDI-Hardware-Test, große Bibliotheken (Index statt `find`), Barrierefreiheit (teilweise), Cover-Bilder (keine Datenquelle), gekoppelte Audio/MIDI-Clock.
