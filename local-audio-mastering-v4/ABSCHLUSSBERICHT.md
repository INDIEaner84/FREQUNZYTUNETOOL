# Indieaner Mastering Studio / MUSCAL – Abschlussbericht

**Version:** MUSCAL Music 2.0 · **Prinzip:** Local-First · deterministische DSP · regelbasiert · **keine KI, keine Cloud, keine kostenpflichtigen APIs**

---

## 1. Implementierte Funktionen

### Audio Import & Analyse
- **Import:** WAV nativ (PCM 8/16/24/32-bit, IEEE-Float 32/64, WAVE_FORMAT_EXTENSIBLE, Bit-Tiefe auslesbar); FLAC/MP3/OGG/M4A über den lokalen Browser-Decoder. Mono & Stereo. Original bleibt unverändert (separate Verarbeitungskopien).
- **Loudness & Pegel:** Integrated / Short-Term / Momentary LUFS, LRA (EBU Tech 3342), RMS, Sample Peak, True Peak (4×-Polyphasen-Oversampling), Crest-Faktor. Implementierung nach ITU-R BS.1770-4 / EBU R128 mit absoluten und relativen Gates.
- **Frequenz:** FFT (4096/Hann), logarithmisches Spektrum, 7 Bandenergien, spektraler Zentroid, Flatness, Rosa-Rauschen-Referenz, Kanalunterschiede.
- **Dynamik:** Energieverläufe, Transienten-/Crest-Analyse, Pumping-Indikator (als Hypothese), Clipping- und DC-Offset-Erkennung.
- **Stereo:** L/R-Balance, Korrelationsverlauf (Ø & Minimum), M/S-Energieverhältnis, Stereo-Breite, Mono-Kompatibilitätswarnung.
- **MICA:** Spectral-Flux-Onsets, BPM mit Grid-Konsistenz (halb/doppelt als Kandidaten), Beat-Grid, Chroma/HPCP, Tonart nach Krumhansl-Schmuckler mit Konfidenz, Akkordschätzung je Takt (Top-2 + Konfidenz), Self-Similarity-Matrix, Novelty-Segmentierung mit neutralen Abschnittsnamen (**manuell korrigierbar**), Klangquellen-Hypothesen, Klangcharakter Achsen, emotionale Heuristik (klar getrennt), exportierbarer Analysebericht.
- **Mix Intelligence:** konkrete Befunde mit Messwert, Bereich, Schweregrad, Ursache, Vorschlag, Sicher/Hypothese und „im Mastering korrigierbar?“.

### Mastering
- **Regel-Engine:** 12 dokumentierte Regeln (ID, Priorität, Messwert-Begründung, Grenzen, Aktion) inkl. Gain, Bass/Low-Mid/Harsh/Air-EQ, Dynamikschutz, Stereo-/Phasenschutz, DC, Limiter und Auto-Normalisierung (2. Durchlauf).
- **Klangprofile (6):** Neutral, Warm, Powerful, Loud/Club, Cinematic/Wide, Hypnotic/Atmospheric – echte DSP-Parameter + Intensität 0–100 % + Bypass/Reset pro Modul + manuelle Kette.
- **DSP:** Input Gain, Highpass, Low/High-Shelf, 3 Bells, Kompressor (Threshold/Ratio/Attack/Release/Knee/Makeup + GR-Kurve), Transient-Formung, M/S-Width, Lookahead-Brickwall-Limiter, Output Gain. Blockrendering, NaN-Sanitizing, Stille-stabil.
- **Plattformprofile (13, versioniert `v2026.1`):** Spotify, SoundCloud (Song), SoundCloud DJ-Mix, Apple Music, YouTube, Amazon Music, Tidal, Deezer, Club/DJ, CD, Podcast, Vinyl, Custom – inkl. Quellen, Datum, Loud-Master-Hinweis (−2 dBTP) und Playback-Normalisierungs-Prognose.
- **Referenz-Matching:** Band-/LUFS-/Crest-/Breite-/Spektrumvergleich, 50 %-begrenzte EQ-/Gain-/Width-Korrektur, Modi einzeln schaltbar, ohne Referenz voll nutzbar.
- **Tuning:** A4-Analyse (±0,25 Hz), Custom-Ziel 0,01 Hz, Vari-Speed (64-Tap-Blackman-Harris-Sinc) & Tempo-Lock (WSOLA), getrennt von Pitch & Sample-Rate, mit Exporthinweis und Original-Wiederherstellung.
- **QA:** 9–10 Post-Render-Prüfungen (PASS/WARNUNG/FAIL) mit Messwert/Begründung, inkl. Zielstimmungs-Nachmessung.
- **Profilvergleich:** Neutral/Warm/Powerful in einem Lauf rendern → alle als Master-Version A/B-verfügbar.
- **A/B:** lautheitsangepasst (±18 dB Trim), Original/Master/Referenz/Mix/Brainwave; Master-Versionshistorie.
- **Export:** WAV 16/24-bit PCM (TPDF-Dither nur bei Reduktion) & 32-bit Float, Original/44,1/48/96 kHz, Anti-Alias-Resampling, finale QA, Analysebericht (.md).
- **Projekte & Presets:** IndexedDB-Projekte (Metadaten immer, Audio optional), Preset-Bibliothek mit Export/Import (JSON), Party-Sessions, Speicherquoten-Anzeige & Bereinigung.

