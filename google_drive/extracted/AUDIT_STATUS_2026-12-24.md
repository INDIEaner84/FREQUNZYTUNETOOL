# AUDIT · MUSCAL / Indieaner Mastering Studio — Stand 2026-12-24

Geprüft wurde die App, die auf **Port 5174** läuft (`google_drive/extracted`).
Alle Angaben sind in diesem Workspace tatsächlich gemessen, nicht aus den Berichten abgeschrieben.

---

## 1. Kurzfassung

| Frage | Antwort |
|---|---|
| Läuft die App? | **Ja.** Dev-Server antwortet mit HTTP 200, App rendert (jsdom-Boot-Test grün), Produktions-Build erfolgreich. |
| Typecheck | **0 Fehler** (`tsc --noEmit`) |
| Tests | **383 Tests / 41 Dateien — alle grün** (Stand 2026-12-26, Laufzeit ~97 s) |
| Produktions-Build | **OK** — `dist/index.html` **1.353,20 kB (gzip 484,14 kB)**, Single-File inkl. Schriften |
| Mutationen / i18n | **42/42 getötet** · **952/952 (100 %)** übersetzt |
| Übergabe an die nächste Session | **[`HANDOVER_2026-12-26.md`](HANDOVER_2026-12-26.md)** – Stand, Prüfbefehle, Landkarte, Fallstricke |
| Umfang | **36.682 Zeilen** TypeScript/TSX in `src/` (Stand 2026-12-26) |
| Reifegrad | Feature-seitig weit fortgeschritten; **alle P1- und P3-Punkte des ersten Durchgangs sind umgesetzt** (siehe § 6). Dauerhaft offen bleiben nur die inhaltlich bewusst ausgeschlossenen P2-Punkte. |

---

## 2. Was ist da (implementiert)

### 2.1 Struktur
- **11 Seiten-Routen**: `studio`, `analyse`, `musik`, `tuning`, `mastering`, `referenz`, `playlist`, `presets`, `projekte`, `einstellungen`, `hilfe`
- **14 Page-Module**, **20 UI-Komponenten**, **18 Audio/DSP-Module**, **9 Lib-Module**
- **5 Workspaces** (MUSIK · CREATIVE · DJ MIX · PRO · JAM) + persistenter Bottom-Player
- **6 Themes** inkl. Precision Light, `prefers-reduced-motion` respektiert

### 2.2 DSP / Audio (vollständig, deterministisch, KI-frei)
- BS.1770-4 / EBU R128 Loudness, 4× True-Peak, Lookahead-Brickwall-Limiter
- EQ, Kompressor, Transient, M/S-Stereo — **echte, umsortierbare Signalkette** (`rackOrder` wirkt real)
- 432-Hz-Präzisions-Pitching: 64-Tap-Sinc & WSOLA
- WAV-Codec: PCM 16/24/32-bit, Float 32/64 lesen; Schreiben 16/24-bit mit TPDF-Dither + 32-bit Float
- BPM-/Key-/Chroma-Analyse (MICA), Demo-Track-Generator
- Plattformprofile: Spotify, Apple Music, YouTube, Amazon, Tidal, Deezer, SoundCloud, Club/DJ, CD, Podcast, Vinyl + Custom

### 2.3 Bedienoberflächen
- Player mit Stereo-VU, Live-432-Schalter, Auto-DJ, Sleep-Timer, Mono-Check, Media Session API
- DJ: Dual-Deck, 7 Mix-Persönlichkeiten, 4 Dramaturgie-Bögen, 8 Übergänge, Camelot, Cue-Sheet-Export
- Creative: 4-Slot-Loop-Station, Keyboard + Web MIDI (Noten), Skalen/Akkord-Pads, Metronom, Frequency Playground
- Jam-Machine, Mastering Desk, StereoLab, Goniometer, STFT-Wasserfall, StudioMonitor (echte Laufzeitwerte)
- Help-Center mit 3 Erklärungsebenen, Parameter-Schema (0 Lücken), Handbuch-Export als `.md`, Lernmodus
- Lokale Persistenz (`localStorage`), Sprachsuche regelbasiert statt LLM
- PWA: Manifest + Service Worker (Offline-Shell), Icons, Theme-Color

---

## 3. Was ist offen

### P1 — vor Veröffentlichung relevant

