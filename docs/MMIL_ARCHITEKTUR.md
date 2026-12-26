# MUSCAL Music Integration Layer (MMIL) — Architekturvermerk

**Status:** Konzept / Architekturvorbereitung (kein implementierter Code außer den markierten Web-Bausteinen)
**Datum:** 2026-12-20
**Grundlage:** Owner-Konzept „MUSCAL als zentrale Musik-Schnittstelle"

---

## 1 · Leitgedanke

MUSCAL konkurriert **nicht** mit Ableton, Serato, Traktor oder anderen
professionellen Programmen – es **verbindet, erweitert und intelligenter
macht** sie. Ein Nutzer verbindet seine Musik-Hardware einmal und
verwendet dieselben Geräte im Lernsystem, im Soundstudio und in
professionellen Produktionsworkflows.

## 2 · Drei Verbindungsebenen (architektonisch getrennt)

| Ebene | Aufgabe | Beispiele |
|---|---|---|
| **1 · Steuerung** | MUSCAL sendet Befehle an andere Programme/Geräte | MIDI-Notes/CC, Geräte-Parameter, Lernaufgaben in DAW starten |
| **2 · Audiosignalverarbeitung** | MUSCAL empfängt und verändert den tatsächlichen Klang | Pitch-Shifting (432 Hz), EQ, Effekte, Echtzeitanalyse |
| **3 · Synchronisation** | Tempo, Takt, Position und Ereignisse verbinden | Ableton Link, MTC/MIDI-Clock, Beat-Sync DJ-Software |

Jede Ebene erhält eigene Module; Abhängigkeiten laufen nur über die
gemeinsamen Schnittstellen (Device Registry, Gateway-Typen).

## 3 · Schnittstellenprioritäten (Owner-Tabelle, unverändert)

| Schnittstelle | Aufgabe | Priorität |
|---|---|---|
| MIDI 1.0 / MIDI 2.0 | Instrumente und Controller | Sehr hoch |
| USB Audio | Audio-Hardware | Sehr hoch |
| VST3 | Instrumente und Effekte | Sehr hoch |
| Ableton Link | Tempo- und Beat-Sync | Hoch |
| Max for Live | Ableton-Integration | Hoch |
| OSC | Kommunikation zwischen Musikprogrammen | Hoch |
| ASIO / CoreAudio / JACK / PipeWire | Treiber und Routing | Sehr hoch |
| MTC / MIDI Clock | Synchronisation | Hoch |
| DJ-Hardware-Protokolle | Decks und Mixer | Mittel |
| Netzwerk-Audio | Verteilte Audioprozesse | Mittel |

## 4 · MMIL-Bausteine

```
┌─────────────────────────────────────────────────────────────┐
│                    MUSCAL Music Integration Layer            │
│                                                             │
│  Device Registry ──── Audio Routing Engine ──── Plugin Host  │
│         │                    │                      │       │
│  MIDI/OSC Gateway     Echtzeit-Analyse (FFT/Pitch)  │       │
│         │                    │                      │       │
└─────────┼────────────────────┼──────────────────────┼───────┘
          │                    │                      │
   Web: midi.ts ✓        Web: Analyse ✓         VST3: nativ
   (Input + Output)      (masterBus/EAI)        (Host + Plugin)
```

- **Device Registry** – einheitliche Liste verbundener Geräte
  (MIDI, Audio-Interfaces, Controller) mit Typ, Zustand und Belegung
  pro Ebene.
- **Audio Routing Engine** – Quelle → Verarbeitung → Ausgang;
  im Web über den bestehenden WebAudio-Graph (masterBus/EAI),
  nativ über PipeWire/ASIO/JACK.
- **Plugin Host (Weg B)** und **MUSCAL als Plugin (Weg A)** – beide
  Varianten langfristig; VST3-SDK (Steinberg, MIT-Lizenz) nur im
  nativen Host, nie im Browser-Container.
- **MIDI/OSC Gateway** – Ein-/Ausgabe-Schicht. **Web-Baustein
  implementiert:** `src/lib/audio/midi.ts` (Input + Output, explizite
  Freigabe, `parseMidiMessage`, Status-Flow). OSC folgt als eigene
  Schicht (WebSocket/UDP-Bridge, eigener Hostdienst).
- **Gemeinsame Echtzeit-Analyse** – eine Pipeline für alle Ebenen
  (bewusst keine zweite: `masterBus`-Analyser, EAI-`EaiSession`).

## 5 · 432-Hz-Tuning-Studio (Ebene 2, Web-Prototyp geplant)

- Referenz A4 frei wählbar (440/432/443,99/442 …) — bestehende
  Presets aus `tuning.ts`.
- **Echtzeit-Pitch-Shift −31,77 ct** (440 → 432) als Software-Effekt
  zwischen Instrument und Ausgang: kein EQ, sondern Pitch-Shifter.
