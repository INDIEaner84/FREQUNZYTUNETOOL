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

## Offline & Schriften

- Service Worker (`public/sw.js`): App-Shell precached, Navigation **network-first** (Updates kommen an), übrige GETs stale-while-revalidate. Eine neue Version wird in der UI aktiv angeboten (`public/sw.js` → `SKIP_WAITING`).
- Schriften werden lokal aus `@fontsource-variable` gebündelt (`src/fonts.css`, Latin-Subset) – kein Google-Fonts-CDN.
- Ein globaler Error Boundary (`src/ui/ErrorBoundary.tsx`) verhindert weiße Seiten bei Renderfehlern.

## Bewusst offen (dokumentiert, keine Attrappen)

| Thema | Grund |
|---|---|
| MP3-/FLAC-Export | Kein Browser bietet einen MP3-Encoder in WebCodecs (`AudioEncoder.isConfigSupported({ codec: "mp3" })` ist überall `false`); MP3 bräuchte LAME (LGPL) – bewusst nicht gebündelt. Export bleibt verlustfrei: WAV 16/24-bit PCM (TPDF-Dither) und 32-bit Float. |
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
