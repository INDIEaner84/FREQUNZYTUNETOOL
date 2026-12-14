# MUSCAL Music – Architektur-Abgleich & Gap-Audit (Expansion 2.0)

Stand: 2026 · Grundprinzip: **100 % lokal im Browser, deterministische DSP & Regel-Logik, keine KI/LLMs, keine Cloud-Pflicht.**

Dieser Bericht gleicht die Spezifikation **MUSCAL Music 2.0** vollständig gegen den tatsächlichen Codebestand ab – ohne Attrappen und mit klarer Trennung zwischen **implementiert**, **regelbasiert gelöst (KI-frei)** und **browser-/modellbedingt offen (P2)**.

---

## 1. Gemeinsame Kernarchitektur („Eine Engine, vier Ansichten“)

| Schicht | Implementiertes Modul | Status |
|---|---|---|
| Gemeinsame Audio-Runtime | `src/lib/audio/masterBus.ts` (ein `AudioContext`, 3-Band EQ, Color-Filter, tanh-Warmth, Stereo-Reverb-IR, Echo, Mono-Matrix, Party-Safe Limiter/Clipper, Live-FFT, 24-bit WAV Session Recorder, `setSinkId`) | **Implementiert** |
| DSP-Kern | `src/lib/audio/dsp.ts` (RBJ Biquads, Radix-2 FFT, 4×-Polyphasen-True-Peak, Resampler, Kompressor, Transient, M/S-Width, Lookahead-Brickwall-Limiter) | **Implementiert** |
| Audio Intelligence | `src/lib/audio/analysis.ts` (BS.1770-4 / EBU R128 LUFS, LRA, True/Sample Peak, Crest, Spektrum, 7 Bänder, Zentroid, Flatness, Stereo-Korrelation, DC, Clipping, Pumping-Indikator) | **Implementiert** |
| Music Intelligence (MICA) | `src/lib/audio/music.ts` (BPM + Grid-Konsistenz, Onsets, Beats, Chroma/HPCP, Krumhansl-Schmuckler Tonart, Akkordschätzung, SSM, Novelty-Struktur, Charakter, Instrument-Hypothesen) | **Implementiert** |
| Tuning & Pitching | `src/lib/audio/tuning.ts` (16k-FFT parabolische A4-Schätzung, 64-Tap-Blackman-Harris-Sinc Vari-Speed, stereo-gekoppeltes WSOLA Tempo-Lock) | **Implementiert** |
| Mix & Library Intelligence | `src/lib/audio/intelligence.ts` (7 Mix-Persönlichkeiten, 4 Dramaturgie-Bögen, 6 erklärbare Übergangskategorien, regelbasierte Sprachsuche, Feel-Based Control, Duplikate, ID3v2-Header-Parser, lokales Präferenzprofil) | **Implementiert (KI-frei)** |
| DJ-Mix Engine | `src/lib/audio/djmix.ts` + `src/lib/audio/liveDj.ts` (Camelot Wheel, 8 DSP-Übergänge, Dual-Deck Live Web Audio, Auto-DJ & Assist-DJ, Crossfader, EQ+Kill, Filter, Echo, Beat-Sync, Beat-Loops 4/8/16, Hot-Cues, Offline-WAV & Einzel-Übergangs-Export) | **Implementiert** |
| Creative Engine | `src/lib/audio/creative.ts` + `src/lib/audio/playground.ts` (4-Slot Live Loop Station Mic/Master, polyphones Keyboard im aktiven A4-Kammerton, Web MIDI, Skalen/Akkorde, Metronom/Rhythmustrainer, Musical Challenge 1–4 Spieler, Frequency Playground) | **Implementiert** |
| Brainwave Studio | `src/lib/audio/brainwave.ts` (Isochrone Töne, Binaurale Beats mit Frequenzrampen, Hemi-Sync Mehrschicht, Rosa/Braunes Rauschen, harmonische Träger-Kopplung) | **Implementiert** |
| Mastering Engine & QA | `src/lib/audio/rules.ts` + `src/lib/audio/platforms.ts` + `src/lib/audio/render.ts` (12 Regeln, 6 Klangcharaktere + Custom, 13 versionierte Plattformprofile inkl. separatem DJ-Mix-Profil, Referenz-Matching, Post-Render-QA, Master-Versionshistorie, WAV 16/24/32 mit TPDF-Dither) | **Implementiert** |
| Einheitlicher State & Persistenz | `src/lib/store.ts` + `src/lib/storage.ts` (ein gemeinsamer Store, IndexedDB für Projekte/Audio/Party-Sessions, localStorage für Presets/Settings/Mix-Präferenzen, Undo/Redo für Playlist) | **Implementiert** |