- Technische Anforderungen (Owner-Hinweise übernommen):
  - **polyphone** Verarbeitung (Gitarre = mehrere Saiten gleichzeitig)
  - Latenz und klangliche Artefakte je nach Algorithmus – Kompromiss
    zwischen Grain-Länge und Verzögerung
  - Spektralanalyse **vor und nach** der Bearbeitung (gleiche
    Analyse-Pipeline, zwei Ablesepunkte)
- Web-Weg: granularer/phasenbasierter Shifter im AudioWorklet
  (E3-Infrastruktur vorhanden). Nativer Weg (niedrigere Latenz):
  VST3/Weg A oder PipeWire-Host.
- **Kein Anspruch auf „höhere Quellqualität"** – die Bearbeitung ist
  ein klar deklarierter Effektpfad.

## 6 · DAW- und DJ-Integration (Referenzrahmen)

| Ziel | Schnittstelle | Web möglich? | Nativer Weg |
|---|---|---|---|
| Ableton Live | Live Object Model / Max for Live / Link | nein | MfL-Device (Weg A/B), Link-SDK |
| Traktor / Serato / rekordbox | MIDI-Mapping, Controller | teilweise (MIDI) | MIDI-Gateway ✓, proprietäre Protokolle nur offiziell |
| DJ-Controller | USB/MIDI | MIDI ✓ (midi.ts) | voll |
| CDJ | MIDI / Netzwerk | eingeschränkt | offizielle Schnittstellen |
| Plattenspieler | Phono → USB-Interface → Audio Engine | Audio-Eingang ✓ (EAI/Mic) | Phono-Vorverstärker extern |
| DVS | Kontrollsignal der Software | nein | proprietär/zertifizierte Hardware |

**Grenze:** Nicht jede Hardware stellt Steuerungsdaten offen bereit;
proprietäre/zertifizierte Protokolle werden nur über offizielle Wege
angefasst (keine Umgehung).

## 7 · Betriebs- und Deployment-Grenze (Owner-Entscheidung)

- **Echtzeit-Audio läuft NATIV auf dem Host-System** (niedrige Latenz:
  ASIO/CoreAudio/JACK/PipeWire). Die Zeitkritische Verarbeitung wird
  **nicht** in Container verlagert.
- Podman/Docker nur für **übergeordnete** MUSCAL-Dienste (Bibliothek,
  Synchronisation, Netzwerk-OSD/OSC-Bridge) – nie für den Audio-Pfad.
- Browser-App (Vite/React) bleibt die Web-Ebene mit WebAudio/WebMIDI;
  dieselbe Engine-Logik (Scoring, Analyse, Tuning-Mathematik) wird
  wiederverwendet, nicht dupliziert.

## 8 · Drei Produktebenen

1. **MUSCAL Music Learning** — Lernspiele, Piano, Gitarre, Gehörbildung,
   Synthesizer, DJ-Training (Learning-Engine steht: `src/lib/learning`).
2. **MUSCAL Audio Studio** — VST3, Pitch-Shifting, EQ, Echtzeitanalyse,
   Audio-Routing, Sound Design (EAI + Analyse-Pipeline bestehen).
3. **MUSCAL Music Integration** — dieser Vermerk: Ableton, DJ-Hardware,
   MIDI/OSC, externe Geräte.

## 9 · Roadmap-Ableitung (Reihenfolge des Owners)

1. ✅ MIDI-/Learning-Grundlage (`midi.ts` Input+Output, `src/lib/learning`)
2. Piano-/Gehörbildungs-Module
3. Syntorial-artiges Sound-Design-Spiel
4. Gitarren-/Schlagzeugtrainer
5. Vocal-Training
6. **MMIL-Web-Iteration:** Device-Registry-Ansicht (verbundene MIDI-
   Geräte sichtbar), Tuning-Studio-Prototyp (432-Hz-Echtzeit-Pitch
   im AudioWorklet), OSC-Bridge-Spezifikation
7. **Nativ-Iteration (eigene Releases/Host):** VST3-Weg A/B,
   PipeWire-/ASIO-Routing, Ableton-Link/MfL-Device

## 10 · Offene Risiken

- VST3-Host/Plugin = eigenes natives Build- und Signier-Setup nötig
  (außerhalb der Web-App; Freigabe-/Release-Governance beachten).
- Ableton/DJ-Software-Zugriff nur über offizielle APIs – kein Anspruch
  auf Funktionen, die deren Hersteller nicht offenstellen.
- Echtzeit-Latenz im Browser begrenzt (AudioWorklet-Grain-Fenster);
  klangliche Abnahme offen wie E2.
- Lizenzierung externer SDKs (VST3 = MIT ✓, Link = Apache ✓, aber
  jeweils vor Integration final prüfen).
