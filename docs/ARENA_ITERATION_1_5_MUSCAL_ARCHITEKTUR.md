# ARENA ITERATION 1/5 — MUSCAL MUSIC MASTER LONG RUN
**Unified Music Intelligence · Creative Ecosystem · Architecture Consolidation**

> Architekturphase der Governance-Arena. Stand: 2026-12-14/15, Branch
> `arena/c973f30b-frequnzytunetool`, HEAD `d5bc675` (CI success).
> **Architekturzustimmung und Implementierungsfreigabe bleiben getrennt** (§0.2).
> Alle Befunde sind gegen das laufende Repository geprüft — keine Übernahme
> alter Session-Berichte als Ist-Zustand (§0.1).

**STATUS-LEGENDE:** ✅ vorhanden & nachgewiesen · 🔶 teilweise/als Annahme · ❌ Lücke · ⛔ bewusst nicht (Begründung)

---

## PHASE 0 — VERBINDLICHE BASELINE (§0.1)

### 0.1 Repository- und Sitzungsstand

| Prüfung | Befund |
|---|---|
| HEAD / Branch | `d5bc675` · `arena/c973f30b-frequnzytunetool` · mit `origin` synchron (kein ahead/behind) |
| Merge-Basis | `3ad13fa` (origin/main) |
| Working Tree | **Nur §13.3-Block uncommittet** (+100/−9): `docs/COMPOSER_ARCHITEKTUR.md`, `src/lib/composer/library.ts`, `src/lib/composer/__tests__/library.test.ts`, `src/pages/CreativeMode.tsx` — **Owner-keep, parallel-relevant** |
| Offene PRs (fremde Sessions!) | **PR#4** `arena/v4-audit-themes` „v4: Audit-Fixes P0+P1, Web-Worker, Theme-Engine, Offline-Härtung" — arbeitet in **`local-audio-mastering-v4/`** (eigenes Subprojekt) → **keine Datei-Überlappung** mit `google_drive/extracted/src/` außer `.gitignore` · **PR#2** (alt, 27.11.) „DSP Phase Vocoder/Signalsmith" — arbeitet in **`src/audio/`** (Repo-Root-Ebene, anderes Modul) → **keine Überlappung** |
| CI | Letzte6 Läufe durchgehend **success** (Konsolidierung → Long-Run → Retro-Nachschlag) |
| Aktive parallele Sessions | §13.3-Block = laufende Composer-Arbeit; PR#4 = v4-Audit; PR#2 = DSP. **Keine Konflikte in meinen Dateien.** |
| SSOT / Doku | `docs/`: `MUSCAL_KONSOLIDIERUNG_2026-12-14.md` (Architektur-SSOT), `MUSCAL_ECOSYSTEM_AUDIT.md`, `AUDIT_1013…`, `MMIL_ARCHITEKTUR.md`, `LIZENZEN.md`, `THEME_ABNAHME_2026-12-16.md`, `QA_BERICHT_2026-12-15.md`, `COMPOSER_ARCHITEKTUR.md`, `EAI_CAPTURE.md` |

### 0.2 Integrationsverträge — rekonstruiert (Produktivdateien, ohne Tests)

