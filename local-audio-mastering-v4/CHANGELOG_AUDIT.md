# Audit-Fixes & Upgrade-Log – MUSCAL / Indieaner Mastering Studio v4

Stand: 2026-12-14 · Basis: Audit-Review (6,5/10) · Alle Punkte umgesetzt und mit Tests abgesichert.

## Nachtrag: P1-Upgrade (letzter Durchlauf)

### 1. Kammerton-Analyse – Halbton-/Oktav-Ambiguität ehrlich ausgewiesen
- **Befund:** 415,30 Hz (Barock) wurde als 440,04 Hz gemeldet. Mathematisch ist das kein Rechenfehler – die Analyse arbeitet über Tonhöhenklassen und kann A4 = 440 Hz nicht von A4 = 415,30 Hz (genau ein Halbton tiefer) unterscheiden. Es fehlte nur die Transparenz.
- **Fix:** `TuningAnalysis` enthält jetzt `alternates: { a4Hz, cents, semitones }[]` und `semitoneAmbiguous: boolean`. Die Engine prüft alle Halbton-/Oktav-Kammertöne im Bereich 380–480 Hz gegen dasselbe Histogramm (Peak-Schärfe + Rastertreue).
- **UI:** Hinweisbox in *Tuning & Hemi-Sync* („Mehrdeutig (Halbton/Raster) – gleichwertig möglich: 415,30 Hz …“) plus Kennzeichnung der Metrik.
- **Nebenbei:** Die Kammerton-Erkennung liefert weiterhin auf 0,1 Hz genaue Werte für 432/440/442/443,994/429,62 Hz; Rauschen erzeugt keine falsche Ambiguität (Konfidenz 0,00).

### 2. BPM-Erkennung verifiziert
- Regressionstests für Klick-Tracks bei 100/120/128/140 BPM – alle werden exakt (±1 BPM) erkannt. Der frühere 128→129-Befund ließ sich mit der aktuellen Grid-Konsistenz nicht reproduzieren (war bereits durch den bestehenden Oktavfehler-Fix abgedeckt).

### 3. Schwere Analyse im Web-Worker (Main-Thread bleibt frei)
- Neuer `src/lib/audio/analysisWorker.ts` + Fassade `src/lib/audio/analyzeAsync.ts` (`analyzeBundle`).
- `analyzeCurrent` im Store nutzt jetzt den Worker: BS.1770-Lautheit, True-Peak, Spektrum, Kammerton-Analyse und MICA laufen gebündelt off-thread; die Kanäle werden als Kopie per Transfer übergeben (zero-copy).
- **Fallback:** Ohne Worker (Node/Tests/ältere Browser) automatisch synchron – identische Ergebnisse (per Test abgesichert).
- Vite bündelt den Worker als eigenen Chunk (`dist/analysisWorker-*.js`, 21,5 kB).
- ⚠️ Hinweis: Die Single-File-Build-Variante (`dist/index.html`) lädt den Worker-Chunk neben der index.html – wer nur die eine HTML-Datei kopiert, verliert den Worker, die App funktioniert dann automatisch synchron weiter.

### 4. Export offline & deterministisch testbar + hochwertiges Resampling
- `resampleAudio` nutzt jetzt ein eigenes 64-Tap-Blackman-Harris-Sinc-Resampling mit Anti-Alias-Grenze (`resampleHighQuality` in `dsp.ts`) statt `OfflineAudioContext`.
  - Vorteil: identisches Ergebnis in jedem Browser, **in Node/Vitest testbar**, kein Anti-Alias-Verlust.
  - Messwerte: 44,1→48 kHz – Länge exakt (48 000 Samples/s), Pegel ±0,01 dB, True-Peak −6,02 dBTP bei 1 kHz/0,5. 44,1→48 kHz bei 10 kHz: Pegel +0,3 dB (0,97-Grenze), keine hörbaren Spiegelbilder.
  - `renderExport` ist jetzt End-to-End testbar: 3 s Ton 44,1→48 kHz → **−14,00 LUFS**, TP −8,78 dBTP, 24-bit WAV korrekt geparst.