### Music Operating Environment (MUSCAL 2.0)
- **4 Workspaces:** PARTY (Easy/DJ/Creative, Klang-Szenen, Feel-Control, Ein-Klick-Verbesserung, Live-Aufnahme), CREATIVE (4-Slot Loop Station, Keyboard + Web MIDI + Akkorde im gemeinsamen A4, Metronom/Rhythmustrainer, Musical Challenge 1–4 Spieler, Frequency Playground), DJ MIX (Dual-Deck Auto-/Assist-DJ, 7 Mix-Persönlichkeiten, 4 Dramaturgie-Bögen, erklärbare Übergänge, Mixset-Editor, Einzel-Übergangs-WAV, Cue-Sheet), PRO (Mastering, Analyse, MICA, Hemi-Sync, Referenz, Presets, Projekte, Glossar).
- **Eine Engine:** gemeinsamer `masterBus` (AudioContext, Master FX, Hall IR, Echo, Mono, Party-Safe Limiter, FFT, Session-Recorder); unterbrechungsfreier Workspace-Wechsel, persistenter Bottom-Player inkl. Sleep-Timer & Media Session.
- **Bibliotheks-Intelligenz:** Ordnerimport, ID3v2-Basis-Metadaten, Energie/Helligkeit/Mood, Tags, Sterne, Play-Count, Duplikat-Erkennung, regelbasierte Sprachsuche mit Begründung, lokales (statistisches) Mixprofil.
- **Barrierearmut:** Mouseover-Glossar (>80 Begriffe) auf allen Fachbegriffen, Tastaturkürzel, große Touch-Ziele, Undo/Redo, Einstiegs-Assistent.

---

## 2. Technische Architektur
`dsp.ts` → `analysis.ts` / `music.ts` / `tuning.ts` / `platforms.ts` → `rules.ts` (Entscheidung + QA) → `render.ts` (vollständige DSP-Kette, Export, A/B-Player) · `masterBus.ts` (ein Echtzeit-Graph für alle Modi) · `liveDj.ts` / `djmix.ts` / `intelligence.ts` (DJ & Library) · `creative.ts` / `playground.ts` / `brainwave.ts` (kreativ) · `storage.ts` / `store.ts` (Persistenz & Orchestrierung) · `ui/*` + `pages/*`.

Analyse/Entscheidung manipulieren **nie** direkt die Audiodaten; sie erzeugen ein Processing-Profil, das die DSP-Engine ausführt. Jede Bearbeitung ist nicht-destruktiv; Originale bleiben erhalten.

## 3. Open-Source-Komponenten & Lizenzen
**Kein GPL-/AGPL-Quellcode übernommen.** Matchering (GPL-3.0), Pedalboard (GPL-3.0), Essentia (AGPL-3.0), librosa (ISC), aubio (GPL-3.0), SBaGen/Gnaural (GPL-2.0), Mixxx (GPL-2.0+), Rubber Band/SoundTouch dienten ausschließlich als **Konzept-Referenz**; alle Algorithmen sind eigenständige TypeScript-Implementierungen. Laufzeitabhängigkeiten: React, clsx, tailwind-merge (MIT). **Nachtrag 3 – Export-Encoder:** `@audio/encode-flac` (libFLAC, MIT/BSD-3-Clause), `@audio/encode-ogg` (libvorbis, BSD-3-Clause/Apache-2.0), `@audio/encode-mp3` (LAME 3.100, **LGPL-2.0-or-later** – unverändert, nur dynamisch per `import()` geladen, austauschbar; Lizenzhinweis explizit in `THIRD_PARTY_LICENSES.md` und `DEPENDENCY_AUDIT.md`). Details: `THIRD_PARTY_LICENSES.md`, `TECHNICAL_REFERENCES.md`, `DEPENDENCY_AUDIT.md`.

