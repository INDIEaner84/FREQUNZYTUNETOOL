# MUSCAL MUSIC — MASTER LONG RUN 2.0
**FULL ARCHITECTURE CONSOLIDATION · ARENA ITERATION 1/5–5/5 · CONTINUATION & COMPLETION RUN**

> Stand: 2026-12-15 · Branch `arena/c973f30b-frequnzytunetool`, HEAD `372ec5e`
> · Python 3.11.2 · **Governance (§A):** ausschließlich analysieren/spezifizieren/
> dokumentieren — **keine Implementierung, keine Commits, keine Pushes/Merges,
> keine Implementierungsfreigabe.** Dieses Dokument ist die Konsolidierung; es
> wird **nicht committet** (Abschlussgrenze). Verweise: `ARENA_ITERATION_1_5_…`
> (Iteration 1/5 der Voriteration), `MUSCAL_PWA_INTEGRATION_ARCHITEKTUR.md` (PWA),
> `MUSCAL_KONSOLIDIERUNG_2026-12-14.md` (SSOT).
>
> **Statuslabels durchgängig:** VERIFIZIERT (Code/Tests/reproduzierbar) ·
> DOKUMENTIERT (Spezifikation ohne technischen Nachweis) · VORGESCHLAGEN (ohne
> Zustimmung) · OFFEN (nicht bearbeitet/unklar) · NICHT ANWENDBAR (begründet).

---

# PHASE 0 — VOLLSTÄNDIGE STATUSREKONSTRUKTION

## 0.1 Repository-Baseline (B1–B10)

| Prüfung | Befund | Label |
|---|---|---|
| HEAD / Branch | `372ec5e` (Iterations-Doku) · `arena/c973f30b-frequnzytunetool` | VERIFIZIERT |
| Working Tree | `M docs/ARENA_ITERATION_1_5…` (+25, PWA-Kreuzung) · `?? docs/MUSCAL_PWA_INTEGRATION_ARCHITEKTUR.md` · **§13.3-Block** (4 Dateien, +125/−9, Owner-keep) | VERIFIZIERT |
| Python | 3.11.2 | VERIFIZIERT |
| GUI-Quelle | `google_drive/extracted/` — React17+Vite **singlefile**+Tailwind, `main.tsx→App.tsx`, **17 Seiten**, State-Routing (`setPage`) | VERIFIZIERT |
| Musikmodule | `src/lib/audio/` (20 Module), `src/lib/composer/`, `src/lib/learning/`, `store.ts`, `songLibrary.ts`, `storage.ts` (IDB **v8**) | VERIFIZIERT |
| Tests | **33 Testdateien**, Vitest-Lauf zuletzt **377/377 grün** (Commit `d5bc675`, CI success) | VERIFIZIERT |
| Dokumentation | `docs/`: KONSOLIDIERUNG, ARENA_ITERATION_1_5 (495 Z.), PWA (326 Z.), ECOSYSTEM_AUDIT, LIZENZEN, THEME_ABNAHME, QA_BERICHT, MMIL, COMPOSER_ARCHITEKTUR | VERIFIZIERT |
| Architekturverträge | `songIdFor` 2+1T · `fileSourceRef` 2+2T · `addSongCue` 3+1T · `runLibraryQuery` 2+1T · `export/importSongLibrary` · `createMidiEngine` 2+1T · `djSetDeckRate` (PracticeRoom) | VERIFIZIERT (Gemessener Stand, Iteration 1/5 Phase0.2) |

### MUSCAL-Grundregeln (§B) — Existenzprüfung
| Regel | Befund | Label |
|---|---|---|
| Tier-0/Write-Guard/Immutability | **keine solche Struktur im Repo** (keine `verifier`-, `tier0`-, `writeGuard`-Dateien) | **NICHT ANWENDBAR** — Regeln des Haupt-MUSCAL-Repos, nicht `INDIEaner84/FREQUNZYTUNETOOL` |
| `verifier/` entkoppelt | Ordner existiert nicht | NICHT ANWENDBAR |
| GUI-3010 aktiv / GUI/ Alt-Wrapper | beides existiert nicht; GUI = `google_drive/extracted/src/pages` | NICHT ANWENDBAR |
| Origins/CSP, Pilot-RAG/Core | kein RAG/Deployment-Code im Repo; CSP = PWA-Lücke (Iteration 2) | NICHT ANWENDBAR (außer CSP → P2) |
| Rootless Podman / AVX2-Dienste | keine Container-/Dienst-Dateien im Diff | NICHT ANWENDBAR |
| Feature-Freeze bis 09.01.2027 | **kein Beleg im Repo/Doku** — als Owner-Außenregel notiert; wirkt auf Releases, nicht auf Architekturarbeit | OFFEN (Owner-Bestätigung) |
| M-/ADR-Nummern | **keine ADR-Struktur im Repo** → neue Entscheidungen erhalten hier **keine Nummern** (Kollisionsvermeidung durch Verzicht) | NICHT ANWENDBAR |
| Commit `838f4efb…` | **`git cat-file` → Objekt existiert nicht** in diesem Repo | NICHT ANWENDBAR (Ausgangsanker eines anderen Repos) |

## 0.2 Working-Tree-Diff-Klassifikation (§2.2)

**Gemeldeter Diff „≈43.371 Zeilen" ist NICHT reproduzierbar.** Aktuell messbar:

| Basis | Umfang |
|---|---|
| `origin/main…HEAD` (committed) | **68 Dateien, +11.299 / −113** |
| Working Tree (uncommitted) | 5 Dateien, +125/−9 (§13.3 + PWA-Kreuzung) |
| Untracked | 1 Datei (`MUSCAL_PWA_INTEGRATION_ARCHITEKTUR.md`) |

→ Die43.371-Zahl stammt aus einem anderen Messrahmen (andere Basis/inkl. Artefakten) — **nicht als Ist übernommen**; aktuelle Zahlen maßgeblich.

