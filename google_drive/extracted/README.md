# MUSCAL · Indieaner Mastering Studio

Lokale, **KI-freie** Audio-Mastering- und Analyse-PWA: Player, DJ-Mix, Creative-Workspace, Studio, Mastering, Analyse und Hilfe in einer deterministischen App. Kein Upload, keine Telemetrie, keine KI-Modelle – alle Messungen und Regelentscheidungen sind nachvollziehbar.

## Entwicklung

Ausführlich (inkl. ZIP-Variante, PWA-Installation je Betriebssystem und Fehlersuche):
**[`INSTALL.md`](INSTALL.md)**.

```bash
npm install
npm run dev        # http://localhost:5174
npm run typecheck  # strikte TypeScript-Prüfung
npm test           # 281 Tests (DSP, Regeln, Lizenz, ID3, MIDI-CC, Cue-Routing, i18n, Boot)
npm run test:e2e   # 9 End-to-End-Härtungstests der Mastering-Pipeline (Fehlerfälle, Neustart)
npm run mutation   # Mutationstest der reparierten Logik (muss 100 % getötet sein)
npm run i18n       # DE/EN-Coverage-Report (muss 100 % sein)
npm run verify     # alles zusammen: Typecheck, Tests, E2E, Mutation, i18n, Build
npm run build      # Typecheck + Single-File-Build nach dist/
npm run preview    # Produktions-Build lokal ansehen (ebenfalls :5174)
```

Qualitätsnachweise der Mastering-Reparatur (2026-12-24) stehen in
[`MASTERING_AUDIT_2026-12-24.md`](MASTERING_AUDIT_2026-12-24.md) und
[`MUTATION_REPORT.md`](MUTATION_REPORT.md): gemeinsame Asset-ID Bibliothek ↔
Mastering, signalneutrale Loudness-Messung, keine automatische Verstärkung ohne
Freigabe, persistente und rücksetzbare Einstellungen.

Der Build erzeugt `dist/index.html` (App inkl. CSS/JS/Schriften inline) plus `manifest.webmanifest`, `sw.js` und die PWA-Icons.

## Optionale Konfiguration

Beide Werte sind optional – ohne sie läuft die App vollständig. Kopiervorlage: `.env.example`.

| Variable | Zweck | Ohne Wert |
|---|---|---|
| `VITE_STRIPE_PAYMENT_LINK` | Stripe-Payment-Link für die Pro-Lizenz | Kauf-Button erscheint nicht („Verkauf vorbereitet“) |
| `VITE_GOOGLE_CLIENT_ID` | Google-OAuth-Client-ID (Typ „Webanwendung“) für den Drive-Sync | Drive-Sync meldet „keine Client-ID konfiguriert“; ID kann weiterhin in der UI eingetragen werden |

Pro-Lizenzen werden offline per ECDSA P-256 geprüft; der Private Key gehört **nicht** ins Repo (`tools/sign-license.mjs`).

## Export

| Format | Wann | Hinweis |
|---|---|---|
| **FLAC** (Standard) | Verlustfrei, komprimiert | Eigener Encoder in `src/lib/audio/flac.ts`, keine Fremdbibliothek. 16/24-bit, Mono/Stereo, beliebige Samplerate. Gegen libFLAC/libsndfile **bit-genau** verifiziert (`tools/verify-flac.py`). Typisch 30–60 % kleiner als WAV; bei reinem Rauschmaterial kann FLAC **größer** werden – die App weist im Export-Toast darauf hin. |
| **WAV** | Verlustfrei, unkomprimiert | 16/24-bit PCM mit TPDF-Dither, 32-bit Float. Maximale Kompatibilität. |
| **MP3** (optional) | Hörprobe, Upload, Versand | Verlustbehaftet, 320 kbit/s. **Nicht im Standard-Build**: der Encoder (LAME, LGPL-2.1) wird bewusst nicht mitgeliefert. Einmalig lokal nachladen mit `node tools/fetch-lame.mjs` → `public/vendor/lame.min.js` (in `.gitignore`). Ohne die Datei blendet die App den MP3-Eintrag aus und zeigt den Befehl an. Für Master: FLAC oder WAV. |

Ein 32-bit-Float-Master wird beim FLAC-Export auf 24-bit abgebildet (FLAC kennt kein Float).
MP3 kennt nur Mono/Stereo und max. 48 kHz – bei mehr Kanälen oder 96 kHz fällt der Export auf WAV zurück und sagt das im Toast.

## Sprachen (Deutsch / Englisch)

Die Oberfläche ist vollständig zweisprachig. Umgeschaltet wird oben im Header (DE/EN) oder in
den Einstellungen; die Wahl liegt in `localStorage` und wird beim nächsten Start wiederhergestellt.

- **Prinzip:** Deutsch ist die Quelle. Im Code steht der deutsche Text, `tr("…")` liefert ihn
  unverändert zurück – außer die Sprache ist Englisch, dann kommt die Fassung aus
  `src/i18n/en.ts`. Ein fehlender Eintrag führt also nie zu leerem Text.
- **Abgedeckt:** App-Shell, alle 14 Seiten, alle UI-Bausteine, das komplette Fachglossar
  (132 Einträge mit Kurz- und Langfassung), die drei Hilfe-Ebenen inklusive
  Engineering-Formeln und Parameter-Metadaten sowie Status- und Toast-Texte.