## 4. Testergebnisse
`npx vitest run` – **12 Testdateien / 137 Tests**, alle bestanden (Stand Nachtrag 3). Abgedeckt u. a.: EQ-Frequenzverhalten, Filterstabilität, Kompressor, Limiter-Ceiling & Blockgrenzen, True Peak, BS.1770-Formeln (±0,5 LU), Stereo/Phase, Clipping, DC, WAV-Roundtrips 16/24/32 inkl. Dither, BPM 90/120, Tonarten, Chroma, Struktur, Plattformprognosen, Silence-Trim, Tuning (432 Hz ±0,35 Hz), Brainwave/Isochron, alle 8 DJ-Übergänge, Playlist-Auto-Tuning, Mix-Persönlichkeiten, Dramaturgie, Sprachsuche, Duplikate, Creative-Challenge, Themes/Kontrast, Persistenz, **komprimierte Exporte FLAC/OGG/MP3 (Header, Länge, Rate, Auflösung), Export-Idempotenz (bitgleiche Wiederholung), ID3-`APIC`-Cover, Limiter-Latenz-Kompensation, Web MIDI CC/Pitch-Bend/Sustain, Canvas-Farbauflösung, 9 Kammerton-Presets**. `tsc --noEmit` fehlerfrei, `npm run build` erfolgreich (`dist/index.html` ≈ 1,86 MB / 637 kB gzip + Analyse-Worker 21,5 kB).
**End-to-End (Nachtrag 3):** Headless-Chromium (`playwright-core`, Chromium 158, `--use-angle=swiftshader`) gegen den Build – **29/29 Prüfungen bestanden**: App-Start, alle Pro-Seiten, Party-/Creative-/DJ-Workspace, Import WAV + MP3 mit Cover, Mastering, Export WAV/FLAC/OGG/MP3, FLAC-Header-Validierung, Cover-Anzeige in Studio und DJ-Playlist, keine JS-Fehler. Externe Verifikation der Downloads per `soundfile`: gültige Container, exakte Dauer/Rate, WAV↔FLAC ≤ 1 LSB24.

## 5. Performance & Speicher
Blockrendering (131 072 Samples) mit UI-Yield; Loudness über Vorwärtssummen (100-ms-Blöcke); Spektrum auf ≤ 800 Frames begrenzt; MICA auf 22,05-kHz-Mono reduziert; mehrere vollständige PCM-Kopien werden bewusst minimiert (Original + aktive Verarbeitungskopie). IndexedDB speichert Audiodaten nur auf ausdrückliche Auswahl; Speicherbedarf und Quote werden transparent angezeigt und sind löschbar.

## 6. Bekannte Grenzen (dokumentiert, keine Attrappen)
MP3/FLAC/OGG-**Decoding** ist browserabhängig (Encoding dagegen app-eigen: WAV nativ, FLAC/OGG/MP3 per mitgeliefertem WASM-Encoder – siehe Nachtrag 3; MP3-Encoder LAME steht unter LGPL-2.0-or-later und wird nur dynamisch geladen); keine neuronale Stem-Separation (KI-frei & da ML-Modelle); kein Mehrspur-Clip-DAW/`AudioWorklet`-Echtzeit-Custom-Node (bewusst deterministische Sample-Domain-Kette, dokumentiert); kein Dual-Output-Cueing/ASIO im Standardbrowser; Taktmaß 4/4 nur als Annahme gekennzeichnet; Instrumentenerkennung ausschließlich als Hypothese; Web MIDI unterstützt Noten, Pitch-Bend und CC 1/7/64/120/123, aber keinen Jogwheel-/Fader-XML-Lernmodus; MP3-Export > 48 kHz wird auf 48 kHz resampelt (im Export-Protokoll vermerkt). Details in `MUSCAL_ARCHITECTURE_AUDIT.md`.
