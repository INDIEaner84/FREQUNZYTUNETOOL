# MUSCAL Composer — Architektur- und Machbarkeitsanalyse

**Status:** Analyse / Umsetzungsplan — **keine Implementierung** (Governance §11: Umsetzung nur nach gesonderter Freigabe)
**Datum:** 2026-12-20 · **Grundlage:** Owner-Prompt „MUSCAL ARENA – Architektur- und Machbarkeitsanalyse"
**Verwandte Dokumente:** `docs/MMIL_ARCHITEKTUR.md` (Integration), `docs/EAI_CAPTURE.md` (Capture-Pfad)

---

## 1 · Executive Summary

MUSCAL besitzt bereits etwa **60–70 % der technischen Grundlagen** für
Phase A/B des Composer: Audio-Loop-Station mit Overdub, Metronom,
MIDI-Ein-/Ausgang, Chord-/Key-Analyse (offline), IndexedDB-Persistenz
und ein Step-Composer-Prototyp. **Neu gebaut werden muss das
musikalische Datenmodell** (Loop/Take/Pattern/Version/Arrangement) mit
MIDI-Recording, Quantisierung, Rolling-Buffer und Pattern-Capture —
das ist der eigentliche Kern, nicht die Oberfläche.

**Größtes Risiko:** Es gibt **keinerlei Quantisierung** im Bestand und
kein MIDI-Take-Modell. **Größte Quick Win:** Retrospective MIDI Capture
(Rolling Buffer) — im Web trivial und latenzarm, weil nur die
MIDI-Eingabe gepuffert wird, kein Audio.

**Empfehlung:** Composer **web-primär** auf den bestehenden Engines
(AudioWorklet E3, LoopStation, Metronom, midi.ts) mit dem Musical
Project Model als neuem, zentralen Datenmodell; native Audio-Ebene nur
für Latenz-Optimierung später (MMIL §7).

---

## 2 · Repository- und Architektur-Bestandsaufnahme

### 2.1 Nachweisbare Bausteine (echte Befunde)

| Baustein | Fundstelle | Zustand |
|---|---|---|
| **LoopStationEngine** —4 Audio-Slots, Record (master/mic), **Overdub**, Undo (prevChannels), Bars/BPM, Mute/Volume | `src/lib/audio/creative.ts` Z270–400 | Produktiv, **nur Audio** (kein MIDI-Loop) |
| **MetronomeEngine** + `evaluateRhythmTap` (30/65/115-ms-Fenster) | `creative.ts` Z69, Z197–266 | Produktiv, **kein Count-in belegt** |
| **Step-Composer** (16 Steps/1 Bar, scale-lock, Grid) | `src/ui/JamMachine.tsx` Z40, Z157–280 | Prototyp — **nur UI-State, keine Persistenz,1 Bar** |
| **Akkord-Engine** (`buildScaleChords`, `buildDiatonicChords`, Progression, Jam-Loop 1 Akkord/Takt) | `creative.ts`, `JamMachine.tsx` Z187–243 | Produktiv (Skalen-gebunden) |
| **Offline-Chorderkennung** (`ChordEstimate`: Takt, Label, Alt, Confidence) | `src/lib/audio/music.ts` Z32, Z265–306 | Produktiv für **Tracks**, nicht Echtzeit |
| **Key/Camelot-Intelligenz** (`buildTrackIntelligence`, `camelotDistance`, `compatibilityFit`) | `src/lib/trackRegistry.ts` Z79–163, `djmix.ts` Z176 | Produktiv |
| **MIDI-Gateway** (Input + **Output**, parse, Status-Flow) | `src/lib/audio/midi.ts` | Fertig (**uncommittet**) |
| **Learning-Engine** (Scoring/Adaptive/Fortschritt) | `src/lib/learning/` | Fertig (uncommittet) |
| **Persistenz** IndexedDB (`idb`, `StoredProject`, `StoredJam`, `StoredPartySession`, Presets) | `src/lib/storage.ts`, `Projects.tsx` | Produktiv — **kein Pattern-/Take-Objekt** |
| **Track-Registry/Playlist** (Intelligence, Textsuche, Filter) | `trackRegistry.ts` Z190–240 | Produktiv |
| **Workflow-Graph** (`WorkflowDefinition`, Nodes, Validierung) | `src/lib/workflow.ts` | Produktiv (Mastering-Ketten) |
| **Glossar/Wissen** (GlossaryEntry, Kategorien) | `src/lib/glossary.ts` | Produktiv — **kein musikalisches Wissensobjekt-Modell** |
| **CreativeSynth** (5 Stimmen, WebAudio) | `creative.ts` Z270+ | Produktiv |
| **Analyse-Pipeline** (FFT/Analyser, masterBus, EAI-`EaiSession`) | `masterBus.ts`, `eaiCapture.ts` | Produktiv (eine Pipeline) |
| **Lernspiele** (Musical Challenge, Rhythmustrainer) | `creative.ts`, Tests | Produktiv |