---

## 2. Vier Haupt-Workspaces (unterbrechungsfreier Wechsel)

1. **PARTY (`src/pages/PartyMode.tsx`):** Adaptive Ebenen (*Easy · DJ · Creative*), Klang-Szenen, Feel-Based Control, große Drehregler, Live-Spektrum, Ein-Klick-Workflow *„Mach den Sound besser“*, Party-Session-Aufnahme & -Speicherung.
2. **CREATIVE (`src/pages/CreativeMode.tsx`):** 4-Slot Loop Station (Overdub/Undo/WAV/+DJ-Set/→Mastern), 2-Oktaven-Keyboard + PC-Tasten + Web MIDI (im gemeinsamen A4-Kammerton), Skalen & Akkord-Pads, Metronom/Rhythmustrainer (`±ms`), Musical Challenge (1–4 Spieler), Frequency Playground.
3. **DJ MIX (`src/pages/PlaylistDj.tsx`):** Dual-Deck Live-Player (Auto-DJ vs. Assist-DJ), 7 Mix-Persönlichkeiten, 4 Dramaturgie-Bögen, umschaltbare **Mix-Kompositionsansicht** (visuelle Energiekurve + erklärbare Übergangskarten + Einzel-Neuberechnung + Einzel-Übergangs-WAV) und **Bibliotheksansicht** (regelbasiert-sprachliche Suche mit Begründung, Tags, Sterne, Play-Counter, Duplikat-Bereinigung), Auto-432-Hz & Gesamt-Mixdown-Export inkl. Cue-Sheet.
4. **STUDIO / PRO (`Studio`, `Analysis`, `MusicPage`, `TuningBrainwave`, `Mastering`, `Reference`, `PlaylistDj`, `Projects`, `Settings`):** Versionierte Plattformprofile (Spotify, SoundCloud Song & DJ-Mix, Apple Music, YouTube, Amazon Music, Tidal, Deezer, Club/DJ, CD, Podcast, Vinyl, Custom), getrennte Steuerung von A4-Tuning / Pitch / Sample-Rate inkl. Exporthinweis, Master-Versionen mit A/B-Vergleich, vollständiges Fachglossar mit Mouseover-Erklärung.
5. **Einstiegs-Assistent (`src/ui/WelcomeAssistant.tsx`):** *„Was möchtest du machen?“* jederzeit über die Kopfzeile erreichbar.
6. **Persistenter Bottom-Player (`src/ui/MusicPlayerBar.tsx`):** Überlebt jeden Workspace-Wechsel inkl. Stereo-VU-Meter, Live-432-Hz-Schalter, Auto-DJ, Sleep-Timer, Mono-Check, Shuffle/Repeat und Media Session API.

---

## 3. Ehrliche Abgrenzung: bewusst KI-frei & technische Browser-Grenzen (P2)