| Vertrag | Prod | Tests | Evidenz / Einwand |
|---|---|---|---|
| `songIdFor` | 2 | 1 | Song-Identität durchgängig (Konsolidierung A) |
| `fileSourceRef` | 2 | 2 | Referenzintegrität (A-P1) |
| `addSongCue` / `setSongContext` | 3+3 | 1+1 | Cue-/Passagen-Vertrag (Konsolidierung C) |
| `runLibraryQuery` | 2 | 1 | Sprachsuche + Song-Wissen (Paket I) |
| `exportSongLibrary` / `importSongLibrary` | 2+2 | 1 | JSON-Backup/Restore (Paket G) |
| `createMidiEngine` | 2 | 1 | Einzige MIDI-Engine (Konsolidierung C) |
| `djSetDeckRate` / `djResetDeckRate` | 3 | 0 | Genutzt von `PracticeRoom.tsx` (Tempo-Rampe) — **kein Direkttest** 🔶 |
| `djTriggerTransitionNow` / `djStartLiveTransitionNow` | UI | ind. | Externe Transition-Steuerung (Long-Run B/D) |
| `usePlayPosition()` | 1 (Def.) | 0 | ⚠️ **Hook existiert,0 Nutzer in `.tsx`** — Position-Anzeige nicht eingebunden ❌ |
| `triggerTransitionTo` | `private` in liveDj | — | 6 interne Aufrufer (Auto-DJ etc.) — **kein externer Vertrag**, Steuerung läuft über `dj*`-Wrapper ✅ korrekt eingeordnet |
| **Korrektur alter Begriffe** | — | — | `playbackPositionRef` und `makeWaveformCues` **existieren nicht** (ungenauer Handover-Sprachgebrauch); Realname: `usePlayPosition` bzw. Deck-Cues = `track.cuePoints` („Hot-Cues" = Song-Cues im Deck, `liveDj.ts:54`) |

**Storage:** IndexedDB `DB_VERSION = 8` (`storage.ts:97` — v7 learning, v8 transitions); Song-Metadaten `analysisVersion = ANALYSIS_VERSION` (`songLibrary.ts`), Analyse immer auf Original (A-Klasse) verifiziert.

**Ergebnis Phase 0:** Baseline vollständig; **keine Dateikonflikte** mit offenen PRs; §13.3 = einziger paralleler Working-Tree-Kandidat (Owner-keep).

---

## PHASE 1 — PRODUKTZIEL (15 Bereiche): IST-Zuordnung

| # | Bereich | Status | Beleg |
|---|---|---|---|
| 1 | Musikbibliothek | ✅ | `store.ts` (songs/playlist), `PlaylistDj`-Bibliotheks-Tab, Metadaten-Import |
| 2 | Song Intelligence | ✅ | `songLibrary.ts` (analyzeSong, ANALYSIS_VERSION, meta) |
| 3 | Audio Player | ✅ | `audioDsp` + globaler Player (TopBar) |
| 4 | DJ Studio | ✅ | `liveDj.ts` (Dual Deck, EQ, Loop, Cue, Transition) |
| 5 | Musical Timeline | 🔶 | TimeMarker-Vertrag (Konsolidierung) + Cue/Sections/Loop/Arrangement-Ref — **Tempo-Map fehlt** (ein BPM/Song) |
| 6 | Chord/Harmony Intelligence | ✅ | `musicTheory.ts` (ChordType, ChordSequence, camelotScore) |
| 7 | MIDI Studio | ✅ | `createMidiEngine` (WebMidi) + MIDI-Export |
| 8 | Composer | ✅ | `composer/library.ts` (Patterns/Sections, Versionen) + CreativeMode |
| 9 | Jam Studio | ✅ | `PracticeRoom` (Nachspielen), `practicePassage` |
| 10 | Instrument Intelligence | 🔶 | `soundAudit` (Klanganalyse) — **Synth-Workflow §9 unvollständig** |
| 11 | Music Academy | ✅ | Academy-Übungskatalog (P5), Difficulty |
| 12 | Musical Knowledge Graph | 🔶 | `songRelations`-Abfrage (abgeleitet) — **keine expliziten Kanten/Versionierung** |
| 13 | AI Music Assistant | ✅ | Intent-Router + Freigabe-Tokens (Konsolidierung D) — **KI-frei, regelbasiert** |
| 14 | Musical Memory | ✅ | IDB (ideas/ideasDrafts/analysis/history), Pattern-Versionen, `auditLog` |
| 15 | Creative Workflow Engine | ✅ | Ideas → Patterns → Sections → Export |

---

## PHASE 2 — SONG INTELLIGENCE (Datenmodell)

### 2.1 Vorhandene Datenbereiche (SongObject, `songLibrary.ts`)

| Bereich | Status | Feld |
|---|---|---|
| Song-ID, Titel/Interpret/Album, Dauer | ✅ | `id`, `meta.*`, `durationSec` |
| Audio-Asset/Herkunft | ✅ | `source: {kind: file/recording/jam, ref}` (fileSourceRef) |
| BPM/Konfidenz, Tonart/Konfidenz | ✅ | `analysis.bpm/keyPc/keyMode/camelot/confidence` |
| Taktart | 🔶 | `meta.timeSignature` — **Annahme** aus `assumedMeter` (ehrlich gekennzeichnet, Paket E) |
| Audioanalyse | ✅ | `analysis` + `analysisVersion` (A-Klasse) |
| Struktur/Abschnitte | 🔶 | `sections[]` (timeSec+energy) — **Energiecluster ohne Intro/Chorus-Semantik** (bewusst ehrlich, §4.1-Regel eingehalten) |
| Akkorde/Harmoniefolgen | ✅ | `chords[]`, `notes[]` (Konsolidierung A) |
| MIDI-Referenzen | ✅ | `midiRefs[]` (Konsolidierung A) |
| Instrumenteninfo | 🔶 | nur Tags/MIDI-Ref — kein Instrumentenmodell |
| Annotationen/Cues/Loops | ✅ | `notes[]` (kinds), `cues[]` (origin: auto/custom/section/loop), `loops[]` |
| Übergänge | ✅ | `transitions[]` (IDB v8, TransitionRecipe/History) |
| Lernfortschritt | ✅ | IDB v7 (learning), PracticePassage |
| Composer-Referenzen | ✅ | Pattern `source: {songId?, startSec, endSec}` |
| Versionshistorie | 🔶 | `history[]` (Journal-Einträge who/what/when) — **kein Song-Versionssnapshot** |
| Cover | ❌ | kein Datenfeld, keine Quelle (§13 „Cover-Bilder: keine Datenquelle") |
| Trennung Original/Analyse/Nutzer/abgeleitet | ✅ | `source`/`analysis`/`notes,cues,loops`/`relations` (abgeleitet) |

### 2.2 Vertragsuntersuchung

| Thema | Status | Befund |
|---|---|---|
| Versionierung | 🔶 | `analysisVersion` + Pattern-`versions[]` + `history[]` — **Song-Snapshots fehlen** |
| Referenzintegrität | ✅ | `fileSourceRef` + `songIdFor` (A-P1), Tests |
| Migration | ✅ | `storage.ts` Versionspfad bis DB v8 |
| Duplikaterkennung | 🔶 | nur über `source.ref` (ein Song pro Datei) — **keine inhaltliche Erkennung** (gleiche Datei unter anderem Pfad) |
| Import/Export | ✅ | JSON-Backup v1 (ohne Audio, Paket G) |
| Offline | ✅ | IndexedDB, keine Pflicht-Cloud |
| Wiederherstellung | ✅ | Restore-Merge schützt Nutzeränderungen (Test) |
| Datenprovenienz | ✅ | `origin`/`source`/`analysisVersion`/`history.by`/`auditLog` |

---

## PHASE 3 — MUSICAL TIMELINE (Vertrag)

**Vorhandene Marker (Konsolidierung C, `TimeMarker` in songLibrary):** Cue, Loop, Section, Note, MidiRef, Idea, Practice, Transition, Arrangement — ✅ **alle neun Kategorien bestehen** und sind songId-gebunden (wiederverwendbar in DJ/MIDI/Composer/Academy durch `songId`+`sec`).

| Vertragsbestandteil | Status | Beleg |
|---|---|---|
| Zeitreferenz (absolute Audiozeit) | ✅ | `sec: number` überall |
| Beat/Takt-Referenz | 🔶 | BPM + `beatsInLoop` (DJ) — **kein globaler Beat-Index auf Songebene** |
| BPM-Veränderung / Tempo-Map | ❌ | ein BPM pro Song; Rate-Änderungen nur live (Deck-Rate) |
| Taktwechsel | ❌ | nur Annahme „4/4" |
| Synchronisierung | 🔶 | Deck-Sync (beatSync) nur innerhalb DJ |
| Positionsumrechnung | ✅ | `sec ↔ beat` über BPM (DJ) |
| Rundungs-/Genauigkeitsregeln | ✅ | `Math.max(0, …)`, ms-Rundung in History |
| Analyseunsicherheit | ✅ | `confidence` in analysis + „angenommen"-Kennzeichnung |

**Markierungs-Wiederverwendung** ✅ nachgewiesen: `setSongContext(songId, sec)` (PracticeRoom/CreativeMode), Cue in PlaylistDj, MIDI-Export aus Songpassage, Academy-Praxis-Passage.

**Vertrag:** wie in `MUSCAL_KONSOLIDIERUNG_2026-12-14.md` §Timeline — **erweitern um:** (a) `tempoMap?: {atSec, bpm}[]` (P0-Kandidat), (b) Beat-Index-Derivation-Regel, (c) „Annahme vs. Messung"-Kennzeichnung für Takt/BPM-Änderungen.

---

## PHASE 4 — DJ STUDIO

### 4.1 Ist (✅ vollständig)
Deck A/B unabhängig (play/seek/rate) · 3-Band-EQ+Kill · Color-Filter · Beat-Loops · Cues (auto|custom, `djAddCustomCue`) · Crossfader-Rampe · Auto-DJ/Assist · Beat-Sync · Live-432 · `djTriggerTransitionNow` · Waveform (Canvas) · Analyse (A-Klasse) ✓ Tests (`djFeatures`, `liveDj`, `transitionRecs`, `deckFeatures`).

### 4.2 Musical Section Navigation (§4.1)
- 🔶 Abschnitte existieren (`sections[]`, Energiecluster, `energyClusterLabels` im Deck) und sind anspringbar (`djSeekDeck`).
- ✅ Ehrlichkeitsregel eingehalten: **Energiecluster werden nicht als Chorus bezeichnet**; Herkunft/Konfidenz werden mitgeliefert (`analysis.confidence`).
- ❌ Lücke: semantische Labels (Intro/Verse/Chorus/…) weder analysiert noch benennbar durch Nutzer (Section-Titel fehlen).

### 4.3 Transition Intelligence (§4.2)
- ✅ `TransitionRecipe` (BPM/Camelot/Energie/PreDelay/DurSec/Confidence) + `camelotScore`-Regeln + `djStartLiveTransitionNow`/Rampe (Live-Fade) + History (`transitions[]`, v8).
- 🔶 „Transition Object" existiert als Recipe+History, aber **kein persistentes Übergangsobjekt mit Nutzerkorrekturen pro Paar** (Korrektur landet als neuer History-Eintrag, nicht als editiertes Ursprungsobjekt).
- ✅ Nachvollziehbar (Regeln im Log) — **kein undurchsichtiges KI-Ergebnis**.

### 4.4 DJ-Weiterentwicklung (§4.3)
| Punkt | Status |
|---|---|
| Automatische Übergangsvorschläge | ✅ (camelotScore + Assistenten-Regeln) |
| Vorbereitete DJ-Sets / Playlist | ✅ |
| Cue-/Loop-Synchronisierung | 🔶 (Beat-Sync ja, Cue-Kopierung zwischen Decks nein) |
| Gespeicherte Übergangsvorlagen | 🔶 (Recipe-Defaults, keine benannten Templates) |
| **Set-Analyse (Energie-/Harmonieverlauf)** | ❌ **nicht vorhanden** (0 Treffer energyHistory/setAnalysis) |

---

## PHASE 5 — MIDI STUDIO & PERFORMANCE

| Punkt | Status | Beleg |
|---|---|---|
| MIDI-Input/Output/Keyboard | ✅ | `createMidiEngine` (WebMidi, single source of truth, Konsolidierung C) |
| Piano Roll | ❌ | **nicht vorhanden** (lange bekannte Lücke) |
| Aufnahme/Wiedergabe | 🔶 | Wiedergabe (Patterns/Song-MIDI) ✓; **MIDI-Recording-Workflow** nur über Import/Export |
| Noten-/Akkorderkennung | 🔶 | Audio→Analyse (A-Klasse) ✓; **MIDI→Akkorde** (live aus Eingabe) nicht |
| Quantisierung/Velocity/Timing | ✅ | `creativeSynth`/Pattern-Parameter (quantize, velocity in Pattern-Daten) |
| Tempo Maps | ❌ | wie Timeline |
| MIDI-Export | ✅ | MIDI-Export-Button (Owner-Entscheidung: .mid) |
| Instrumentenzuordnung | ✅ | `InstrumentDef`-Ref pro Pattern |
| **Note ↔ Songposition/Takt/Beat** | 🔶 | Note trägt `sec` über Pattern-`source.startSec` — **Takt/Beat-Derivation fehlt** (durch BPM ableitbar, nicht implementiert) |
| Integrationsvertrag Audio↔MIDI↔Timeline↔Composer↔Jam↔Academy | ✅ | `createMidiEngine` als einzige Engine; Practice/Creative nutzen `songContext` |
| Echtzeit/Latenz | 🔶 | AudioContext-basiert; **Messung/Kompensation offen** (kein Browser-Test möglich) |

---

## PHASE 6 — COMPOSER & CREATIVE WORKFLOW

**Ist-Flow (nachgewiesen):** Song öffnen (`songContext`) → Passage markieren (Cue/Loop, `practicePassage`) → Akkorde zeigen (ChordSequencer + `analyzeSong`) → MIDI anzeigen (MIDI-Export/MIDI-Tabs) → Pattern erstellen (creativeSynth, `addIdea`) → verändern (Pattern-Parameter) → Bass/Gegenmelodie (Pattern-Typen) → Arrangement (Sections-Ref) → **Version speichern** (`versions[]`/`currentVersion`) → anhören (`triggerIdea`)/exportieren (MIDI-Export) ✅ **der Ablauf aus §6 ist vollständig abgebildet**.

| Punkt | Status | Beleg |
|---|---|---|
| Pattern-Management | ✅ | `composer/library.ts` (Pattern/Section, CRUD) |
| Arrangement | ✅ | Sections + Arrangement-Ref (Long-Run D) |
| MIDI-Versionierung | ✅ | `versions[]`, `currentVersion`, Test (`library.test.ts`) |
| Undo/Redo | 🔶 | Versionswechsel (Vorherigen/Varianten) ✓ — **kein globales Undo/Redo** |
| Song-Referenzen | ✅ | `source.songId`, `songIdFor` |
| Instrumentenzuordnung | ✅ | `InstrumentDef` |
| Export | ✅ | MIDI-Export (auch Songpassagen) |
| Wiederverwendbarkeit | ✅ | Patterns songId-gebunden, Idee→Pattern→Section |

**§6-Prinzip „nicht isoliert":** erfüllt (`songContext` + ChordSequencer + MIDI-Export aus Songkontext).

---

## PHASE 7 — JAM STUDIO

| Modus | Status | Beleg |
|---|---|---|
| 1. Solo Jam | ✅ | PracticeRoom, Nachspielen |
| 2. Jam mit KI-Begleitung | ⛔ bewusst | Owner-Entscheidung „KI raus"; regelbasierte Begleitung (Loops/Metronom) als Ersatz |
| 3. Jam mit Songkontext | ✅ | `setSongContext` + PracticePassage + Tempo-Rampe |
| 4. Collaborative Jam (mehrere Nutzer) | ❌ | **nicht vorhanden** — Single-User-Offline-System; bräuchte Server/Transport |
| 5. Jam mit gespeicherten MIDI-Patterns | ✅ | CreativeMode-Patterns + Trigger |

| Technik | Status |
|---|---|
| Gemeinsame Clock | ✅ (AudioContext-Clock, `clock.ts`/metronome) |
| MIDI-Synchronisierung | 🔶 (WebMidi raus, **kein externer MIDI-Clock-Input** — „MIDI-Hardware-Test offen") |
| Audio-Synchronisierung | ⛔ (nur lokale Wiedergabe; Network-Audio nicht vorgesehen) |
| Latenzkompensation | ❌ (keine Messung/Anzeige) |
| Aufnahme/Wiederaufnahme | 🔶 (MIDI-Import/Export, kein Audio-Recording im Jam) |
| Arrangement-Übergabe | ✅ (`practicePassage` → CreativeMode) |
| Versionsverwaltung | ✅ (Pattern-Versionen + History) |

**Ehrlichkeitsregel (§7):** keine KI-Echtzeitgarantien behauptet — Beweis: KI ist komplett raus, alle Begleitung deterministisch.

---

## PHASE 8 — MUSIC ACADEMY

**Bestand erhalten & eingeordnet (P5, Commit `acb9990`):** Übungskatalog (Rhythmus/Intervalle/Akkorde/…), Schwierigkeit (Difficulty), PracticePassage (Passage hören/nachspielen), MIDI-Eingabe-Prüfung, Fortschritt in IDB v7.

| Punkt | Status | Beleg |
|---|---|---|
| Lernpfade | 🔶 | Übungskatalog + Reihenfolge, **kein formaler Pfad-Graph** |
| Schwierigkeitsstufen | ✅ | `difficulty` in Übungen/Passagen |
| Adaptive Übungen | 🔶 | Tempo-Rampe (nachspielbar) ✓ — **automatische Schwierigkeitsanpassung aus Fehlern nicht** |
| Fehlerdiagnose | 🔶 | Timing-/Pitch-Feedback beim Nachspielen (rhythmScore/Pitch) — **keine gezielte Fähigkeits-Zuordnung („das war die Terzverschiebung")** |
| Fortschrittsmodell | ✅ | IDB learning + Audit-Events (`learning.*`) |
| Songbasierte Übungen | ✅ | PracticePassage an Songposition |
| Wiederholungslogik | 🔶 | manuelles Wiederholen ✓ — **kein Spaced-Repetition** |
| Nachvollziehbare Bewertung | ✅ | Scores mit Herkunft (Messung, nicht Schätzung) |
| Lernfortschritt ↔ Song/Passage/Konzept | ✅ | `practicePassage(songId, sec, …)` |

*(training.ts existiert nicht — Akademie-Logik liegt in PracticeRoom/Academy/IDB; Name im Handover korrigiert.)*

---

## PHASE 9 — INSTRUMENT INTELLIGENCE & SOUND DESIGN

**Ist:** `soundAudit` (Klanganalyse: Hüllkurve/Temperament/Filter-Indizien) + `creativeSynth` (Oszillatoren/Filter/Hüllkurve/LFO/Effects als deterministische Engine) + Preset-Export.

| Workflow-Schritt (§9) | Status |
|---|---|
| 1. Klang hören | ✅ (Synth-Trigger, Preset-Preview) |
| 2. Klangcharakter analysieren | ✅ (soundAudit) |
| 3. Instrumentenparameter identifizieren | 🔶 (Audit nennt Indizien, **nicht** konkrete Synth-Parameter) |
| 4. Parameter erklären | ❌ (Glossar erklärt Begriffe, nicht den aktuellen Klang) |
| 5. Klang nachbilden | 🔶 (manuell möglich) |
| 6. Ergebnis vergleichen | ❌ (kein A/B-Vergleich zweier Klänge) |
| 7. Preset speichern | ✅ (Preset-Export) |

**KI-Wert:** Klanganalyse = klassische Signalverarbeitung (deterministisch) ✅; „Klangrekonstruktion per KI" nicht vorgesehen (bewusst, KI raus).

## PHASE 10 — MUSICAL KNOWLEDGE GRAPH

**Ist:** `songRelations(songId)` (abgeleitete Kanten: song→midiRef/section/cue/loop/idea/…), `songRelationsByKind`, Cue-Labels, History.

| Punkt | Status |
|---|---|
| Knotenidentität | ✅ (songId/midiRef.id/ideaId — durchgängig) |
| Referenzen | ✅ (`midiRefs[]`, Pattern `source.songId`) |
| Beziehungen | 🔶 **abgeleitete Views** — keine persistenten Kantenobjekte |
| Versionierung | 🔶 (nur an den Knoten: analysisVersion/Pattern-Versionen) |
| Herkunft/Konfidenz | ✅ (origin/source/confidence am Knoten) |
| Aktualisierung | ✅ (abgeleitet = immer aktuell, **kein Redundanz-Problem**) |
| Abfrage | ✅ (`songRelations*` + Sprachsuche) |
| Visualisierung | ❌ (kein Graph-View) |

**Entscheidung (Architektur):** Graph bleibt **abgeleitete Projektion** (keine zweite DB) — Visualisierung wäre reines Rendering über `songRelations`.

## PHASE 11 — AI MUSIC ASSISTANT

**Ist (Konsolidierung D, getestet in `integrationProof`):** Intent-Router (`router/intents`), Kontext-Typen (`MusicQuery`), Regel-Executoren, Freigabe-Tokens (P1–P6), Provenienz (Log), Versionsbezug (`analysisVersion`).

| Punkt | Status |
|---|---|
| Intent (8 Beispiel-Fragen abgedeckt) | ✅ (Song-Wissen/Passage/Nachspielen/Basslinie/Tonart/Übergang/Sound-Explanation/Übung — Regel-Ausführung vorhanden; „Erstelle eine Basslinie" = Pattern-Erstellung über Intent ✅) |
| Aktiver Song/Passage/Werkzeug-Kontext | 🔶 (songContext + queryResult — **aktives Werkzeug nicht im Intent** (kein pageContext-Parameter)) |
| Daten/Aktionen erlaubt | ✅ (weiße Regel-Liste, keine Fremdaktion) |
| Rückfragen bei Unsicherheit | ✅ (Intent-Router liefert Rückfrage-Texte) |
| Freigaben | ✅ (Freigabe-Tokens, Original-Schreibsperre) |
| Ergebnisprovenienz | ✅ (appliedRules/Log, „Song-Wissen durchsucht: N Treffer") |
| Versionsbezug | ✅ (analysisVersion) |
| **Keine KI überschreibt Original ungefragt** | ✅ (A-Klasse read-only + Freigabe-Gate) |

**KI-frei konform §11:** Der Auftrag erlaubt KI — **unsere Umsetzung ist bewusst regelbasiert** (Owner-Entscheidung „KI raus"); Intent/Context/Provenienz-Vertrag ist erfüllt.

## PHASE 12 — MUSICAL MEMORY

| Punkt | Status | Beleg |
|---|---|---|
| Ideen/Pattern | ✅ | IDB ideas + versions |
| Verworfene Varianten | ✅ | `variantes`/Versionen, `discardIdea` (History-Eintrag) |
| Übergänge | ✅ | transitions (v8) |
| Arrangements | ✅ | Sections + Arrangement-Ref |
| Nutzerkorrekturen | ✅ | Cue/Note/Loop-Origin (`custom`) + History (`by`) |
| Lernfortschritte | ✅ | IDB learning (v7) |
| Annotationen | ✅ | SongNotes (kinds) |
| **Gespeicherte Fakten ≠ abgeleitete Interpretation** | ✅ | `origin`/`source`/`analysisVersion` trennen Messung von Ableitung; Ableitungen (`relations`) nie persistiert |
| Nachvollziehbarkeit | ✅ | History + auditLog (wer/was/wann) |

## PHASE 13 — MUSIKBIBLIOTHEK & PRODUKT-UX

| Punkt | Status | Beleg |
|---|---|---|
| Eigene Musik/Playlists/Sammlungen | ✅ | Bibliotheks-Tab, playlists |
| Zuletzt gehört/bearbeitet | ✅ | history-Einträge + Recent-Sektion |
| Musikalische Eigenschaften/Analysezustand | ✅ | BPM/Camelot/Energie/Konfidenz in Karten |
| MIDI-Verfügbarkeit/Lernstatus | ✅ | MIDI-Ref + Learning-Marker |
| Song als Arbeitsraum | ✅ | `setSongContext` + „Song öffnen"-Aktionen |
| Situative Navigation | 🔶 | Tabs + Kontext-Buttons; **kein full Laya-Prinzip** |
| Globaler Player erreichbar | ✅ | TopBar |
| **Laya/MUSCAL-Navigation** (↑ Bereich, → Hilfe, ← zurück, ↓ Prozess) | ❌ **nicht übernommen** — Prüfung: in MUSCAL Music würde ↑/↓ = Tab-Wechsel, → = HelpCenter (besteht), ← = History-zurück; **als offene UX-Entscheidung notiert** |

## PHASE 14 — OPEN-SOURCE & TECHNOLOGIE (§14)

Vollständig in `docs/LIZENZEN.md` + `MUSCAL_ECOSYSTEM_AUDIT.md` (siehe Quellen unten). Kernregel: **Keine Übernahme ohne Lizenzprüfung**; GPL/LGPL/AGPL/lizenzlos/PolyForm-NC → Konzepte nur.

| Projekt | Lizenz | Rolle für MUSCAL | Status |
|---|---|---|---|
| Mixxx | GPL-2.0+ | DJ-Übergänge/Analyse → **Konzepte** (camelotScore nachgebaut) | ✅ Konzept |
| MuseScore 4 | GPL-3.0 | Notation → Inspiration | ✅ |
| LMMS | GPL-2.0+ | Synth/Patterns → Inspiration | ✅ |
| Ardour | GPL-2.0+ | DAW-Arrangement → Inspiration | ✅ |
| KDE Minuet | GPL-2.0 | Gehörbildung → Übungs-Ideen | ✅ |
| LenMus | GPL-3.0 | Theorie/Lernen → Konzepte | ✅ |
| Smart Beat | PolyForm-NC | Tempo → **nur Konzepte** | ✅ NC-Regel |
| WebMidi.io | MIT | MIDI (genutzt, Lizenz geprüft) | ✅ dependency |
| alphaTab/vexFlow/SoundFont2 | MIT | Noten/MIDI | ✅ dependencies |
| tonal.js | MIT | Akkorde (genutzt) | ✅ dependency |
| **Signalsmith-Breaks** (PR#2) | MIT (Drittanbieter, THIRD_PARTY_NOTICES) | Phase Vocoder — **andere Session, eigene Dateien `src/audio/`** | ⚠️ prüfen vor Merge |

**Unterscheidung eingehalten:** Inspiration (Kommentare) · algorithmische Nachbildung (eigene Regeln) · externe Abhängigkeit (MIT/Lizenz geprüft) · Codeübernahme = nie aus GPL.

## PHASE 15 — MUSCAL-ARCHITEKTUR & RESSOURCENEFFIZIENZ

| Prinzip | Status | Beleg |
|---|---|---|
| Deterministische Engine ≠ KI | ✅ | KI raus (Owner); Intent-Router regelbasiert |
| Echtzeit-Audio ↔ KI-Analyse getrennt | ✅ | Analyse workerseitig/„onDemand", AudioContext-Thread unberührt (A-Doku) |
| Aufgabenverteilung | ✅ | deterministisch (DSP/Synth/Regeln) · statistisch (A-Klasse) · lokale KI = **nicht eingesetzt** · externe KI = **nicht eingesetzt** · Nutzer = Freigabe-Tokens |
| Offline | ✅ | IndexedDB, keine Pflicht-Netzwerkaufrufe |
| Tokenverbrauch/Modellwechsel | ⛔ | keine LLM im System (bewusst) |
| CPU/RAM/Latenz-Messung | ❌ | keine Instrumentierung — „offen" |

## PHASE 16 — SECURITY, DATENRECHTE, TRANSPARENZ

| Punkt | Status | Beleg |
|---|---|---|
| Rechte importierter Audiodateien | ✅ | lokal verarbeitet, keine Uploads |
| Metadaten/Herkunft | ✅ | `source`/`meta`/`history` |
| Lokale Speicherung | ✅ | IndexedDB (v8) |
| Externe Analyse | ⛔ | keine (A-Klasse lokal) |
| Uploads | ⛔ | keine (Backup = manueller Download) |
| Modellanbieter/Datenfreigaben | ⛔ | keine Modelle |
| Löschbarkeit | ✅ | IDB-Delete je Objekt + History |
| Export | ✅ | JSON-Backup, MIDI-Export, WAV-Mix |
| Zugriffsschutz | 🔶 | Single-User-Local-App (keine Auth nötig); Browser-Profile = Schutzgrenze |
| Transparenz-Checkliste | ✅ | „Welche Daten lokal/analysiert/extern": alles lokal; in Doku festgehalten |

## PHASE 17 — ROADMAP (P0–P6 gegen tatsächliche Abhängigkeiten)

**Bestätigt oder korrigiert** — der vorgeschlagene Fork ist größtenteils **bereits umgesetzt**; Reihenfolge war logisch korrekt:

| Punkt | Auftrag | **Ist** | Bewertung |
|---|---|---|---|
| P0 Gemeinsame Grundlage | Song-ID, Modell, Timeline, Audio/MIDI-Ref, Player | ✅ **erledigt** (songIdFor, SongObject, TimeMarker, createMidiEngine, globaler Player) | bestätigt |
| P1 Bibliothek/Song-Intelligence | Metadaten, Analyse, Abschnitte, Annotationen | ✅ erledigt | bestätigt |
| P2 DJ Intelligence | Decks, Timeline, Cues, Loops, Übergänge | ✅ erledigt (+Set-Analyse offen) | bestätigt |
| P3 Composer/MIDI | MIDI-Ref, Pattern, Arrangement, Passagen | ✅ erledigt (+Piano Roll offen) | bestätigt |
| P4 Jam | Clock, Sync, Recording, AI-Begleitung | 🔶 Clock/Sync/Passage ✓ · Recording nur MIDI · AI-Begleitung bewusst raus | teilweise korrigiert |
| P5 Academy | Pfade, Songübungen, adaptiv, Fortschritt | 🔶 Übungen/Passage/Fortschritt ✓ · Pfade/Adaptivität offen | teilweise |
| P6 Musical Intelligence | Graph, Assistent, Instrument, Memory | 🔶 abgeleiteter Graph ✓ · Assistent (regelbasiert) ✓ · Memory ✓ · **Instrument-Workflow offen** | teilweise |

**Korrigierte Reihenfolge für den Coding-Arena-Auftrag (nächste Iteration):**
1. **P0′ Tempo/Beat-Grundlage** (`tempoMap`, Beat-Index) — Blocker für Timeline-Vollversion, Piano Roll, Set-Analyse.
2. **P1′ Song-Snapshots + Duplikaterkennung** (Versionierung, Integrität).
3. **P2′ Set-Analyse + Transition-Template** (Energie-/Harmonieverlauf).
4. **P3′ Piano Roll** (größte Einzel-Lücke, braucht P0′).
5. **P4′ Positions-Anzeige** (`usePlayPosition` einbinden — billigster Win).
6. **P5′ Academy-Adaptivität** (Fehler→Fähigkeit→Wiederholung).
7. **P6′ Instrument-Workflow** (Parameter-Erklärung, A/B-Vergleich).

## PHASE 18 — ABSCHLIESSENDE KONSOLIDIERUNG (20 Ergebnisse)

| # | Ergebnis | Wo / Status |
|---|---|---|
| 1 | Vollständige Baseline | ✅ **diese Doku, Phase 0** |
| 2 | Musik-Funktionsmatrix | ✅ `MUSCAL_KONSOLIDIERUNG_2026-12-14.md` (§Funktionsmatrix) + Phase 1 hier |
| 3 | Architektur-Ist-Zustand | ✅ Konsolidierung §Ist + Phase 0/2–8 hier |
| 4 | Zielarchitektur | ✅ Konsolidierung §Ziel + **Phase 17-Korrektur hier** |
| 5 | Song-Datenmodell | ✅ Konsolidierung §Datenmodell + **Phase 2 hier (Feld-für-Feld)** |
| 6 | Unified-Timeline-Vertrag | ✅ Konsolidierung §Timeline + **Phase 3 hier (Lücken tempoMap/Beat-Index)** |
| 7 | DJ-/Transition-Vertrag | ✅ Konsolidierung §Transition + **Phase 4 hier (Set-Analyse-Lücke)** |
| 8 | MIDI-/Composer-Vertrag | ✅ Konsolidierung §MIDI + **Phase 5/6 hier (Piano-Roll-Lücke)** |
| 9 | Jam-Architektur | ✅ **Phase 7 hier** (Modi-Tabelle, ehrliche Lücken) |
| 10 | Academy-Zielarchitektur | ✅ **Phase 8 hier** |
| 11 | Musical Knowledge Graph | ✅ **Phase 10 hier** (ableitungs-Entscheidung) |
| 12 | AI-Assistant-Architektur | ✅ Konsolidierung §D + **Phase 11 hier** |
| 13 | Musical Memory | ✅ **Phase 12 hier** |
| 14 | UX-/Navigationskonzept | ✅ Phase 13 + THEME_ABNAHME — **Laya-Prinzip = offene Entscheidung** |
| 15 | Open-Source-/Lizenzmatrix | ✅ `LIZENZEN.md` + **Phase 14 hier** |
| 16 | Sicherheits-/Datenschutzbewertung | ✅ **Phase 16 hier** |
| 17 | Ressourceneffizienzbewertung | ✅ **Phase 15 hier** (+ Messung offen) |
| 18 | Roadmap | ✅ **Phase 17 hier** (P0′–P6′ korrigiert) |
| 19 | Offene Architekturentscheidungen | ✅ unten (Phase 19a) |
| 20 | Coding-Arena-Umsetzungsauftrag | ✅ unten (Phase 19b) |

## PHASE 19 — OFFENE ENTSCHEIDUNGEN + CODING-ARENA-HANDOVER

### 19a Offene Architekturentscheidungen (Zustimmung nötig)
1. **Tempo-Map** (`tempoMap[]` im Song) — ja/nein und Feldformat. *(Blocker für Piano Roll/Set-Analyse.)*
2. **Song-Snapshots vs. nur Journal** — Versionierungstiefe.
3. **Laya-Navigation übernehmen?** (↑/↓ Tabs, → Help, ← History).
4. **Section-Semantik** — Nutzer-Labels für Intro/Chorus erlauben (Analyse behauptet nichts)?
5. **Collaborative Jam** — drin/out (braucht Server)? *(Empfehlung: out für Local-App.)*
6. **Set-Analyse-Speicherort** — `transitions[]` erweitern vs. `setAnalysis`-Objekt.
7. **PR#2 (Signalsmith) und PR#4 (v4)** — Merge-Reihenfolge/Prüfung durch Owner (fremde Sessions, keine Datei-Konflikte mit dieser).

### 19b Umsetzungsauftrag für die Coding-Arena (gebündelt, keine Kleinteil-Prompts)

**Konfliktprüfung:** §13.3-Block (4 Dateien) bleibt unangetastet; PR#2 (`src/audio/`) und PR#4 (`local-audio-mastering-v4/`) nicht berühren; neue Arbeit nur in `google_drive/extracted/src/` + `docs/`.

**Arbeitspaket A — Tempo/Beat-Grundlage (P0′)**
- Dateien: `songLibrary.ts` (`tempoMap?: {atSec,bpm}[]` + Derivations-Regel `beatAt(sec)`), `liveDj.ts` (Deck-Rate in tempoMap einrechnen), Tests `songLibrary.test.ts`, `deckFeatures`.
- Abnahme: Umrechnung sec↔beat bei konstantem und variablen BPM; alte Songs ohne tempoMap bleiben kompatibel; tsc 0, alle Tests grün.

**Arbeitspaket B — Positions-Anzeige (P4′, klein)**
- Dateien: `store.ts` (`usePlayPosition` als zustandigen Hook), Einbindung in PlaylistDj/TopBar.
- Abnahme: Position zeigt echte Wiedergabezeit; Test via fake Timer.

**Arbeitspaket C — Song-Snapshots & Duplikate (P1′)**
- Dateien: `songLibrary.ts` (`snapshotSong`/Versionen in `versions[]`), `store.ts` (Duplikat-Erkennung über Datei-Hash/Größe bei Import), `storage.ts` (v9 bei Feldbedarf).
- Abnahme: Wiederherstellung einer Version testbar; doppelte Datei wird erkannt; Migration DB v8→v9 ohne Datenverlust.

**Arbeitspaket D — Set-Analyse & Transition-Templates (P2′)**
- Dateien: `liveDj.ts` (`setAnalysis` je Set: Energie-/Camelot-Verlauf aus `transitions[]` + Cue-Historie), UI-Panel in PlaylistDj; benannte Transition-Templates (speicherbare Recipe-Sets).
- Abnahme: Verlauf zeigt echte Daten (kein Fake); Export als JSON.

**Arbeitspaket E — Piano Roll (P3′, größte Lücke)**
- Dateien: neue `src/ui/PianoRoll.tsx`, `composer/library.ts` (Note-Edit-API), Anbindung an Pattern/`songContext`; nutzt `createMidiEngine` (keine zweite Engine).
- Abnahme: Noten setzen/löschen/verschieben, Snap an Beat (aus A), MIDI-Export der Änderung, Tests ohne DOM für die Note-Logik.

**Arbeitspaket F — Academy-Adaptivität (P5′)**
- Dateien: PracticeRoom/Academy (Fehlerklassen → Empfehlung „übe Terzverschiebung"), Wiederholungs-Logik (Spaced Repetition light), IDB learning-Erweiterung.
- Abnahme: Übungsempfehlung aus echtem Score abgeleitet; Fortschritt sichtbar; kein Fake-Score.

**Arbeitspaket G — Instrument-Workflow (P6′)**
- Dateien: `soundAudit.ts` (Parameter-Indizien benennen), `creativeSynth.ts` (A/B-Vergleich: zwei Presets alternierend), Preset-Speicherung.
- Abnahme: Audit-Ausgabe erklärt Parameter in verständlichen Begriffen; A/B hört man ohne Sprung (Crossfade).

**Stop-Bedingungen:** §13.3 antippen · fremde PR-Dateien ändern · unbekannte neue Dependency ohne Lizenzprüfung · Testrot · unbelegte Erfolgsbehauptung.
**Erforderliche Freigaben:** je Paket ask_user vor Commit (bestehende Regel); Paket A zuerst (Blocker), dann B, C, D, E, F, G.
**Sicherheitsanforderungen:** keine Uploads/Keys; A-Klasse read-only; JSON-Backup nur Metadaten.

## PHASE 20 — LONG-RUN-CHECKPOINT

**ARENA ITERATION 1/5**

- **Aktuelle Phase:** 0–20 vollständig durchgearbeitet (diese Doku)
- **Baseline:** HEAD `d5bc675`, Branch synchron, CI success×6, §13.3 = einziger paralleler Block, PR#2/PR#4 in Fremd-Verzeichnissen (keine Konflikte)
- **Abgeschlossene Arbeitspakete (diese Session):** Konsolidierung (Funktionsmatrix/Timeline/Verträge), Long-Run A–D, Retro-Nachschlag E–F–G–I, **Architektur-Iteration 1/5 (diese Doku)**
- **Offene Arbeitspakete:** A–G aus Phase 19b (P0′–P6′)
- **Bestätigte Architekturentscheidungen:** Song = zentrales Wissensobjekt · Graph = abgeleitete Projektion · eine MIDI-Engine · KI-frei/regelbasiert · A-Klasse read-only · Taktart = ehrliche Annahme · Themes nur Token-Einträge
- **Offene Entscheidungen:** Phase 19a (1–7)
- **Konflikte:** keine Dateikonflikte; §13.3 = Owner-keep; PR#2/#4 = Owner-Merge-Entscheidung
- **Blocker:** Tempo-Map fehlt (A) · kein Browser (Preview/MIDI-Hardware offen) · Piano Roll braucht Beat-Index
- **Nächste Schritte:** Coding-Arena startet mit Paket A (Tempo-Grundlage); Owner entscheidet 19a.1–19a.7 und PR-Reihenfolge

**Abschlusskriterium (§LONG-RUN):** 1 ✅ alle Musikmodule untersucht (Phasen 1–13) · 2 ✅ Beziehungen dokumentiert (Phase 0.2) · 3 ✅ Song-/Timeline-Modell spezifiziert (Phasen 2–3) · 4 ✅ Zielarchitektur konsolidiert (Phase 17) · 5 ✅ Konflikte/offene Fragen dokumentiert (19a) · 6 ✅ priorisierte Roadmap (17) · 7 ✅ Umsetzungsauftrag vollständig (19b).

---

## ERWEITERUNG — PWA INTEGRATION MASTER EXTENSION (vervollständigt 2026-12-15)

Vollständige PWA-Architekturprüfung in **`docs/MUSCAL_PWA_INTEGRATION_ARCHITEKTUR.md`**
(Baseline, Zielarchitektur, Kompatibilitätsmatrizen, Offline A–E, Responsive UX,
Verträge V-1…V-10, Roadmap P0–P4, Handover PA–PE). **Kernbefunde:**

- ✅ PWA-Grundsubstanz vorhanden: `public/sw.js` (41 Z., Shell-Precache),
  `manifest.webmanifest` (standalone), SW-Registrierung (`main.tsx`),
  `beforeinstallprompt` (Settings), `storage.estimate()` (storage.ts).
- ⚠️ Lücken: stilles SW-Update (`skipWaiting` ohne Dialog, §7-Verstoß) ·
  Manifest-Name „Indieaner Mastering Studio" ≠ MUSCAL + falsche `sizes` ·
  Google-Fonts extern (DSGVO/Offline) · kein `storage.persist()` (Eviction) ·
  kein CSP · kein URL-Router (`setPage`-State) · DJ-Layout kaum responsiv
  (PlaylistDj:3 Breakpoints) · Media-Session/Wake-Lock fehlen · WebHID nicht
  vorhanden (bewusst nicht behauptet).
- ✅ Audio-Basis stark: AudioWorklet **mit** ScriptProcessor-Fallback
  (`masterBus.ts`, `eaiCapture.ts`); MIDI über `createMidiEngine` mit
  Feature-Gate-Vertrag (Safari/iOS = kein MIDI → App muss dort sauber degradieren).
- Alle Gerätezeilen als **Theorie [T]** gekennzeichnet — kein Geraetetest möglich.
- **Abschlussgrenzen eingehalten:** nur analysiert/spezifiziert/dokumentiert;
  **keine Implementierung, kein eigenmächtiger Commit** — Commit dieser Doku
  nur nach ausdrücklicher Owner-Freigabe.