### 2.2 Kritische Lücken (kein Bestand)

- **Keine MIDI-Aufnahme/Take-Verwaltung** (nur Audio im LoopSlot)
- **Keine Quantisierung** (grep:0 Treffer im ganzen `src/lib`)
- **Kein Rolling/Retrospective-Buffer** (0 Treffer)
- **Kein Pattern-/Version-Modell** (LoopSlot = Audio-Puffer, kein Entwurf)
- **Keine Echtzeit-Akkorderkennung** (ChordEstimate nur offline)
- **Keine Harmonic-Progressions-Vorschläge** (Camelot-Distanz existiert nur für Track-Kompatibilität)
- **Kein Arrangement-/Song-Modell, kein Song-Export** (WAV-Export ja, Song-Struktur nein)
- **Keine musikalische Suche** (Nur-Textsuche in der Registry)

---

## 3 · Wiederverwendbare Komponenten (Zuordnung §8)

| Kategorie | Komponenten |
|---|---|
| **1 · Vorhanden & direkt nutzbar** | LoopStationEngine (Audio), MetronomeEngine, midi.ts, CreativeSynth, IndexedDB/idb, TrackRegistry, Workflow-Graph, Glossar, Analyse-Pipeline, Learning-Engine |
| **2 · Vorhanden, erweiterungsbedürftig** | LoopStation → +MIDI-Slots/Take-Modi; Step-Composer → +Datenmodell +Persistenz +mehr Bars; ChordEstimate → +Echtzeit-Pfad; Camelot → +Progressions-Regeln; JamMachine-Progression → +Harmony-Engine-Backend |
| **3 · Neu** | Musical Project Model, MIDI-Recording-Engine (Quantize/Takes), Rolling MIDI Buffer, Pattern Capture (Ähnlichkeit), Harmonic Progression Engine (live), Musikbibliothek für musikalische Objekte, Arrangement-Modell, Transport-Aktionsschicht (mausarm) |
| **4 · Architekturentabhängig/ungeklärt** | Web- vs. native Timing-Schicht (Kap.7), MIDI-Exportformat, Projekt-Export (MIDI/WAV), Controller-Mapping-Schema |
| **5 · Späterer Release (Phase E/MMIL)** | VST3 (Weg A/B), Ableton/Link, DJ-Software, OSC-Bridge, externes Routing |

**Doppelentwicklungen vermieden:** keine zweite Audio-Engine (LoopStation
bleibt die Loop-Quelle), keine zweite Analyse-Pipeline (masterBus/EAI),
kein zweites Scoring (Learning-Engine), keine parallele Persistenz
(IndexedDB bleibt die Quelle).

---

## 4 · Zielarchitektur MUSCAL Composer

