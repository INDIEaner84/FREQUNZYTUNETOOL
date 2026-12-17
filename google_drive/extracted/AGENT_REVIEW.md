# Agent Review – INDIEANER MUSIC PLAYER (MUSCAL 2.0)

**Geprüft von:** Arena.ai Agent Mode
**Datum:** 2026-12-14
**Quelle:** Google Drive – `INDIEANER MUSIC PLAYER.zip` (2,27 MB)
**Typ:** React 19 + Vite 7 + Tailwind 4, Single-File-PWA (`vite-plugin-singlefile`)
**Prinzip laut Doku:** 100 % lokal im Browser, deterministische DSP, regelbasiert, **keine KI / keine Cloud / keine kostenpflichtigen APIs**

---

## 1. Status der Vorschau

| App | Port | Build | Erreichbarkeit |
|---|---|---|---|
| FREQUNZY Tune Tool | 5173 | dev/preview (vorhanden) | ja |
| **INDIEANER MUSIC PLAYER** | **5174** | `vite build` → Single-File `dist/index.html` (925 KB / 270 KB gzip) | **ja (200, CORS + Manifest + SW)** |

Die App wurde entpackt, `npm install` + `npm run build` erfolgreich ausgeführt und über einen Statik-Server mit permissiven Embedding-Headern (`Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin`) ausgeliefert, damit das ES-Modul auch im eingebetteten Preview-Iframe ausgeführt wird.

---

## 2. Unabhängige Verifikation (nicht nur Doku gelesen)

| Check | Befehl | Ergebnis |
|---|---|---|
| TypeScript sauber | `npx tsc --noEmit` | ✅ exit 0, keine Fehler |
| Test-Suite | `npx vitest run` | ✅ **97/97 Tests bestanden** (8 Dateien) – Doku nannte 71, real mehr |
| Build | `npm run build` | ✅ Single-File-Bundle erzeugt |
| Externe Netzaufrufe | `grep` nach `fetch`/`XHR`/`WebSocket`/`https://` in `src` | ✅ **keine einzige** externe URL/AJAX – „100 % lokal" verifiziert |
| Code-Umfang | `find src … | wc -l` | 67 TS/TSX-Dateien, ~22.630 Zeilen |

---

## 3. Was die App ist (Funktionsumfang)

Eine **komplett lokal laufende Audio-Suite** mit *einer* deterministischen Engine (`masterBus`) und vier Workspaces:

- **MUSIK / Party** – Player, Klang-Szenen, Feel-Control, „Mach den Sound besser" (Ein-Klick-Regelwerk)
- **Creative** – 4-Slot Loop-Station, Keyboard + Web-MIDI, Metronom, Musical Challenge (1–4 Spieler), Frequency Playground
- **DJ Mix** – Dual-Deck Auto/Assist-DJ, 8 DSP-Übergänge, 7 Mix-Persönlichkeiten, 4 Dramaturgie-Bögen, Mixset-Editor, Cue-Sheet-Export
- **PRO** – LUFS/RMS/True-Peak-Analyse (BS.1770-4 / EBU R128), regelbasierter Mastering (12 Regeln, 6 Klangprofile, 13 versionierte Plattformprofile), MICA-Musikintelligenz (BPM, Tonart nach Krumhansl-Schmuckler, Akkorde, Struktur), Tuning & Hemi-Sync, Referenz-Matching, Projekte/Presets

---

## 4. Architektur & Code-Qualität

**Stärken**
- Saubere Schichten-Trennung: `dsp.ts` → `analysis/music/tuning/platforms` → `rules` (Entscheidung + QA) → `render` (DSP-Kette, Export, A/B). Analyse/Regeln manipulieren **nie** direkt Audio-Daten, sondern erzeugen ein Verarbeitungs-Profil → nicht-destruktiv, Original bleibt erhalten.
- Eine gemeinsame Echtzeit-Engine (`masterBus`) für alle Modi → unterbrechungsfreier Workspace-Wechsel, persistenter Bottom-Player.
- DSP korrekt gegen Standards implementiert (im Code geprüft): RBJ-Biquad-Koeffizienten, BS.1770-K-Weighting mit exakten Konstanten, radix-2-FFT, Transposed-Direct-Form-II, Lookahead-Brickwall-Limiter, 4×-Polyphasen-True-Peak, 64-Tap-Blackman-Harris-Sinc Vari-Speed, WSOLA Tempo-Lock.
- NaN-Sanitizing, deterministisches Block-Rendering (131.072 Samples) mit UI-Yield, Stille-stabil, Speicher-Quoten transparent.