- Export-Ziel-Lautheit: −16 LUFS exakt getroffen; bei extremem Club-Ziel −8,5 LUFS aus reinem Kick-Material physikalisch begrenzt (Dokumentation im QA-Fail statt stillem Verfehlen).

### 5. Master-Versionen & Projektaudio: 50 % weniger RAM/Storage
- Neue Module `src/lib/masterVersions.ts` + `src/lib/storageCompaction.ts`.
- `MasterVersion.snapshot.channels` wird nach dem Rendern geleert; das Audio liegt als interleaved **16-bit-PCM** (`Int16Array`, exakt halbe Größe, ~96 dB SNR) in `storedAudio`.
- `activateMasterVersion` dekodiert bei Bedarf zurück (A/B funktioniert unverändert); Version-Limit 6→8 (Profilvergleich 8→10).
- IndexedDB-Projektaudio (`StoredAudio`): neues kompaktes Format `{ pcm, channelCount, length }`; **alte Projekte mit Float32-Kanälen bleiben lesbar** (`storedAudioChannels`).
- Roundtrip-Fehler < −88 dBFS (Test).

### 6. AudioWorklet statt deprecated ScriptProcessor
- Neuer `src/lib/audio/recorderWorklet.ts`: registriert einen Inline-`AudioWorkletProcessor` per Blob-URL (kein externer Asset-Pfad, Single-File-/Offline-tauglich) und fällt automatisch auf `ScriptProcessorNode` zurück, wenn `AudioWorklet` fehlt.
- `masterBus` (Party-Session-Recorder) und `creative` (Loop-Station) nutzen die neue gemeinsame Tap-Fassade `createRecorderTap`.

### 7. Offline-Prinzip wirklich eingehalten
- Google-Fonts-Links aus `index.html` entfernt – die App lädt **nichts** mehr aus dem Netz (kein Font-CDN, kein Tracking). System-Font-Stacks in `index.css` mit den bisherigen Fonts als erste Präferenz.
- Icons optimiert: `public/icon-512.png` 1.011.567 B (1254×1254 px) → **193.366 B (echte 512×512)**; neues `icon-192.png` 24.288 B. Werkzeug: `scripts/make_icons.py` (pure Python, ohne Libraries), Quelle `scripts/icon-source-1254.png`.
- Manifest/Head/SW aktualisiert (192er-Icon, korrekte Größen, SW-Cache-Version `indieaner-v2`).

### 8. Theme-Engine (vorheriger Durchlauf, hier dokumentiert)
- 10 Themes: Studio Konsole (Standard), Cyberpunk 2077, Neo-Tokyo Chrom, AKIRA, Ghost in the Shell (Cyberbrain), Section 9 (Tachikoma), DJ Booth, Synthwave '84, Matrix, Amber CRT.
- Effekte: Scanlines, Neon-Glow, Perspektiv-Gitter, Vignette, RGB-Glitch, CRT-Flimmern, Farb-Aura, Partikel (Staub/Regen/Hex/Sterne). Alle Endlos-Animationen aus bei `prefers-reduced-motion`.
- Auswahl: Header-Popover, Galerie in Einstellungen (Hover = Live-Vorschau), Schnellwahl im Welcome-Assistenten; persistiert in `AppSettings.theme`.
- ~90 hardcodierte dunkle Akzent-Utilities durch semantische Tokens ersetzt; Canvas-Diagramme und Live-Spektren lesen Farben live aus den Theme-Variablen.