```
┌──────────────────────────────────────────────────────────────────┐
│ MUSCAL Composer (geführte Oberfläche, kontextabhängig)           │
│  Transport-Aktionen: Play/Stop · Record · Next/Prev · Keep ·     │
│  Undo/Redo · Variation · LoopOnOff  (Tastatur/MIDI/Fußschalter)  │
├──────────────┬───────────────┬───────────────┬───────────────────┤
│ Beat Engine  │ Harmony Engine│ Melody Engine │ Arrangement Engine│
│ (Metronom+   │ (Echtzeit-   │ (Takes,      │ (Song-Struktur,   │
│  Loop+MIDI-  │  Chorderkenn.,│  Varianten,  │  Pattern-Combo,   │
│  Recording)  │  Vorschläge)  │  Retro-Capture)│  Export)         │
├──────────────┴───────────────┴───────────────┴───────────────────┤
│ Musical Project Model (Tempo·Taktart·Tonart·Patterns·Takes·      │
│ Spuren·Versionen) — zentrales Datenmodell, versioniert           │
├────────────────────────┬─────────────────────────────────────────┤
│ MIDI/Audio Engine      │ Music Library (musikalische Objekte +   │
│ (midi.ts, LoopStation, │ Metadaten-Suche: BPM-Range, Tonart,     │
│  Metronom, Analyse)    │  Genre, Ähnlichkeit)                    │
├────────────────────────┴─────────────────────────────────────────┤
│ IndexedDB (idb) — eine Persistenz-Quelle · später MMIL-Export    │
└──────────────────────────────────────────────────────────────────┘
```

**Leitprinzip (Owner-Qualitätskriterium §12):** Jede Funktion wird
daran gemessen, ob der Nutzer eine Idee spontan spielen, variieren,
sichern und wiederfinden kann, ohne den kreativen Prozess zu verlassen.

---

## 5 · Datenmodell (Projekt, Loop, Take, Pattern, Version)

```
ComposerProject
 ├─ meta: { tempo, timeSig, key?, createdAt, updatedAt, version }
 ├─ sections[]: { id, name, bars, }          # Intro/Strophe/…
 ├─ tracks[]: {
 │    id, instrument: "drums"|"keys"|"bass"|"melody"|"other",
 │    patterns: Pattern[]
 │  }
 ├─ patterns: Pattern
 │    ├─ id, kind: "drum"|"harmony"|"melody"|"bass"
 │    ├─ source: "midi" | "audio"            # LoopStation liefert audio
 │    ├─ versions: PatternVersion[]           # NIE überschreiben, nur anhängen
 │    │    └─ { id, createdAt, events[], meta:{ quantize, bars } }
 │    ├─ currentVersion: number
 │    └─ links: { relatedPatternIds[] }       # verwandte Ideen
 ├─ takes[]: Take                             # rohe Aufnahmeversuche
 │    └─ { id, trackId, startedAt, events[]|audio, status:"kept"|"discarded" }
 └─ arrangement: { sectionId → trackId → patternVersionRef }[]
```

**Regeln (Owner-Vorgaben):**
1. Versionen werden nur **angefügt** — vorheriges Version nie unbemerkt
   überschrieben/gelöscht (Undo/Redo auf Versions-Ebene).
2. `Take` (Versuch) ≠ `PatternVersion` (gesicherter Entwurf) ≠ `Loop`
   (zeitliche Wiederholung) — drei getrennte Begriffe, wie gefordert.
3. Auto-Save sichert **MIDI-Eingaben kontinuierlich** (Rolling Buffer),
   unabhängig davon, ob ein Pattern „fertig" ist.
4. **Ähnlichkeit, nicht Identität:** Pattern Capture erkennt verwandte
   Durchläufe über Notenmenge, Rhythmus-Dichte, Pitch-Klassen und
   Timing-Variation (Schwelle konfigurierbar), nicht über exakte Bytes.

---

## 6 · Technische Konzepte

### 6.1 MIDI-Recording-Engine + Quantisierung (Phase A)
- Eingabe über `midi.ts` (`onNote`) → Events `{note, velocity, at: performance.now()}`.
- **Quantisierung neu:** Raster aus `tempo/timeSig` (1/16 default,
  Stärke 0–100 % als Interpolation zwischen Original- und Rasterzeit);
  Swing als versetztes Raster. Reine Mathematik, testbar.
- Aufnahmemodi als Flag-Zustand am Track: `replace | overdub | take`.
- Metronom-Takt-Phase als Referenz (`MetronomeEngine`) — Aufnahme
  synchronisiert an die laufende Takt-Phase, nicht an `Date.now()`.