| # | Punkt | Befund | Aufwand |
|---|---|---|---|
| 1 | **Kritische Vite-Lücke** | `vite@7.3.7` gepinnt → `npm audit`: **critical**, GHSA-p4f5-76q4-ffq7 (Dev-Server-RCE). Root-Projekt nutzt bereits 7.3.8. Betrifft nur den Dev-Server, **nicht** das gebaute Bundle. | ✅ **behoben** — `vite@7.3.8`, `npm audit` → 0 Schwachstellen |
| 2 | **Kein ErrorBoundary** | `App.tsx`/`main.tsx` enthalten keinen Error Boundary (nur der Test erwähnt ihn). Ein Renderfehler = weiße Seite ohne Meldung. | ✅ **behoben** — `src/ui/ErrorBoundary.tsx`, eingehängt in `main.tsx` |
| 3 | **Stripe-Link leer** | `STRIPE_PAYMENT_LINK = ""` → Kauf-Button erscheint nicht, Pro-Lizenz technisch fertig (ECDSA P-256, offline verifizierbar), aber nicht verkaufbar. | ✅ **konfigurierbar** — `VITE_STRIPE_PAYMENT_LINK` / `.env`; Link selbst muss im Stripe-Konto angelegt werden (externe Voraussetzung) |
| 4 | **Google-Drive-Sync braucht manuelle Client-ID** | `driveSync.ts` liest die ID aus `localStorage`; ohne Eintrag wirft jede Sync-Aktion „Keine Google Client-ID konfiguriert“. Kein OAuth-Setup im Repo. | ✅ **behoben** — `VITE_GOOGLE_CLIENT_ID` als Default-Fallback, UI-Eingabe bleibt |
| 5 | **CI deckt das Studio nicht ab** | `.github/workflows/ci.yml` testet/baut nur das Root-Projekt (FREQUNZY). `google_drive/extracted` hat **keine** CI-Prüfung — Regressionen dort fallen nicht auf. | ✅ **behoben** — Job `verify-studio` (Typecheck, Tests, Build, Audit) |
| 6 | **`package.json` unproduktiv** | Name `react-vite-tailwind`, Version `0.0.0`, kein Lizenzfeld, keine Scripts für Typecheck/Test. | ✅ **behoben** — `indieaner-mastering-studio@1.0.0`, Lizenzfeld, `typecheck`/`test`/`build` |

### P2 — funktional bewusst offen (in den Projektberichten dokumentiert)