### Tests
| Suite | Inhalt | Status |
|---|---|---|
| `audit_regressions.test.ts` (7) | K1 Stereo-LUFS, K2 True-Peak-Limiter, K4 Output-Gain, K5 Float-WAV, K6 Auto-Normalisierung + DC | ✅ |
| `p1_quality.test.ts` (7) | Kammerton-Ambiguität, 440↔415,3 Hz, Rauschen, BPM 100/120/128/140 | ✅ |
| `p1_storage_export.test.ts` (10) | Sinc-Resampling, renderExport End-to-End, PCM16-Roundtrip, A/B-Restore, Projektaudio, Offline-Check, Icon-Größen, Worker-Fallback | ✅ |
| `themes.test.ts` (7) | Token-Vollständigkeit, Kontrast ≥ 7:1, Persistenz, applyTheme-DOM, resolveTheme | ✅ |
| bestehende Suites (6 Dateien) | BS.1770, WAV, MICA, Tuning/Brainwave/DJ, Plattformen, Demo | ✅ |
| **Gesamt** | **10 Dateien / 102 Tests** | ✅ · `tsc` 0 Fehler · Build OK |

### Ehrlich offen (bewusst nicht umgesetzt) – *Stand Nachtrag 1; Abgleich mit Nachtrag 3 unten*
- ~~Limiter-Lookahead-Latenz (5,0 ms) wird im Render-Output nicht kompensiert~~ → **erledigt in Nachtrag 3**.
- Extremes Ziel −8,5 LUFS aus sehr dynamischem Material (Crest > 18 dB) ist mit 12 dB Limiter-Drive nicht erreichbar; die QA meldet weiterhin ehrlich FAIL statt still zu verfehlen (unverändert).
- ~~FLAC/MP3-Export~~ → **umgesetzt in Nachtrag 3** (FLAC/OGG/MP3); 4-Stem-Separation (KI-frei nicht möglich) und Multi-Channel-Cueing bleiben die dokumentierten P2-Grenzen.
- `scripts/icon-source-1254.png` (1 MB) ist nur Build-Quelle, nicht Teil des ausgelieferten `dist/` (unverändert).

---

## Nachtrag 2: Integration aus dem FREQUNZY Tune Tool (nur Sinnvolles)

Vergleich Root-App (`src/audio/*`, `src/App.tsx`, `usePlayer.ts`) gegen v4. Die DSP-Kernmodule der Root-App
(`pitchShift.ts`, `loudness.ts`, `detectPitch.ts`, `fft.ts`, `exportWav.ts`, `PLATFORM_PROFILES`) sind durchweg
schwächer oder dupliziert und wurden **nicht** übernommen. Portiert wurden ausschließlich fehlende Komfort-/
Stimmungsfunktionen:

### 1. Solfeggio-Zielstimmung (Note = Hz)
- `SOLFEGGIO_PRESETS` 174 · 285 · 396 · 417 · 528 · 639 · 741 · 852 · 963 Hz inkl. Ziel-Note (z. B. C5 = 528 Hz).
- Neue reine Funktionen in `tuning.ts`: `noteFreqAtA4`, `a4ForNoteFrequency`, `computePitchRatio` (Kammerton **oder** Solfeggio-Note, 12-TET exakt).
- Neuer Modus `masterTuningMode = "solfeggio"` + `masterSolfeggioHz/Note`; wirkt in Mastering Studio,
  Mastering Desk, Tuning-Seite, Master Control, Creative-Synth, Testton und im Mastering-Render (`TUNE-01`-Protokoll).
- UI: Solfeggio-Chips in Tuning & Mastering Studio (mit A4-Äquivalenzanzeige), Auswahl in Mastering Desk und Master Control.

### 2. Persistente Eigene-Hz-Historie
- `AppSettings.customHzList` (max. 12, neueste zuerst, Dedupe auf 0,01 Hz, defensives Sanitizing beim Laden).
- Store: `recordCustomHz`, `forgetCustomHz`, `applyCustomTargetHz` (380–480 Hz = Kammerton, 20–20000 Hz = Solfeggio-Ziel der gewählten Note).
- Chips mit Ein-Klick-Auswahl und Löschen in Tuning-Seite und Mastering Studio.