### 6.2 Rolling MIDI Buffer / Retrospective Capture (Phase B)
- Ring-Buffer der letzten **~30 s** (z. B.4096 Events, FIFO mit
  Zeitstempeln) — wird **immer** gefüllt, sobald eine MIDI-Eingabe
  existiert, unabhängig vom Record-Status.
- „Keep"-Aktion erzeugt aus dem Buffer einen `Take` (zeitlicher
  Ausschnitt ab letztem Marker). **Latenz ~0** (kein Audio, nur
  Events), im Web uneingeschränkt machbar.
- Kombination mit Auto-Save: Buffer-Inhalt wird alle N Sekunden als
  Snapshot nach IndexedDB gespiegelt (Crash-Sicherung).

### 6.3 Pattern Capture (Ähnlichkeitserkennung)
- Kandidaten-Filter: gleiche Spur, gleiche Länge (±1 Takt).
- **Ähnlichkeitsmaß** (regelbasiert, KI-frei):
  1. Pitch-Klassen-Intersection über Chroma-Äquivalent (MIDI-Noten mod12),
  2. Rhythmus-Korrelation der Onset-Grids (getroffene16tel-Positionen),
  3. Gewichteter Mittelwert; Schwelle z. B. ≥0.82 → „verwandte Version".
- Vorschlag statt Pflicht: Nutzer bestätigt per **Keep** (Owner:
  automatisches Speichern darf nie von Identität abhängen — wir
  speichern IMMER, die Erkennung sortiert nur ein).

### 6.4 Harmonic Progression Engine (Phase C)
- **Echtzeit-Chorderkennung (MIDI):** aktive Notenmenge → Interval-Set-
  Matching gegen {Dur, Moll, 7, maj7, m7, sus4, …} + Umkehrungen
  (Bassnote = tiefste Note → Erkennung der Umkehrung). Reine Tabellen-
  + Mengenlogik, deterministisch, testbar (kein KI-Modell).
- **Tonart-Kontext:** Vorschlagsgewichtung aus den letzten4 Akkorden
  (Funktion im etablierten Tonart-System via Camelot/pc-Relationen) +
  Stimmführungsdistanz (Anzahl bewegter Stimmen zwischen den Akkorden).
- **Vorschlagsquellen:** Tabellenbasis (I–IV–V–vi …) **plus** Kontext-
  gewichte: Verlauf, Voicing-Nähe, Stil-Profile (später). Musiktheorie
  ist Navigation, nicht Zugangskontrolle — ungewöhnliche Folgen sind
  **immer** zulässig (Eingabe bleibt frei).
- Hörbarkeit: Vorschläge über CreativeSynth (kein externes Audio nötig).

### 6.5 Musikbibliothek (musikalische Wissensobjekte)
- Pattern-Objekte mit Metadaten (§5) liegen in IndexedDB unter
  bestehendem `idb` (kein zweites Speicher-System).
- Suche: strukturierte Filter (BPM-Range, Tonart/Mode, Länge, Kind)
  + Text (bestehende `playlistFilter`-Idee übertragen).
- „Ähnliche Grooves finden": Ähnlichkeitsmaß aus 6.3 wiederverwenden.

---

## 7 · Latenz- und Echtzeitkonzept (Owner-Anforderung §7)

| Pfad | Technik | Bewertung |
|---|---|---|
| MIDI-Eingabe → Recording/Analyse | WebMIDI (`midi.ts`) | **Kein Audio-Pfad, Timing über `performance.now()`** — für Recording/Quantize präzise genug (<1 ms Event-Zeit) |
| Metronom/Loop-Scheduling | `MetronomeEngine` + AudioWorklet-Takt (E3-Infrastruktur) | Im Web brauchbar; Jitter abhängig vom Browser — **offen: echte Latenzmessung an der Preview (Gate wie E2)** |
| Loop-Wiedergabe/Aufnahme | LoopStation (AudioBuffer, eigene Scheduling-Zeit) | Produktiv, seit Monaten im Einsatz |
| **Nativ (später, MMIL §7)** | PipeWire (MIT) / JACK / ASIO, ggf. JUCE-Host | Für sub-ms-Latenz & VST3; **nicht** Container, nicht Blocker für Phase A |
| Podman | nur übergeordnete Dienste | wie MMIL entschieden |

