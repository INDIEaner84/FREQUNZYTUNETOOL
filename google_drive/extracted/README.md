# MUSCAL · Indieaner Mastering Studio

Lokale, **KI-freie** Audio-Mastering- und Analyse-PWA: Player, DJ-Mix, Creative-Workspace, Studio, Mastering, Analyse und Hilfe in einer deterministischen App. Kein Upload, keine Telemetrie, keine KI-Modelle – alle Messungen und Regelentscheidungen sind nachvollziehbar.

## Entwicklung

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # strikte TypeScript-Prüfung
npm test           # 171 Tests (DSP, Regeln, Lizenz, Themes, Boot, Produktisierung)
npm run build      # Typecheck + Single-File-Build nach dist/
npm run preview    # Produktions-Build lokal ansehen
```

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

Ein 32-bit-Float-Master wird beim FLAC-Export auf 24-bit abgebildet (FLAC kennt kein Float).

## Offline & Schriften

- Service Worker (`public/sw.js`): App-Shell precached, Navigation **network-first** (Updates kommen an), übrige GETs stale-while-revalidate. Eine neue Version wird in der UI aktiv angeboten (`public/sw.js` → `SKIP_WAITING`).
- Schriften werden lokal aus `@fontsource-variable` gebündelt (`src/fonts.css`, Latin-Subset) – kein Google-Fonts-CDN.
- Ein globaler Error Boundary (`src/ui/ErrorBoundary.tsx`) verhindert weiße Seiten bei Renderfehlern.

## Bewusst offen (dokumentiert, keine Attrappen)

| Thema | Grund |
|---|---|
| MP3-Export | Kein Browser bietet einen MP3-Encoder in WebCodecs (`AudioEncoder.isConfigSupported({ codec: "mp3" })` ist überall `false`). MP3 ginge nur über LAME – **LGPL**, das würde der Lizenz-Grundregel dieses Projekts widersprechen. |
| FLAC-Kompression optimal | Der eigene FLAC-Encoder (siehe unten) nutzt Fixed-Prädiktoren bis Ordnung 4 und eine Rice-Partition. LPC und mehrere Partitionen würden weitere ~5–10 % Dateigröße sparen, kosten aber deutlich mehr Rechenzeit im Hauptthread. |
| Neuronale Stem-Separation | Widerspricht der KI-freien Grundregel; Alternative: 3-Band-EQ-Kills pro Deck. |
| Mehrspur-DAW-Timeline | Bewusst zugunsten Loop-Station und Mix-Kompositionsansicht priorisiert. |
| ASIO / CoreAudio / JACK, Dual-Output-Cueing | Browser-Limit; bräuchte Desktop-Wrapper (Tauri/Electron). |
| MIDI-CC-/Jogwheel-Mapping | Web MIDI wird für Noten unterstützt, Controller-Mapping ist offen. |
| ID3-`APIC`-Coverdekodierung | Text-Metadaten werden gelesen, Cover-Bilder nicht. |
| Mehrsprachigkeit | Oberfläche ist durchgehend Deutsch. |

## Dokumentation

- `ABSCHLUSSBERICHT.md`, `AGENT_REVIEW.md`, `MUSCAL_ARCHITECTURE_AUDIT.md`, `STUDIO_EVOLUTION_3_REPORT.md`, `TECHNICAL_REFERENCES.md` – Fach- und Architekturaudits
- `AUDIT_STATUS_2026-12-24.md` – aktueller Reifegrad-, Sicherheits- und Produktisierungsstand inkl. Messprotokoll
- `THIRD_PARTY_LICENSES.md` / `DEPENDENCY_AUDIT.md` – Lizenzen und Abhängigkeiten