### 3. „Nächstes Raster"-Hinweis
- `nearestGridPreset(hz, maxDiffHz = 1,5)` ordnet den gemessenen Kammerton dem nächsten benannten Preset zu
  (Hz- und Cent-Abweichung, vorzeichenbehaftet). Anzeige in Tuning-Seite und Mastering Studio.

### 4. Zielstimmungs-Sync Tuning-Seite ↔ globaler Store
- Die Tuning-Seite hielt ihr Ziel bisher als lokalen `useState(432)` – unabhängig von `masterTargetHz`.
  Jetzt nutzt sie `effectiveTargetA4()` / `setTuningTargetA4()` / `setSolfeggioTarget()` / `applyCustomTargetHz()`;
  der Pitch-Modus wird in `masterPitchMode` gespiegelt. Kein Auseinanderlaufen mehr zwischen Tuning-Seite,
  Mastering Desk und Master Control.

### 5. Studio-Player: Loop, Spulen & Hörcheck
- `Player` (render.ts): `loop` (Ende → Anfang), `rate` (0.5–2.0, `playbackRate`, zeitsynchrone `currentTime()`-Berechnung),
  `setLoop`, `setRate`. Store: `toggleLoop`, `setPlaybackRate`, `toggleTuningAudition`.
- Transport: Loop-Button, ±2 s, Hörcheck-Badge mit „×"; Tastatur: `L` = Loop, `←/→` = 5 % spulen (nur Studio-Player, nicht bei DJ-Wiedergabe).
- Hörcheck: spielt die aktuelle Variante per Vari-Speed mit dem Pitch-Faktor der Zielstimmung ab – ohne zu rendern;
  klar beschriftet, dass das Tempo mitwandert und das gerenderte Mastering unberührt bleibt.

### 6. Live-Spektrum im Mastering Studio
- `LiveReactionPanel` (Echtzeit-FFT + Bass/Mitten/Höhen + Limiter-Status aus dem Unified Master Bus) zusätzlich
  kompakt unter dem Studio-Transport eingeblendet.

### Tests
| Suite | Inhalt | Status |
|---|---|---|
| `p2_tuning_integration.test.ts` (15) | Solfeggio-Presets & A4-Äquivalenz (443,99 Hz für C5 = 528 Hz), Pitch-Faktor für alle 9 Presets × 4 Kammertöne, Kammerton-Modus unverändert, nearestGridPreset (inkl. Grenzen), Hz-Historie (Dedupe/Limit/Sanitize/Persistenz), Store-Integration (Solfeggio, freier Kammerton, Hz-Historie, Loop, Hörcheck-Rate) | ✅ |
| **Gesamt** | **11 Dateien / 117 Tests** | ✅ · `tsc` 0 Fehler · Build OK (index 790,57 kB / 234,71 kB gzip + Worker 21,53 kB) |

### Bewusst nicht übernommen (Root-App)
- `pitchShift.ts` (Butterworth-Filtfilt + Catmull-Rom + 50-%-WSOLA) → v4 hat 64-Tap-Blackman-Harris-Sinc + stereo-synchronen WSOLA-Tempo-Lock.
- `loudness.ts` → v4 hat exaktes BS.1770-4-K-Filter, 4×-Polyphasen-Sinc-True-Peak, Lookahead-Limiter.
- `detectPitch.ts` / `fft.ts` → v4 `tuning.ts`/`analysis.ts` (16k-FFT, Parabel-Interpolation, Krumhansl + Ambiguitätsbehandlung).
- `exportWav.ts`, `PLATFORM_PROFILES` (7), `Gauge`/`Waveform`/`usePlayer` → in v4 gleichwertig oder umfangreicher vorhanden.
- Roots `1/2/3`-Tasten für Original/Vorschau/Ergebnis entfallen (in v4 belegen 1/2/3 die Profile).