**Entscheidungsvorschlag:** Phase A–D **web-primär** (bestehende
Engines, ein Stack, sofort nutzbar). Native Engine als **Phase-E-Optimierung**
mit klarer Schnittstelle (gleiches Musical Project Model, Austausch über
MIDI-Export), damit kein Lock-in entsteht.

---

## 8 · Technologievergleich (begründet, §10.10)

| Technologie | Lizenz | Wartung | Einbindung | Urteil |
|---|---|---|---|---|
| **Web MIDI API** | Spezifikation (kein Code-Lizenzrisiko) | Browser-Standard | ✅ `midi.ts` (In+Out) | **Basis** |
| **Web Audio API** | Spezifikation | Browser-Standard | ✅ LoopStation/Synth/Analyse | **Basis** |
| **AudioWorklet** | Spezifikation | Browser-Standard | ✅ E3 implementiert | **Basis** |
| Tone.js | MIT, ★15k | Aktiv | Eigene Engine vorhanden; Umstellung = Regression | Nur Referenz — **kein Pflicht-Dependency** |
| JUCE | GPL/commercial | Aktiv | Nur nativer Host | Phase E (Weg A/B), nicht Composer-Blocker |
| RtAudio | MIT-ähnlich | Mittel | Nativ, dünn | Alternative zu PipeWire-Host |
| ALSA | LGPL | Linux-Standard | Nativ | Kernel-Details, zu niedrig für uns |
| JACK | LGPL | Aktiv | Nativ, Routing stark | Gut für Studio-Host |
| **PipeWire** | **MIT** | Aktiv, modern | Nativ, ersetzt JACK/ALSA | **Primär-Nativ-Kandidat** (MMIL) |
| VST3 SDK | **MIT** (Steinberg) | Aktiv | Nur nativer Host | Phase E ✓ (Owner-Vorgabe) |
| OSC | Spezifikation | Stabil | Braucht Bridge (kein UDP im Browser) | Später, MMIL |

**Keine pauschale Empfehlung:** Web-Stack für A–D begründet durch
vorhandenen, getesteten Code + eine Pipeline; nativer Stack (PipeWire +
ggf. JUCE) für Latenz/VST3 mit identischem Datenmodell.

---

## 9 · UX- und Bedienkonzept (mausarm)

- **Sieben Hauptaktionen** (Play/Stop, Record, Next/Prev, Keep,
  Undo/Redo, Variation, LoopOnOff) als zentrale `TransportActions`-
  Schicht — **eine** Implementierung, gebunden an Tastatur, MIDI-CC
  (über `midi.ts` Output-Reverse: eingehende CCs mappen) und Fußschalter.
- Kontextabhängige Panels: pro Phase nur das Relevanteste sichtbar;
  „Mehrspuransicht" als jederzeit öffnende Erweiterung (bestehende
  Panel-/Segmented-Sprache der App).
- **Kein Pflicht-Klickspeicher:** Auto-Save + Keep-Discard-Modell.

---

## 10 · Bewertung der vorläufigen Roadmap (§9)

| Phase | Bewertung | Korrektur |
|---|---|---|
| **A – Foundation** | ✅ korrekt als Erstes | **+ Quantisierung als Pflicht** (fehlt im Bestand komplett), + MIDI-Aufnahme (nur Audio vorhanden), + Count-in prüfen |
| **B – Pattern Mgmt** | ✅ Kern des Owner-Vorteils | Rolling Buffer VOR Pattern Capture (einfacher, sofortiger Nutzen) |
| **C – Harmony** | ✅ nach B (Owner-Priorität) | Echtzeit-MIDI-Chorderkennung zuerst (Tabellen+Mengen), offline-Chroma als Zusatz |
| **D – Melody/Arrangement** | ✅ | Größtes Datenmodell-Risiko (Timeline) — eigenes Paket |
| **E – Integration** | ✅ nur nach MMIL | Nicht Blocker (Owner-Vorgabe) |