| # | Punkt | Warum offen |
|---|---|---|
| 7a | **FLAC-Export** | ✅ **umgesetzt** — eigener, spezifikationskonformer FLAC-Encoder (`src/lib/audio/flac.ts`, RFC 9639) ohne Fremdbibliothek: 16/24-bit, Mono/Stereo, beliebige Sampleraten, Fixed-Prädiktor + Rice, CRC-8/CRC-16. **Bit-genau gegen libFLAC/libsndfile verifiziert** (10 Testfälle, `tools/verify-flac.py`). Im Export-Panel als Standardformat wählbar. |
| 7b | **MP3-Export** | ✅ **optional umgesetzt** — Browser können kein MP3 kodieren (`AudioEncoder.isConfigSupported({codec:"mp3"})` = `false`, MDN „Codec selection“), daher LAME (**LGPL-2.1**) als Opt-in: `node tools/fetch-lame.mjs` → `public/vendor/lame.min.js` (gitignored), dynamischer Laufzeit-Import, MP3-Eintrag nur bei installierter Datei sichtbar. **Kein LGPL-Code in Repo/Bundle**, Lizenztext via `LICENSE-lame.txt`. 320 kbit/s, Mono/Stereo ≤ 48 kHz, sonst WAV-Fallback mit Hinweis. Extern gegen libsndfile geprüft (Länge, Samplerate, Tonhöhen). |
| 8a | **Neuronale Stem-Separation** | ⬜ **bleibt offen** — widerspricht der KI-freien Grundregel. |
| 8b | **Band-/Center-Stems als Export** | ✅ **umgesetzt** — `src/lib/audio/stems.ts`: drei Bänder über Linkwitz-Riley 4. Ordnung (Crossover 180 Hz / 4 kHz) plus M/S-Zerlegung (Phantommitte / Seiten); Export als einzelne 24-bit-WAVs im Studio-Export. Ehrlich benannt: im selben Band liegende Instrumente bleiben zusammen, das ist Physik, keine Attrappe. Tests: `stems.test.ts` (9) prüfen messbar, wohin 50 Hz/1 kHz/10 kHz wandern und dass Center/Side korrekt getrennt werden. |
| 9 | **Mehrspur-DAW-Timeline** | Bewusst zugunsten Loop-Station + Mix-Editor zurückgestellt. |
| 10c | **Split-Cue, Latenz-Anzeige, Drift-Messung** | ✅ **umgesetzt** — `src/lib/audio/latency.ts` (Roundtrip aus `baseLatency`/`outputLatency`, Bewertung nach Live-Tauglichkeit), Split-Cue über `ChannelMergerNode` in `masterBus.setSplitCue()` (Master links, Cue rechts, ehrlich als Notbehelf benannt), Drift-Messung der beiden AudioContexts in ppm inkl. Bewertung. Direct-Monitoring-Hinweis in den Einstellungen. |
| 10a | **Dual-Output-Kopfhörer-Cueing** | ✅ **umgesetzt** — `src/lib/audio/outputs.ts` (`CueRouter`): zweiter `AudioContext` mit eigenem Ausgabegerät, Brücke per `MediaStreamAudioDestinationNode` → `MediaStreamAudioSourceNode`. Im Live-DJ greift der Cue-Bus **pre-fader** ab (`cueSend` hinter dem Deck-EQ, vor dem Fader), CUE-Taste je Deck, Gerätewahl + Cue-Lautstärke in den Einstellungen. Fehlt `setSinkId` (z. B. Safari), sagt die UI es mit Begründung statt still zu scheitern. |
| 10b | **ASIO / CoreAudio / JACK** | ⬜ **bleibt offen (echtes Browser-Limit)** — native Treiber sind aus dem Browser nicht adressierbar. **Korrektur der früheren Formulierung:** ein Electron-/Tauri-Wrapper allein genügt nicht (gleicher Audio-Stack), es bräuchte ein eigenes natives Backend. Machbarkeit, Aufwand (MVP 49–71 PT), Lizenzlage (ASIO-Dual-Lizenz, VST3 seit 2025 MIT) und Go/No-Go-Kriterien: `NATIVE_AUDIO_FEASIBILITY.md`. Keine Attrappe. |
| 11 | **MIDI-CC-/Jogwheel-Mapping** | ✅ **umgesetzt (CC)** — `src/lib/audio/midiCc.ts`: `parseMidiMessage()` (Note-On/Off, CC, 14-Bit-Pitch-Bend), Zuordnungstabelle mit **Learn-Modus**, 1:1-Bindung (CC ↔ Ziel), Persistenz in `localStorage`. Ziele: Synth-Lautstärke, Filter-Cutoff, Filter-Resonanz, Tempo. Cutoff/Resonanz sind echte Synth-Parameter (`creative.ts`), Pitch-Bend wirkt auf klingende Stimmen. **Jogwheel/NRPN/RPN/MPE: bewusst nicht** (im Code dokumentiert). |
| 12 | **ID3-`APIC`-Cover-Dekodierung** | ✅ **umgesetzt** — `src/lib/audio/id3.ts`: eigener Parser für ID3v2.2 `PIC` und v2.3/2.4 `APIC`, Textframes (UTF-8/UTF-16/ISO-8859-1), erweiterter Header, synchsafe Größen, 8-MB-Limit, Format-Erkennung über Magic Bytes. Cover wird beim Import als Blob-URL an den Track gehängt (`PlaylistTrack.coverUrl`) und in `CoverArt`/`MiniDisc` **vor** dem generierten Canvas-Cover gezeichnet. Nicht unterstützt (dokumentiert): ID3v1, Unsynchronisation, komprimierte/verschlüsselte Frames. |

### P3 — Feinschliff / Betrieb