---

## Nachtrag 3: Offene Punkte abgeschlossen (Export-Formate, ID3-Cover, MIDI, Kammerton-Presets)

### 1. Komprimierter Export: FLAC / OGG Vorbis / MP3
- Neu: `src/lib/audio/encodeExport.ts` – `encodeCompressed(channels, sampleRate, format, opts)` + `COMPRESSED_FORMATS`.
- **FLAC** (`@audio/encode-flac` 1.4.4, libFLAC): 16/24 Bit, Kompressionsstufe 5, blockweise (Chunk-Größe 32768), Header (`fLaC` + STREAMINFO, 42 B) wird **über** Offset 0 geschrieben – *Bugfix*: zuvor wurde `head()` per `unshift` vorangestellt (doppeltes `fLaC`, kaputter Stream); `head()` wird jetzt vor `free()` gelesen und in `bytes.set(head.subarray(0, len), 0)` geschrieben.
- **OGG Vorbis** (`@audio/encode-ogg` 1.3.2): VBR-Qualität −1…10 (Default 6).
- **MP3** (`@audio/encode-mp3` 2.0.2, LAME): Bitraten 64…320 kbps (Default 320), Info/Xing-Header über Offset 0; Quellen > 48 kHz werden zuvor explizit mit dem eigenen Sinc-Resampler auf 48 kHz gebracht (Hinweis im Export-Protokoll); optionaler ID3v2-Tag mit `APIC` (`meta.pictures`).
- **Lizenz:** `@audio/encode-mp3` enthält LAME (LGPL-2.0-or-later); unverändert, nur dynamisch per `import()` geladen, austauschbar. FLAC/OGG: MIT/BSD/Apache-2.0. Vollständig dokumentiert in `THIRD_PARTY_LICENSES.md` und `DEPENDENCY_AUDIT.md`.
- **Export-Idempotenz-Bugfix:** `renderExport()` begann mit `channels` direkt und mutierte die Aufrufer-Kanäle in-place (DC-Blocker + True-Peak-Safety). Ein zweiter Export desselben Masters veränderte das Audio (WAV vs. FLAC Δ ≈ 0,022 Peak). Jetzt: `let work: Float32Array[] = channels.map(c => new Float32Array(c))`. Ergebnis: WAV↔FLAC max. Δ = **1 LSB24** (reine TPDF-Dither-Differenz), drei Exporte hintereinander bitgleich. Abgesichert durch `Export-Idempotenz`-Tests.
- **Head-Read vor Free:** `head()` wird vor `enc.free()` abgefragt (sonst leerer/ungültiger Header).

### 2. ID3-`APIC`-Cover & erweiterte Metadaten
- `parseBasicMetadata()` liest ID3v2.3/2.4 (syncsafe Größen, UTF-16-BOM, Latin-1/UTF-8) und dekodiert `APIC`-Frames: Front-Cover (Typ 3) bevorzugt, MIME- und Magic-Byte-Validierung (PNG/JPEG), Ausgabe als `data:`-URL; ungültige Bilddaten werden ignoriert.
- Mastering Studio zeigt das Cover (`img alt="Cover aus ID3-Tag"`) samt Interpret/Album/Genre/Jahr.
- DJ-Playlist (Bibliotheksansicht) rendert das Cover in der Track-Tabelle (`img alt="Cover"`).

### 3. Web MIDI: CC & Pitch-Bend (ohne Bibliothek)
- `creative.ts`: `applyMidiCC(cc, value)` – CC 1/7 (Lautstärke-Skalierung), CC 64 (Sustain-Pedal mit gehaltenen Noten), CC 120/123 (All Sound/Notes Off); `applyMidiPitchBend(14-bit)` → ±2 Halbtöne (`noteFreqWithBend`).
- `CreativeMode.tsx`: MIDI-Handler wertet `0xB0` (CC), `0xE0` (Pitch-Bend, 14 Bit little-endian) und Noten aus; Button-Tooltip listet die unterstützten Nachrichten.