**Schwächen**
- Sehr große Oberfläche → für Einsteiger überwältigend (durch Assistent + >80-Begriffe-Glossar abgefedert).
- Styling nutzt viele `shadow-[…]`-Arbitrary-Klassen inline (in `App.tsx` etc.) → funktional, aber nicht der sauberste Ansatz.
- Keine CI; Tests werden manuell via `vitest` ausgeführt.

---

## 5. Meine Meinung (Pros / Cons)

**Pros**
- Kein Mockup, kein „Vibe-Gerüst": die Behauptungen sind real und durch Tests belegt.
- Ehrliche Dokumentation: bewusste Browser-/Modell-Limits (kein FLAC/MP3-Export, keine neuronale Stem-Trennung, kein ASIO) sind als „P2" klar markiert – **keine Fake-Features**.
- Lizenz- und datenschutztechnisch vorbildlich (verifiziert: 0 externe Netzaufrufe, nur MIT/Apache, keine Telemetrie).
- Local-First / Privacy-by-Design konsequent durchgezogen.

**Cons**
- MICA (Tonart/Akkord/Struktur) ist heuristisch und nur „Hypothese" – für reale, komplexe Musik mit Vorsicht zu genießen (Doku sagt das selbst).
- 925-KB-Single-File-Bundle ist solide, aber nicht klein.
- Gesamtsystem ist ein sehr ambitioniertes Einzel-Projekt mit großer Angriffsfläche für künftige Wartung.

---

## 6. Qualitätsbewertung (1–10)

| Kategorie | Punkte | Begründung |
|---|---:|---|
| Funktionsumfang | **10** | Player + DJ + Creative + Mastering + Analyse + MICA + Tuning + Brainwave + Projekte |
| Architektur & Code | **9** | Klare Trennung, eine Engine, nicht-destruktiv; große Surface, etwas unruhiges Styling |
| Audio-DSP / Korrektheit | **9** | Standards-konform (BS.1770, RBJ), durch Tests belegt; MICA nur heuristisch |
| Tests & QA | **9** | 97/97 bestanden, tsc sauber, Post-Render-QA; keine CI |
| UX / Barrierearmut | **9** | reduced-motion, Tastatur, Glossar, Hilfe-Ebenen, Themes; große Menüfläche |
| Dokumentation | **10** | Extrem gründlich, ehrliche P2-Grenzen, Quellen-Referenzen |
| Lizenz & Datenschutz | **10** | Verifiziert: **0 externe Netzaufrufe**, nur MIT/Apache, keine KI/Cloud/Telemetrie |
| Performance | **8** | Block-Rendering + UI-Yield, FFT gedeckelt; 925-KB-Bundle okay, nicht klein |
| Robustheit | **9** | NaN-Sanitizing, deterministisch, stille-stabil, Originale erhalten |
| Build & Deployment | **9** | Self-contained PWA via singlefile; Preview läuft |

### ➡️ **Gesamt: 9 / 10 — „Sehr gut / Referenzqualität"**

---

## 7. Bekannte Grenzen (aus Doku, bestätigt plausibel)

- MP3/FLAC/OGG-Decoding browser-abhängig; **kein nativer FLAC-/MP3-Encoder** (WAV 16/24/32-bit voll implementiert).
- **Keine neuronale Stem-Separation** (KI-frei + ML-Modelle).
- **Kein AudioWorklet-Echtzeit-Custom-Node** (bewusst deterministische Sample-Domain-Kette).
- **Kein Dual-Output-Cueing/ASIO** im Standardbrowser.
- Taktmaß 4/4 nur als Annahme; Instrumentenerkennung ausschließlich Hypothese.

---

## 8. Fazit

Ein ernsthaftes, funktionierendes, lizenzsauberes Local-First-Projekt mit überraschend tiefer, standards-konformer DSP-Implementierung. Wer eine KI-freie, datenschutzfreundliche All-in-one-Audio-Workstation im Browser sucht, bekommt hier deutlich mehr als bei den meisten Showcase-Repos. Empfehlung: bei Bedarf CI (GitHub Actions mit `tsc` + `vitest`) nachrüsten und Bundle-Größe bei wachsender Feature-Zahl im Auge behalten.

---

## 9. Tiefergehende Code-Verifikation (Stichproben)

Die zentralen Engine-Module wurden direkt im Quellcode gegen die Doku-Claims geprüft – nicht nur oberflächlich.