| # | Punkt | Befund |
|---|---|---|
| 13 | **Fonts von Google-CDN** | `index.html` lädt Unbounded/Instrument Sans/JetBrains Mono von `fonts.googleapis.com` — im Widerspruch zu „100 % offline“. Ohne Netz greifen Fallback-Fonts; im Sandbox-Preview kommen sie gar nicht an. Self-Hosting würde die Aussage echt machen. <br>✅ **behoben** — lokale Bündelung via `@fontsource-variable` in `src/fonts.css` (Latin-Subset, OFL 1.1), kein CDN-Request mehr. |
| 14 | **Service-Worker-Update-Strategie** | Navigation läuft `cache-first` gegen `CACHE = "indieaner-v2"`; kein `updatefound`-Handling, keine Update-Meldung → Nutzer können auf einer alten Version hängen bleiben. <br>✅ **behoben** — `sw.js` v3: Navigation network-first, `SKIP_WAITING`, Update-Hinweis `src/ui/UpdateNotice.tsx`. |
| 15 | **PWA-Icons** | `icon-512.png` ist real **1254×1254** und **1 MB**; im Manifest steht `sizes: "1254x1254"`. Es fehlt ein sauberer 192/512-Satz (Lighthouse-/Install-Warnungen). <br>✅ **behoben** — 192×192, 512×512 und maskable 512×512 erzeugt, Manifest + `apple-touch-icon` korrigiert. |
| 16 | **Nur Deutsch** | Keine i18n-Schicht; alle Strings hart im Code. <br>⬜ **bewusst offen** — mehrsprachige Oberfläche wäre ein eigenes Projekt (im README dokumentiert). |
| 17a | **UI-Render-Smoke-Test** | ✅ **ergänzt** — `pages.render.test.ts` mountet Einstellungen und Creative Mode in jsdom und prüft, dass die neuen Blöcke (Latenz, Split-Cue, MIDI-CC) tatsächlich im DOM landen. Der reine Boot-Test deckte nur die Startseite ab. |
| 17 | **Testabdeckung** | 164 Tests sind stark bei DSP/Regeln/Lizenz, dünn bei echten UI-Interaktionen (nur Boot- und Theme-Tests). <br>✅ **verbessert** — 171 Tests inkl. `productization.test.ts` (7 Wächter: Fonts, Icons, SW-Update, ErrorBoundary, Metadaten, Env-Konfiguration). |
| 18 | **Kein Deployment** | Kein Hosting-/Release-Workflow, keine Domain, keine Versionspflege des Studio-Builds. <br>✅ **behoben** — `.github/workflows/deploy-studio.yml` (GitHub Pages; setzt „Pages → Source: GitHub Actions“ voraus) + `base: "./"`-Build. |
| 19 | **jsdom-Canvas-Warnungen** | Tests melden „`getContext()` not implemented“ (nur Testumgebung, keine App-Fehler). <br>✅ **behoben** — no-op-2D-Kontext im Boot-Test, Testausgabe warnungsfrei. |

---

## 4. Messprotokoll (Reproduktion)

Erster Durchgang, historischer Lauf (2026-12-24; aktueller Stand: §4d/§4e und
[`HANDOVER_2026-12-26.md`](HANDOVER_2026-12-26.md)):

```bash
cd google_drive/extracted
npm run typecheck              # 0 Fehler
npm test                       # 25 Dateien, 235 Tests, alle grün (warningfrei)
npm run build                  # dist/index.html 1.305,24 kB (gzip 468,95 kB)
npm audit --audit-level=low    # 0 Schwachstellen
curl -I http://localhost:5174/ # HTTP 200
```

Vorher/Nachher in den Kerngrößen:

| Größe | vorher | nachher |
|---|---|---|
| Tests | 164 | **235** |
| `npm audit` | 1 critical | **0** |
| Externe Netz-Requests beim Start | Google-Fonts-CDN (2 Hosts) | **keine** |
| Bundle (gzip) | 285 kB | 462 kB (+177 kB = lokal gebündelte Schriften, i18n, ID3-Parser, Cue-Routing) |

---

## 4a. FLAC-Encoder: Nachweis statt Behauptung

| Prüfung | Ergebnis |
|---|---|
| libFLAC (WASM-Build, `@wasm-audio-decoders/flac`) | alle Testdateien fehlerfrei dekodiert, korrekte Länge/Samplerate/Kanäle |
| libsndfile 1.2.2 (Referenzdecoder) | **bit-genau** identisch zu den quantisierten Eingangssamples bei 16/24-bit, Mono/Stereo, 44,1/48/96/37,8 kHz, Stille, Rauschen, 20 s Stereo |
| Dateigröße | tonal ca. **−80 %** gegenüber 24-bit-PCM; bei reinem Rauschen **+29 %** (Fix-Prädiktor-Limit) → App warnt im Toast |
| Rechenzeit 5 min Stereo 24-bit | 2,7 s (vor Optimierung 24 s), im Export asynchron mit Fortschrittsanzeige |
| Fehler, die der Gegencheck aufgedeckt hat | invertierte Unary-Kodierung (FLAC nutzt *q* Nullen + 1), krumme Blockgrößen (2816 → falscher Standardcode), unvollständige STREAMINFO-Min/Max-Blockgröße. Alle drei behoben – ohne libFLAC-Gegencheck wären die Dateien für echte Player unlesbar gewesen. |

