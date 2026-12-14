# DEPENDENCY_AUDIT – Indieaner Mastering Studio

Stichtag-Audit aller npm-Abhängigkeiten. Ziel: keine Cloud-, KI- oder Kostenabhängigkeit;
minimale, lizenzsaubere Laufzeitabhängigkeiten.

## Laufzeit (dependencies)

| Paket | Version | Lizenz | Zweck | Bewertung |
|---|---|---|---|---|
| react | 19.x | MIT | UI-Komponentenmodell | unkritisch |
| react-dom | 19.x | MIT | DOM-Rendering | unkritisch |
| clsx | 2.x | MIT | Klassen-Zusammenführung | unkritisch |
| tailwind-merge | 3.x | MIT | Tailwind-Klassen-Deduplizierung | unkritisch |
| @audio/encode-flac | 1.4.x | MIT AND BSD-3-Clause | FLAC-Export (libFLAC via libflacjs, WASM inline, 0 transitive Deps) | unkritisch (nur Encoder, dynamisch geladen) |
| @audio/encode-ogg | 1.3.x | MIT AND BSD-3-Clause AND Apache-2.0 | OGG-Vorbis-Export (libvorbis via wasm-media-encoders, WASM inline) | unkritisch (nur Encoder, dynamisch geladen) |
| @audio/encode-mp3 | 2.0.x | MIT AND LGPL-2.0-or-later AND Apache-2.0 | MP3-Export (LAME 3.100 via wasm-media-encoders, WASM inline) | ⚠️ LGPL-Komponente: unverändert, separat austauschbar, nur dynamisch geladen (siehe THIRD_PARTY_LICENSES.md) |

→ **Keine** Netzwerk-Clients, keine KI-/ML-Bibliotheken, keine Telemetrie.
Sämtliche Audio-**Verarbeitung** (Analyse, EQ, Kompression, Limiter, Pitch, Resampling, Dither, WAV)
ist Eigenimplementierung (TypeScript) bzw. native Browser-API. Die drei `@audio/encode-*`-Pakete
sind ausschließlich **Export-Encoder** (WASM) für die komprimierten Zielformate FLAC/OGG/MP3 und
werden erst beim Export dynamisch per `import()` geladen. Verpackt als Single-File-Build
(Inline-WASM) liegen sie im `dist/index.html`; die Quellen sind über den jeweiligen Lizenztext
in `node_modules/@audio/encode-*` und die im Repo dokumentierten Referenzen verfügbar.

## Entwicklung (devDependencies)

| Paket | Lizenz | Zweck |
|---|---|---|
| vite | MIT | Build-Werkzeug |
| @vitejs/plugin-react | MIT | React-Transformation |
| tailwindcss / @tailwindcss/vite | MIT | Styling |
| typescript | Apache-2.0 | Typsicherheit |
| vite-plugin-singlefile | MIT | Single-File-Build |
| vitest (optional, nur Testlauf) | MIT | Unit-/Integrationstests |

Alle Dev-Abhängigkeiten sind MIT/Apache-2.0 und werden nicht ausgeliefert.

## Transitive Abhängigkeiten

React 19 (react, react-dom, scheduler), clsx und tailwind-merge sind blattarme
Abhängigkeitsbäume ohne native Module. Die drei `@audio/encode-*`-Pakete haben **keine**
npm-Laufzeitabhängigkeiten (die WASM-Binaries sind inline eingebettet). Es existieren keine
transitiven GPL/AGPL-Pakete im Produktions-Bundle (geprüft über `npm ls` zur Build-Zeit).

## Komprimierte Export-Formate (Nachtrag 3)

| Format | Paket | Bibliothek | Lizenz der Bibliothek | Anmerkung |
|---|---|---|---|---|
| FLAC (16/24 Bit) | `@audio/encode-flac` | libFLAC (via libflac.js) | BSD-3-Clause / MIT | verlustfrei, Header via `head()` |
| OGG Vorbis | `@audio/encode-ogg` | libvorbis (via wasm-media-encoders) | BSD-3-Clause | VBR |
| MP3 | `@audio/encode-mp3` | LAME 3.100 (via wasm-media-encoders) | LGPL-2.0-or-later | ⚠️ siehe unten |

**LGPL-Hinweis (MP3):** LAME steht unter LGPL-2.0-or-later. Das Paket `@audio/encode-mp3` liefert
die unveränderte LAME-WASM-Datei mit und wird von MUSCAL nur als eigenständige Bibliothek per
`import()` (keine statische Verlinkung, kein Code in der eigenen Anwendung) genutzt. Eigener Code
wird dadurch nicht LGPL-infiziert; die LGPL-Pflichten (Lizenztext, Quellenverfügbarkeit,
Austauschbarkeit) sind erfüllt: `LICENSE.lame` liegt dem Paket bei, Quellen unter
`lame.sourceforge.io`. Wer MP3 nicht ausliefern möchte, kann das Modul entfernen bzw. durch einen
anderen Encoder mit passender Lizenz ersetzen – die App kompiliert ohne MP3 weiter (UI-Fall
kann dann auf WAV/FLAC/OGG beschränkt werden).

## Open-Source-Projekte als Konzept-Referenz (kein Code)

Matchering (GPL-3.0), Spotify Pedalboard (GPL-3.0), Essentia (AGPL-3.0), librosa (ISC),
aubio (GPL-3.0) – Details und Lizenzfolgenabschätzung in `THIRD_PARTY_LICENSES.md`.

## Ergebnis

Das Projekt ist lizenzrechtlich frei kombinierbar, offline-fähig und ohne laufende
externe Kosten betreibbar. Eine künftige Übernahme von GPL/AGPL-Quellcode würde eine
Neubewertung erfordern und ist als Architektur-Entscheidung dokumentiert zu vermeiden.