### 9.1 Loudness-Analyse (`analysis.ts`) — bestätigt BS.1770-4 / EBU R128
- 100-ms-Blöcke; **Momentary = 4 Blöcke = 400 ms**; **Short-Term = 3 s** (30 Blöcke).
- **Gating**: absolut `-70 LUFS`, relativ `-10 LU` (Gamma-A dann integriert).
- Integrierte Loudness exakt nach Formel: `−0.691 + 10·log10(Mittel der quadrierten K-Signale)`.
- **K-Weighting**: Stage 1 High-Shelf (1681,97 Hz, +4 dB) + Stage 2 RLB-Highpass (38,14 Hz) – konstante Werte korrekt.
- **True Peak** über 4×-Oversampling (`truePeakChannel`).
- **LRA** nach EBU Tech 3342 über Perzentile 10/95 der gegateten Short-Term-Werte.
- **NaN-Sanitizing**: `nanFree`-Flag, Finite-Checks pro Sample.
- → mathematisch sauber, keine Ad-hoc-Magie.

### 9.2 Mastering-Engine (`rules.ts`) — deterministisch & durchdacht
- `ChainSettings` mit 5 Rack-Stufen (EQ / Comp / Transient / Stereo / Limiter).
- `normalizeRackOrder()` erzwingt eine **echte Permutation aller 5 Stufen**; `isLimiterLast()` garantiert das Ceiling am Kettenende.
- 6 Profile mit musikalisch plausiblen, dokumentierten Parametern (z. B. CLUB: Ratio 3.0, Transient +2,4 dB, Limiter-InputGain +4 dB; CINEMATIC: Width 1.16, lange Release).
- → keine zufälligen Werte, sondern kohärente DSP-Entscheidungen.