## 4b. Bewusst offen – und warum (Stand nach diesem Durchgang)

| Punkt | Status | Begründung |
|---|---|---|
| Neuronale Stem-Separation | ⬜ offen | Widerspricht der KI-freien Grundregel. Praktischer Ersatz ist umgesetzt: Band-/Center-Stem-Export (`stems.ts`) + 3-Band-Kills je Deck. |
| Mehrspur-DAW-Timeline | ⬜ offen | Loop-Station + Mix-Editor decken den Workflow; eine Timeline wäre ein eigenes Produkt. |
| ASIO / CoreAudio / JACK | ⬜ offen | Native Treiber im Browser nicht erreichbar; Wrapper allein genügt nicht (siehe `NATIVE_AUDIO_FEASIBILITY.md`). Deshalb keine Attrappe, sondern dokumentiert. |
| Jogwheel / NRPN / RPN / MPE | ⬜ offen | Web MIDI liefert die Daten, aber ohne echte Controller-Hardware nicht verifizierbar → nur dokumentierte CC-Unterstützung. |
| ID3v1, Unsynchronisation, komprimierte Frames | ⬜ offen | Selten in der Praxis; der Parser ignoriert sie bewusst statt zu raten. |

## 4c. Mastering-Audit 2026-12-24 (Reparatur A/B/C/D)

Architektur-Audit und funktionale Reparatur von Musikbibliothek, Loudness/
Übersteuerung und Mastering-Einstellungen. Details, Befunde und Nachweise:
[`MASTERING_AUDIT_2026-12-24.md`](MASTERING_AUDIT_2026-12-24.md).

Kurz: gemeinsame **Asset-ID** Bibliothek ↔ Studio/Mastering (Analyse-Cache, kein
Re-Import, Original unverändert, Master-Status am Titel); **Neutral ist jetzt
signalneutral**; Regel-Engine verstärkt nur mit Freigabe; Auto-Normalisierung
standardmäßig **aus** und nur im Rendering (nicht mehr in der Kette); Export-
Normalisierung als eigener Schalter; Clipping-/True-Peak-Meldung sichtbar;
Mastering-Zustand wird persistiert und ist auf definierte Defaults rücksetzbar.

Nachgezogen: **End-to-End-Härtung** (echte Store-Pipeline inkl. Fehlerpfade und
simuliertem Neustart, `src/lib/__tests__/mastering.e2e.test.ts`) und
**Mutationstest** der reparierten Logik (`tools/mutation-check.mjs`,
`MUTATION_REPORT.md`, 19/19 getötet). Zusätzlicher Schalter `autoGain`
(Regel-Engine darf Pegel anheben, Standard aus) trennt Engine-Gain und
Render-Normalisierung.

Messstand danach: `tsc` 0 · **281 Tests / 31 Dateien** grün (davon 9 E2E) ·
Mutationen **19/19 (100 %)** · i18n **909 / 909 (100 %)** · Build
`dist/index.html` 1.321,21 kB (gzip 474,18 kB) · CI-Gate erweitert
(E2E, Mutation, i18n) · `npm run verify` = alles in einem Lauf.

---

## 4d. E2E- & Verdrahtungstests (2026-12-26)

Auftrag: „alles end to end testen und verdrahten“ – nicht nur einzelne
Funktionen, sondern der Weg **Bedienelement → Store-Aktion → Zustand/Persistenz**.

| Datei | Tests | Was sie beweisen |
|---|---|---|
| `src/lib/__tests__/persistence.e2e.test.ts` | 6 | Projekt-Roundtrip **mit** Audio (gleicher Titel, gleiche Samplerate, gleiche Kanal-Länge, gleicher LUFS) und **ohne** Audio (Einstellungen kommen zurück, Warnung erscheint), Projekt löschen, Preset speichern → löschen → aus JSON importieren (inkl. Profil/Intensität und Fehlerpfad bei kaputtem JSON), Party-Session speichern → wiederherstellen (Position > 10 s) → löschen |
| `src/lib/__tests__/uiWiring.test.ts` | 25 | alle 14 Seiten rendern mit echten Store-Daten; Klick-Matrix ändert nachweislich den Store (Auto-DJ, Auto-Normalisierung, Mono-Check an/aus, Theme-Karte, Preset speichern, Projekt speichern in IndexedDB, Aufnahme starten/stoppen, Analysebericht-Download); Workspace-Tabs (MUSIK/DJ MIX/PRO) und Pro-Sidebar navigieren; Track und Playlist überleben den Wechsel |
| `src/lib/__tests__/support/domHarness.ts` | – | **eine** gemeinsame jsdom-Konfiguration (Canvas ohne Kontext, `ResizeObserver`/`matchMedia`-Stubs, Download-Protokoll über `<a download>`, `FakeAudioContext`) – `pages.render.test.ts` nutzt sie jetzt statt eines eigenen Bootstraps |
| `src/lib/__tests__/pages.render.test.ts` | 2 | auf den gemeinsamen Harness umgestellt (vorher ~140 Zeilen doppelter Bootstrap) |