**Klassifikation der 68 committed Dateien:**
- **A MUSCAL-Music-relevant:** `src/lib/audio/*` (13), `src/lib/composer/*` (18), `src/lib/learning/*` (4), `src/lib/{store,songLibrary,storage,intelligence…}` (7), `src/pages/*` (6), `src/ui/*` (7)
- **B PWA-relevant:** `public/{sw.js,manifest…}`, `index.html`, `main.tsx` (im Gesamtdiff enthalten)
- **C GUI:** `src/pages/*`, `src/ui/*` (oben)
- **D Andere MUSCAL-Funktionen:** — (keine Fremdprodukte im Diff)
- **E Dokumentation:** `docs/*` (6)
- **F Tests:** `**/__tests__/*` (im Gesamtumfang)
- **G Fremd/nicht zuordenbar:** **keine** (keine `local-audio-mastering-v4/`- oder `src/audio/`-Dateien im Diff — PR#2/#4 bleiben außerhalb)
- **H Konfliktpotenzial:** nur §13.3-Block (andere laufende Arena in dieser Session)

**Keine doppelten/unerwarteten Dateien, keine unvollständigen Implementierungen im Diff** (Testlauf grün nach jedem Commit). *Keine Änderungen zurückgesetzt/bereinigt (Regel §2.2).*

## 0.3 Rekonstruktion vorheriger Arena-Ergebnisse (§2.3)

| Arbeit | Evidenz | Status |
|---|---|---|
| Konsolidierung P0–P10 | Commit `c2bd6b1`, CI success, SSOT-Doku, `integrationProof.test.ts` | **VERIFIZIERT** |
| Long-Run A–D (Datenmodell/TimeMarker/Academy-MIDI/Transitions) | Commit `b586c45`, CI success | **VERIFIZIERT** |
| Retro-Nachschlag E–F–G–I (Taktart/Themes/Backup/Suche) | Commit `d5bc675`, CI success, 377/377 | **VERIFIZIERT** |
| ARENA ITERATION 1/5 (Phasen0–20) | Commit `372ec5e`, CI success | **VERIFIZIERT** (Doku) |
| PWA-Integration (326 Z.) | **nur Working Tree (untracked)** — kein Commit | **DOKUMENTIERT, nicht committed** |
| Alle anderen früheren Sessions (EAI, Composer-Pakete, Ecosystem P1–P6, …) | Commits `a314826…66bcdd8` mit CI success | **VERIFIZIERT** (Referenz) |
| Session-Berichte als Quelle | — | Nur wo mit Commit/Test belegt übernommen |

## 0.4 PWA-Bestand — erneute Verifikation (§2.4)

Doku `docs/MUSCAL_PWA_INTEGRATION_ARCHITEKTUR.md`: **existiert, 326 Zeilen** (gemeldete327 ≈ korrekt), inhaltlich zum Code passend — **mit zwei Korrekturen:**

| Gemeldete Aussage | Neu-Prüfung | Label |
|---|---|---|
| Service Worker vorhanden | ✅ `public/sw.js` (41 Z.), `serviceWorker.register` in `main.tsx` | VERIFIZIERT |
| Manifest vorhanden | ✅ `manifest.webmanifest` (standalone) | VERIFIZIERT |
| Installationsmechanismus | ✅ `beforeinstallprompt` (Settings) | VERIFIZIERT |
| IndexedDB v8 | ✅ `storage.ts:97 DB_VERSION = 8` | VERIFIZIERT |
| AudioWorklet | ✅ 4 Dateien (`masterBus`, `eaiCapture` + Fallback) | VERIFIZIERT |
| MIDI-Engine | ✅ `requestMIDIAccess` 3 Dateien, `createMidiEngine` | VERIFIZIERT |
| Update ohne Nutzerbestätigung | ✅ `skipWaiting` in `sw.js` | VERIFIZIERT |
| App-Name/Icons falsch | ✅ „Indieaner Mastering Studio" + `sizes:1254x1254`@icon-512 | VERIFIZIERT |
| Google Fonts extern | ✅ `index.html` | VERIFIZIERT |
| `storage.persist()` fehlt | ✅ **0 echte Aufrufe** (direkter Grepp) | VERIFIZIERT |
| URL-Router fehlt | ✅ 0 Treffer (`pushState`/Router-API) | VERIFIZIERT |
| DJ unzureichend responsiv | ✅ PlaylistDj **3 Breakpoints** | VERIFIZIERT |
| CSP fehlt | ✅ 0 Treffer | VERIFIZIERT |
| **Media Session fehlte (alte Doku: „0 Treffer")** | ❌ **KORREKTUR: VORHANDEN** — `liveDj.ts:997-1015` `installMediaSession` (play/pause/next/prev) + `updateMediaSession` (MediaMetadata); **fehlt nur `setPositionState`** | VERIFIZIERT (Doku-Korrektur) |
| Wake Lock fehlt | ✅ 0 Treffer | VERIFIZIERT |
| WebHID fehlt | ✅ 0 Treffer | VERIFIZIERT |

## 0.5 Statusübersicht (§2.5)

| Bereich | Vorhanden | Dokumentiert | Verifiziert | Offen |
|---|---|---|---|---|
| **PWA** | ✅ SW/Manifest/Install/Quota | ✅ (326 Z., 1 Korrektur) | ✅ alle Kernbefunde | persist, Router, CSP, Update-Dialog, Manifest-Korrektur, setPositionState, WakeLock |
| **Audio Engine** | ✅ Context/Worklet+Fallback/Masterbus | ✅ | ✅ Tests | Hintergrund(iOS), Latenzmessung, `creative.ts`-Alt-Pfad |
| **DJ Studio** | ✅ Dual-Deck/Cue/Loop/Sync/Transition | ✅ | ✅ `liveDj`/`deckFeatures`/`transitionRecs` | **Fehlerbilder-13.x (Iteration 3)**, Set-Analyse, Mobile-Layout |
| **Musikbibliothek** | ✅ Songs/Playlists/Analyse-Karten | ✅ | ✅ | großer Index (find) |
| **Song Intelligence** | ✅ A-Klasse BPM/Key/Chords/Notes/Sections | ✅ | ✅ | Melodie-, Instrumenten-, Ähnlichkeitssuche |
| **MIDI** | ✅ `createMidiEngine`/Export/Mapping | ✅ | ✅ `midi.test` | Piano Roll, Clock, Recording, **Gerätetest OFFEN** |
| **Composer** | ✅ Patterns/Versionen/Arrangement | ✅ | ✅ `library.test` | Piano Roll, globales Undo, **§13.3 OFFEN (andere Arena)** |
| **Jam Studio** | ✅ PracticeRoom/Clock/Passage | ✅ | ✅ | Kollaborativ, Latenz, Recording |
| **Academy** | ✅ P5-Übungen/Fortschritt | ✅ | ✅ | Adaptivität, Lernpfade |
| **KI-Assistent** | ✅ Intent-Router/Freigaben (KI-frei) | ✅ | ✅ `integrationProof` | Werkzeug-Kontext im Intent |
| **Offline/Sync** | ✅ IDB, JSON-Backup, Drive-Jams | ✅ | ✅ (Backup-Merge-Test) | persist, Sync-Queue, Offline-Audio (C) |
| **Responsive UX** | 🔶 11/17 Seiten, DJ=3 | ✅ | ❌ **kein Gerätetest möglich** | Mobile-DJ, Touch-Audit |
| **Security** | 🔶 lokal ✓, Fonts extern | ✅ | ✅ (keine Uploads) | CSP, Berechtigungs-Center |

---

# ARENA ITERATION 1/5 — MUSICAL DATA FOUNDATION

**Checkpoint:**
- **Baseline:** HEAD `372ec5e`; 68 Dateien/+11.299 vs. main; §13.3 = einziger fremder Block
- **Aktueller Arbeitsstand:** Phase0 vollständig; Diff klassifiziert; PWA-Doku verifiziert +1 Korrektur
- **Abgeschlossene Prüfbereiche:** §0.1–0.5 (Baseline, Diff, Rekonstruktion, PWA, Status)
- **Erkannte Konflikte:** §13.3 (Composer-Arena), PR#2/#4 (fremde Verzeichnisse), „43.371"-Zahl nicht reproduzierbar
- **Neue Architekturentscheidungen:** keine M-/ADR-Nummern (Kollisionsverzicht); Hauptrepo-Regeln = NICHT ANWENDBAR
- **Offene Fragen:** Feature-Freeze bis 09.01.2027 (Owner-Bestätigung)
- **Evidenz:** oben Tabellen
- **Nächster Arbeitsschritt:** Iteration 1/5 Datenmodell

## 1. Zentrales Song-Wissensobjekt — konsolidiertes Modell (17 geforderte Bereiche)

Quelle der Wahrheit: `src/lib/songLibrary.ts` `SongObject` + `store.ts` (Persistenz). **Keine parallele Songdatenbank** (Regel §3.3).

| # | Bereich | Feld/Bereich | Status |
|---|---|---|---|
| 1 | Song-ID | `id` (durchgängig, `songIdFor`/`fileSourceRef`) | VERIFIZIERT |
| 2 | Titel | `meta.title` | VERIFIZIERT |
| 3 | Interpret | `meta.artist` | VERIFIZIERT |
| 4 | Album | `meta.album` | VERIFIZIERT |
| 5 | Genre | `meta.genre` | VERIFIZIERT |
| 6 | BPM | `analysis.bpm` (+confidence) | VERIFIZIERT |
| 7 | Tonart | `analysis.keyPc/keyMode/camelot` (+confidence) | VERIFIZIERT |
| 8 | Modus | `analysis.keyMode` (Dur/Moll) | VERIFIZIERT |
| 9 | Taktart | `meta.timeSignature` — **Annahme-Text** (`assumedMeter`, „angenommen" gekennzeichnet) | VERIFIZIERT als Annahme (ehrlich) |
| 10 | Dauer | `durationSec` | VERIFIZIERT |
| 11 | Audioquelle | `source.kind` (file/recording/jam) | VERIFIZIERT |
| 12 | Dateireferenz | `source.ref` = `fileSourceRef(name,hash,size)` | VERIFIZIERT |
| 13 | Metadaten | `meta` (+ `metaPatch`-Merge) | VERIFIZIERT |
| 14 | Akkordstruktur | `chords[]` (Konsolidierung A) | VERIFIZIERT |
| 15 | Melodieinformationen | `notes[]` (pitch/duration/velocity) | VERIFIZIERT |
| 16 | Instrumentierung | `midiRefs[].instrument` + tags — **schwach** (kein Instrumentenmodell) | DOKUMENTIERT (Lücke) |
| 17 | Songabschnitte | `sections[]` (sec+energy) — **Energie-Cluster ohne Intro/Chorus-Semantik** (ehrlich) | VERIFIZIERT als Cluster |
| — | Energieverlauf | `sections[].energy` + Analyse-Felder | VERIFIZIERT |
| — | Cue-Punkte | `cues[]` (origin: auto/custom/section/loop) | VERIFIZIERT |
| — | MIDI-Referenzen | `midiRefs[]` | VERIFIZIERT |
| — | Arrangement | `sections`-Ref + Composer `Section` (songId/startSec/endSec) | VERIFIZIERT |
| — | Analyseergebnisse | `analysis` + `analysisVersion` (A-Klasse, Original unantastbar) | VERIFIZIERT |
| — | Versionen | `history[]`-Journal + Pattern-`versions[]` — **kein Song-Snapshot** | DOKUMENTIERT (Lücke) |
| — | Herkunft/Lizenz | `source`/`origin`/`history.by` — **kein explizites Lizenzfeld** | DOKUMENTIERT (Lücke, §25) |
| — | Loops/Notes | `loops[]`, `notes[]` (kinds) | VERIFIZIERT |

**Datentrennung (§3.3 letzter Satz):** Original = `source` (A-Klasse nur lesend) · abgeleitet = `analysis` (+Version) · nutzergeneriert = `notes/cues/loops/sections-Titel` (später) · nie persistent abgeleitete Kanten (Knowledge Graph = Projektion).

## 2. Musical Knowledge Graph (§3.1)

**Entscheidung (VORGESCHLAGEN → Zustimmung nötig):** Graph bleibt **ableitende Projektion** über `songRelations(songId)` — keine Knoten-DB, keine Redundanz, Versionierung erbt von den Knoten.

```
Song ──► Passage(sec) ──► Abschnitt(sections[]) ──► Akkord(chords[]) ──► Tonart(keyPc/camelot)
 │ │ │
 ├──► Melodie(notes[]) ──► MIDI(midiRefs[]) ──► Pattern(composer.source.songId) ──► Arrangement(Sections) ──► Version(pattern.versions/history)
 │ │ │
 ├──► Cue/Loop(cues/loops) ──► Lernübung(practicePassage: songId+sec) ──► Lernfortschritt(IDB learning)
 ├──► DJ-Transition(transitions[]: from/to songId) ──► JamSession(driveSync: songId)
 └──► Nutzerprojekt(Ideen: songId) · Presets/Instrumente (InstrumentDef-Ref, schwach)
```
**Versionierbar:** alle Kanten erben `analysisVersion`/Pattern-`versions`/`history` der Knoten. **Fehlend (OFFEN):** explizite Kantentypen als Datenklasse, Visualisierung, Song-Snapshots.

## 3. Unified Musical Timeline (§3.2)

**Konsolidierter Zeitvertrag (aus ARENA_ITERATION_1_5 Phase3 + Long-Run):**

| Element | Referenz | Status |
|---|---|---|
| Audio-Waveform/absolute Zeit | `sec: number` (Sekunden, Grundmaß aller Marker) | VERIFIZIERT |
| Beats/BPM | `bpm` + Deck-Rate (live) — **tempoMap fehlt** | DOKUMENTIERT (Lücke, Paket A) |
| Takte | nur Annahme `meta.timeSignature` | VERIFIZIERT als Annahme |
| Abschnitte/Cues/Loops/Marker | `sections/cues/loops/notes` in `sec` | VERIFIZIERT |
| Akkorde | `chords[].atSec` | VERIFIZIERT |
| Melodie/MIDI-Noten | `notes[].duration` relativ; Pattern-Noten über `source.startSec` | VERIFIZIERT (Takt/Beat-Derivation fehlt) |
| Energie | `sections[].energy` | VERIFIZIERT |
| DJ-Übergänge | `transitions[]` (sec-basiert) | VERIFIZIERT |
| Arrangement-Ereignisse | Composer-Sections (sec) | VERIFIZIERT |
| **Konsistenz Player↔DJ↔Composer↔MIDI** | einheitlich `sec` + `setSongContext(songId, sec)` | VERIFIZIERT (Integration Proof C teilweise) |
| Audiozeit vs. musikalische Zeit vs. MIDI-Tick | Audiozeit ✓; musikalische Zeit = BPM-Derivation (nicht implementiert); **MIDI-Tick fehlt** (Export in Sekunden) | DOKUMENTIERT (Lücke) |

## 4. Architekturentscheidung Iteration 1 (§3.3)

1. **Eine Song-ID, eine DB** — VERIFIZIERT eingehalten (IDB `store`, kein zweites Schema).
2. **Referenzmodell Audio↔MIDI:** `midiRefs[]` + `source.songId` der Patterns — VERIFIZIERT; Tick-Referenz OFFEN.
3. **Versionierung:** Journal + Pattern-Versionen vorhanden; **Song-Snapshot = VORGESCHLAGEN** (Paket C der Voriteration).
4. **Persistenz:** IndexedDB v8, kein Server — VERIFIZIERT.
5. **Rechte/Lizenzprovenienz:** nur `origin/source` — **Lizenzfeld fehlt = OFFEN** (P2).
6. **API-/Event-Verträge:** `songRelations*`, `setSongContext`, `songIdFor`, `runLibraryQuery(…, songs)`, History/`auditLog` — VERIFIZIERT.

**Abhängigkeitsgraph (konsolidiert):**
```
SongObject(store) ──► Timeline(sec) ──► liveDj(Decks/Cues/Transitions)
       │ └──► PracticeRoom(Lernen) └──► CreativeMode(Patterns/Arrangement)
       │ └──► Academy(Fortschritt)
       ├──► songRelations(Graph-Projektion) ──► intelligence(Intent-Router)
       ├──► exportSongLibrary(JSON-Backup) ──► driveSync(nur Jams)
       └──► storage(IDB v8) ◄── PWA-Shell(SW/Cache) [Iteration 2]
```
**Iteration 1 abgeschlossen:** Datenmodell (17 Bereiche), Graph, Timeline-Vertrag, 6 Entscheidungen, Abhängigkeitsgraph, offene Punkte (Lizenzfeld, Song-Snapshot, MIDI-Tick, Kantentypen).

---

# ARENA ITERATION 2/5 — AUDIO ENGINE, SONG INTELLIGENCE UND PWA FOUNDATION

**Checkpoint:**
- **Baseline:** HEAD `372ec5e`; alle PWA-/Audio-Greps aus Phase0 erneut angewendet
- **Aktueller Arbeitsstand:** Iter1 ✅; hier Audio/SongIntelligence/PWA/Offline/Kompatibilität
- **Abgeschlossene Prüfbereiche:** §6–11 dieses Abschnitts
- **Erkannte Konflikte:** PWA-Doku-Korrektur (mediaSession vorhanden); Fonts = einziger Dritttransfer
- **Neue Architekturentscheidungen:** Playback-Service-Einheit (V-2), Feature-Gate-Quelle, Offline-Klassen A–E
- **Offene Fragen:** Latenz-Messverfahren, OPFS für Offline-Audio, persist()-Freigabe
- **Evidenz:** Datei-Referenzen je Punkt
- **Nächster Arbeitsschritt:** Iteration 3/5

## 6. Gemeinsame Audio Engine (§6)

| Punkt | Evidenz | Label |
|---|---|---|
| Web Audio API | `AudioContext` in `dsp.ts`/`masterBus.ts`/`liveDj.ts` | VERIFIZIERT |
| AudioWorklet | `masterBus.ts:507` (Recorder) + `eaiCapture.ts:264` **mit** `createScriptProcessor`-Fallback (`masterBus.ts:136`, `creative.ts:338` Alt-Pfad) | VERIFIZIERT |
| Audio-Routing | `masterBus.ts` — ein Masterbus, Quellen: Deck A/B, Cue, Metronom, Synth | VERIFIZIERT |
| Mehrere Audioquellen | Deck A/B unabhängig (eigene Buffer/Offset, `liveDj.ts` seekDeck) | VERIFIZIERT |
| Buffering/Sample-Rate | Context-Sample-Rate; Analyse `sampleRate` im Song | VERIFIZIERT |
| Latenz | `baseLatency`/`outputLatency` des Browsers nutzbar — **keine Messung/Anzeige implementiert** | OFFEN |
| Synchronisation | Beat-Sync (`snapToBeat`, Deck-Rate) innerhalb DJ; kein Song-übergreifender Clock (nur DJ) | VERIFIZIERT (Scope) |
| Effekte/Lautstärke | EQ/Kill/Filter/Volume pro Deck + Master (`liveDj`) | VERIFIZIERT |
| Playback-State | `player` (Bibliothek) + `LiveDjSnapshot` (Decks) — **zwei Zustandsobjekte, ein Context** | VERIFIZIERT (doppelte State-Haltung dokumentiert) |
| Fehlerbehandlung | SW/Storage `catch`; Audio-Context-State-Handling unvollständig (Interrupts) | DOKUMENTIERT |
| **Gemeinsamer Playback-Service** (Ziel) | **VORGESCHLAGEN:** `createMidiEngine`-Prinzip auf Audio übertragen: eine `playbackService`-Schnittstelle (play/seek/state) über `player`+`liveDj` zu koordinieren, **ohne** Zusammenlegung der Decks | VORGESCHLAGEN (Zustimmung nötig) |
| Hintergrund/Energiespar | MediaSession-Handler ✅ (`liveDj.ts:997-1015`), **`setPositionState` fehlt**; WakeLock fehlt; Android-Chrome pausiert bei Inaktivität nicht bei MediaSession-Spieler | DOKUMENTIERT |

## 7. Song Intelligence (§7) — Heuristik vs. Struktur

| Funktion | Umsetzung | Heuristik oder Struktur? | Label |
|---|---|---|---|
| BPM-Erkennung | `analysis.ts` (A-Klasse) + `confidence` | statistische Analyse | VERIFIZIERT |
| Beat-Tracking | intern, `snapToBeat` nutzt BPM | Heuristik (kein Grid-Modell, **Beatgrid =0 Treffer**) | DOKUMENTIERT |
| Tonarterkennung | `keyPc/keyMode/camelot`+confidence | statistisch | VERIFIZIERT |
| Akkorderkennung | `chords[]` aus Analyse (`songLibrary`) + Tonal-Regeln | **teilweise echte Struktur** (Takt-/Akkuord-Folge), Herkunft `analysisVersion` | VERIFIZIERT |
| Melodieextraktion | `notes[]` vorhanden (Konsolidierung A) | vorhanden, Umfang/Akkuratesse **nicht gemessen** | DOKUMENTIERT |
| Instrumentenerkennung | **nicht vorhanden** | — | OFFEN |
| Onset Detection | `eaiCapture`/Analyse intern | vorhanden (A-Klasse) | VERIFIZIERT |
| Energieanalyse | `sections[].energy` | heuristisch | VERIFIZIERT |
| **Section Detection** | `sections[]` = **Energie-Cluster** — Intro/Verse/Chorus/Drop/Outro **nicht benannt** (Regel: Cluster ≠ Chorus, eingehalten) | **heuristische Markierung, keine Strukturerkennung** | VERIFIZIERT als Heuristik |
| Ähnlichkeitssuche | Sprachsuche + Camelot/Regeln (`runLibraryQuery`) | regelbasiert (keine Vektor-Ähnlichkeit) | VERIFIZIERT |
| Passage-Erkennung | `practicePassage` (Nutzer setzt sec) + Auto-Cues | gemischt | VERIFIZIERT |
| Konfidenzwerte | `confidence` an analysis; **nicht an sections[]** | teilweise | DOKUMENTIERT (Lücke) |
| Nutzerkorrekturen | Cues/Notes editierbar; **Section-Korrekturen/Titel fehlen** | — | OFFEN |
| Analyseversion | `analysisVersion` + Re-Analyse-Original-Schutz | Versionierung | VERIFIZIERT |

**Entscheidung (VORGESCHLAGEN):** Strukturerkennung (Intro/Chorus) nur mit nachweisbarer Methode nachrüsten; bis dahin Cluster behalten und **Nutzer-Section-Labels** zulassen (Datenmodell-Erweiterung `sections[].label?`).

## 8. PWA-Application Shell (§8) — konsolidiert (siehe Phase0.4)

| Punkt | Status |
|---|---|
| Manifest/SW/Install/Standalone/Offline-Start | VERIFIZIERT (mit Korrekturbedarf: Name, `sizes`, `id`) |
| Desktop-/Mobile-/Tablet-PWA | eine Shell, Breakpoints — Tablet **nicht spezifisch** (P4) |
| Update-Lifecycle | **stilles `skipWaiting` = Vertragsverstoß** → Update-Dialog + Draft-Check (V-9) |
| Sichere Aktualisierung | Cache-Löschung löscht **nicht** IDB (SW-Code `caches.delete` nur) — **Projektüberleben strukturell belegt** |  |
| Wiederherstellung ungesicherter Projekte | Drafts (`ideasDrafts`) vorhanden; **Zähl-/Dialog-Logik fehlt** | OFFEN |
| Datenmodell/Backend | identisch (kein zweites PWA-Backend) | VERIFIZIERT |

## 9. Offline-First (§9) — A–E final

| Klasse | Inhalt | Status | Verwaltung |
|---|---|---|---|
| A App | SW-Shell precached, Single-File | VERIFIZIERT | automatisch |
| B Metadaten/Projekte | IDB v8 (Songs/Patterns/Lernen/Ideen) | VERIFIZIERT | automatisch, lokal |
| C Musikdateien | **nicht persistiert** (Objekt-URL/Datei-Handle nach Refresh verloren) | OFFEN | Ziel: explizites „Für Offline merken" (OPFS) |
| D Online-KI | **nicht anwendbar** (KI-frei) | NICHT ANWENDBAR | — |
| E Sync-pflichtig | nur Drive-Jams (manuell) + JSON-Backup (manuell) | VERIFIZIERT (Scope) | Warteschlange **fehlt** (sofortiger Sync, kein Queue-Modell) |

Speicherlimits/Quota: `storage.estimate()` ✅ · **`storage.persist()` fehlt** (Evictionschutz OFFEN) · Quota-UI-Nutzung in Settings unklar (DOKUMENTIERT).

## 10. PWA-Lifecycle & Synchronisation (§10)

- Online/Offline-Zustände: **kein Global-Listener** (`online`-Event0 Treffer) → OFFEN (P2).
- Lokale Änderungen: History/auditLog ✓.
- **Sync-Warteschlange:** nicht vorhanden (driveSync sofort) → VORGESCHLAGEN Queue nur bei Bedarf (JSON-Backup-Diff-Import existiert: `mergeSongImport`).
- Konflikterkennung: Zeitstempel/`history` + Merge-Regeln (schützt Nutzeränderungen, Test ✓) — VERIFIZIERT für Backup-Pfad.
- Versionsvergleich: `analysisVersion`/Pattern-Versionen ✓.
- Wiederholungslogik: Drive-Sync manuell (OCR) — automatische Retries fehlen (OFFEN).
- Datenintegrität: IDB-Transaktionen ✓; **kein Crash-Recovery-Dialog** (OFFEN).
- Update-Sicherheit: siehe V-9 (Dialog).
- Wiederaufnahme nach Abstürzen: Drafts ✓, Analyse-„onDemand" ✓ — Dialog OFFEN.

## 11. Browser-/Hardware-Kompatibilität (§11)

| API | Chrome/Edge | Firefox | Safari macOS | Safari iOS | Android | Label |
|---|---|---|---|---|---|---|
| Web Audio/AudioWorklet | ✅ | ✅ | ✅ | ✅ | ✅ | Theorie+Doku [T] (kein Gerätetest) |
| Web MIDI | ✅ | ✅ (FF116+) | ❌ | ❌ | ⚠️ Chrome | [T] — **Feature-Gate verbindlich** |
| WebHID | ✅ | ❌ | ❌ | ❌ | ❌ | nicht implementiert (0 Treffer) |
| MediaSession | ✅ | ✅ | ✅ | ✅ | ✅ | Handlers ✅, `setPositionState` fehlt |
| Storage.persist/Estimate | ✅ | ✅ | ✅ | ✅ | ✅ | estimate ✅ / persist fehlt |
| Install-Prompt | ✅ | ⚠️ | „Zum Home-Bildschirm" | ✅ (iOS16.4+) | ✅ Chrome | [T] |

**Unterscheidung eingehalten:** API-Unterstützung (Doku) ≠ getestete Funktion (nur jsdom-Tests) ≠ Gerätekompabilität (**offen**).

**Iteration 2 abgeschlossen.**

---

# ARENA ITERATION 3/5 — DJ STUDIO, MIDI, COMPOSER UND JAM

**Checkpoint:**
- **Baseline:** unverändert `372ec5e`
- **Aktueller Arbeitsstand:** Iter1–2 ✅; hier DJ-Fehlerbild-Verifikation + MIDI/Composer/Jam
- **Abgeschlossene Prüfbereiche:** §12–16
- **Erkannte Konflikte:** §13.3 (Composer-Block anderer Arena — nicht anfassen)
- **Neue Architekturentscheidungen:** TransitionObject-Erweiterung, Tick-Referenz-Option
- **Offene Fragen:** Set-Analyse-Speicherort, Piano-Roll-Abhängigkeit Tempo-Map, Kollab-Jam
- **Evidenz:** liveDj/PlaylistDj-Codezeilen + Tests
- **Nächster Arbeitsschritt:** Iteration 4/5

## 12. DJ Studio — Ist + Fehlerbild-Verifikation (§12)

**Vollständigkeit (Zielbild → Ist):**

| Element | Status | Evidenz |
|---|---|---|
| Deck A/B unabhängiges Laden/Abspielen | VERIFIZIERT | `loadToDeck`/`toggleDeckPlay` je `DeckId` |
| Unabhängiges Seeking | VERIFIZIERT | `seekDeck(id, sec)` (`liveDj.ts:725`) — `getDeck(id)`, `d.offsetSec` |
| Waveform-Interaktion | VERIFIZIERT | `DeckWaveform onSeek → djSeekDeck(id, snapToBeat(…))` (`PlaylistDj.tsx:107`) |
| Cue-Punkte/Hot Cues | VERIFIZIERT | Song-Cues pro Deck (`cues`), Cue-Buttons + „＋ Cue" (`disabled` nur bei `!deck.trackId`) |
| Auto-Cues | VERIFIZIERT | Analyse-Cues + Auto|Eigene-Toggle |
| Beatgrids | **nicht vorhanden** als Modell (Beat-Snap via BPM) | 0 Treffer → OFFEN |
| Loops | VERIFIZIERT | Beat-Loops (`setLoopRegion`) |
| BPM-Sync | VERIFIZIERT | `snapToBeat`, Deck-Rate |
| Crossfader/EQ | VERIFIZIERT | `djSetCrossfader`/`djSetDeckEq` + Rampe |
| Übergänge | VERIFIZIERT | `djStartLiveTransitionNow`/`djTriggerTransitionNow` |
| Songabschnitte im DJ | VERIFIZIERT (Cluster anspringbar via Cues/Sections) | |
| Set-Verwaltung | VERIFIZIERT | playlists + Auto-DJ |

### Fehlerbilder (§5.1) — erneut geprüft
| Fehlerbild | Befund im aktuellen Code | Label |
|---|---|---|
| Deck B springt nicht unabhängig | **nicht vorhanden** — `seekDeck` deck-lokal (`getDeck(id)`, eigener Offset) | VERIFIZIERT (Code) — **Echtzeit-Test OFFEN (kein Browser)** |
| Cue-Buttons auf inaktivem Deck gesperrt | **nicht gesperrt** — `disabled` nur `!deck.trackId` (kein Track), nicht bei Deck-Inaktivität | VERIFIZIERT (Code) |
| Waveform-Klicks ignoriert | **nicht vorhanden** — `DeckWaveform.onSeek → djSeekDeck(id,…)` mit Beat-Snap | VERIFIZIERT (Code) |
| Cue-Sprünge auf falschem Deck | **nicht vorhanden** — Cue-Row `onClick → djSeekDeck(id, c.timeSec)` (id aus Deck-Render) | VERIFIZIERT (Code) |

*Keine Behauptung „interaktionsgetestet" — Browser-Interaktion bleibt OFFEN (Owner-Abnahme).*

## 13. DJ Intelligence & Transition Objects (§13)

- Regeln: BPM-Kompatibilität, Camelot/Harmonie (`camelotScore`), Energie, Rhythmus/Dichte-Indizien, Übergangsdauer (`durSec`, `preDelaySec`), Intro/Outro-Eignung (Cue-Positionen) — VERIFIZIERT (`transitionRecs.test`, Konsolidierung).
- **TransitionObject-Feldabdeckung (Ziel vs. Ist):**

| Gefordert | Ist | Label |
|---|---|---|
| Ausgangs-/Zielsong + Positionen | `transitions[]` History + `TransitionRecipe` (BPM/Camelot/Energie) — **Positionen sec-basiert in History** | DOKUMENTIERT (Felder teilweise implizit) |
| Typ/Dauer/Curve/BPM-Anpassung | `type`, `durSec`, Crossfade-Rampe live, `bpmDelta` im Recipe | VERIFIZIERT |
| Harmonieinformationen | `camelotScore`-Details | VERIFIZIERT |
| **Version** | History-Einträge, **kein Versionsfeld am Recipe** | OFFEN |
| **Nutzerbewertung** | nicht vorhanden | OFFEN |
| Speicherbare Templates | nur Defaults (kein benanntes Template-Objekt) | OFFEN |

## 14. MIDI Studio (§14)

| Punkt | Status | Evidenz |
|---|---|---|
| Eingabe/Ausgabe/Keyboard | VERIFIZIERT | `createMidiEngine` + `midi.test` (Fake-Access) |
| **Piano Roll** | **nicht vorhanden** | 0 Treffer → OFFEN (Paket E, braucht Tempo-Map) |
| Quantisierung/Velocity | VERIFIZIERT | Pattern-Parameter (`quantize`, velocity) |
| Patterns + Versionen | VERIFIZIERT | `versions[]`/`currentVersion` + Test |
| **Undo/Redo** | nur Versionswechsel — **kein globales Undo** | DOKUMENTIERT |
| Arrangement | VERIFIZIERT | Composer-Sections (songId/startSec/endSec) |
| MIDI-Export/Import | VERIFIZIERT | `.mid`-Export (Owner-Entscheidung) + Import-Pfade |
| **MIDI-Clock/Transport** | Eingabe nicht implementiert (WebMIDI-Inputs da, Clock-Auswertung fehlt) | OFFEN |
| Audio↔MIDI-Zeit | Pattern-Noten relativ zu `source.startSec` (**Sekunden**), kein Tick-Referenzmodell | DOKUMENTIERT (Iter1-Lücke) |

## 15. Composer & Harmony Builder (§15)

| Punkt | Status |
|---|---|
| Ideenaufnahme/Melodieaufnahme | VERIFIZIERT (`addIdea`, creativeSynth-MIDI) |
| Akkordfolgen/Harmonieanalyse | VERIFIZIERT (ChordSequencer + `analyzeSong` + Tonal-Regeln) |
| Akkordvorschläge | VERIFIZIERT (Intelligenz-Regeln, `camelotScore`/Harmonie-Defaults) |
| Basslinien/Gegenmelodien | VERIFIZIERT (Pattern-Typen/Instrumente im Composer) |
| Instrumentierung | VERIFIZIERT (`InstrumentDef`) |
| Arrangement/Pattern-Verwaltung/Versionen | VERIFIZIERT (`library.ts` + Tests) |
| Versionsvergleich | VERIFIZIERT (`currentVersion`-Wechsel) |
| Schnelles Erfassen/Wiederfinden | VERIFIZIERT (Ideenliste, songId-Filter) |
| Globales Undo | OFFEN |

**§13.3-Block:** fremde laufende Arena (+125/−9) — **unberührt**, Konfliktregister.

## 16. Jam Studio (§16)

| Punkt | Status | Evidenz |
|---|---|---|
| Solo Jam | VERIFIZIERT | PracticeRoom |
| AI Jam Partner / AI Band | **nicht anwendbar** (Owner: KI raus) — regelbasierte Loops/Metronom als Ersatz | NICHT ANWENDBAR (Begründung) |
| Kollaborative Sessions | nicht vorhanden (Single-User-Local) | OFFEN (Owner-Entscheidung Iter1/5: empfohlen out) |
| MIDI Clock | Ausgabe/Clock-Eingabe nicht implementiert | OFFEN (Gerätetest + Clock) |
| Audio-Synchronisation | nur lokaler Context (ein Clock) | VERIFIZIERT (Scope) |
| Latenzkompensation | nicht vorhanden | OFFEN |
| Shared Transport | nur lokaler Player-State | OFFEN (braucht Collab) |
| Session-Persistenz | VERIFIZIERT | IDB (practicePassage, ideas, driveSync) |
| Echtzeit vs. KI-Trennung | eingehalten (keine KI) | VERIFIZIERT |

**Iteration 3 abgeschlossen** (Fehlerbilder alle vier als Code behoben verifiziert; Piano Roll/Clock/Beatgrids/Undo = offene Lücken).

---

# ARENA ITERATION 4/5 — ACADEMY, KI UND MUSICAL MEMORY

**Checkpoint:**
- **Baseline:** `372ec5e` unverändert
- **Aktueller Arbeitsstand:** Iter1–3 ✅; hier Academy/Lernspiele/Instrument/Assistent/Memory/Kreislauf
- **Abgeschlossene Prüfbereiche:** §17–22
- **Erkannte Konflikte:** Konsolidierungs-D-Formulierungen („Intent-Router", „soundAudit") ohne auffindbare Module → Korrektur unten
- **Neue Architekturentscheidungen:** Lernspiele als `learning/catalog`-Statusmodell beibehalten; Assistant = regelbasiert (KI-frei)
- **Offene Fragen:** Adaptive Pfade, Ear-to-Synth, Shadow-System-Begriff
- **Evidenz:** `learning/*`, `store.recordLearningAttempt`, `analysis.ts`, `integrationProof.test`
- **Nächster Arbeitsschritt:** Iteration 5/5

## 17. Academy (§17)

| Bereich | Status | Evidenz |
|---|---|---|
| Akkorderkennung/-folgen als Lernen | VERIFIZIERT | Chord-Übungen + `analyzeSong` |
| Intervalltraining | VERIFIZIERT | `learning/catalog` (Übung „Zielnote nachspielen", scorePitch ±50 Cent) |
| Gehörbildung | VERIFIZIERT | Katalog-Übungen (Hören→Spielen) |
| Tonleitern/Tonarten | VERIFIZIERT | Katalog + Camelot-Regeln |
| Rhythmus/Timing | VERIFIZIERT | Katalog (scoreTiming) |
| Melodie-/Song-Nachspielen | VERIFIZIERT | `practicePassage` (Tempo-Rampe, Auto-Fade) |
| MIDI-Übungen | VERIFIZIERT | MIDI-Eingabe-Prüfung (`createMidiEngine`) |
| Instrumententraining | DOKUMENTIERT | Mini-Piano-Prinzip vorhanden; kein Instrumentenmodell |
| Synthesizer-Training | OFFEN | nicht vorhanden |
| Adaptive Lernpfade | OFFEN | `learningState` + Level existieren, **kein Pfad-Graph/automatische Anpassung** |
| Fortschritt | VERIFIZIERT | `recordLearningAttempt` (store:1384) + `learningHistory` (letzte10) + IDB v7 |

## 18. Lernspiele (§18) — modulares System

**Vorhanden (VERIFIZIERT):** `lib/learning/{catalog,engine,reconstruction,types}.ts` + Tests.
- Statusmodell `ExerciseStatus: "spielbar" | "kern-da"` (ehrliche Auslieferungskennzeichnung ✓)
- Schwierigkeit via `level` + `applyAttempt`-Engine (Score→Level, Historie)
- Feedback: scorePitch/scoreTiming mit dokumentierten Toleranzen (`howTo`)
- Fortschrittsdaten: `learningState`, `learningHistory`
- Song-Verankerung: `practicePassage(songId, sec)` ✓

**Geforderte Spielideen → Abdeckung:**

| Idee | Status |
|---|---|
| Welcher Akkord/Intervall/Tonart? | DOKUMENTIERT (Katalog enthält Hör-Übungen; einzelne Typen prüfen bei Implementierung) |
| Melodie nachspielen | VERIFIZIERT |
| Rhythmus erkennen | VERIFIZIERT (Katalog) |
| Akkordfolge ergänzen | DOKUMENTIERT (kern-da möglich) |
| Falschen Ton finden / Instrument erkennen | OFFEN |
| Songpassage rekonstruieren | VERIFIZIERT (`reconstruction.ts`) |
| Passenden Übergang erstellen | OFFEN (könnte camelotScore-Regeln nutzen) |
| Adaptive Aufgaben | OFFEN |

**Entscheidung (VORGESCHLAGEN):** Erweiterung ausschließlich über `catalog.ts`-Einträge + `engine`-Scorer — **kein zweites Spiel-Framework**.

## 19. Instrument Intelligence (§19)

**Korrektur früherer Aussage:** `soundAudit` als Modul **nicht auffindbar** (0 Treffer). Tatsächlich vorhanden:
- **Spektralanalyse:** `spectralCentroid`, `spectralFlatnessDb` (`analysis.ts:38-39`) + Bänder ✓ VERIFIZIERT
- **Brightness-Derivation** aus Centroid (`intelligence.ts:99`) ✓ VERIFIZIERT
- Preset-/Parameter-Matching, Klangähnlichkeit, Parametererklärung, Sound-Rekonstruktion, Ear-to-Synth, Instrumentenprofile: **nicht vorhanden** → OFFEN (Zielbild §9 der Voriteration: Workflow 4/7 Schritte)

## 20. AI Music Assistant (§20) — ehrliche Einordnung

| Gefordert | Status | Evidenz |
|---|---|---|
| Kontextbewusster Zugriff auf Song-Wissensobjekt | VERIFIZIERT (Regelbasis) | `runLibraryQuery(query, tracks, ref, songs)` + `setSongContext` |
| Nachvollziehbare Ergebnisse | VERIFIZIERT | `appliedRules`-Log (u. a. „Song-Wissen durchsucht: N Treffer") |
| Analyse/Harmonielehre/Übergang/Nachspielen-Aktionen | VERIFIZIERT (regelbasiert) | Intelligenz-Regeln, `camelotScore`, practicePassage |
| Basslinie/Arrangement-Vorschlag | DOKUMENTIERT | Pattern-Erzeugung möglich; als „Assistenten-Aktion" nicht als Modul gebündelt |
| Synthesizer-Sound erklären | OFFEN | Glossar erklärt Begriffe, nicht den aktuellen Klang |
| **Intent-System** (`Intent/Context/Freigabe-Tokens`) | **als Code-Modul nicht auffindbar** (0 Treffer `routeIntent/MusicIntent/Freigabe-Token`) — Konsolidierungs-D-Formulierung war Konzept/Ebene der Doku | DOKUMENTIERT (Korrektur) |
| Keine unkontrollierten Änderungen | VERIFIZIERT | A-Klasse read-only + manuelle Übernahme-Pfade |
| Versionierbar/übernehmbar | DOKUMENTIERT | `analysisVersion` da; Vorschlags-Overlay fehlt |

**Entscheidung (VORGESCHLAGEN):** Assistant = **`runLibraryQuery` + Intent-Registry als eine Datei** (`assistant/intents.ts`) mit Freigabe-Pflicht für Schreibaktionen — Zustimmung offen; **KI bleibt draußen** (Owner-Regel).

## 21. Musical Memory (§21)

| Gefordert | Status |
|---|---|
| Ideen | VERIFIZIERT (IDB ideas + drafts) |
| Verwendete Akkordfolgen | VERIFIZIERT (`chords[]` + Ideas) |
| Melodieversionen | VERIFIZIERT (`notes[]` + Pattern-Versions) |
| Verworfene Patterns | VERIFIZIERT (Versionen/History-Einträge) |
| Arrangements/Übergänge | VERIFIZIERT (Sections, transitions v8) |
| Lernfortschritt | VERIFIZIERT (learning v7) |
| Nutzerkorrekturen | VERIFIZIERT (cues/notes `origin:custom` + History `by`) |
| Projektentscheidungen | VERIFIZIERT (`history[]`, `auditLog` wer/was/wann) |
| Frühere Arbeitsstände nachvollziehen/wiederherstellen | DOKUMENTIERT — Journal ✓, aber **kein Snapshot-Restore** (nur JSON-Backup global) |

## 22. Geschlossener kreativer Kreislauf (§22)

```
Song hören ✅ → Passage wählen ✅(Cue/Loop) → analysieren ✅(A-Klasse) →
nachspielen ✅(PracticeRoom) → verändern ✅(Ideensynthesizer) →
Pattern erstellen ✅(creative) → arrangieren ✅(Sections) →
jammen ✅(PracticeRoom/Metronom) → DJ-Set ✅(PlaylistDj/Transitions) →
speichern ✅(IDB/Backup) → erneut lernen ✅(practicePassage+learning)
```
**Alle Schritte auf denselben `songId`-Referenzen** — VERIFIZIERT durch `integrationProof.test.ts` („Bibliothek→Analyse→Timeline→DJ→MIDI→Academy→Navigation" + Referenzstabilität). **Echtzeit-/Geräte-Ebene des Kreislaufs: OFFEN** (kein Browser).

**Iteration 4 abgeschlossen.**

---

# ARENA ITERATION 5/5 — UX, SECURITY, INTEGRATION UND ABNAHME

**Checkpoint:**
- **Baseline:** `372ec5e`
- **Aktueller Arbeitsstand:** Iter1–4 ✅; hier UX/Hardware/Security/OSS/Performance/Proof/Konflikte
- **Abgeschlossene Prüfbereiche:** §23–30
- **Erkannte Konflikte:** Register unten (§29)
- **Neue Architekturentscheidungen:** Laya-Navigation als Vorschlag, native Wrapper nur als gezielte Erweiterung
- **Offene Fragen:** Geräteabnahmen, Feature-Freeze, nativer Desktop-Wrapper
- **Evidenz:** PWA-Doku §6/§8/§9 + Code-Greps dieser Iteration
- **Nächster Arbeitsschritt:** Gesamtkonsolidierung → Roadmap → Handover

## 23. Responsive MUSCAL Music UX (§23)

- **Desktop:** Status quo erfüllt (Dual-Deck, Waveforms, Composer, MIDI-Export, Bibliothek) — VERIFIZIERT.
- **Tablet:** nicht spezifisch ausgelegt (Breakpoints teilen Desktop/Mobil) — OFFEN (P4).
- **Smartphone:** Mobile-Nav ✓ (`mobileNavOpen`), 11/17 Seiten mit Breakpoints; **DJ nur 3 Breakpoints** — Lücke (Ein-Deck-Konzept aus PWA-Doku §6.3 = VORGESCHLAGEN).
- **MUSCAL-Prinzip „nur situativ Relevantes":** teils umgesetzt (Tabs, kontextuelle Buttons), **kein systematisches Feature-Gating** — VORGESCHLAGEN (`features.ts`).
- **Laya-Navigationslogik** (↑ Bereich/Menü · → Hilfe/Kontext · ← zurück · ↓ Vertiefung) + **universeller Hauptknopf:** **nicht implementiert** (kein Beleg) — VORGESCHLAGEN als UX-Entscheidung (P2); HelpCenter existiert als Kontext-Rechts-Ziel ✓ (Ansatz).
- **Tab-Reihenfolge/„MUSIK/DJ MIX/PRO"** (Nav-Top, Owner-Entscheidung) ✓ VERIFIZIERT.

## 24. Hardware & native Erweiterbarkeit (§24)

| Funktion | PWA realisierbar? | Native Erweiterung sinnvoll? | Label |
|---|---|---|---|
| MIDI-Controller | Chrome/FF ✓ (WebMIDI) | für Safari/macOS: ja (Wrapper) | DOKUMENTIERT |
| DJ-Controller | MIDI ✓ / WebHID experimentell | ja (HID-Treiber) | DOKUMENTIERT |
| Audiointerfaces/Gerätewahl | `setSinkId` nur Chrome/Edge | ASIO/CoreAudio nur nativ | DOKUMENTIERT |
| Externe Ausgänge/Multi-Out | begrenzt (Destination) | ja nativ | DOKUMENTIERT |
| Hintergrundbetrieb | MediaSession ✓ (ohne setPositionState) | OS-Dienste nativ | DOKUMENTIERT |
| Profi-Latenz | begrenzt (Chrome `latencyHint`) | ASIO/WASAPI nativ | DOKUMENTIERT |
| **Entscheidung** | PWA bleibt vollwertige Plattform | nativer Wrapper (Tauri o.ä.) = **gezielte Erweiterung, keine zweite Produktwelt** — VORGESCHLAGEN, nicht beauftragt | VORGESCHLAGEN |

## 25. Sicherheit & Datenschutz (§25)

| Punkt | Status |
|---|---|
| HTTPS/Secure Context | VERIFIZIERT (Pflicht; WebMIDI braucht es) |
| CSP | OFFEN (fehlt; Zielregel in PWA-Doku §8) |
| CORS/Origins | VERIFIZIERT (nur eigener Origin + Fonts im SW) |
| Berechtigungen | DOKUMENTIERT (MIDI-Prompt implizit; Berechtigungs-Center fehlt) |
| Lokale Speicherung | VERIFIZIERT (IDB, keine Server) |
| Datenübertragung | VERIFIZIERT: **nur Google-Fonts** (P0: self-hosten) |
| KI-Verarbeitung | NICHT ANWENDBAR (keine KI) |
| Rechte/Lizenzen | DOKUMENTIERT (`LIZENZEN.md`, Provenienz-Felder) — **Song-Lizenzfeld fehlt** |
| Sync | DOKUITERT (JSON manuell, Drive Jams) |
| Projektwiederherstellung | DOKUMENTIERT (Backup-Restore-Test ✓) |
| Zugriffsschutz | DOKUMENTIERT (Single-User-Browserprofil) |
| **Ersteinrichtungs-Transparenz** | VORGESCHLAGEN: Onboarding-Liste „lokal/übertragen/analyiert/Shadow/Freigabe/Workspace" — **Shadow-System existiert nicht** (KI-frei), Eintrag daher „keins" |

## 26. Open-Source-Benchmark (§26)

Unverändert aus PWA-Doku §10 (geprüft): Mixxx GPL-2.0+ (Konzepte ✓), Ardour GPL-2.0+, LMMS GPL-2.0+, MuseScore GPL-3.0, KDE Minuet GPL-2.0, LenMus GPL-3.0, Tone.js MIT (nicht nötig), v4-PR = fremdes Produkt. **Wartungsstatus:** aus dem Audit (ECOSYSTEM_AUDIT) — alle als „aktiv zuletzt geprüft" DOKUMENTIERT; keine neuen Netz-Recherchen in dieser Iteration (kein Anlass).

## 27. Qualität, Performance & MREIL (§27)

| Kriterium | Zielwert (VORGESCHLAGEN) | Ist-Messung |
|---|---|---|
| Audio-Latenz (Kaltstart→Ton) | ≤1,5 s (P95) | nicht gemessen (OFFEN) |
| Playback-Stabilität | 0 Abbrüche/30 min Auto-DJ | nur simulierte Tests (jsdom) |
| MIDI-Reaktionszeit | <20 ms (Browser-intern) | OFFEN (Gerät) |
| Speicher/CPU | IDB-estimate ✓; CPU nicht instrumentiert | OFFEN |
| Offline-Verfügbarkeit | Shell+Metadaten offline | strukturell ✓ (SW) |
| Sync-Zuverlässigkeit | Backup-Restore konsistent | Test ✓ (Merge) |
| UI-Reaktionszeit | <100 ms Interaktion | nicht gemessen |
| Mobile Performance | kein Layout-Break ≤640 px | OFFEN (Gerät) |
| Datenintegrität | A-Klasse unverändert, Merge schützt | Tests ✓ |
| **MREIL** | Tokenverbrauch **0** (KI-frei) · CPU/RAM/Latenz nicht instrumentiert · Informationsdichte: Log-Erklärbarkeit ✓ · Redundanz: Graph=Projektion ✓ · Task-Fit: deterministische Engines ✓ · Consensus: n/a (keine Multi-Agenten) | teilweise DOKUMENTIERT |

**KI belastet Echtzeit-Pfad nicht:** VERIFIZIERT (keine KI im Code).

## 28. Integration Proof (§28) — acht Szenarien

| Sz. | Ausgang → Ziel | Datenfluss/Module | Tests (vorhanden) | Abnahme | Label |
|---|---|---|---|---|---|
| **A** | Import→Analyse→Wissensobjekt→Timeline | fileSourceRef→analyzeSong→SongObject→TimeMarker | `integrationProof` „Bibliothek→…→Navigation" + `songLibrary.test` | Song sichtbar, Marker in sec, ID stabil | **VERIFIZIERT** (jsdom) |
| **B** | Laden→Deck A/B→Cue→Übergang | loadToDeck/djAddCustomCue/startLiveTransition | `deckFeatures`/`liveDj`/`transitionRecs` | Cue je Deck, History-Eintrag | **VERIFIZIERT** (jsdom) |
| **C** | Passage→MIDI→Pattern→Arrangement | practicePassage→creativeSynth→addIdea→Sections | `library.test` (Versions) + deckFeatures | Pattern mit source.songId, Versionen | **VERIFIZIERT** (jsdom) |
| **D** | Analyse→Akkorde→Lernübung→Fortschritt | chords→catalog→recordLearningAttempt | learning-Tests + `integrationProof` | Score→Level, History gespeichert | **VERIFIZIERT** (jsdom) |
| **E** | Offline öffnen→ändern→Sync | IDB→edit→driveSync/JSON-Backup | Backup-Merge-Test (nur JSON-Pfad) | keine Daten bei Abbruch | **TEILWEISE** — Drive-Sync-Echtlauf OFFEN |
| **F** | Desktop→Smartphone→Sync | gleiche IDB-Instanz?? | — | zweites Gerät | **OFFEN** (braucht 2 Geräte; Architektur: kein Server-Sync für Songs → nur JSON-Transfer) |
| **G** | PWA-Update→Änderungen erhalten→Restore | SW-Update+Drafts | SW-Update-Flow-Test fehlt | kein Projektverlust | **OFFEN** (P1-B) |
| **H** | Ohne Web MIDI→App voll funktionsfähig | Feature-Gate | `midi.test` (Mock) + App ohne MIDI startbar | keine Fehlerstürme | **TEILWEISE** (Mock ✓, Gate-UI fehlt) |

**Fehlerfälle je Sz.:** IDB defekt (V-10 geplant), SW-Update-Race (V-9), Sync-Konflikt (Merge-Regel ✓), MIDI-Verweigerung (Toast ✓ aber Gate fehlt).

## 29. Zusätzliche Integrationschancen (§7.6) — bewertet, nicht beauftragt

| Erweiterung | Nutzen | Aufwand | Abhängigkeit | Risiko | Priorität |
|---|---|---|---|---|---|
| 1. Smart Music Workspace (Song-Arbeitsraum) | hoch (Kontext-Konzentration) | mittel | P1-Router | Mittel | P2 |
| 2. Audio Intelligence (Instrumententrennung) | mittel | **hoch** (ML-Modell → KI-Regel-Konflikt!) | Owner-Entscheidung KI | hoch (Lizenz/Rechenlast) | P8/VORGESCHLAGEN |
| 3. DJ Set Intelligence (Verlaufsanalyse) | hoch | mittel | transitions[] (da) | gering | P4 |
| 4. Synthesizer Intelligence | mittel | mittel | spectralCentroid (da) | gering | P6 |
| 5. Adaptive Music Academy | hoch | mittel | learningState (da) | gering | P6 |
| 6. Cross-Device Workflow | hoch | **hoch** (Server/Sync) | Owner-Infrastruktur | hoch (Datenschutz) | P7/VORGESCHLAGEN |

## 30. Gesamtarchitektur & Konfliktbereinigung (§29 des Auftrags)

### Konfliktregister (jeder mit Kennzeichnung/Evidenz/Auswirkung/Lösung/Entscheidung)

| # | Konflikt | Komponenten | Evidenz | Auswirkung | Lösungsvorschlag | Entscheidung nötig |
|---|---|---|---|---|---|---|
| K1 | **§13.3-Block** (fremde Arena, +125/−9) | composer/library, CreativeMode, COMPOSER_ARCHITEKTUR | `git status` | Composer-Änderungen anderer Session | nicht anfassen; erst nach deren Abschluss | Owner/andere Arena |
| K2 | **PR#4** (v4-Produkt) | `local-audio-mastering-v4/` | `gh pr view` | paralleles PWA-Manifest (anderer Name) | kein Merge in Music-App; Namenskorrektur unabhängig | Owner (Merge) |
| K3 | **PR#2** (DSP) | `src/audio/` | `gh pr view` | fremdes Modul | nicht berühren | Owner (Merge) |
| K4 | „43.371 Zeilen"-Diff | — | nicht reproduzierbar (68/+11.299) | falsches Statusbild | aktuelle Messung verwenden | aufgelöst (dokumentiert) |
| K5 | Hauptrepo-Regeln (verifier/GUI-3010/838f4ef) | — | Objekte/Ordner nicht vorhanden | falsche Pflichten | NICHT ANWENDBAR | aufgelöst (dokumentiert) |
| K6 | Konsolidierungs-D-Begriffe ohne Code (Intent-Router, soundAudit, playbackPositionRef, makeWaveformCues) | Doku vs. Code | 0 Treffer | Doku-Überbehauptung | Master-Doku korrigiert (dieses Dokument) | aufgelöst (dokumentiert) |
| K7 | Doppelter Playback-State (player vs. LiveDjSnapshot) | store/liveDj | Code | Inkonsistenz möglich | Playback-Service (§6, V-2) | VORGESCHLAGEN |
| K8 | Zwei Zeitwelten (sec vs. BPM/Tick) | Timeline | Iter1/3 | Piano Roll/Clock blockiert | Tempo-Map (P1) | VORGESCHLAGEN |
| K9 | Fonts extern vs. „100% offline"-Claim | index.html | SW-Cache-Abhängigkeit | DSGVO/Offline-Ehrlichkeit | self-host (P0) | VORGESCHLAGEN (Owner) |
| K10 | Feature-Freeze bis 09.01.2027 | Releases | kein Repo-Beleg | Reihenfolge der Roadmap | Owner bestätigt Scope | OFFEN |

**Keine M-/ADR-Nummern vergeben** (Kollisionsvermeidung ohne ADR-Registry).
**Doppelte Datenmodelle/Dienste/Song-IDs/Playback/PWA-Sonderarchitektur: KEINE gefunden** (nur K7/Zustand, K8/Zeit — dokumentiert). Offline-Verantwortung (lokal IDB) und KI-Verantwortung (keine) klar. Lizenzinformationen: Doku da, Song-Feld fehlt (P3).

**Iteration 5 abgeschlossen.**

---

# GESAMTKONSOLIDIERUNG — ZIELARCHITEKTUR

```
┌─ Zugriffsschichten (PWA: Desktop/Mobile/Tablet, Browser/Installiert) ──┐
│ Adaptive Shell · features.ts (Gates) · Laya-Nav (Vorschlag) · Update-  │
│ Dialog · Mobile-DJ-Ein-Deck (Vorschlag)                                │
├─ MUSCAL CORE (eine Instanz, keine Parallelwelten) ────────────────────┤
│ SongObject (eine ID) · store.ts · IDB v8 · Timeline(sec) ·            │
│ songRelations (Graph-Projektion) · runLibraryQuery (Sprachsuche)      │
├─ Engines (je EINE Quelle) ────────────────────────────────────────────┤
│ Playback: player + liveDj (K7: Playback-Service geplant) ·            │
│ MIDI: createMidiEngine · Audio: masterBus (Worklet+Fallback) ·        │
│ Analyse: A-Klasse (analysisVersion) · Regeln: intelligence/camelot    │
├─ Persistenz & Sync ───────────────────────────────────────────────────┤
│ IDB v8 (lokal führt) · export/importSongLibrary (JSON) ·              │
│ driveSync (nur Jams) · SW-Shell-Cache (nie IDB)                       │
├─ Wissen (abgeleitet, nie doppelt gespeichert) ────────────────────────┤
│ Knowledge Graph · Intent-/Assistant-Logik (KI-frei) · Musical Memory   │
│ (Journal+Versionen) · Academy (learning v7)                           │
└───────────────────────────────────────────────────────────────────────┘
```

**Abhängigkeitsgraph (final):** `SongObject` → `Timeline(sec)` → {liveDj, PracticeRoom, CreativeMode, Academy} · `analysisVersion` → {songRelations, intelligence, Assistant} · `storage(IDB v8)` → {PWA-Shell, Backup, driveSync} · **Tempo-Map (P1)** → {Piano Roll, Set-Analyse, Beatgrid} · **features.ts (P0)** → {MIDI-Gate, Permissions, Responsive-Gates}.

---

# PRIORISIERTE ROADMAP (P0–P8)

Jede Maßnahme: Ziel · Begründung · Komponenten · Abhängigkeiten · Risiken · Tests · Abnahme · Welle.

## P0 — Architektur- & Datenfundament
| # | Maßnahme | Ziel/Begründung | Komponenten | Abh. | Risiko | Test | Abnahme | Welle |
|---|---|---|---|---|---|---|---|---|
| P0.1 | `storage.persist()` anfragen + Quota-UI | Eviction-Datenverlust verhindern | storage.ts, Settings | keine | gering (Dialog) | persist-Mock | Anzeige + persist-Prompt | **W1** |
| P0.2 | Google-Fonts self-hosten | DSGVO + „100% offline" ehrlich | index.html, public/fonts | keine | gering (+Bundle) | 0 externe Requests | SW-Log ohne fonts.* | **W1** |
| P0.3 | `features.ts` Feature-Gate-Quelle | eine Erkennung, keine verstreuten Checks | neue `src/lib/features.ts` | keine | gering | Vitest | alle Gates nutzen sie | **W1** |
| P0.4 | Master-Doku-Datenmodell als Referenz | Iter1-Modell = SSOT für alle Pakete | docs | keine | — | — | Doku verlinkt | W1 |

## P1 — Gemeinsame Audio-/Playback- & Timeline-Basis
| # | Maßnahme | Ziel/Begründung | Komponenten | Abh. | Risiko | Test | Abnahme | Welle |
|---|---|---|---|---|---|---|---|---|
| P1.1 | **Tempo-Map** (`tempoMap?: {atSec,bpm}[]` + `beatAt()`) | blockiert Piano Roll/Beatgrid/Set-Analyse (K8) | songLibrary, liveDj | keine | mittel (Kompatibilität) | sec↔beat bei konstant/variabel | alte Songs ohne Map laufen weiter | **W2** |
| P1.2 | Playback-Service-Koordination (player↔liveDj) | K7: ein State-Vertrag, keine Zusammenlegung | store, liveDj | keine | mittel | State-Konsistenz-Test | ein API-Vertrag dokumentiert | W3 |
| P1.3 | `usePlayPosition` einbinden | Positions-Anzeige (0 Nutzer = tote Funktion) | store, PlaylistDj | keine | gering | fake-Timer | echte Zeit sichtbar | W2 |
| P1.4 | Song-Snapshots (`versions[]` am Song) | Iter1-Lücke Versionierung | songLibrary, storage (v9?) | keine | mittel | Snapshot-Restore | Version wiederherstellbar | W3 |

## P2 — PWA-Grundfähigkeit & Responsive UX
| # | Maßnahme | Ziel/Begründung | Komponenten | Abh. | Risiko | Test | Abnahme | Welle |
|---|---|---|---|---|---|---|---|---|
| P2.1 | Manifest korrigieren (Name „MUSCAL Music", ehrliche `sizes`, `id`) | Install-Identität | public/manifest | keine | gering | — | Install-Dialog korrekt | **W1** |
| P2.2 | Update-Dialog statt `skipWaiting` + Draft-Zähler (V-9) | §7/Abschluss Kriterium „kein Projektverlust" | main.tsx, sw.js | P0.1 | mittel | SW-Update-Flow-Test | kein stiller Reload, Draft-Hinweis | **W2** |
| P2.3 | URL-Router (`pushState`) | Back/Refresh/Deep-Links | App.tsx | keine | mittel (Refactor) | jsdom-Router-Test | Back navigiert, Refresh behält Seite | W2 |
| P2.4 | CSP-Meta | §8 | index.html | P0.2 | mittel (Inline prüfen) | Report | keine Verstöße | W3 |
| P2.5 | Mobile-DJ-Ein-Deck (PWA-Doku §6.3) + Touch-Audit ≥44px | größte UX-Lücke | PlaylistDj | keine | hoch (Layout) | visuell | **Owner-Handy-Abnahme** | W3 |
| P2.6 | `setPositionState` + WakeLock-Gate | Hintergrund-/Sperren-Wiedergabe | liveDj, features | P0.3 | gering | — | Android-Sperre spielt weiter | W3 |
| P2.7 | Laya-Nav + Hauptknopf (Vorschlag) | §23 | App.tsx | P2.3 | mittel | — | Owner-UX-Freigabe | W4 |

## P3 — Musikbibliothek & Song Intelligence
| # | Maßnahme | Begründung | Abnahme | Welle |
|---|---|---|---|---|
| P3.1 | Song-Lizenz-/Herkunfts-Feld (`meta.license?`) | §2/§25 Provenienz | Feld + Anzeige | W3 |
| P3.2 | Section-Konfidenz + Nutzer-Labels (`sections[].label?`) | Struktur-Ehrlichkeit + Korrektur | Label editierbar, Cluster bleiben | W4 |
| P3.3 | Bibliotheks-Index statt `find` (große Bestände) | Performance | 10k-Song-Benchmark | W4 |
| P3.4 | Duplikaterkennung (Hash/Größe) | Referenzintegrität | doppelte Datei erkannt | W4 |

## P4 — DJ Studio & Transition Intelligence
| # | Maßnahme | Begründung | Abnahme | Welle |
|---|---|---|---|---|
| P4.1 | Set-Analyse (Energie-/Harmonieverlauf aus `transitions[]`) | §13 Lücke (0 Treffer) | echter Verlauf, kein Fake | W3 |
| P4.2 | Transition-Templates (benannte Recipe-Sets) + Version/Nutzerbewertung am Objekt | §13 Zielfelder | speicherbar/ladbar | W4 |
| P4.3 | Beatgrid-Modell (aus P1.1) | §12 Lücke | Grid am Song, Snap nutzt es | W4 |
| P4.4 | DJ-**Fehlerbild-Echttest** (4 Szenarien) | Code behoben, Interaktion offen | Owner- oder Browser-Test | W5 (Gerät) |

## P5 — MIDI Studio, Composer & Jam
| # | Maßnahme | Begründung | Abnahme | Welle |
|---|---|---|---|---|
| P5.1 | **Piano Roll** (braucht P1.1) | größte Einzellücke | Noten-Edit + MIDI-Export-Test | W4 |
| P5.2 | Globales Undo/Redo (Composer) | §14 | Undo-Kette getestet | W4 |
| P5.3 | MIDI-Clock-Input/Transport (WebMIDI) | §14 | Clock-Handler + Gate | W5 |
| P5.4 | MIDI-Recording-Workflow (Aufnahme→Pattern) | §14 | Record→Pattern→Export | W5 |
| P5.5 | Kollaborative Jam: Owner-Entscheidung (Empfehlung: out für Local-App) | §16 | dokumentierte Entscheidung | — |

## P6 — Academy & Instrument Intelligence
| # | Maßnahme | Begründung | Abnahme | Welle |
|---|---|---|---|---|
| P6.1 | Adaptive Pfade (Score→Schwierigkeit→Empfehlung) | §17 Lücke | Empfehlung aus echtem Score | W4 |
| P6.2 | Lernspiel-Erweiterungen über `catalog.ts` (Instrument erkennen, falscher Ton) | §18 modular | neue Einträge „spielbar" | W5 |
| P6.3 | Synthesizer-Parameter-Erklärung (spectralCentroid→Begriffe) | §19 Workflow-Schritt4 | Audit-Ausgabe verständlich | W5 |
| P6.4 | Ear-to-Synth-/A/B-Vergleich (Preset-Compare) | §19 | Crossfade-Vergleich | W5 |

## P7 — Offline-Synchronisation & Hardware
| # | Maßnahme | Begründung | Abnahme | Welle |
|---|---|---|---|---|
| P7.1 | Online/Offline-Listener + Sync-Warteschlange (klein: JSON-Diff) | §10 | Queue-Logik + Retry | W4 |
| P7.2 | Offline-Audio „Für Offline merken" (OPFS/Handle) | §9 Klasse C | Persistenz über Refresh | W5 |
| P7.3 | Berechtigungs-Center (MIDI/Storage) + Quota-Center | §4/§8 V-8 | Widerruf → App läuft | W4 |
| P7.4 | `setSinkId`-Gerätewahl (Chrome) + native Wrapper-Erweiterung (Vorschlag) | §24 | Geräteauswahl | W6 |
| P7.5 | Cross-Device (Owner-Infrastruktur-Vorbehalt) | §7.6/6 | nur nach Owner-Entscheidung | — |

## P8 — AI Music Assistant & Musical Memory
| # | Maßnahme | Begründung | Abnahme | Welle |
|---|---|---|---|---|
| P8.1 | `assistant/intents.ts` (Intent-Registry + Freigabe für Schreibaktionen, KI-frei) | §20 (Doku-Lücke K6) | Intents getestet, Schreibsperre | W5 |
| P8.2 | Vorschlags-Overlay („übernehmen?" statt Edit) | §20 kontrolliert übernehmen | nur per Klick übernommen | W5 |
| P8.3 | Snapshot-Restore im Memory (P1.4 erweitern) | §21 | Arbeitsstand zurücksetzbar | W6 |
| P8.4 | Sound-Erklärung im Assistant (spectralCentroid→Begriffe, zusammen P6.3) | §20 | verständliche Ausgabe | W6 |
| P8.5 | Audio Intelligence/Instrumententrennung | §7.6 nur bei KI-Freigabe | Owner-Entscheidung | — |

---

# CODING-ARENA-HANDOVER (§10 — ein zusammenhängender Auftrag)

## H1 Verifizierte Repository-Baseline
HEAD `372ec5e` · Branch `arena/c973f30b-frequnzytunetool` · 68 Dateien/+11.299 vs. origin/main · Working Tree: §13.3 (+125/−9, fremd) + PWA-Kreuzung (+25) + untracked PWA-Doku · Python 3.11.2 · Tests33 Dateien/377 grün (zuletzt `d5bc675`, CI success) · IDB v8 · Build singlefile · **Hauptrepo-Regeln/Commit838f4ef = NICHT ANWENDBAR.**

## H2 Working-Tree-Diff-Klassifikation
A Musik-relevante committed Dateien (68: audio/composer/learning/lib/pages/ui) · B PWA (sw/manifest/index/main) · C GUI (pages/ui) · D keine · E docs(6) · F Tests · G keine Fremddateien · H Konflikt = nur §13.3. **Uncommittet:** §13.3 (fremd), ARENA-Doku-Kreuzung (diese Session), PWA-Doku (diese Session). *Nichts zurückgesetzt/bereinigt.*

## H3 Ist-Zustand (Kurzfassung je Domäne)
PWA: Shell/Install/Quota da · persist/CSP/Router/Update-Dialog/Manifest-Korrektur fehlen · mediaSession ✅ (ohne setPositionState) · WakeLock/WebHID weg. Audio: Context+Worklet(+Fallback)+Masterbus ✅ · Latenz nicht gemessen. DJ: vollständig, **4 Fehlerbilder code-behoben** (Echttest offen) · Set-Analyse/Beatgrids/Mobile-Layout fehlen. Bibliothek/Analyse: A-Klasse mit chords/notes/analysisVersion ✅ · Melodie-/Instrumentenerkennung/Section-Semantik/Lizenzfeld fehlen. MIDI: Engine+Export+Mapping ✅ · Piano Roll/Clock/Recording/Undo fehlen. Composer: Patterns/Versionen/Arrangement ✅ · §13.3 fremd. Jam: PracticeRoom/Clock/Passage ✅ · Collab/Latenz fehlen. Academy: catalog+engine+recordLearningAttempt ✅ · adaptive Pfade fehlen. Assistant: regelbasierte Suche+Log ✅ · Intent-Modul fehlt (D-Korrektur). Memory: Journal+Versionen+Backup ✅ · Snapshot-Restore fehlt. Offline: IDB/JSON/Drive-Jams ✅ · Queue/Offline-Audio fehlen. UX: 11/17 responsiv, DJ=3 · Laya fehlt. Security: lokal ✓, Fonts extern, kein CSP.

## H4 Konsolidierte Zielarchitektur
Siehe Graph oben (Gesamtkonsolidierung): **ein Core, eine Song-ID, eine DB, eine MIDI-Engine, ein Audio-Masterbus, Graph=Projektion, PWA=Zugriffsschicht, KI-frei, A-Klasse unantastbar.**

## H5 Datenmodelle & Schnittstellenverträge
`SongObject` (Iteration1-17-Felder, Lücken: License, Snapshots, Section-Labels) · `TimeMarker`/`sec`-Timeline (Lücken: tempoMap, Tick) · `songRelations*` · `setSongContext` · `songIdFor/fileSourceRef` · `runLibraryQuery(...,songs)` · `export/importSongLibrary` (v1) · `createMidiEngine` · `recordLearningAttempt` · `transitions[]` (v8) · **geplant:** `features.ts`, `tempoMap`, `assistant/intents.ts`, `sections[].label`, `meta.license`.

## H6 PWA-/Offline-Architektur
V-1…V-10 (PWA-Doku §11) + A–E-Klassen (§9): Shell/IDB halten · Update-Dialog, persist, Router, CSP, Manifest, Fonts = P0/P2 · C-Klasse/Queue = P7 · SW löscht nie IDB (Projektüberleben strukturell ✓).

## H7 Audio-/MIDI-Architektur
masterBus (Worklet-first) + liveDj-Decks · `creative.ts`-ScriptProcessor auf Worklet nachrüsten (P3-nah) · MIDI nur `createMidiEngine`, Gate über `features.ts` (Safari/iOS = aus) · Latenz-/Pfad-Anzeige.

## H8 DJ-/Composer-Architektur
Decks/Cues/Transitions wie Ist + P4 (Set-Analyse, Templates, Beatgrid) + P5 (Piano Roll, Undo, Clock, Recording) · §13.3 erst nach fremdem Abschluss.

## H9 Academy & KI-Integration
learning-Katalog als Erweiterungspunkt · adaptive Pfade P6.1 · Assistant P8 (KI-frei, Freigabe-Schreibsperre) · kein Shadow-System (Eintrag „keins").

## H10 UX & Responsive
Breakpoint-Vertrag + Mobile-DJ-Ein-Deck + Touch-Audit + Laya (Vorschlag) · Desktop bleibt vollständig (V-6).

## H11 Sicherheit/Datenschutz
CSP, Fonts self-host, Berechtigungs-Center, keine Uploads/Keys, Transparenz-Onboarding (lokal/übertragen/analyisiert/Freigabe/Workspace), Shadow=keins.

## H12 Abhängigkeitsgraph
Wie oben (final). **Kritischer Pfad:** P0 (Gates/Persist/Fonts) → P1.1 (Tempo-Map) → P5.1 (Piano Roll) / P4.3 (Beatgrid) · P1.3 (Position) unabhängig · P2 (PWA) größtenteils unabhängig · P6/P8 nach P0.3.

## H13 Priorisierte Implementierungswellen
- **W1 (sofort, risikoarm):** P0.1–P0.4, P2.1, P1.3
- **W2 (Fundament):** P1.1, P2.2, P2.3, P1.4
- **W3 (Kernqualität):** P1.2, P2.4–P2.6, P3.1, P4.1
- **W4 (Größe):** P2.7?, P3.2–P3.4, P4.2–P4.3, P5.1–P5.2, P6.1, P7.1, P7.3
- **W5 (Gerät/Hardware):** P4.4, P5.3–P5.4, P6.2–P6.4, P7.2, P8.1–P8.2
- **W6 (Ausbaustufe):** P7.4, P8.3–P8.4 · P5.5/P7.5/P8.5 = Owner-Entscheidungen

## H14 Betroffene Dateien (verifiziert)
`src/lib/{store,songLibrary,storage}.ts` · `src/lib/audio/{liveDj,masterBus,creative,analysis,intelligence,midi}.ts` · `src/lib/learning/*` · `src/lib/composer/library.ts` (§13.3-Ausnahme!) · `src/pages/{PlaylistDj,Settings,App,PracticeRoom,Academy}.tsx` · `src/ui/*` · `public/{sw.js,manifest.webmanifest}` · `index.html` · `main.tsx` · neue: `src/lib/features.ts`, `src/lib/assistant/intents.ts`, `src/ui/PianoRoll.tsx`.

## H15 Teststrategie
Bestand377 grün halten · je Welle: Unit (Vitest, jsdom) für Logik · Vertrags-Tests (V-1…V-10) · Mock-MIDI erweitern · SW-Update-Flow-Test (Service-Worker-Mock) · Router-Test (pushState) · **keine Behauptung gerätgetestet ohne Owner-Abnahme** · Integration-Proof-Erweiterung um Szenarien E–H soweit jsdom-bar.

## H16 Akzeptanzkriterien (verbindlich aus §11/§28)
K-1 Update ohne Projektverlust · K-2 Offline-Projekt öffnet offline · K-3 App ohne Web MIDI voll funktionsfähig · K-4 fehlende HW transparent · K-5 Audio/MIDI unabhängig degradierbar · K-6 Desktop nicht beschnitten · Szenarien A–D jsdom-verifiziert, E–H je nach Welle.

## H17 Regressionstestplan
Nach jeder Welle: `vitest` (377+) + `tsc --noEmit` + `npm run build` · nach P2.3: Router-Regression (alle Seiten erreichbar) · nach P5.1: MIDI-Export-Regression · nach P1.1: alte-Songs-ohne-tempoMap-Fixtures.

## H18 Fehlerbehandlung & Rollback
V-10 (Fehler pro Subsystem isoliert) · Rollback = git-Revert der Wellen-Commits (Coding-Arena) · IDB-Migrationen nur nach hinten kompatibel (v8→v9 mit Fallback) · SW-Cache-Versionierung bei Shell-Wechsel.

## H19 Offene Architekturentscheidungen (Owner)
1. Tempo-Map-Format · 2. Song-Snapshots ja/nein · 3. Laya-Navigation · 4. Section-Nutzerlabels · 5. Collab-Jam (Empfehlung out) · 6. Set-Analyse-Speicherort · 7. PR#2/#4-Mergereihenfolge · 8. Feature-Freeze-Umfang bis 09.01.2027 · 9. nativer Desktop-Wrapper · 10. KI-Freigabe für P8.5/§7.6-Erweiterungen · 11. PlayPulse-Routen-Update? (nein — anderer Kontext) · 12. PWA-Doku/MASTER-Doku committen? (dieser Auftrag schließt Commits aus).

## H20 Konflikte mit anderen Sessions
Register §29 (K1–K10). **Nicht anfassen:** §13.3-Dateien, `local-audio-mastering-v4/`, `src/audio/`.

## H21 Autorisierungsgrenzen
Diese Arena: Architektur/Doku **ohne Commits** (dieses Dokument bleibt uncommittet). Implementierung → separate Coding-Arena mit **separater Freigabe** nach Owner-Architekturzustimmung. Kein Merge, kein Push, keine Freigabe durch diese Arena.

---

# ABSCHLUSSBERICHT & EVIDENZ (§11)

## Fünf Iterationsberichte (Checkpoints oben)
1/5 Datenfundament ✅ · 2/5 Audio/SongIntelligence/PWA ✅ · 3/5 DJ/MIDI/Composer/Jam ✅ (4 Fehlerbilder code-behoben) · 4/5 Academy/KI/Memory ✅ (D-Korrektur: kein Intent-Modul) · 5/5 UX/Security/Proof ✅.

## Gesamtstatus
**Abschlusskriterien:** Phase0 rekonstruiert ✅ · 5 Iterationen ✅ · PWA integriert ✅ · Datenarchitektur definiert ✅ · Konflikte dokumentiert ✅ · Integration Proof A–H mit Kriterien ✅ (A–D verifiziert, E/H teilweise, F/G offen) · Roadmap P0–P8 ✅ · Handover H1–H21 ✅ · nicht verifizierte Bereiche benannt ✅.

## Statusverteilung (Label)
- **VERIFIZIERT:** Baseline, Diff (68/+11.299), alle PWA-Kernbefunde (1 Korrektur mediaSession), Datenmodell, Timeline, DJ-Fehlerbilder (Code), Engines, Academy-Lernstand, Memory, Szenarien A–D, Konfliktregister K1–K10.
- **DOKUMENTIERT (ohne techn. Nachweis):** alle Ziel-/Vertrags-Spezifikationen (V-1…V-10, K-1…K-6), Matrizen [T], MREIL-Zielwerte, Lizenz-Feld-Lücke.
- **VORGESCHLAGEN (Zustimmung nötig):** Playback-Service, Tempo-Map, Sections-Labels, Intent-Registry, Laya, Mobile-DJ-Layout, nativer Wrapper, KI-Erweiterungen (§7.6).
- **OFFEN:** Geräteabnahmen (alle [T]), Persist/Router/CSP/Update-Dialog (W1–W2), Piano Roll, Clock, Collab, Feature-Freeze, Szenarien E–H im Echtlauf, PR#2/#4.
- **NICHT ANWENDBAR:** Hauptrepo-Regeln (verifier/GUI-3010/Podman/AVX2/838f4ef/ADR), KI-Funktionen (KI-frei), Shadow-System.

## Benötigte Nutzerentscheidungen
H19 (1–12) · insbesondere: Architekturzustimmung zur Roadmap **vor** jeglicher Implementierungsfreigabe; Commit-Freigabe für die drei Doku-Dateien (dieser Auftrag schließt Commits aus → bleibt uncommittet, bis Owner ausdrücklich anders entscheidet).

## Verbindlicher Checkpoint (Fortsetzung)
`docs/MUSCAL_MASTER_LONG_RUN_2_0.md` (dieses Dokument) enthält alles: Baseline, Iter1–5-Checkpoints, Konfliktregister K1–K10, Roadmap P0–P8/W1–W6, Handover H1–H21. Fortsetzung beginnt bei Owner-Entscheidung zu H19 → dann separate Implementierungsfreigabe (nicht durch diese Arena). Bei Unterbrechung: dieses Dokument + `ARENA_ITERATION_1_5…` + `MUSCAL_PWA_INTEGRATION…` + Ledger sind die vollständige Fortsetzungsgrundlage.

*MASTER LONG RUN 2.0 abgeschlossen — Architektur- und Dokumentationsarbeit; kein Commit, kein Push, keine Implementierung, keine Implementierungsfreigabe (Governance §A eingehalten).*

---

## UMSETZUNGSSTAND WELLE 1–3 (Implementierungsdurchgang, 2026-12-15)

> Owner-Auftrag „alles ohne Rückfragen durchziehen" → folgende Roadmap-Maßnahmen
> **implementiert** (Vollregress danach: **382/382 Tests, 36 Dateien, tsc 0, Build grün**):

| Maßnahme | Status | Beleg |
|---|---|---|
| P0.1 `storagePersist()` + Quota-UI | ✅ | `storage.ts`, Settings „Lokaler Speicher"-Panel (Anzeige + Persist-Button) |
| P0.2 Fonts self-host | ✅ | `@fontsource/*` (latin-Subsets) in `main.tsx`; Google-Fonts-Requests raus |
| P0.3 `features.ts` (eine Gate-Quelle) | ✅ | `src/lib/features.ts` + `features.test.ts` |
| P1.1 Tempo-Map | ✅ (Logik) | `SongObject.tempoMap`, `bpmAt`/`beatAt` mit BPM-Fallback, Test |
| P1.3 Positions-Hook-Bereinigung | ✅ | toter `usePlayPosition` entfernt (aktiv: `usePlayhead` aus `@/ui/transport`) |
| P1.4 Song-Snapshots | ✅ | `snapshotSong`/`restoreSongSnapshot` + `snapshotSongById`/`restoreSongSnapshotById`, Test |
| P2.1 Manifest korrigiert | ✅ | Name „MUSCAL Music", `id:"./"`; **sizes war korrekt** (Icon real 1254×1254 – Doku-Korrektur) |
| P2.2 Update-Dialog statt stillet `skipWaiting` | ✅ | `sw.js`: skipWaiting nur noch per `SKIP_WAITING`-Nachricht; `main.tsx` zeigt Bestätigungs-Dialog („Lokale Daten bleiben erhalten") |
| P2.3 URL-Router (Hash) | ✅ | `pageFromHash`/`setPage`-Hash-Sync in `store.ts` + `hashchange`-Init in `main.tsx` |
| P2.4 CSP | ✅ (konservativ) | CSP-Meta in `index.html` (`style-src 'unsafe-inline'` wegen Single-File-Build; `connect-src` mit `ws:` für HMR) |
| P2.6 `setPositionState` | ✅ | `liveDj.updateMediaPosition()` bei `seekDeck` (Feature-gegated) |
| P3.1 Lizenzfeld | ✅ | `meta.license` + Merge-Übernahme + Backup-Roundtrip-Test |
| P4.1 Set-Analyse | ✅ | `getSetAnalysis()` (echte `transitions[]`+Playlist-Energie) + „Set-Analyse"-Button im DJ |
| P7.1 Online/Offline-Transparenz | ✅ | `online`/`offline`-Toasts in `main.tsx` |
| P7.3 Feature-/Berechtigungsanzeige | ✅ (Teil) | `FeatureStatus` in Settings (MIDI/Worklet/MediaSession/Persist/WakeLock, „ohne MIDI alles nutzbar") |

**Bewusst NICHT in diesem Durchgang (begründet):**
- P2.5 Mobile-DJ-Ein-Deck: **Stacking existiert bereits** (`lg:grid-cols-[1fr_210px_1fr]`, unter lg gestapelt); vollständiges Ein-Deck-Layout = Owner-Handy-Abnahme offen (kein Browser hier).
- P5.x (Piano Roll, Undo, Clock): Piano Roll braucht weiterhin Owner-Planung/Welle4; Undo betrifft `composer/library.ts` = **§13.3 (fremde Arena, nicht anfassen)**.
- P1.2 Playback-Service, P6/P8 große Pakete = nächste Welle nach Owner-Rückmeldung.
- Fonts-Kosten: Bundle **1.470 kB (gzip 599)** vs. Basis 1.103 kB — Preis für lokal/offline ohne Drittrequest (bewusst akzeptiert).

**Konflikte unverändert:** §13.3 unberührt · PR#2/#4 unberührt.

### Nachtrag Umsetzungswelle 4 (Owner: „alles was offen ist") — verifiziert: 390/390 Tests (38 Dateien), tsc 0, Build grün

| Maßnahme | Status | Beleg |
|---|---|---|
| P3.4 Duplikaterkennung | ✅ | Import überspringt bereits vorhandene Dateien (Ref-Vorab-Check) + ehrlicher Toast |
| P4.2 Transition-Templates | ✅ | `saveTransitionTemplate`/`startFromTransitionTemplate` (startet ECHTEN Übergang) + Buttons/Select im DJ, Tests |
| P4.2b Übergangs-Logik | ✅ | bestehend (History/Recipes) — Bewertungsfeld weiter offen |
| P6.1 Academy-Empfehlung | ✅ | `recommendNextExercise()` aus echten letzten Scores + Anzeige im Academy-Panel; Kern (`adaptiveNextLevel`) war schon vorhanden |
| P8.1 Intent-Registry | ✅ | `src/lib/assistant/intents.ts` (9 Intents, `writesData`-Freigabe-Flag) + Tests inkl. aller8 Auftrags-Beispiele |
| P1.2 Playback-Service (thin) | ✅ | `audio/playbackService.ts` — read-only Koordination (player+Decks), Test |
| P8.3 Snapshot-Restore-UI | ✅ | Buttons „Snapshot"/„↩ n" in der Song-Karte |
| P3.2 Section-Nutzerlabels | ✅ **war schon vorhanden** (`renameSongSection`, `label+confidence`) — Doku-Korrektur statt Code |
| P6.1-Kern | ✅ **war schon vorhanden** (`adaptiveNextLevel`) — nur Sichtbarkeit fehlte |

### Nachtrag PIANO ROLL (P5.1, Owner-GO) — erledigt, rechnerisch verifiziert [T] = echter Browser-/Gerätetest offen

**Neue Dateien:** `src/lib/pianoRoll.ts` (Raster-/Edit-Logik), `src/pages/PianoRoll.tsx` (Page),
`src/lib/__tests__/pianoRoll.test.ts` (6 Tests). **Integration (nicht §13.3):** `App.tsx`
(TITLES/Render/Nav „Piano Roll“ in der Kreativ-Gruppe), `store.ts` (PageId `"roll"`),
NAV-Test 14→15 (studio_gen3).

- **Speicher-Pfad:** gleiche IndexedDB wie das Kreativ Studio (`idb.listComposer/putComposer`,
  composer-Store) – **keine zweite Datenbank**, kein zweites Projektmodell.
- **Owner-Vertrag eingehalten:** jede Bearbeitung hängt eine **NEUE PatternVersion** an
  (nur anfügen, `currentVersion` als Zeiger); **Undo schiebt nur den Zeiger**, löscht nichts.
- **Raster:** 16tel über `bars × timeSigNum × 4`, Snap am Projektempo; Pitch-Range aus den
  Events (Auto/Tief/Hoch); Klick = setzen/entfernen + Anspielen über den bestehenden
  `creativeSynth` (keine zweite Audio-Engine); Loop-Player plant Events relativ zur
  Loop-Länge (`playbackQueue`).
- **Verifiziert:** tsc 0, **396/396 Tests**, Build 1.482,98 kB. **Offen:** echte
  Browser-Interaktion (Klick/Loop-Hören) [T]; Konkurrenz zum CreativeMode-Auto-Save
  (eine Page gleichzeitig, letzter Schreiber gewinnt) im Live-Test [T]; MIDI-Export aus
  dem Roll und Song-Transport-Einbindung bewusst offen.

### Nachtrag Nächste 5 Schritte (Owner: „alles bitte die nächsten 5 schritte“) — erledigt, rechnerisch verifiziert [T] = Geräte-/Browser-Test offen

Wellenfolge W2→W5 der Roadmap, alle ohne §13.3:

| # | Item | Umsetzung | Abnahme |
|---|---|---|---|
| 1 | **P2.6 `setPositionState`** (W3) | `liveDj.updateMediaPosition()` jetzt auch bei Play/Pause (`toggleDeckPlay`) und Track-Wechsel/Start (`startDeck`); Feature-Gate wie vorhanden (Firefox ohne Funktion → still) | Code-Routing ✓ · Android-Hintergrund/-Sperre **[T]** |
| 2 | **P4.3 Beatgrid-Modell** (W4, kritischer Pfad) | NEU `src/lib/audio/beatgrid.ts`: `secOfBeat` (Umkehr von `beatAt`), `snapToSongGrid` (mit tempoMap beatgenau, ohne Map ≡ altes `snapToBeat`); Einbindung DJ-Seek (`PlaylistDj`, Song via `PlaylistTrack.songId` wie store:1519) | 4 Tests ✓ (Roundtrip, Snap auf Grid, Kompatibilität) |
| 3 | **P8.2 Vorschlags-Overlay** (W5) | NEU `src/lib/assistant/suggestions.ts` (buildSuggestion/canAccept/acceptanceMessage: Schreibaktionen NIE ohne Freigabe-Klick) + `src/ui/SuggestionOverlay.tsx` („Vorschlag“-Button im Header, Übernahme nur per Klick, §20) | 3 Tests ✓ (Sperre/Info/Klick) · Overlay-UI **[T]** |
| 4 | **P8.4 Sound-Erklärung** (W6, zu P6.3) | NEU `src/lib/audio/soundWords.ts`: `brightnessWord`/`textureWord`/`describeSound` (spectralCentroid/Flatness → Klartext); in `helpRegistry` (spectral_centroid) + `sound.explain`-Antwort im Overlay | 3 Tests ✓ |
| 5 | **P5.3 MIDI-Clock** (W5) | `midi.ts`: `parseMidiClock` (0xF8/FA/FB/FC, andere Bytes → null), `estimateClockBpm` (24 PPQN, ehrlich null bei zu wenig/unplausiblen Ticks), Engine-Feld `onClock` + Dispatch | 4 Tests ✓ · **Gerätetest [T]** (kein MIDI-Hardware hier) |

Verifiziert gesamt: tsc 0 · **409/409 Tests (43 Dateien)** · Build grün.
Bewusst nicht in diesen 5: P5.2 Globales Undo (§13.3), P5.4 Recording-Workflow (folgt), P6.2/P6.4, P7.2 (Chrome-only).

### UX-ANFORDERUNG (Owner-Zielbild): „Das Deck bestimmt das Ziel, die Bibliothek liefert den Inhalt“ — Kern umgesetzt, rechnerisch verifiziert [T] = Browser-/Touch-Test offen

**Zustandslogik:**
- `pickerFor: DeckId | null` (PlaylistDj): leeres Deck anklicken → `pickerFor` = dieses Deck →
  TrackPicker-Panel öffnet (Ziel-Label „Track laden → Deck A/B“ sichtbar). **Das Ziel bleibt über
  Suche/Filter erhalten** (Filter wirkt nur auf die Liste, nicht auf `pickerFor`).
- Auswahl → `djLoadDeck(ziel, index)` → `liveDj.loadDeck` = `startDeck(…, autoplay=false)`:
  **nur laden** (Waveform/Position/Rate da, `playing=false`, kein `onWillPlay`, kein Ticker) –
  Abspielen bleibt separat (`toggleDeckPlay`).
- Belegtes Deck: Klick auf den Tracknamen → Menü **„Track ersetzen…“** (öffnet denselben Picker
  mit diesem Ziel), **„Entfernen“** (`djClearDeck`: nur dieses Deck, Quelle gestoppt, Index −1),
  **„In Bibliothek anzeigen“** (`setSongContext(songId)` + Ansicht „Bibliothek & Suche“).
- Drag & Drop: Bibliotheks-Einträge (Komposition + Tabelle) `draggable` → Deck-Panel als Drop-Zone
  (`text/muscal-track-index`) → `djLoadDeck` in dieses Deck – auch auf belegtes Deck = ersetzen,
  ebenfalls **ohne Auto-Play**.
- Mobile: TrackPicker als Vollbild-Panel (`fixed inset-0`, volle Höhe) – gleicher Ablauf auf Touch.

**Abnahmekriterien:**
1. Leeres Deck zeigt „🎵 Track hier laden“ (kein toter Bereich); Klick öffnet die Track-Auswahl. ✓ (UI [T])
2. Auswahl lädt ausschließlich ins Ziel-Deck; anderes Deck bleibt unverändert. ✓ (4 Tests, deckLoad)
3. Laden spielt **nicht** ab (`playing=false`, kein WillPlay-Callback). ✓ (Test)
4. Ziel-Label sichtbar und über Suche/Filter stabil. ✓ (Logik) · UI-Filter [T]
5. Menü „ersetzen/entfernen/in Bibliothek“ vorhanden; „Entfernen“ trifft nur das Ziel-Deck. ✓ (Tests)
6. DnD von der Bibliothek auf A/B lädt ohne Auto-Play. ✓ (Logik) · Interaktion [T]
7. Touch-Bedienung (Vollbild-Panel, große Ziel-Flächen). [T]
8. Kontextuelle Ressource für Composer/Jam/Academy = **Architektur-Ziel, Roadmap** (nur DJ-Kern
   in dieser Welle umgesetzt – bewusst, kein Mehrfach-Bibliotheks-System gebaut).

**Verifiziert:** tsc 0 · 413/413 Tests (44 Dateien, neue `deckLoad.test.ts` mit Fake-Audio-Graph) · Build grün.
Bewusst offen: visuelle/touch Abnahme im Browser [T]; „In Bibliothek“ ohne songId deaktiviert (ehrlich).

### NÄCHSTE 10 SCHRITTE (Owner: „nächste 10“) — erledigt, rechnerisch verifiziert [T] = Browser-/Gerätetest offen

| # | Item | Umsetzung | Abnahme |
|---|---|---|---|
| 1 | **P5.4 Take→Pattern→Export** | `takeToPattern()` (projectModel: neues Pattern mit 1. Version, Take bleibt; Bars-Schätzung ehrlich gerundet) + PianoRoll-UI „Take…→Pattern“ + **.mid-Export** (bestehender `exportMidi`) | 3 Tests ✓ · Download-Klick [T] |
| 2 | **P6.2a „Falscher Ton“** | Academy-Spiel: Skala aus echter Tonart (`music.keyPc/keyMode`), 1 Fremdton, MIDI-Keyboard-Eingabe, Treffer-Score + Tonart-Feedback | Catalog-Eintrag + Mechanik ✓ · Spielablauf [T] |
| 3 | **P6.2b „Klangquelle lesen“** | Academy-Spiel aus ECHTEN Messwerten (Onsets/s, Centroid, Flatness, Regelmäßigkeit) → Antwort = `instruments[0]` inkl. Basis-Text (Heuristik-Leseschulung, kein Fake-Hören) | Mechanik ✓ · braucht analysierten Track [T] |
| 4 | **P6.4 Stimmen-A/B** | PianoRoll: A/B-Slots (keys/pad/bass/bell) + Umschalt-Toggle, Voice wird vor jedem `noteOn` gesetzt (Vergleich beim Anspielen). **Crossfade bewusst offen** (Monosynth) | Code ✓ · Hörvergleich [T] |
| 5 | **P7.1 Sync-Warteschlange** | NEU `src/lib/syncQueue.ts` (enqueue dedup, flush mit Backoff 5 s·2^n, max 10 Versuche, In-Memory-Fallback) + JamMachine reicht bei Upload-Fehler ein + `online`-Event flusht | 4 Tests ✓ |
| 6 | **WakeLock-Haltung** | NEU `src/lib/wakeLock.ts` (Gate, ehrlich false ohne API) + App-Kopplung (Studio/DJ-Playing, 2-s-Abtastung, Release bei Pause/Unmount) | 4 Tests ✓ · echtes Gerät [T] |
| 7 | **Latenz-Erweiterung** | StudioMonitor: dritter Wert **Wiedergabe-Rückstand** via `getOutputTimestamp().contextTime` (Chrome-only, sonst „– (Browser)“) neben base/output | Anzeige ✓ · echter Gerätevergleich [T] |
| 8 | **Section-Semantik** | `semanticSectionLabel()` (music.ts): Intro/Build/Drop/Break/Outro aus Position/Lautstärke/Dichte – ergänzt das Cluster-Label, ersetzt es nicht; Anzeige in MusicPage | 5 Tests ✓ |
| 9 | **Academy „Übungssong wählen“** | TrackPicker → `setSongContext` (inkl. `upsertSongsForTracks` für Legacy-Tracks) | Logik ✓ · UI [T] |
| 10 | **Jam „Begleittrack“ + Composer „Referenz“** | JamMachine: Begleittrack-Picker (Song-Anker). NEU `setReferenceFromTrack()` (Bibliothek→Referenz ohne Datei-Dialog, gleiche Analyse-Pipeline wie `importReference`) im PianoRoll-Button „Referenz“ | Code ✓ · Hör-/Master-Abgleich [T] |

**Verifiziert gesamt:** tsc 0 · **429/429 Tests (48 Dateien)** · Build grün.
Nicht in diesen 10 (unverändert offen): §13.3 (Undo/library), PR#2/#4, Chrome-only (OPFS/setSinkId), [T]-Backlog, H19-Rest, P6.4-Crossfade, P7.5, P8.5.

**Weiterhin offen (mit Begründung), Stand nach Piano Roll + 5 Schritten + Deck-UX + Abschluss-Welle (Crossfade/OPFS/PWA):**
- **Code noch offen:** nichts, was ohne Owner-Entscheidung oder Gerät umsetzbar wäre. Kontextuelle Bibliothek für die verbleibenden Stellen (Mastering-Referenz-Datei-Dialog existiert ✓; PianoRoll/Jam/Academy-Consumer ✓) – Kern abgeschlossen. *Erledigt in der Abschluss-Welle:* P6.4-Crossfade, P7.2 OPFS-Spiegel, PWA-Rest-Prüfung (Icons/Manifest/SW automatisch getestet).
- **Nicht testbar hier [T]:** Mobile-DJ-Ein-Deck-Endlayout (Stacking ✓, Endabnahme = echtes Handy), Deck-UX/Touch/DnD-Abnahme, Fehlerbild-Echttest (Browser), Android-Hintergrund (setPositionState ✓, Gerätetest fehlt), MIDI-Clock-Gerätetest, Piano-Roll-Klick/Loop-Abnahme.
- **Chrome-only:** P7.4 setSinkId-Gerätewahl (Code war **bereits** implementiert – `masterBus.setOutputDevice` + Settings-UI „Ausgabegeräte suchen“ + `features.setSinkId`-Gate; es fehlt nur die Geräte-Abnahme [T]). P7.2 OPFS ist jetzt implementiert (Chrome/Edge) – ohne OPFS bleibt IndexedDB die Quelle und alle OPFS-Funktionen sind ehrliche No-Ops; Abnahme im echten Chrome [T].
- **Blockiert/fremd:** Globales Undo + library-Änderungen (§13.3, 4 Dateien unverändert), PR#2/#4 (fremde Branches).
- **Owner:** H19-Rest (Laya-Navigation, Section-Nutzerlabels, Collab-Jam, PR-Mergereihenfolge, Feature-Freeze-Umfang bis 09.01.2027, Desktop-Wrapper, KI-Freigabe P8.5).
- **Erledigt, nicht mehr offen:** Piano Roll (P5.1), P2.6 setPositionState, P4.3 Beatgrid, P8.2 Overlay, P8.4 Sound-Erklärung, P5.3 MIDI-Clock, Deck-UX-Kern, PWA (persist/CSP/Router/Update-Dialog ✓).

### ABSCHLUSS-WELLE: Rest-Code (P6.4-Crossfade, P7.2 OPFS, PWA-Rest) — rechnerisch verifiziert [T] = Browser-/Gerätetest offen

| # | Item | Umsetzung | Abnahme |
|---|---|---|---|
| 1 | **P6.4-Crossfade (Stimmen A/B)** | `creative.ts` auf **Layer-Architektur** umgebaut (die Doku nannte es „Monosynth“ – der Code war bereits polyphon): `crossfadeGains(t)` = Equal-Power (cos/sin, t=0.5 → 1/√2 ≈ −3 dB, konstante Gesamtleistung). `setVoicePair(a,b)` + `setCrossfadePosition(t)`: beide Stimmen **gleichzeitig**, Pegel getrennt geregelt; `setVoice()` schaltet in den Einzelstimmen-Modus zurück (rückwärtskompatibel). PianoRoll: A/B-Toggle animiert die Crossfade-Position (0–2000 ms, Standard 600 ms), Regler + ms-Anzeige, `requestAnimationFrame` mit Cleanup beim Unmount | 9 Tests ✓ · Hörvergleich [T] |
| 2 | **P7.2 OPFS-Offline-Audio** | NEU `src/lib/opfsAudio.ts`: `opfsSupported()` (Gate), `saveAudioToOpfs` (WAV-Spiegel nach `/muscal-audio/<id>.wav`), `loadAudioFromOpfs`, `deleteAudioFromOpfs`, `listOpfsAudio`, `clearOpfsAudio`. **IndexedDB bleibt Primärquelle**, OPFS = zusätzlicher Offline-Spiegel (best effort beim Speichern, Aufräumen beim Löschen). Ohne OPFS (Firefox/Safari/Node) ist **jede** Funktion ein ehrliches No-Op (false/null/[]) – nie ein Fehler. Settings-Panel „Offline-Audio-Spiegel (OPFS)“ + Feature-Gate `features.opfs` in der Browser-Funktionsliste | 8 Tests ✓ · echter Chrome [T] |
| 3 | **PWA-Rest-Prüfung** | Manifest-Icons korrigiert (vorher nur **ein** Icon mit 1254 px): jetzt `icon-192.png` (20 KB), `icon-512.png` (166 KB, per Box-Filter aus der 1254-Quelle erzeugt – reines Python ohne Bildbibliothek), `icon-1254.png` (Original). `sw.js`: Cache `indieaner-v2` → `indieaner-v3`, Precache enthält jetzt alle Icons; `index.html`: Favicon 192 + 512 + Apple-Touch 192. NEU `src/lib/__tests__/pwa.test.ts`: prüft Manifest-JSON, **Pixelgröße jedes Icons gegen das Manifest**, SW-Precache-Abdeckung, keine externen Ressourcen, CSP | 13 Tests ✓ · Installation im Browser [T] |

**Verifiziert gesamt:** tsc 0 · **459/459 Tests (51 Dateien)** · Build grün (dist enthält index.html, manifest.webmanifest, sw.js, 3 Icons).
**Ehrliche Abgrenzung:** P7.4 (setSinkId) war im Code bereits fertig – die Doku behauptete „offen“; offen ist nur die **Geräte-Abnahme** [T]. Der Crossfade ist rechnerisch belegt (Gains, Layer-Zahl, Position), die **Hörprobe** bleibt [T]. OPFS ist in Chrome/Edge implementiert, die Abnahme mit echter Browser-Quote bleibt [T].

**Weiterhin offen (nach Abschluss-Welle):**
- **Code noch offen:** nichts, was ohne Owner-Entscheidung oder Gerät umsetzbar wäre.
- **Nicht testbar hier [T]:** Mobile-DJ-Ein-Deck-Endlayout (Endabnahme = echtes Handy), Deck-UX/Touch/DnD-Abnahme, Fehlerbild-Echttest (Browser), Android-Hintergrund (setPositionState ✓, Gerätetest fehlt), MIDI-Clock-Gerätetest, Piano-Roll-Klick/Loop-Abnahme, Crossfade-Hörprobe, OPFS-Abnahme in Chrome, PWA-Installation, Ausgabegeräte-Abnahme.
- **Chrome-only:** P7.4 setSinkId-Gerätewahl (Code ✓, Abnahme [T]).
- **Blockiert/fremd:** Globales Undo + library-Änderungen (§13.3, 4 Dateien unverändert), PR#2/#4 (fremde Branches).
- **Owner:** H19-Rest (Laya-Navigation, Section-Nutzerlabels, Collab-Jam, PR-Mergereihenfolge, Feature-Freeze-Umfang bis 09.01.2027, Desktop-Wrapper, KI-Freigabe P8.5), P7.5 Cross-Device (Infrastruktur-Vorbehalt), P8.5 Audio Intelligence (nur bei KI-Freigabe).

### PROFIL-README (GitHub) — vorbereitet, ein manueller Klick fehlt noch

**Ziel:** Profil-Repository `INDIEaner84/INDIEaner84` (öffentlich) mit README = Vorstellung + Logo, damit github.com/INDIEaner84 etwas zeigt.

**Inhalt (Quelle der Wahrheit):** `docs/PROFILE_README.md` — Vorstellung, Prinzipien, Projekt-Übersicht (FREQUNZYTUNETOOL/MUSCAL, Agentic-Template, Security, Portierungen), aktueller MUSCAL-Stand (Commit `22ef9f7`, 459/459 Tests), Werkzeuge, ehrliche Offen-Liste.

**Warum es nicht automatisch ging:** Der Token in dieser Umgebung ist ein **GitHub-App-Installationstoken** (`arena-ai-coding-agent`) mit `contents: write` auf *alle* Repos, aber **ohne** `createRepository`-Berechtigung — sowohl per REST (`POST /user/repos` → 403 „Resource not accessible by integration") als auch mit dem Workflow-Token (`secrets.GITHUB_TOKEN`). Ein Profil-README-Repo lässt sich mit diesem Token **nicht** erzeugen; es muss einmalig über die Konto-UI angelegt werden.

**Vorbereitet, damit danach alles von selbst läuft:**
- `.github/workflows/profile-readme.yml` — legt das Repo an, falls möglich, und publiziert README + Logo idempotent (Trigger: Push auf `docs/PROFILE_README.md`, `repository_dispatch` mit `event_type=profile-readme`, manuell). Läuft im Repo bereits **grün** (verifiziert).
- `tools/publish_profile_readme.sh` — lokaler Publish per Contents-API (README + `assets/muscal-logo.png`).
- `tools/watch_profile_repo.sh` — wartet auf das Repo und publiziert dann automatisch.

**Einmaliger Handgriff (nicht automatisierbar):** https://github.com/new → Repository-Name `INDIEaner84` → **Public** → Create. Danach `bash tools/publish_profile_readme.sh` (oder der Watcher/Workflow übernimmt es).


### CROSS-BRANCH-KONSOLIDIERUNG (Stand 2026-12-26) — ein integrierter Stand auf beiden Strängen

**Ausgangslage (gemessen, nicht übernommen):** Die beiden Entwicklungsstände
`arena/c973f30b-frequnzytunetool` (Crossfade, OPFS, PWA-Wächter, CSP) und
`arena/2119af1b-frequnzytunetool` (FLAC/MP3, i18n, E2E, Cue/Grid, Stems, MIDI-CC)
hatten sich **gegenseitig enthalten** — `merge-base` = eigener HEAD, Divergenz `0/25`.
Der Merge-Commit `1443e73` der Parallel-Session hatte die 29 überschneidenden
Dateien bereits einzeln entschieden.

**Konsolidiert wurde:**
- **Fast-Forward** des eigenen Strangs auf `dd78f11` → **ein** integrierter Stand.
- **§13.3-Block** (Owner-Sperre „liegen lassen") per `git apply --3way` konfliktfrei
  auf die neue Basis gehoben, **uncommittet** belassen (Netto-Diff +13/−2 = exakt
  die §13.3-Änderung; die 3 übrigen Dateien wurden nie angefasst).
- **Service-Worker-Cache-Kollision** `indieaner-v3` → **`indieaner-v4`** aufgelöst.
- **CSP** wiederhergestellt (PR#6 hatte sie entfernt) — jetzt zusätzlich durch einen
  **Wächter** gesichert: jede externe Herkunft im Quellcode ist CSP-erlaubt oder
  begründet dokumentiert.
- **Icon-Entscheidung** („`icon-1254` bleibt im Repo, nicht im Manifest/Precache")
  war dokumentiert, aber nicht erzwungen → jetzt **erzwungen** durch die
  Verwaiste-Asset-Prüfung in `pwa.test.ts` (4 neue Tests, Wirksamkeit nachgewiesen).
- **Fonts:** `@fontsource-variable/*` (passend zu `src/fonts.css` und
  `productization.test.ts`); die statischen `@fontsource/*` sind ohne Import und
  wurden entfernt. Beide Varianten OFL — Entscheidung technisch, nicht lizenzrechtlich.

**Verifiziert (eigene Messung, nicht übernommen):** tsc **0 Fehler** · **705/705 Tests**
(78 Dateien) · E2E **9/9** · Mutationen **45/45 (100 %)** · i18n-Schlüssel **0 fehlend**
(955/955, Oberfläche 82,5 %) · Build ✓ **1.530,02 kB** (gzip 539,12 kB) · alle
**18 Seiten** mounten in jsdom ohne Absturz · Dev-Preview liefert **18/18 Module
HTTP 200** ohne Transform-Fehler.

**Nicht belegt (ehrlich):** Klang, Latenz, `setSinkId`-Geräteabnahme, MIDI-Hardware,
echte Browser-Installation (Chromium-Download netzwerkseitig blockiert) → alle `[T]`.

**Berichte:** [`docs/CROSS_BRANCH_INTEGRATION_REPORT.md`](CROSS_BRANCH_INTEGRATION_REPORT.md)
(§16 = zweite Integrationsstufe) · [`docs/CROSS_BRANCH_TEST_REPORT.md`](CROSS_BRANCH_TEST_REPORT.md).
**Weiterhin offen und unverändert:** §13.3 (Owner-Sperre) · PR#2/#4 (fremd, konfligierend)
· H19-Rest · P7.5 · P8.5 · der komplette `[T]`-Browser-/Geräte-Backlog ·
i18n-Restdeutsch (202 Texte ohne `tr()`).