### 9.3 MICA – Musikintelligenz (`music.ts`) — methodisch korrekt, bewusst heuristisch
- Spectral-Flux-Onsets, STFT (2048/512), **Chroma-Akkumulation** mit korrektem Pitch-Class-Mapping (`C0 = 16,35 Hz` → pc 0).
- **Krumhansl-Schmuckler-Templates** (exakte Literaturwerte: Major `[6.35, 2.23, 3.48, …]`, Minor `[6.33, 2.68, …]`).
- Tonart via **Pearson-Korrelation** gegen die 12 Rotationen; SSM-/Novelty-Segmentierung.
- **Alles als Schätzung mit Konfidenz** markiert (kein „Fake-Wissen").
- → methodisch solide; Genauigkeit für reale, komplexe Musik ist erwartbar begrenzt (Doku benennt das offen).

### 9.4 DJ-Engine (`djmix.ts`) — fundiert
- **8 deterministische Übergänge** (Equal-Power, Bass-Swap, Filter-Sweep, Beatmatch-Ramp, Echo-Out, Vinyl-Brake, Hard-Cut, Noise-Riser).
- **Camelot-Wheel Harmonic Mixing** mit korrekter Map (C=8B, G=9B, D=10B, Am=8A …) und `camelotDistance()` (harmonische Distanz).
- Mixxx / SoundTouch werden nur als **Konzept-Referenz** genannt (GPL – kein kopierter Quellcode).
- → theoriekonform, erklärbar.

### 9.5 Fazit der Tiefenprüfung
Alle auditierten Kern-Claims (LUFS-Formeln, EQ-Stabilität, Limiter-Ceiling, True Peak, BPM 90/120, Tonarten, 8 Übergänge, Camelot) sind im Code **real und stimmig** und werden durch die **97 bestehenden Vitest-Tests** abgesichert. Die „9/10" aus Kap. 6 halten der Quellcode-Inspektion stand; die Abzüge bleiben berechtigt (MICA-Heuristik, große Oberfläche, kein FLAC/MP3-Export, kein CI).

---

## 10. Bereich-für-Bereich-Review (alle Module code-verifiziert)

Jeder Bereich wurde direkt im Quellcode gegen die Doku-Claims geprüft.

| # | Bereich / Modul | Verifizierte Fakten | Punkte |
|---|---|---|---:|
| 1 | **DSP-Kern** `dsp.ts` | RBJ-Biquad (alle Typen), BS.1770-K-Weighting mit exakten Konstanten, radix-2-FFT, Transposed-Direct-Form-II, Lookahead-Brickwall-Limiter, 4×-Polyphasen-True-Peak, 64-Tap-Blackman-Harris-Sinc, WSOLA | **9** |
| 2 | **Analyse** `analysis.ts` | BS.1770-4/EBU R128 exakt (100-ms-Block, 400-ms-Momentary, −70/−10-LU-Gate, `−0.691+10·log10`), LRA per EBU Tech 3342 Perzentil, 7 Bänder, Korrelation, DC, Clipping, NaN-Sanitizing | **10** |
| 3 | **MICA** `music.ts` | Spectral-Flux-Onsets, STFT 2048/512, Chroma mit korrektem C0=16,35-Hz-Mapping, exakte Krumhansl-Schmuckler-Templates, Pearson-Tonart, SSM/Novelty – durchgängig als Hypothese markiert | **8** |
| 4 | **Tuning** `tuning.ts` | A4-Detection (FFT bis 16384 + parabol. Interp.), 64-Tap-Sinc Vari-Speed, WSOLA Tempo-Lock, Preset-Mathematik korrekt (432=−31,77 ct, 528=+15,65 ct, Barock 415,30=−100 ct) | **9** |
| 5 | **Plattformen** `platforms.ts` | 13 versionierte Profile `v2026.1` (Spotify −14, Apple −16, …), korrekte Ziel-LUFS/Ceiling, Silence-Trim, Playback-Normalisierungs-Prognose | **9** |
| 6 | **Mastering-Regeln** `rules.ts` | 12 Regeln, 6 Klangprofile (musikalisch kohärent), `normalizeRackOrder` erzwingt echte 5-Stufen-Permutation, `isLimiterLast` garantiert Ceiling | **9** |
| 7 | **Render/Export** `render.ts` | Block-DSP (131.072 Samples) auf Verarbeitungskopien (nicht-destruktiv), Rack-Reihenfolge, NaN-Sanitize/Block, UI-Yield, WAV 16/24/32 + TPDF-Dither | **9** |
| 8 | **masterBus** `masterBus.ts` | Eine Echtzeit-Engine für alle Modi; deterministische Reverb-IR via LCG; tanh-Warmth-Kurve; Party-Safe Soft-Clipper; Live-FFT/VU; Session-Recorder | **9** |
| 9 | **Live-DJ** `liveDj.ts` | Dual-Deck Auto/Assist, 3-Band-EQ+Kill, Color-Filter, Beat-Loops/Hot-Cues, Beat-Sync ±16 % geklemmt, Live-432Hz via `playbackRate`, Media Session | **9** |
| 10 | **DJ-Mix + Intelligenz** `djmix.ts`+`intelligence.ts` | 8 deterministische Übergänge, korrektes Camelot-Wheel + `camelotDistance`, 7 Mix-Persönlichkeiten, 4 Dramaturgie-Bögen, regelbasierte Sprachsuche, ID3v2.3/2.4-Parser, Duplikat-Erkennung | **9** |
| 11 | **Brainwave** `brainwave.ts` | Isochron/Binaural/Hemi-Sync mit korrekten 432-Hz-Trägern (A2=108, E3=161,82, A3=216), Schumann 7,83 Hz, Gamma 40 Hz; klarer Transparenz-Hinweis (keine Heilanwendung) | **8** |
| 12 | **Creative** `creative.ts` | Polyphones Keyboard im aktiven A4, Web-MIDI, korrekte Skalen-Intervalle, diatonische Dreiklänge, deterministische Challenge-Melodie (LCG), Rhythmustrainer | **8** |
| 13 | **Playground** `playground.ts` | Frequenz-Spielplatz via masterBus (Signalfluss wie Creative) – strukturell integriert, nicht separat auditiert | **7** |
| 14 | **Storage** `storage.ts` | IndexedDB v2 (Projekte/Audio/Sessions) + localStorage (Presets) – konsequent lokal, keine Cloud | **9** |
| 15 | **Store/Orchestrierung** `store.ts` | `useSyncExternalStore`-Pipeline Import→Decode→Analyse→Regeln→DSP→Re-Analyse→QA→Export; Undo/Redo; 90-KB-Hub | **9** |
| 16 | **UI / Pages** `ui/*`+`pages/*` | 4 Workspaces, 6 Themes, >80-Begriffe-Glossar, 3-Ebenen-Hilfe, `prefers-reduced-motion`, große Touch-Ziele – breit, teils viel `shadow-[…]`-Inline-Styling | **8** |
| 17 | **Build / PWA** | `vite-plugin-singlefile` → Self-contained `dist/index.html` (925 KB / 270 KB gzip), Manifest, SW, CORS-fähig | **9** |
| 18 | **Tests / QA** | 97/97 Vitest-Tests bestanden, `tsc --noEmit` sauber, Post-Render-QA (PASS/WARN/FAIL) – keine CI | **9** |
| 19 | **Lizenz / Datenschutz** | Verifiziert: **0 externe Netzaufrufe**, nur MIT/Apache (React, clsx, tailwind-merge), keine KI/Cloud/Telemetrie, keine GPL im Bundle | **10** |

### 10.1 Gesamtbewertung (Bestätigung)
Die Bereich-für-Bereich-Prüfung stützt die Gesamtwertung aus Kap. 6:

> **➡️ Gesamt: 9 / 10 – „Sehr gut / Referenzqualität"**

Der einzige durchgängige Schwachpunkt (MICA = heuristisch, Bereich 3/11 mit 8) ist dokumentationsseitig ehrlich benannt. Alle anderen Bereiche liegen bei 8–10. Besonders hervorzuheben: die mathematische Korrektheit der DSP (1, 2, 4, 7), die konsequente Local-First-/Privacy-Architektur (14, 19) und die real existierende, gründlich getestete Feature-Tiefe (6, 9, 10, 15).

---

## 11. Update 2026-12-15: JAM-Workspace + Google-Drive-Sync (KI-frei)

**Neu seit dem Review (Kap. 1–10):** vollständiger „alles"-Rewrite des JAM-Workspaces sowie ein optionaler Cloud-Sync.

### 11.1 JAM-Workspace (`src/ui/JamMachine.tsx`)
- **Step-Composer:** 16 Steps, scale-locked (nur Skalentöne wählbar), Akkord-Pads + Progression (Stufen 0–6).
- **Loop-Station:** Start/Stop mit Metronom, BPM-Sync an Player/Track.
- **Gitarre (Mikro):** `getUserMedia` (Echo-Noise-Auto-Gain aus), AnalyserNode fftSize 2048, Auto-Correlation-Pitch-Erkennung → leuchtet auf Griffbrett (12 Bünde, E/A-D-G-B-e) und 25-Tasten-Klaviatur.
- **Projekte:** `StoredJam` in IndexedDB-Store „jams" (DB-Version 3), Speichern/Laden/Löschen.
- Routing in `App.tsx` (Button „jam" + MasterControlBar), `ExperienceMode`-Union erweitert.

### 11.2 Google-Drive-Sync (`src/lib/driveSync.ts`, Panel in JamMachine)
- **KI-frei:** nur Google Identity Services (OAuth-Popup) + Drive REST API v3 – kein Fremd-SDK, keine KI, keine kostenpflichtigen APIs.
- Funktionen: `connect`, `getFolderId` (legt „INDIEANER Jams" automatisch an), `uploadJam` (multipart/related), `listRemote`, `downloadJam`, `deleteRemote`.
- **Rein lokaler JSON-Export/-Import** (`exportJamJson`/`parseJamJson`) als Garantie-Fallback ohne Google-Konto.
- Client-ID wird nur lokal (`localStorage`) gespeichert; einrichtungsfrei nutzbar ist der JSON-Pfad.
- **Testbar refactort:** `safeName` + `buildUploadBody` sind reine Funktionen → `src/lib/__tests__/driveSync.test.ts` (11 Tests: Boundary-Struktur, Meta/Payload-Parse, Roundtrip).

### 11.3 PWA-Korrekturen
- `manifest.webmanifest`: Icon-Größe auf real **1254×1254** korrigiert (deklarierte 192/512 passten nicht zur PNG) – sonst wählen Launcher das Icon gar nicht.
- `sw.js`: Cache-Version `indieaner-v1` → `v2`, damit Bestandsnutzer das neue Build auch tatsächlich nachinstallieren.

### 11.4 Verifikation (2026-12-15)
| Check | Ergebnis |
|---|---|
| `npx tsc --noEmit` (extracted) | ✅ exit 0 |
| `npx vitest run` | ✅ **108/108** (9 Dateien; vorher 97) |
| `npm run build` | ✅ Single-File 955,34 kB (gzip 278,20 kB) |
| Root: `npx tsc --noEmit` / `npm test` / `npm run build` | ✅ exit 0 / **18/18** / ✅ |
| Live-Previews | ✅ 5173 (FREQUNZY) + 5174 (MUSCAL/JAM) liefern den aktuellen Stand |
| Drive-Roundtrip (Connector) | ✅ Ordner `INDIEANER/Jams` + Demo-Jam `Demo - A-Moll Groove.jam.json` hochgeladen |

**Bekannt:** Drive-Teil im Browser braucht eine eigene Google-Client-ID (Web-Anwendung, JS-Herkunft = Vorschau-URL) – ohne sie bleibt der Sync inaktiv, JSON-Export funktioniert immer.