**Parallelisierung:** A → (B1 Rolling Buffer ‖ B2 Quantize-Tests) →
C ‖ D-Design → D-Implementierung → E. Abhängigkeiten: alles braucht A;
C braucht midi.ts + Chord-Tabellen; D braucht B (Versionen).

---

## 11 · Priorisierte Umsetzungsroadmap

1. **Commit-Freigabe** für den aktuellen Grundlagen-Stand
   (midi.ts, learning/, MMIL-Doku) — wartet auf Owner.
2. **Paket A1 „MIDI-Recording-Grundlage":** Take-Modell + Quantize
   (1/16, Stärke, Swing) + Recording-Modi (replace/overdub/take) auf
   `midi.ts`/Metronom — **Logik + Tests + passende Mini-UI**
   (Owner-Entscheidung: UI pro Paket gemeinsam).
3. **Paket A2 „Composer-Datenmodell":** `MusicalProject`/`Pattern`/
   `PatternVersion`-Typen + IndexedDB-Erweiterung (idb) + Undo auf
   Versionsebene — getestete Persistenz-Logik.
4. **Paket B1 „Rolling MIDI Buffer + Keep":** Ring-Buffer + Retro-Capture-
   Logik (Keep erzeugt Take) — **das Unterscheidungsmerkmal, schnellster
   Produktivwert.**
5. **Paket B2 „Pattern Capture":** Ähnlichkeitsmaß + Vorschlags-Logik.
6. **Paket C1 „Harmonic Progression Engine":** Echtzeit-Chorderkennung
   (Interval-Set) + kontextuelle Vorschläge (Verlauf + Stimmführung)
   + Hörbarkeit über CreativeSynth.
7. **Pakete D1/D2:** Melody Capture (nutzt B1) → Arrangement-Modell +
   einfacher Song-Export (MIDI erst, WAV über bestehenden Export).
8. **UI-Iteration:** Composer-Fläche (vier Phasen) auf den fertigen
   Logik-Paketen — erst nach Freigabe der jeweiligen Pakete.
9. **Phase E:** wie MMIL-Roadmap (VST3, Ableton, …).

Jedes Paket: `npx tsc --noEmit` = 0, `npx vitest run` grün, kein
Bruch bestehender18 Themes/208 Tests, kein zweites Speicher-/
Analyse-System.

---

## 12 · Umsetzungspakete mit Akzeptanzkriterien (Auszug)

| Paket | Akzeptanzkriterien |
|---|---|
| A1 | `quantizeEvents(events, {grid, strength, swing})` korrekt (Test:1/16 ±50 % Strength = halber Weg, Swing verschiebt Backbeats); Take-Modi simulierbar; keine UI-Abhängigkeit |
| A2 | Projekt speichert/lädt roundtrip über idb; Version wird angefügt, alte bleibt lesbar; Undo stellt vorherige Version her |
| B1 | Buffer hält30 s Eingaben; Keep(ab marke) → Take mit korrekten Events; Funktioniert OHNE laufende Aufnahme; Crash-Snapshot nach N s |
| B2 | Ähnliche Durchläufe (≥82 % Schwelle) erkannt, unähnliche nicht; Nutzer kann Keep/Discard |
| C1 | Live-Notenmenge → {„Cmaj", „Cmaj7", …} korrekt (Tabellen-Tests); Vorschläge ändern sich mit Verlauf; ungewöhnliche Eingaben nie blockiert |

---

## 13 · Risiken und offene Architekturfragen

1. **Timing im Browser:** Metronom/Jitter unter Last — echte Messung
   offen (Gate wie E2). Bei Bedarf: nativer Takt-Dienst (Phase E).
2. **MIDI-Exportformat:** Standard-.mid (eigenes, minimal-Writer-Modul)
   vs. Import/Export-Abgleich mit Ableton — Entscheidung in D2.