Mutationsprüfung um vier Persistenz-Mutanten erweitert (jetzt **33/33 getötet**):
`PROJECT-AUDIO-DROP`, `PROJECT-OPEN-NOAUDIO`, `PRESET-IMPORT-DROP`,
`SESSION-POS-RESET` – jeder wird von `persistence.e2e.test.ts` rot.

Dabei gefundene und behobene echte Lücke: zwei Bedienelemente zeigten im
EN-Modus weiter deutschen Text, weil sie nicht durch `tr()` liefen
(„Alle lokalen Daten löschen“ in `Projects.tsx`, „Mix aufnehmen“ in
`PartyMode.tsx`). Beide gewrappt, `src/i18n/en.ts` ergänzt → 952/952.

Grenzen (ehrlich): jsdom, **kein** echter Browser, **keine** Audio-Hardware,
kein Pixel-/Layout-Test. IndexedDB ist `fake-indexeddb`, `localStorage` ein
In-Memory-Objekt; die Persistenz-Semantik (structured clone, Transaktionen) wird
nachgebildet, die Browser-Implementierung selbst nicht geprüft.

Messstand danach: `tsc` 0 · **370 Tests / 40 Dateien** grün · Mutationen
**33/33 (100 %)** · i18n **952 / 952 (100 %)** · Build
`dist/index.html` 1.350,17 kB (gzip 483,23 kB) · `npm run verify` grün.

---

## 4e. Bugjagd 2026-12-26 (9 Befunde, alle behoben)

Systematische Suche nach Fehlern in Speicher-, Tastatur- und Tuning-Pfaden.
Jeder Befund wurde erst reproduziert (Probe-Test), dann behoben und durch einen
Regressionstest plus Mutation abgesichert.

| # | Symptom (vorher) | Ursache | Fix | Test |
|---|---|---|---|---|
| 1 | „Preset speichern“ warf `TypeError: state.presets is not iterable` | `loadPresets()` gab jedes JSON zurück, auch ein Objekt | `sanitizePresetEntries()` (Array + ladbare Kette) | `storageRobustness.test.ts` |
| 2 | Klick auf ein Preset warf `SyntaxError`; bei `[]` wurde die Mastering-Kette zu einem Array | `loadPreset()` parste ungeprüft | `parsePresetSettings()` + `sanitizeChain`, Toast bei Defekt | `storageRobustness.test.ts` |
| 3 | Preset-Import übernahm unladbare Einträge | Import prüfte nur „ist ein String“ | Import filtert über `parsePresetSettings`, meldet übersprungene | `storageRobustness.test.ts` |
| 4 | `ceilingDb: 42` / `targetLufs: "laut"` aus dem Speicher liefen bis in Limiter und Export | `loadSettings()` prüfte nur Theme/Profil | `clampNum`/Aufzählungsprüfung für alle Zahlen und Enums (inkl. `masterTargetHz` 380–480) | `storageRobustness.test.ts` |
| 5 | „Alle lokalen Daten löschen“ ließ gespeicherte Jams stehen | `idb.clearAll()` löschte nur `projects`/`audio`/`sessions` | `jams` wird mitgelöscht | `storageRobustness.test.ts` |
| 6 | Nach `{}` in den Mix-Präferenzen wurde `avgSec` zu `NaN`, `topUserTransition()` warf `Object.entries(undefined)` | `loadUserMixPrefs()` ohne Strukturprüfung | Zähler/Summen validiert, Fallback 8 s | `storageRobustness.test.ts` |
| 7 | Projekt mit unbekanntem Profil ließ `buildChain()` mit `PROFILES[profile] === undefined` abstürzen | `openProject()` castete `proj.profile as ProfileId` | `isProfileId()` + Intensität geklemmt | `storageRobustness.test.ts` |
| 8 | Leertaste auf einem fokussierten Knopf/Tab schaltete die Wiedergabe bzw. öffnete das Glossar statt den Knopf zu aktivieren | globaler Shortcut **und** die `Term`-Hülle riefen `preventDefault` | Shortcut überspringt interaktive Ziele, `Term` reagiert nur bei eigenem Fokus | `uiWiring.test.ts` |
| 9 | Nach Eingabe von z. B. −440 Hz wurde auf 0,5× geklemmt, das Etikett behauptete aber „432 Hz“ | `applyTrackTuning()` ohne Bereichsprüfung | Prüfung 380–480 Hz mit Hinweis, kein Render | `workflows.e2e.test.ts` |