### 4. Kammerton-Presets erweitert
- `TUNING_PRESETS` von 6 auf **9** Presets: neu 421,6 Hz (Klassik/Mozart), 430,54 Hz (Scientific Pitch, C4 = 256 Hz), 435 Hz (Diapason normal 1859); jedes Preset mit `desc` (Kurzbeschreibung) und Cent-Abweichung; Tests auf eindeutige IDs und vorhandene Beschreibungen.

### 5. Limiter-Latenz-Kompensation
- `limiterLatencySamples()` liefert die Delayline-Länge (Lookahead, z. B. 5 ms @ 44,1 kHz = 221 Samples); `runMastering()` kompensiert sie, sodass Ausgabelänge == Quelllänge und ein Impuls samplegenau an gleicher Position bleibt (`processLimiter` selbst bleibt unverändert dokumentiert).

### 6. Canvas-Farbauflösung (Bugfix)
- Canvas 2D wirft bei `var(--color-…)` / `color-mix(in oklab, …)` (`addColorStop`-SyntaxError). Neu: `src/ui/canvasColor.ts` (`resolveCanvasColor`, `withAlpha`), genutzt in `canvas.tsx` und `TuningBrainwave.tsx`.

### 7. Service Worker & Build
- `public/sw.js`: Cache-Name auf `indieaner-v3` erhöht (alte Caches werden beim Activate gelöscht) → Nutzer erhalten die neue App-Shell.

### Tests & Verifikation
| Prüfung | Inhalt | Status |
|---|---|---|
| `p3_open_points.test.ts` (20) | Limiter-Latenz (4), Auto-Normalisierung Club-Ziel (2), FLAC/OGG/MP3-Export inkl. Header/Länge/Rate/Resample (5), Export-Idempotenz (2), ID3-`APIC` (2), Kammerton-Presets (1), Web MIDI CC/Pitch-Bend (2), Canvas-Farben (2) | ✅ |
| **Gesamt** | **12 Dateien / 137 Tests** · `tsc --noEmit` 0 Fehler · `npm run build` OK (index 1,86 MB / 637 kB gzip) | ✅ |
| **E2E (Headless-Chromium 158, `playwright-core`)** | **29/29 Prüfungen** gegen laufende App: Start, Pro-Seiten (Mastering, Tuning, Plattform, DJ-Mixdown, Analyse …), Workspaces Party/Creative/DJ, WAV-Import + Mastering + Export WAV/FLAC/OGG/MP3 (alle 6,0 s, 44,1 kHz Stereo), MP3-mit-Cover-Import → Cover im Studio und in DJ-Playlist, keine JS-Fehler | ✅ |
| **Externe Datei-Verifikation (`soundfile`)** | FLAC `PCM_24` gültig, OGG `VORBIS`, MP3 `MPEG_LAYER_III`, WAV `PCM_24`; WAV↔FLAC max. Δ = 1,19e-7 (1 LSB24); WAV↔OGG −34,1 dB RMS (corr 0,9998); WAV↔MP3 −39,3 dB RMS (corr 0,99993) | ✅ |

### Weiterhin offen (dokumentierte Grenzen, keine Attrappen)
- 4-Stem-Separation (KI-frei nicht möglich; Alternative: 3-Band-EQ-Kills).
- Multi-Channel-Cueing / ASIO / JACK (Browser-Limit; Einzelausgang via `setSinkId`).
- MIDI-Jogwheel-/Fader-XML-Lernmodus + Mapping-Persistenz.
- Extremes Club-Ziel −8,5 LUFS bei Crest > 18 dB bleibt ehrlich als „nicht erreichbar“ gemeldet.