3. **Datenmodell-Wachstum:** Versionen + Takes in IndexedDB können
   groß werden — Kompression (Delta zwischen Versionen) als offene
   Frage.
4. **Controller-Mapping:** welche CCs für Transport? Muss generisch
   konfigurierbar sein (kein hartcodiertes Hersteller-Mapping).
5. **Audio- vs. MIDI-Loops:** LoopStation bleibt Audio; MIDI-Patterns
   sind getrennt — beide über `arrangement` kombinierbar. Klarheit im
   Datenmodell, sonst Doppeldeutigkeit.
6. ~~Offene Fragen an den Owner~~ — **ENTSCHIEDEN (2026-12-20):**
   - **Exportformat: Standard-.mid** (eigener Mini-Writer in Paket D2;
     WAV-Export über bestehenden Pfad bleibt als Zusatzoption).
   - **Step-Composer: Migration** — die JamMachine wird zur Quelle des
     Composer (Owner-Entscheidung gegen §14-Empfehlung A). Konsequenz:
     `MusicalProject` wird auf das bestehende Step-Grid aufgesetzt;
     **Rückwärtskompatibilität Pflicht** (Jam-Tests/Produktivfunktion
     bleiben grün, kein Bruch — Migration als Umbau mit Adapter, nicht
     als Ersatz). Doppelentwicklungs-Risiko §13.5 entfällt damit.
   - **Scope pro Paket: Logik + passende UI-Elemente gemeinsam**
     (statt erst reine Logik) — jedes Paket liefert sichtbaren Nutzen.

---

## 14 · Entscheidungsvorschläge (Alternativen + Auswirkungen)

| Entscheidung | Option A (Empfehlung) | Option B | Warum A | Auswirkung auf Bestand |
|---|---|---|---|---|
| Ausführungsebene A–D | Web-primär (vorhandener Stack) | Nativ-first (JUCE/PipeWire) | Testbase,208 Tests, sofort nutzbar; nativ als Optimierung nachrüstbar über gleiches Datenmodell | **Kein** Bruch; LoopStation/Metronom/midi.ts bleiben; nativer Takt später austauschbar über gleiches `MusicalProject` |
| Tone.js | nicht übernehmen | als Transport-Lib | Eigene Engines getestet; neue Dependency = Regression + Doppellogik | CreativeSynth/MetronomeEngine/LoopStation **unberührt** |
| Pattern Capture | IMMER speichern, Erkennung nur sortiert | Auto-Save nur bei Ähnlichkeit | Owner-Vorgabe: nie gute Idee verlieren | IndexedDB wächst nur um `PatternVersion`-Einträge; `idb` bleibt die Quelle |
| Chorderkennung | Regeln/Mengen (KI-frei) | ML-Modell | KI-frei-Prinzip, deterministisch, testbar | `music.ts`-Offline-Chroma bleibt bestehen; Echtzeit-Pfad wird **zweiter** Input derselben Pipeline |
| Step-Composer | eigenes Composer-Datenmodell, Jam-UI später anbinden | **JamMachine zur Quelle erklären (Owner-Entscheidung: B)** | — (B gewählt) | JamMachine wird **schrittweise zum Composer-Backend**: Umbau nur mit Adapter + Jam-Tests als Regressionstor; Grid/Sequencer-Logik wandert in `MusicalProject` |
| Metronom-Quelle | `MetronomeEngine` beibehalten | Einen AudioWorklet-Takt-Dienst bauen | Engine vorhanden, getestet; Worklet (E3) nur wenn Latenzmessung Jitter zeigt | Kein Eingriff; Worklet-Ausbau nur in Latenz-Gate |
| MIDI-Recording-Schicht | neue `midiRecording`-Logik auf `midi.ts`-Events | LoopStation zu MIDI erweitern | LoopStation ist Audio-fokussiert (Float32-Puffer) — saubere Trennung Audio≠MIDI | LoopStation **unverändert** (§4-Doppeldeutigkeits-Risiko §13.5 wird damit vermieden) |

### 14.1 Machbarkeitsnachweise (vorgeschlagene Prototypen — NICHT umgesetzt)