- **Kein Framework:** ~40 Zeilen in `src/i18n/index.ts` (Store, Persistenz, `<html lang>`),
  keine zusätzliche Abhängigkeit.
- **Nachweis:** `npm test` prüft, dass jeder benutzte `tr("…")`-Schlüssel übersetzt ist, dass
  jede Glossar-ID und jede der 32 Engineering-Spezifikationen eine englische Fassung hat und
  dass keine verwaisten Schlüssel herumliegen. `node tools/i18n-coverage.mjs` zeigt den Stand
  und listet offene Stellen; `tools/i18n-wrap.mjs` ist die Autorings-Hilfe, die sichtbare
  Texte automatisch in `tr(…)` setzt.

## Offline & Schriften

- Service Worker (`public/sw.js`): App-Shell precached, Navigation **network-first** (Updates kommen an), übrige GETs stale-while-revalidate. Eine neue Version wird in der UI aktiv angeboten (`public/sw.js` → `SKIP_WAITING`).
- Schriften werden lokal aus `@fontsource-variable` gebündelt (`src/fonts.css`, Latin-Subset) – kein Google-Fonts-CDN.
- Ein globaler Error Boundary (`src/ui/ErrorBoundary.tsx`) verhindert weiße Seiten bei Renderfehlern.

## Bewusst offen (dokumentiert, keine Attrappen)

| Thema | Grund |
|---|---|
| MP3 im Standard-Build | Kein Browser bietet einen MP3-Encoder in WebCodecs (`AudioEncoder.isConfigSupported({ codec: "mp3" })` ist überall `false`), es geht nur über LAME – **LGPL**. Damit das Projekt ohne Copyleft-Bindung bleibt, wandert LAME per Opt-in-Skript nach `public/vendor/` (gitignored) und wird zur Laufzeit dynamisch geladen; im Repo und im Bundle ist kein LGPL-Code. |
| FLAC-Kompression optimal | Der eigene FLAC-Encoder (siehe unten) nutzt Fixed-Prädiktoren bis Ordnung 4 und eine Rice-Partition. LPC und mehrere Partitionen würden weitere ~5–10 % Dateigröße sparen, kosten aber deutlich mehr Rechenzeit im Hauptthread. |
| Neuronale Stem-Separation | Widerspricht der KI-freien Grundregel. Stattdessen echter **Band-/Center-Stem-Export** (`src/lib/audio/stems.ts`): drei Linkwitz-Riley-Bänder (180 Hz / 4 kHz) plus Phantommitte/Seiten als einzelne 24-bit-WAVs. Zwei Instrumente im selben Band bleiben zusammen – das ist Physik, keine Attrappe. |
| Mehrspur-DAW-Timeline | Bewusst zugunsten Loop-Station und Mix-Kompositionsansicht priorisiert. |
| ASIO / CoreAudio / JACK | Im Browser architektonisch nicht erreichbar – **ein Electron-/Tauri-Wrapper allein hilft nicht**, es bräuchte ein eigenes natives Audio-Backend. Aufwand, Lizenzen und Go/No-Go stehen in `NATIVE_AUDIO_FEASIBILITY.md`. **Dual-Output-Cueing ist dagegen umgesetzt**: zweiter `AudioContext` mit eigenem Gerät, Deck-Cue pre-fader, Gerätewahl in den Einstellungen (`src/lib/audio/outputs.ts`). Wo `setSinkId` fehlt (Safari), sagt die UI es mit Begründung. |
| Jogwheel / NRPN / RPN / MPE | MIDI-CC, Noten und Pitch-Bend sind umgesetzt (`src/lib/audio/midiCc.ts`, Learn-Modus + Persistenz). Jogwheel-Daten und 14-Bit-CC-Paare brauchen echte Controller-Hardware zum Verifizieren – lieber dokumentiert als geraten. |
| ID3v1, Unsynchronisation, komprimierte Frames | Der ID3-Parser (`src/lib/audio/id3.ts`) deckt ID3v2.2/2.3/2.4 inkl. `APIC`/`PIC`-Covern ab; die seltenen Sonderfälle werden bewusst ignoriert statt falsch interpretiert. |
| Weitere Sprachen | Deutsch und Englisch sind vollständig; jede weitere Sprache braucht "nur" eine neue Tabelle neben `src/i18n/en.ts`. Maschinelle Übersetzung wird bewusst nicht eingesetzt. |

## Dokumentation

- `ABSCHLUSSBERICHT.md`, `AGENT_REVIEW.md`, `MUSCAL_ARCHITECTURE_AUDIT.md`, `STUDIO_EVOLUTION_3_REPORT.md`, `TECHNICAL_REFERENCES.md` – Fach- und Architekturaudits
- `AUDIT_STATUS_2026-12-24.md` – aktueller Reifegrad-, Sicherheits- und Produktisierungsstand inkl. Messprotokoll
- `NATIVE_AUDIO_FEASIBILITY.md` – Machbarkeit, Aufwand (49–71 PT), Lizenzen und Go/No-Go für eine native Audio-Engine (ASIO/CoreAudio/JACK/Mehrkanal)
- `THIRD_PARTY_LICENSES.md` / `DEPENDENCY_AUDIT.md` – Lizenzen und Abhängigkeiten
