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

→ **Keine** Audio-/DSP-Fremdpakete, keine Netzwerk-Clients, keine KI-/ML-Bibliotheken,
keine Telemetrie. Sämtliche Audioverarbeitung ist Eigenimplementierung (TypeScript)
bzw. native Browser-API.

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
Abhängigkeitsbäume ohne native Module. Es existieren keine transitiven GPL/AGPL-Pakete
im Produktions-Bundle (geprüft über `npm ls` zur Build-Zeit).

## Open-Source-Projekte als Konzept-Referenz (kein Code)

Matchering (GPL-3.0), Spotify Pedalboard (GPL-3.0), Essentia (AGPL-3.0), librosa (ISC),
aubio (GPL-3.0) – Details und Lizenzfolgenabschätzung in `THIRD_PARTY_LICENSES.md`.

## Ergebnis

Das Projekt ist lizenzrechtlich frei kombinierbar, offline-fähig und ohne laufende
externe Kosten betreibbar. Eine künftige Übernahme von GPL/AGPL-Quellcode würde eine
Neubewertung erfordern und ist als Architektur-Entscheidung dokumentiert zu vermeiden.