> Reine Skizzen zur Bewertung; Umsetzung erst nach Freigabe (§11).

**P1 · Quantisierung (A1) — reine Mathematik:**
```
quantizeEvents(events, {bpm, grid=1/16, strength=0..1, swing=0..0.7}):
  beat = 60/bpm; step = beat * grid
  for e in events:
    t = (e.at - recordingStart)
    q = round(t / step) * step            # nächstes Raster
    if (t mod step) > step/2:             # Swing verschiebt Backbeats
      q += swing * step/2
    e.at = t + (q - t) * strength         # Strength interpoliert
  return events                            # O(n), deterministisch, testbar
```
Nachweisbar mit Faktentests: strength=0 → identisch, strength=1 → exakt auf Grid, Swing=0.5 → Backbeat +25 % Schrittweite.

**P2 · Rolling MIDI Buffer + Keep (B1) — Ring-Puffer:**
```
buffer: fixed-capacity(4096) array of {note, vel, at}   # ~30 s bei 8 Noten/s
onMidiEvent(ev): buffer.push(ev)                        # IMMER, auch ohne Record
keep(lastNBars):
  cutoff = now() - barsToSec(lastNBars, bpm)
  take = buffer.filter(e => e.at >= cutoff)             # → Take (§5)
  buffer.compact()                                       # niemals löschen vor Keep
```
Latenz-Nachweis: kein Audio im Pfad — Ereigniszeit kommt aus `midi.ts` (`performance.now()`), Keep ist ein Array-Filter ≤0,1 ms. Crash-Sicherung: Snapshot alle5 s nach `idb`.

**P3 · Echtzeit-Chorderkennung (C1) — Interval-Set-Matching:**
```
recognizeChord(activeNotes):          # aktive Notenmenge vom Keyboard
  pc = sort(activeNotes mod 12); root = pc[0]
  intervals = set((n - root) mod 12)
  for template in {Dur:[0,4,7], Moll:[0,3,7], 7:[0,4,7,10],
                   maj7:[0,4,7,11], m7:[0,3,7,10], sus4:[0,5,7], …}:
    if intervals ⊆ template: → {label, root, inversion = bass != root}
```
Kein ML, Tabellen-Tests (C-E-G → „Cmaj", C-E-G-B → „Cmaj7", E-G-C → „Cmaj/E" Umkehrung).

**P4 · Ähnlichkeitsmaß (B2) — gewichtete Mischung:**
```
similarity(a, b) =
  0.5 * chromaOverlap(a, b) +          # Pitch-Klassen-Intersection
  0.3 * onsetGridF1(a, b) +            # getroffene Raster-Positionen (F1)
  0.2 * lengthRatio(a, b)              # Längen-Anpassung ±1 Takt
empfehlen wenn similarity ≥ 0.82       # Schwelle konfigurierbar
```
Nicht-Identität nachweisbar: identischer Beat mit leicht verschobenem Timing/Velocity → ~0.9 (Vorschlag), andere Idee → <0.6 (kein Vorschlag). **IMMER** speichern — Erkennung sortiert nur (§6.3).

---

## 15 · Qualitätsschranke (Owner §12)

**Kann der Nutzer eine musikalische Idee spontan spielen, weiterentwickeln,
variieren, speichern und später wiederverwenden, ohne durch technische
Bedienung oder Ideenverlust aus dem Prozess gerissen zu werden?**

Konkrete Übersetzung in Akzeptanzkriterien der Pakete:
- B1: **Keep** ist immer ≤1 Aktion (Taste/MIDI-Pad), auch ohne Record.
- A1: Quantisierung schaltet sich ohne Dialog um (Strength als Regler).
- C1: Vorschläge unterbrechen nie die Eingabe (nur anzeigen/hörbar machen).
- A2: Jede Version bleibt erhalten — kein Datenverlust-Szenario im Test.

---

*Ende der Analyse. Umsetzung erst nach gesonderter Owner-Freigabe der
Pakete (§11). Bestehende Governance (kein Commit ohne Freigabe, eine
Pipeline/Quelle je Domäne, KI-frei) bleibt gültig.*