| Anforderung aus Spezifikation | Status | Begründung / Alternative |
|---|---|---|
| Natürliche Sprachsuche & „Feel-Based Control“ | **Regelbasiert umgesetzt** | Kein LLM/Cloud-Dienst (strikt gemäß Grundregel „keine KI“). Deterministischer Parser über echte Messwerte (BPM, Energie, Zentroid, Camelot, Tags, Dauer, Verlauf) mit transparenter Regelanzeige. |
| Persönliches Mixprofil (Lernen von Vorlieben) | **Statistisch lokal umgesetzt** | Speichert manuelle Übergangswahl & Ø-Dauer in `localStorage` (transparent sichtbar & jederzeit zurücksetzbar, kein Black-Box-ML). |
| Plattformprofile Spotify & SoundCloud | **Versioniert (`v2026.1`)** | Inkl. `−2 dBTP` Hinweis für lautere Master (`> −13 LUFS`) und getrennter Workflow-Unterscheidung zwischen Einzelsong und DJ-Mix. |
| Neuronale 4-Stem-Separation (Vocals/Drums/Bass/Melodie) | **Offen (P2)** | Erfordert schwere ML-Modelle (> 100 MB, Demucs/Spleeter) und verstößt gegen die KI-freie Grundregel. Als echte Alternative stehen phasenstabile 3-Band-EQ-Kills pro Deck bereit. |
| FLAC- / OGG- / MP3-Export | **Umgesetzt (Nachtrag 3)** | WAV 16/24-bit PCM (TPDF-Dither) bleibt Standard. Zusätzlich komprimierte Exporte über schlanke WASM-Encoder, erst beim Export dynamisch geladen: FLAC 16/24-bit (`@audio/encode-flac`, libFLAC), OGG Vorbis (`@audio/encode-ogg`), MP3 64–320 kbps (`@audio/encode-mp3`, LAME – **LGPL-2.0-or-later**, siehe `THIRD_PARTY_LICENSES.md`; > 48 kHz wird explizit auf 48 kHz resampelt und im Export-Protokoll vermerkt). WAV↔FLAC ≤ 1 LSB24 (nur TPDF-Dither-Differenz). |
| Mehrspur-DAW-Timeline (Clips schneiden/Automationskurven) | **Offen (P2)** | Bewusst priorisiert zugunsten der sofort spielbaren 4-Slot Loop Station und des Mix-Kompositions-Editors. |
| ASIO / CoreAudio / JACK & Dual-Output-Cueing | **Browser-Limit (P2)** | Ein einzelner Ausgang ist per `AudioContext.setSinkId` wählbar (sofern vom Browser unterstützt). Multi-Channel-Cueing/ASIO erfordert einen optionalen Desktop-Wrapper (Tauri/Electron). |
| MIDI-Controller-Mapping (Jogwheels/Fader XML) | **Basis + CC/Pitch-Bend (Nachtrag 3)** | Web MIDI ohne externe Bibliothek: Noten, **Pitch-Bend (±2 Halbtöne, 14 Bit)**, **CC 1/7 (Lautstärke)**, **CC 64 (Sustain)**, CC 120/123 (All-Sound-Off). Jogwheel-/Fader-XML-Lernmodus und Mapping-Persistenz bleiben P2. |
| Cloud-Synchronisation | **Bewusst deaktiviert** | Local-First / Privacy-by-Design – alle Audiodaten, Projekte, Sessions und Analysen bleiben ausschließlich auf dem Gerät. |
| Albumcover aus eingebetteten ID3-`APIC`-Frames | **Umgesetzt (Nachtrag 3)** | Titel, Interpret, Album, Genre und Jahr aus ID3v2.3/2.4 (inkl. syncsafe Größen, UTF-16-BOM) bzw. Dateinamen; **`APIC`-Cover wird dekodiert** (Front-Cover Typ 3 bevorzugt, PNG/JPEG-Validierung, als `data:`-URL) und in Mastering Studio („Cover aus ID3-Tag“) sowie in der DJ-Playlist-Tabelle angezeigt. Kein Cover → sauberer Fallback ohne Bild. |
