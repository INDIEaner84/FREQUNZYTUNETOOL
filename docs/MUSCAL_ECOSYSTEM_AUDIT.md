# MUSCAL MUSIC ECOSYSTEM — Architektur-Audit, Benchmark & Integrationsplanung

> **Phase: nur Analyse, Bestandsaufnahme, Spezifikation.**
> Keine Implementierung, keine Commits/Pushes/Merges in dieser Auditphase.
> Stand: 2026-12-14 (P6) · Branch `arena/c973f30b-frequnzytunetool` · Roadmap P0–P6 vollständig umgesetzt (siehe §15) · §13.3-Block weiterhin uncommittet (Owner: „liegen lassen (später)")
> Belege = Datei/Fundstelle im Repo; „Preview" = manuelle Browser-Abnahme (in dieser Umgebung nicht durchführbar → überall **OFFEN**, ehrlich).

---

## 1 · Ist-Zustand mit belegten Implementierungsnachweisen

Kriterien: ① Code ② GUI ③ funktionsfähig (Logik) ④ automatisiert getestet ⑤ manuell Preview ⑥ Persistenz.

| # | Funktion | ① | ② | ③ | ④ | ⑤ | ⑥ | Belege / Befund |
|---|---|---|---|---|---|---|---|---|
| 1 | Playlist & Audio-Bibliothek | ✓ | ✓ | ✓ | Teil | OFFEN | **NEIN** | `PlaylistDj.tsx` (Tags, Rating, Favoriten, Suche), `intelligence.ts:runLibraryQuery`, `trackRegistry.test` — **Playlist ist sessionlokal**: kein `localStorage`/Store-Eintrag in `store.ts`, kein Restore beim Neuladen |
| 2 | Track-Metadaten & Dateiimport | ✓ | ✓ | ✓ | Teil | OFFEN | Session | `parseBasicMetadata` (intelligence.ts), File-Inputs in Home/PartyMode/PlaylistDj (wav/flac/mp3/ogg/m4a + Ordner); Metadaten landen nur im `app.track`-State |
| 3 | Globaler Player | ✓ | ✓ | ✓ | Teil | OFFEN | Position: **NEIN** | `render.ts:211 class Player`, `store.ts:player/seekTo/stopPlayback`, `MusicPlayerBar` global in `App.tsx:538` (bedingt); Wiedergabeposition wird nicht persistiert |
| 4 | DJ Deck A & B | ✓ | ✓ | ✓ | Teil | OFFEN | Teil | `liveDj.ts:LiveDjPlayer` (`loadTrackToDeck`, `toggleDeckPlay`, `seekDeck`, EQ, `restoreSessionState`), `dual_experience.test` (Beat-Sync ±16 %, Halb-/Doppeltempo) |
| 5 | Waveform & Seek | ✓ | ✓ | ✓ | **NEIN** | OFFEN | — | `DeckWaveform` (LiveVisuals) mit `onSeek → djSeekDeck`, `WaveformCanvas` für Mix — **kein Zoom** im Repo (grep „zoom" ohne Treffer in PlaylistDj) |
| 6 | Auto- & Custom-Cues | ✓ | ✓ | ✓ | ✓ | OFFEN | Session | `music.ts:deriveAutoCues` + `autoCues.test` (Intro, ≥3 dB/40 %, min 8 s, max 3); Custom: `djAddCustomCue/djRemoveCustomCue` + Toggle Auto\|Eigene; Deck-Restore via `restoreSessionState` |
| 7 | Songstruktur & Abschnittserkennung | ✓ | ✓ | Teil | Teil | OFFEN | — | MusicPage „Songstruktur (Self-Similarity + Novelty)", `SSM`-Panel, `analyzeMusic`; **Befunde:** keine Konfidenzwerte an Segmenten (grep `confidence` in `analysis.ts` = 0), **keine manuelle Segment-Korrektur**, Composer-Sections sind ein eigenes (Pattern-)System, kein Audio-Songabschnitt |
| 8 | Loop-Funktionen | ✓ | ✓ | ✓ | ✓ | OFFEN | ✓ | LoopStation (Audio, `creative.ts`, A2-Tests), DJ-Beat-Loops `loopBeats: 0\|4\|8\|16` (liveDj.ts:38) — **Befund: keine frei definierbaren Loop-Bereiche** (nur feste Beat-Längen) |
| 9 | Crossfader & Übergänge | ✓ | ✓ | ✓ | Teil | OFFEN | Teil | `setCrossfader` + GUI-Slider, `djmix.ts` `TRANSITION_TYPES/renderPlaylistMix/pickRandomTransitions`, `triggerTransitionNow`; Übergangs-Pool + `recordUserMixPref` (Präferenz-Lernen) — **kein persistentes Übergangsprofil pro Songpaar** |
| 10 | BPM- & Tonarterkennung | ✓ | ✓ | ✓ | ✓ | OFFEN | Teil | `analyzeMusic` (BPM 55–200, Kandidaten-Scoring, keyPc), `music.test`, Camelot `toCamelot/camelotDistance`, `compatibilityFit` + Confidence-Tests (`trackRegistry.test`) |
| 11 | Composer & Arrangement | ✓ | ✓ | ✓ | ✓ | OFFEN | ✓ | Pakete A1–D2 + UI-Iteration + Arrangement-Export (`0e975d8`…`b0e97e0`), `projectModel.test` 12, `midiExport.test` 11, Store `composer` |
| 12 | MIDI Auf/Wiedergabe/Export | ✓ | ✓ | ✓ | ✓ | OFFEN | ✓ | `midi.ts` (In/Out/CC), `midiRecording` (Replace/Overdub/Take/PatternCapture), `midiExport` Standard-.mid, `midi.test`/`midiRecording.test` |
| 13 | MIDI-Noten ↔ Audio | ✓ | Teil | ✓ | Teil | OFFEN | — | `triggerNoteDown/Up → CreativeSynth` (Tastatur/MIDI-In, CreativeMode), Metronom-Ebene — **Befund: kein Songabschnitt wird gleichzeitig Audio + MIDI-Timeline synchron abgespielt** (fehlt); Jitter-Gate `latencyGate.ts` misst nur Timer-Timing |
| 14 | Harmony Builder | ✓ | ✓ | ✓ | ✓ | OFFEN | ✓ | `harmony.ts` (`recognizeChord`, `suggestNextChords`, `harmonicFit`), `harmony.test` 20, Panel zwischen Keyboard und Metronom |
| 15 | Jamming & Synchronisation | ✓ | ✓ | ✓ | Teil | OFFEN | ✓ | `JamMachine.tsx` (Akkord-Engine, Progression, Griffbrett, Step-Composer), Store `jams` + Drive-Sync-UI; **Befund: keine eigene JamMachine-Testdatei** — Regression nur indirekt (projectModel/midiRecording als Migrationsbasis) |
| 16 | MUSCAL Academy (Oberfläche) | ✓ | ✓ | ✓ | Teil | OFFEN | — | `LearningMode.tsx` = Lern-Tour/Dock (`LEARNING_LESSONS`, HelpLevel) + `Rhythmustrainer` im Metronom-Panel |
| 17 | Lernspiele (Intervalle, Tonleitern, Akkorde, Rhythmus, Notenlesen, Synth, Nachspielen, adaptiv, Fortschritt) | **Engine-only** | **NEIN** | ✓ (Logik) | ✓ (Engine) | OFFEN | **NEIN** | `learning/engine.ts` (`scoreTiming/scorePitch/scoreSequence/adaptiveNextLevel`), `reconstruction.ts` (Synth-Rekonstruktion) — **grep aller `.tsx` auf `@/lib/learning`, `checkParams`, `scoreSequence` = 0 Treffer: keine Spielfläche**; `ProgressRecord` nirgends persistiert; **Notenlesen-Spiel fehlt** |

**Kernsätze:** Roadmap-/Doku-Einträge gelten nicht als Nachweis — alles Obige stützt sich auf Dateien/Tests im Repo. **Völlig offen bleibt die manuelle Preview-Abnahme (⑤)**: kein Browser in dieser Umgebung (Playwright gesperrt), bisherige Sichtabnahme `docs/THEME_ABNAHME_2026-12-16.md` = OFFEN.

---

## 2 · Funktions- und Integrationsmatrix (Open-Source-Benchmark)

**Lizenzregel (verbindlich):** GPL/LGPL/AGPL/PolyForm → **nur Konzepte/Ideen, kein Quellcode, keine Assets, keine Abhängigkeit**. Alle hier genannten Lizenzen aus Projekt-LICENSE/README (Recherche 2026-12-14).

| Originalfunktion | Projekt (Lizenz) | MUSCAL-Bestand | Übernahmeidee (nur Konzept) | Verbesserung für MUSCAL | Lizenz-Urteil |
|---|---|---|---|---|---|
| Dual-Deck, Sync Lock, Beatgrid | Mixxx (GPL-2.0-or-later) | LiveDjPlayer, BeatSync ±16 %, BPM-Halb/Doppel | Beatgrid-Anzeige als parallele Marker, Snap-to-Beat beim Seeking | **Waveform-Zoom + beatgenaues Snap** fehlt | Konzept ok, Code tabu |
| Hot Cues, Cue-Import (Rekordbox/Serato) | Mixxx (GPL-2.0+) | Custom/Auto-Cues, Auto\|Eigene-Toggle | Cue-Import-Mapping als Format-Spezifikation (JSON-Schema) | Cue-Persistenz über Sessions hinweg | Konzept ok |
| Automatische Loop-Bereiche, Loop-Import | Mixxx (GPL-2.0+) | Beat-Loops 4/8/16 | Frei ziehbare Loop-Region (Start/Ende in Wellenform) | Loop-Region manuell statt fester Beats | Konzept ok |
| Noteneingabe, MusicXML/MIDI-Import, Wiedergabe | MuseScore 4 (GPL-3.0; v3 war GPL-2.0-only) | MIDI-Export (.mid), keine Notenanzeige | Notenansicht als sekundäre Darstellung desselben `PatternVersion.events`-Arrays | Ein Ereignis-Modell für Notenanzeige + Export + Nachspielen | **Nur Konzept (GPL-3)** |
| Timeline, Audio+MIDI in einer Session | Ardour (GPL-2.0-or-later; Binaries kommerziell) | Composer-Arrangement (MIDI) + LoopStation (Audio) getrennt | Song-Timeline als gemeinsame Achse (Abschnitte + Slot-Typ) | **Audio-Loop-Slots in die Arrangement-Timeline** | Nur Konzept |
| Piano Roll, Step-Sequencer, Song-Editor | LMMS (GPL-2.0-or-later) | Step-Composer (Jam-Migration), Arrangement-Panel | Piano-Roll-Prinzip: Zeile=Spur, Spalte=Zeit, Klick setzt Note | Noten-Editing im Composer (aktuell nur Aufnahme) | Nur Konzept |
| Gehörbildung: Intervalle, Akkorde, Tonleitern, Rhythmus (~40 Übungen) | Minuet/KDE (GPL-2.0) | Engine `scorePitch/scoreSequence/scoreTiming` **ohne UI** | Übungs-Catalog-Struktur (Kategorie → Übung → Level) als Datenmodell | **Spielfläche auf die vorhandene Engine setzen** | Nur Konzept |
| Theorie-Übungen: Intervalle, Noten, Akkorde, Kadenzen, Rhythmus, interaktive Bücher | LenMus (GPL-3.0) | `harmony.ts` (Regeln), Glossar/HelpCenter | „Interaktives Buch" = Lektion + eingebettete Übung (HelpCenter-Lektionen als Träger) | Lektionen direkt mit Engine-Übung verknüpfen | Nur Konzept (GPL-3) |
| Übungsloops, Speed Trainer, gemeinsames Jammen (Practice together) | Smart Beat (**PolyForm Noncommercial 1.0.0 — source-available, NICHT Open Source!**) | LoopStation, JamMachine (lokal), Drive-Sync | Speed-Trainer-Prinzip (Tempo schrittweise steigern), Multiplayer-Runtime-Konzept | Tempo-Rampe im Nachspielen; Jam-Sync nur über eigene/öffentliche APIs | **Konzept nur; kommerzielle Nutzung des Codes/Assets ausgeschlossen; Integration in Produkt nur nach Lizenz-Check (NC-Klausel!)** |

**Abhängigkeitsprüfung:** Keine der genannten Projekte wird als Dependency eingebunden. Bestehende Deps des Repos bleiben unverändert (eigene Engines, Tone.js nicht übernommen — siehe `COMPOSER_ARCHITEKTUR.md` §8).

---

## 3 · Musikbibliothek als zentraler Einstiegspunkt (Spezifikation)

**Trennung (verbindlich, Owner-Vorgabe):**
- **Composer-Pattern-Bibliothek** = `library.ts` über Store `composer` (Pattern/Versionen) — **bleibt wie sie ist.**
- **Audio-Track-Bibliothek** = NEUES Songobjekt-Modell (unten), eigenes Store-Objekt in derselben IndexedDB (kein zweites Speichersystem).

**`SongObject` (Spezifikation — noch nicht implementiert):**

```
SongObject {
  id: SongId                // stabile, unveränderliche ID (z. B. "song_<hash>_<ts>")
  source: { kind: "file"|"recording"|"jam", ref: string }   // Datei-Handle/Record-ID
  meta: { title, artist, album, genre, durationSec, sampleRate }
  analysis: { bpm, keyPc, keyMode, camelot, confidence, peaksRef }
  waveformRef: string       // Peakes/Minimap-Referenz (gleiche Quelle wie DeckWaveform)
  sections: Section[]       // { id, startSec, endSec, kind, confidence, origin: "auto"|"manual" }
  cues: Cue[]               // { id, sec, label, origin: "auto"|"custom" }  (Deck-Cues speicherbar)
  midiRefs: { patternId, versionIdx, offsetSec }[]   // Verknüpfung zur Pattern-Bibliothek
  takes: TakeRef[]          // eigene Aufnahmen/Jams (aus Store jams/composer)
  transitionPrefs: …        // Übergangsnotizen (Deck A↔B)
  learning: { exerciseIds, lastResult }              // Lernfortschritt je Song
  history: ChangeEvent[]    // nachvollziehbare Änderungen (wer/was/wann — menschlich lesbar)
}
```

**Grundregeln:** eine Songdatenbank (kein zweites `playlist`-System parallel zu `composer`); Analyse-Ergebnisse werden **einmal** berechnet und über `Evidence<T>` (trackRegistry) mit Konfidenz abgelegt; Abschnitte immer manuell korrigierbar, Auto-Erkennung nur mit `confidence`.

---

## 4 · Kontextuelle Navigation (Spezifikation)

**Ziel: Playlist = Einstieg, Player bleibt global.**

```
Top: MUSIK │ DJ MIX │ PRO (bleibt)
  MUSIK └─ Playlist (zentrale Songliste)                ← NEU als Einstieg
           └─ Songklick → Kontext-Workspace (Tabs/Kontextmenü, keine neuen Menüs):
              [Übersicht] [Player] [Analyse] [Noten/MIDI] [Nachspielen] [Jam] [Composer] [DJ-Mix] [Lernen]
              Der zuletzt gewählte Kontext pro Song wird gemerkt.
  Global: MusicPlayerBar (Position/Wiedergabestatus/Selektion bleiben beim Seitenwechsel
          erhalten — player-Instanz ist global, nur die Sicht wechselt)
```

**Implementierungsidee (ohne Bruch):** `app.songContext: { songId, tab }` im bestehenden AppState; Song-Workspace = Sicht auf eine SongId, nicht neue Route/kein zweites Router-System. Bestehende Seiten bleiben erreichbar (Rückwärtskompatibilität).

**Was fehlt heute:** Song-Objekt-ID (Punkt 3), Kontext-Tabs, Speicherung von Song-Position über Seitenwechsel hinaus (Position lebt im globalen `player` — das ist schon richtig, muss aber am Song hängen bleiben).

---

## 5 · DJ-Pult — Ist, Lücken, Spezifikation

**Vorhanden (belegt):** beide Decks unabhängig (`loadTrackToDeck`, `toggleDeckPlay`, `seekDeck` — auch pausiert seekbar), Custom/Auto-Cues + Toggle, Beat-Loops 4/8/16, Crossfader + EQ/Kill/Filter, Beat-Sync, Auto-DJ, Übergangs-Pool + Automation im Mix-Render, BPM/Camelot je Track, Session-Restore (in-memory).

**Fehlt / Fehler / Lücken (Befunde):**

| Lücke | Spezifikation |
|---|---|
| Waveform-Zoom | Zoomstufe pro Deck (1×–16×), Mausrad/Buttons, Playhead bleibt zentriert |
| Präzises/beatgenaues Seeking | Snap-to-Beat (Grid aus BPM) als Toggle; feines Scrubbing bei Zoom ≥ 4× |
| Freie Loop-Bereiche | Loop-Region am Deck ziehen (Start/Ende), nicht nur feste `loopBeats` |
| Abschnittsmarker mit Anfang/Ende | `Section {startSec, endSec, label}` je Deck, verschiebbar |
| Automatische Struktur-Erkennung + **Konfidenz** | Novelty/SSM-Ergebnis als Marker übertragen, jeder Marker mit `confidence` (0–1); unter Schwellwert nur Vorschlag |
| Manuelle Korrektur | Marker verschieben/umbenennen/löschen; Änderung landet in `history` (§3) |
| Übergangsdefinitionen A↔B speichern | `TransitionPreset { fromDeck, toDeck, sec, type, bpmDelta, keyFit }` — wiederverwendbar, im Songobjekt oder global |
| Crossfade-Automation | existiert im Offline-Mix (`renderPlaylistMix`); Live-Automation (rampenweise XF über Zeit) ergänzen |
| Cue-/Loop-Persistenz | Decks/Cues/Sections in Store (aktuell `restoreSessionState` nur im Speicher) |

---

## 6 · MIDI & Nachspielen — Ist, Lücken, Spezifikation

**Vorhanden:** MIDI-In (Tastatur/Keyboard/CC-Mapping §13.4), Aufnahme (Replace/Overdub/Take/PatternCapture), Rolling Buffer, `.mid`-Export (Tracks + Arrangement), Harmony-Builder, CreativeSynth-Trigger, Jitter-Gate.

**Ziel-Spezifikation „Passage üben":**
1. Songabschnitt (Section/Cue-Bereich) auswählen → `PracticePassage { songId, startSec, endSec, midiRef }`.
2. Abspielen: Audio-Deck an `startSec` + **parallele MIDI-Timeline** aus `PatternVersion.events` (gleiche Zeitachse, ms-basiert — beide Systeme nutzen ms/Loop-Start, Integration über gemeinsamen `startSec`-Offset).
3. Visualisierung: Noten laufen mit (Piano-Roll-Balken über der Waveform).
4. Übungsmodus: Tempo-Rampe (Speed-Trainer-Idee, Konzept aus Benchmark), Loop des Bereichs, Metronom gekoppelt.

**Offene technische Fragen (ehrlich):**
- **Audio/MIDI-Sync:** Timer-Jitter ist messbar (`latencyGate`), **Audio-Output-Latenz ist es hier nicht** — Sync-Genauigkeit „gut genug für Übung" ist zu verifizieren (Preview + evtl. Loopback-Messung); kein sub-ms-Anspruch.
- MIDI-Output an Hardware: `midi.ts.send` existiert, Mapping persistiert (`controllerMap`) — getestet nur logisch, Gerätebetrieb OFFEN.

---

## 7 · MUSCAL Academy — Ist-Bestand und Plan

**Tatsächlich vorhanden:**

| Baustein | Status |
|---|---|
| Learning-Engine (`scoreTiming`, `scorePitch`, `scoreSequence`, `aggregateScore`, `adaptiveNextLevel`) | Code + `engine.test` ✓, **keine UI** |
| Rekonstruktions-Spiel (Synth-Parameter, `checkParams`, spektrale Distanz) | Code + Tests ✓, **keine UI** |
| Lern-Tour/Dock (`LEARNING_LESSONS`, HelpLevel, kontextuelle Hinweise) | GUI ✓ |
| Rhythmustrainer (Metronom-Panel, Beat-Indizes) | GUI ✓ |
| Chorderkennung/Progression (Harmony Builder, Jam) | GUI + Tests ✓ |
| Lernfortschritt (`ProgressRecord`) | **nicht persistent, keine Anzeige** |
| Notenlesen-Übung | **fehlt komplett** |
| Intervall-/Tonleiter-Übung als Spiel | Engine-Teile da (`scorePitch`), **kein Katalog, keine Spielfläche** |
| Songpassagen-Nachspielen | Mechanik da (B2-Ähnlichkeit, DJ-Seek), **kein Übungsmodus** (siehe §6) |

**Plan (Wiederverwendung statt neuer Engines):** Academie-Spiele = **Daten + UI auf `learning/engine.ts`** — kein zweites Scoring, keine ML. Übungskatalog als Datenmodell (Minuet-/LenMus-Konzept, GPL-Code verboten): `Exercise { id, kind: interval|scale|chord|rhythm|noteReading|reconstruct|playAlong, params, level }`; Fortschritt → Store `learningProgress` (gleiche IndexedDB); Lektionen im HelpCenter verlinken direkt auf Übungen (LenMus-Buch-Idee als Konzept).

---

## 8 · Architektur & Integrationsverträge

**Verbindliche Verträge (prüfen/ergänzen, nie brechen):**

1. **Eine Songdatenbank:** `SongObject` (§3) ist die einzige Quelle für Audio-Songs. `app.playlist` wird zur Sicht darauf (Migration mit Adapter, JamMachine-Migrationsprinzip). `composer`-Store bleibt Pattern-Bibliothek, unverändert.
2. **Eine Wiedergabe-Engine je Domäne:** globaler `Player` (Songs), `loopStation` (Loops), `LiveDjPlayer` (Decks) bleiben getrennt, **aber** teilen Zeitformat (ms) und werden über einen `Transport`-Events-Bus (`onPlay/onSeek/onPosition`) gekoppelt — keine vierte Engine.
3. **Stabile Referenzen:** `SongId` unveränderlich; `SectionId/CueId` stabil über Änderungen (Umbenennen erlaubt, ID nie); `patternId/versionIdx` wie gehabt; Verschieben/Trimmen erzeugt `history`-Events, überschreibt nichts still (§5-Leitregel des Composers gilt für Songs analog).
4. **Eine Analyse-Pipeline:** `analyzeMusic` + `Evidence<T>`-Konfidenzen; Segmente bekommen `confidence`; keine zweite BPM/Key-Berechnung irgendwo sonst.
5. **Events statt Kopien:** Songobjekt-Änderungen über bestehenden `store`-Mechanismus (Zustand), nicht über parallele Listener in drei Seiten.
6. **Cues/Abschnitte:** Auto-Cues bleiben `deriveAutoCues` (getestet); Abschnitts-Marker des DJs nutzen dieselbe `origin: auto|manual`-Semantik.

**Konfliktprüfung mit laufenden Workstreams:**

| Workstream | Konflikt? | Umgang |
|---|---|---|
| Themes/18-Designs (`75ad6cb`) | nein | neue Panels nur mit bestehenden Tokens |
| EAI-Capture | nein | unberührt |
| MMIL (native Phase, MIDI-Out) | **teilweise** | Songobjekt muss dieselbe ID/Schnittstelle für späteren nativen Player tragen (§14-Austauschbarkeit) — Format offen dokumentieren |
| Composer A–D (fertig) | **teilweise** | `midiRefs` verlinkt auf Pattern-Bibliothek; kein Ersatz, keine Änderung an `projectModel`-Verträgen |
| Controller-Mapping/Jitter-Gate (heute) | nein | DJ-/Song-Transport kann dieselben Aktionen nutzen (§13.4) |
| Drive-Sync | nein | SongObjekt-Export nutzt bestehenden GIS/Drive-Pfad, kein Fremd-SDK |
| Offener §13.3-Commit (uncommitte Dateien) | **Achtung** | Owner-Entscheid: „liegen lassen (später)" – bleibt uncommittet, selektives `git add` in allen Ecosystem-Commits |

---

## 9 · Priorisierte Roadmap mit Abhängigkeiten + Test-/Abnahmekriterien

> Implementierung erst nach gesonderter Owner-Freigabe (§11 Composer + Audit-Anweisung).

**Phase 0 — Audit-Abnahme (jetzt)**
- ✅ umgesetzt: dieses Dokument + Ledger (Commit `1396ed7`).
- Deliverable: dieses Dokument + Ledger-Eintrag.
- Abnahme: Owner liest Befunde (v. a. „Playlist nicht persistent", „Academy-Engine ohne UI", „kein Audio+MIDI-Sync", „Smart Beat = NC-Lizenz").

**Phase 1 — Songobjekt & Bibliothek (Blockiert: 0)**
- ✅ umgesetzt: `1396ed7` (CI success).
- `SongObject`-Modell + Store (gleiche IndexedDB) + Migration `app.playlist → Sicht auf SongObjects`; Dateiimport schreibt direkt SongObjects; Metadaten/BPM/Key/Cues/Sections übernehmen.
- Tests: Roundtrip (speichern/laden, ID stabil), Konfidenz-Felder, Kompatibilität mit bestehenden Playlist-Funktionen (Sort/Query-Tests bleiben grün), keine zweite Analyse-Pipeline (nur `analyzeMusic`).
- Abnahme: Neuladen behält Playlist; alter Testbestand ≥ 320 grün; tsc 0; Preview: Import → Neuladen → Song da (manuell OFFEN bis Owner).

**Phase 2 — Kontext-Navigation + globaler Player-Halt (Blockiert: 1)**
- ✅ umgesetzt: `5eeddcd` (CI success).
- Playlist als Einstieg, Song-Workspace-Tabs, `app.songContext`; Player-Position/Selektion über Seitenwechsel erhalten.
- Tests: State-Roundtrip (Wechsel A→B→A stellt Position/Tab wieder her), keine Route-Doppelung.
- Abnahme: Sichtprüfung Tabs; bestehende Top-Nav (MUSIK/DJ MIX/PRO) unverändert.

**Phase 3 — DJ-Pult-Lücken (Blockiert: 1; unabhängig von 2)**
- ✅ umgesetzt: `a6b3fb0` (CI success) — Zoom, Snap, freie Region, confidence, Cue-Sync; TransitionPresets = bestehend.
- Waveform-Zoom, Snap-to-Beat, freie Loop-Region, Abschnittsmarker mit confidence + manuelle Korrektur, TransitionPresets, Cues/Sections-Persistenz.
- Tests: Zoom-/Snap-Mathematik (rein), Marker-Modell (immutable, history), Persistenz-Roundtrip; Beat-Loop-Altverhalten unverändert (Regression).
- Abnahme: Preview Deck A/B (manuell OFFEN), Marker korrigierbar, Konfidenz sichtbar.

**Phase 4 — Nachspielen (Blockiert: 1, 3)**
- ✅ umgesetzt: `7a3fe25` (CI success) — PracticePassage, Rampe, Auto-Fade, MIDI-Bezug; Zähler im 200-ms-Takt (ehrlich).
- `PracticePassage`, Audio+MIDI- parallele Wiedergabe, Visualisierung, Tempo-Rampe, Loop-Bereich.
- Tests: Zeitachsen-Mapping (ms-Offset, Wrap), Sync-Toleranz-Dokumentation (ehrlich: Grenzen nennen), kein Anspruch sub-ms.
- Abnahme: Passage wählen → Üben → Tempo-Rampe; Messung Jitter-Gate als Kennzahl.

**Phase 5 — Academy-Spiele auf bestehender Engine (Blockiert: 1; parallel zu 3/4)**
- ✅ umgesetzt: `acb9990` (CI success) — 3 Spiele spielbar, Rekonstruktion ehrlich „Kern da", Fortschritt IDB v7 + Song-Verankerung.
- Übungskatalog-Datenmodell, UI-Spiele (Intervalle, Tonleitern, Rhythmus, Notenlesen, Rekonstruktion), Fortschritt-Persistenz (`learningProgress`), Lektions-Verknüpfung.
- Tests: Engine unverändert (bestehende `engine.test` grün), Katalog-Regeln (Level-Auswahl deterministisch), Fortschritts-Roundtrip; **keine neue Scoring-Engine, kein ML**.
- Abnahme: mindestens 2 Spiele spielbar in Preview; Fortschritt überlebt Neuladen.

**Phase 6 — Integration & Härte (Blockiert: 1–5)**
- ✅ umgesetzt: ChangeEvents mit `by` (System/Nutzer) + History-Panel, XF-Rampe 4 s (Live-Übergang ohne Auto-DJ), Doku-Update (§15). **Offen:** MIDI-Output-Gerätetest — kein Hardware in dieser Umgebung.
- Song-History/ChangeEvents, Crossfade-Live-Automation, MIDI-Output-Gerätetest (nur mit Hardware, sonst „offen"), Doku-Aktualisierung (dieses Dokument → Ist-Zustand).
- Tests: Gesamtregression (Zielzahl = aktueller Bestand + neue), tsc 0, Build, CI pro Commit, Ledger-Eintrag je Phase.

**Globale Abnahmekriterien (jede Phase):** `npx tsc --noEmit` = 0 · `npx vitest run` grün · kein Bruch bestehender Funktionen/Themes · kein zweites Speicher-/Analyse-/Wiedergabe-System · keine Implementierungsbehauptung ohne Dateien+Tests · Preview-Sichtabnahme durch Owner · **Commit/Push nur mit gesonderter Freigabe.**

---

## 15 · Umsetzungsstand P0–P6 (Ecosystem, 2026-12-14)

| Phase | Commit | Kern |
|---|---|---|
| P0 Audit | `1396ed7` | Dieses Dokument + Ledger |
| P1 Songobjekt | `1396ed7` | songLibrary, IDB v6, store `songs`, `songId` in Playlist |
| P2 Kontext-Nav | `5eeddcd` | 8 Tabs, `songContext`/`songTabs`, Tab-Leiste |
| P3 DJ-Pult | `a6b3fb0` | `deckFeatures` (Zoom/Snap/confidence), freie Loop-Region, Cue-Sync |
| P4 Nachspielen | `7a3fe25` | `practiceFeatures`, PracticeRoom, Tempo-Rampe, Auto-Fade |
| P5 Academy | `acb9990` | `learning/catalog`, Academy-Seite, IDB v7, Song-Verankerung |
| P6 Integration | (dieser) | ChangeEvents `by` + History-Panel, XF-Rampe 4 s, Doku |

**Teststand:** 364/364 (33 Dateien) · tsc 0 · Build ~1,09 MB (gzip ~319 kB) · CI success je Commit.
**Weiter offen (ehrlich):** manuelle Preview-Abnahme (kein Browser), MIDI-Output-Gerätetest (kein Hardware), Audio-/Sichtprüfung der Spiele, §13.3-Block (Owner: später), Smart Beat = nur Konzept.

---

### Anhang A · Antworten des Owners (2026-12-14)
1. ✅ „p1-first" beantwortet – Reihenfolge P1→P6 eingehalten, danach „alles" (P2–P6 ohne Zwischenfreigabe, Commit je Paket per ask_user).
2. ✅ Store `songs` in derselben IDB (v6) – umgesetzt.
3. ✅ Reihenfolge: P3 DJ-Pult → P4 Nachspielen → P5 Academy → P6 Integration.
4. ✅ Bestätigt: Smart Beat = PolyForm-NC → Konzept-Übernahme nur (kein Code).
5. ✅ „Liegen lassen (später)" – Block bleibt uncommittet (auch nicht als Neben-Effekt).