Mutationen dafür ergänzt (33 → **42**), alle getötet: `PRESET-LOAD-UNCHECKED`,
`PRESET-PARSE-LOOSE`, `SETTINGS-NOCLAMP`, `CLEARALL-JAMS`, `MIXPREFS-UNCHECKED`,
`PROJECT-PROFILE-UNCHECKED`, `TUNING-RANGE`, `SPACE-BUTTON-STEAL`,
`TERM-SWALLOWS-CHILD`.

Messstand danach: `tsc` 0 · **383 Tests / 41 Dateien** grün · Mutationen
**42/42 (100 %)** · i18n **952 / 952** · Build `dist/index.html` 1.353,20 kB
(gzip 484,14 kB) · `npm run verify` grün.

Übergabe für die nächste Session (Stand, Prüfbefehle, Landkarte, offene Punkte,
Fallstricke): [`HANDOVER_2026-12-26.md`](HANDOVER_2026-12-26.md).

Nicht behoben, weil bewusst so: `.sort()` auf der Bibliothek mutiert keine
Store-Daten (nur Kopien), und die verbleibenden `catch {}`-Stellen schlucken
nur optionale Pfade (Analyse, Cover-Bild, Speicher-Voll).

---

## 5. Was jetzt noch zu tun ist (externe Schritte, kein Code)

| Schritt | Wo | Wirkung |
|---|---|---|
| Stripe Payment Link anlegen und als `VITE_STRIPE_PAYMENT_LINK` setzen | Stripe-Dashboard + `.env` | Kauf-Button erscheint, Pro-Lizenz wird verkäuflich |
| Google-OAuth-Client-ID (Typ „Webanwendung“) erstellen, Herkunft der Live-URL eintragen, als `VITE_GOOGLE_CLIENT_ID` setzen | Google Cloud Console + `.env` | Drive-Sync ohne manuelle Eingabe nutzbar |
| GitHub Pages aktivieren (Settings → Pages → Source: „GitHub Actions“) | Repository-Einstellungen | `deploy-studio.yml` veröffentlicht die PWA |
| Optional: Mehrsprachigkeit (i18n) | ✅ **umgesetzt** | Oberfläche vollständig DE/EN (14 Seiten, Glossar, Hilfe-Ebenen), Umschalter im Header, Wächter-Test + Coverage-Tool |

## 6. Umsetzungsprotokoll dieses Durchgangs

| Datei | Änderung |
|---|---|
| `package.json` | Produktname/-version/Lizenz, `typecheck`/`test`/`build`-Scripts, `vite@7.3.8`, Font-Pakete |
| `src/ui/ErrorBoundary.tsx` | **neu** — globaler Error Boundary mit lesbarer Fehlermeldung, Reset und Reload |
| `src/main.tsx` | ErrorBoundary eingehängt; SW-Registrierung mit `updatefound`-Erkennung |
| `src/ui/UpdateNotice.tsx` | **neu** — Hinweis „Neue Version verfügbar“ mit `SKIP_WAITING` + einmaligem Reload |
| `public/sw.js` | v3: Navigation network-first, `SKIP_WAITING`-Nachricht, externen Rhost-Filter entfernt, Icon-Shell |
| `src/fonts.css` | **neu** — lokale `@font-face`-Deklarationen (Latin-Subset, `@fontsource-variable`) |
| `src/index.css`, `src/theme-tokens.css` | Font-Stacks auf lokal gebündelte Familien, CDN-Importe entfernt |
| `index.html` | Google-Fonts-Links entfernt, Icon-/Apple-Touch-Verweise korrigiert |
| `public/manifest.webmanifest` | echte Icon-Größen 192/512 + maskable |
| `public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | **neu/ersetzt** — korrekt skalierte PNGs (vorher 1254×1254 als „512“ deklariert) |
| `src/lib/licensing.ts`, `src/lib/driveSync.ts` | `VITE_STRIPE_PAYMENT_LINK` / `VITE_GOOGLE_CLIENT_ID` als Default |
| `src/vite-env.d.ts`, `.env.example`, `.gitignore` | **neu** — dokumentierte Env-Typen, Vorlage ohne Secrets, Ignore für `dist`/`.env` |
| `vite.config.ts` | Dev-/Preview-Host `0.0.0.0:5174` mit `allowedHosts` (ersetzt die temporäre Preview-Konfig) |
| `.github/workflows/ci.yml` | Job `verify-studio` (Typecheck, Tests, Build, Audit) |
| `.github/workflows/deploy-studio.yml` | **neu** — GitHub-Pages-Deployment des Studio-Builds |
| `src/lib/__tests__/productization.test.ts` | **neu** — 7 Regressionstests für genau diese Punkte |
| `src/lib/__tests__/boot.test.ts` | Canvas-Stub gegen jsdom-Warnrauschen |
| `README.md`, `THIRD_PARTY_LICENSES.md`, `DEPENDENCY_AUDIT.md` | Entwickler-/Lizenz-/Abhängigkeitsstand aktualisiert (Fonts OFL, kein LAME) |
| `src/lib/audio/flac.ts` | **neu** — eigener FLAC-Encoder (Generator-Kern, sync + async mit Fortschritt, damit die UI nicht einfriert) |
| `src/lib/audio/__tests__/flac.test.ts` | **neu** — 10 Tests: STREAMINFO, Bit-Roundtrip über eigenen Minimaldecoder, 16/24-bit, Mono/Stereo, 96 kHz, krumme Raten, Rauschen, async-Fortschritt, `renderExport`-Pfad |
| `src/lib/audio/render.ts` | `ExportFormat` (`wav` \| `flac` \| `mp3`), FLAC-Kodierung asynchron mit Fortschritt, MP3-Samplerate-Mapping |
| `src/lib/store.ts` | Dateiname/Toast je Format, Warnung wenn FLAC größer als PCM (Rauschmaterial) |
| `src/pages/Studio.tsx` | Format-Umschalter im Export-Panel (FLAC Standard, WAV wahlweise, MP3 nur bei installiertem Encoder) |
| `tools/verify-flac.py` | **neu** — unabhängige Prüfung gegen libsndfile/libsFLAC |
| `src/i18n/index.ts` | **neu** — `tr()`/`useT()`/`useLang()`/`setLang()`, Persistenz (`localStorage`), `<html lang>`, Platzhalter-Interpolation; keine Fremdbibliothek |
| `src/i18n/en.ts` | **neu** — englische UI-Tabelle (~870 Schlüssel), Schlüssel = deutscher Quelltext |
| `src/i18n/glossary.en.ts`, `help.en.ts`, `helpCategories.en.ts` | **neu** — Glossar (132 Einträge) und Hilfe-Ebenen (32 Engineering-Spezifikationen + 9 Kategorien) auf Englisch |
| `src/ui/LanguageSwitcher.tsx` | **neu** — DE/EN-Umschalter im Header |
| `src/lib/__tests__/i18n.test.ts` | **neu** — 7 Wächter: Schlüssel vollständig, keine Waisen, Glossar/Hilfe vollständig übersetzt, Umschalten wirkt |
| `tools/i18n-wrap.mjs`, `tools/i18n-coverage.mjs` | **neu** — Autorings-Hilfe (`tr(…)` setzen) und Coverage-Report (Schlüssel + Oberfläche) |
| `src/lib/audio/mp3.ts` | **neu** — optionaler MP3-Export: Encoder-Erkennung (HEAD), dynamischer Laufzeit-Import von `vendor/lame.min.js`, 320 kbit/s, Samplerate-Mapping, Mono/Stereo-Guard |
| `src/lib/audio/__tests__/mp3.test.ts` | **neu** — 7 Tests: Samplerate-Mapping, `toInt16`-Rundung, fehlender Encoder (Hinweis auf `fetch-lame`), gültiger MPEG-Frame-Sync, Bitrate, 96-kHz-Ablehnung |
| `tools/fetch-lame.mjs` | **neu** — Opt-in-Download des LGPL-Encoders nach `public/vendor/` (nicht im Repo/Bundle) |
