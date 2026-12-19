# FREQUNZY – Independent Quality Assurance Long Run

**Datum:** 2026-12-15 · **Branch:** `arena/29b91b5b-frequnzytunetool` (Basis `91b3861`)
**Prinzip:** Jede Behauptung ist selbst nachgemessen oder ausdrücklich als OFFEN markiert. Keine unbelegten Erfolgsbehauptungen.

---

## Phase 1 – Bestandsaufnahme

| Punkt | Befund |
|---|---|
| Branch / Basis | `arena/29b91b5b-frequnzytunetool` von `91b3861` (CI-Gate-Commit) |
| Git-Status vor QA | Root: `index.html`, `package.json`, `src/main.tsx` modifiziert; `scripts/serve.mjs`, `google_drive/` untracked |
| Pull Request | **Vor dieser QA existierte kein PR für diesen Branch.** Offene PRs #2/#4 gehören zu anderen Branches; #1/#3 gemerged |
| Offene Arbeiten (vor QA) | White-Screen-Verdacht (nur Overlay, kein Nachweis), UI-Übergröße (Loop-Station/Akkord-Pads), Drive-Sync ohne Doppelerkennung, PWA-Manifest falsche Icon-Größe |

## Phase 2 – Funktionale Prüfung

| Prüfpunkt | Ergebnis | Nachweis / Einschränkung |
|---|---|---|
| App startet? (FREQUNZY) | **GRÜN** | Neuer Boot-Test `tests/boot.test.ts`: echte App in jsdom gerendert, `#root` gefüllt, kein ErrorBoundary-Fehler |
| App startet? (MUSCAL/JAM) | **GRÜN** | Neuer Boot-Test `src/lib/__tests__/boot.test.ts`, gleiche Methode |
| Weiße Seite | **Für jsdom nachgewiesen: nicht vorhanden** | ⚠️ **OFFEN:** echter Browser-Check (Chrome/Firefox im Sandbox nicht verfügbar). Diagnose-Overlay bleibt als Vor-Ort-Nachweis aktiv |
| Audio-Wiedergabe / Frequenz | **GRÜN messtechnisch** | Eigene Autokorrelation (unabhängig von App-Detektion), siehe Phase 3 |
| 432/440-Umsetzung | **GRÜN** | Gemessen: 431,994 Hz / 432,000 Hz / 432,002 Hz / 528,027 Hz / 528,000 Hz |
| Google-Drive-Anbindung (OAuth) | **OFFEN** | Popup-Login braucht eigene Client-ID + interaktiven Browser; im Sandbox nicht ausführbar. Code-Pfad (Query/Upload/Update) unit-getestet |
| Import/Export | **GRÜN** | JSON-Export/-Import Roundtrip-Tests; WAV-Export-Tests (bestehend) |
| Offline-Modus | **GRÜN (statisch)** | Keine externen URLs außer `driveSync.ts` (nur nach Nutzer-Klick) und Google-Fonts-Preconnect im HTML |
| Neuladen | **OFFEN (Teil)** | jsdom-Boot deckt Initial-Render ab; Persistenz nach Reload (IndexedDB/localStorage) nur unit-getestet, nicht im Browser |

## Phase 3 – Technische Prüfung

### Typecheck, Build, Tests (frische Läufe, 2026-12-15)

| Projekt | tsc | Tests | Build |
|---|---|---|---|
| FREQUNZY (Root) | ✅ exit 0 | ✅ **24/24** (inkl. neuem Boot- + Frequenz-QA-Test) | ✅ 174 kB JS + 9 kB CSS |
| MUSCAL/JAM (extracted) | ✅ exit 0 | ✅ **118/118** (11 Dateien; vorher 108) | ✅ Single-File 956,16 kB (gzip 278,45 kB) |

### Messtechnische Frequenzgenauigkeit (eigene Messung, nicht App-intern)

Methode: Autokorrelation + parabolische Interpolation, Artefaktmaß = RMS-Abweichung zum per Sinus-Regression gebauten Idealsinus.

| Messung | FREQUNZY | MUSCAL (Vari-Speed / Tempo-Lock) |
|---|---|---|
| 440 → 432 Hz | **431,994 Hz** (0,025 Cent) | **432,000 Hz** / **432,002 Hz** |
| 440 → 528 Hz | **528,027 Hz** | **528,000 Hz** |
| Identität ratio 1,0 | exakt 440,000 Hz | exakt, max. Diff < 10⁻⁶ |
| Artefakte vs. Idealsinus | 2,82 % RMS | 0,00 % RMS |
| Längentreue | ✅ exakt, kein Trim/Pad, Ende nicht verstummt | ✅ (Tempo-Lock hält Länge) |

### Performance & Speicher

- **10-min-Audio (26,5 Mio Samples) 440→432:** 6.189 ms = **96,9× Echtzeit**, Heap +1,3 MB, längentreu.
- ⚠️ **OFFEN:** CPU/RAM bei mehrstündigem Live-Betrieb im Browser, Verhalten bei mehreren Projekten, Absturz-Wiederherstellung – im Sandbox nicht reproduzierbar.

### Sicherheit

- **Secrets-Scan** (API-Keys, Tokens, Passwörter, ghp_/AKIA/AIza-Muster) über Root- und extracted-Code: **0 Treffer** (Treffer waren Session-Token-Variablen, keine Credentials).
- **OAuth-Scope:** `drive.file` = minimal (nur eigene App-Dateien, keine Vollzugriff-Scope).
- **Token-Handling:** Access-Token nur im Speicher (`let token`), nie in localStorage/Cookies.
- **Datenübertragung:** ohne Nutzer-Klick (Drive-Verbinden/Upload) keine externen Requests; JSON-Export ist rein lokal.
- ⚠️ **OFFEN:** realer OAuth-Flow inkl. Berechtigungs-Dialog (siehe Phase 2).

### Browserkompatibilität

- ⚠️ **OFFEN:** Chrome/Firefox-Verifikation im Sandbox nicht möglich (kein Browser-Executable). Code nutzt nur Standard-APIs (Web Audio, IndexedDB, GIS-IFrame-Flow).

## Phase 4 – Unabhängiger Review (Befunde + Fixes)

### Behoben in dieser QA-Runde

1. **[P2] Drive-Doppelerkennung fehlte** – `uploadJam` legte bei jedem Upload eine neue Datei an. → Fix: Namenssuche im Zielordner, bei Treffer PATCH-Update statt POST; Rückgabe `created|updated`, UI-Toast „kein Doppel-Eintrag". 4 neue Tests (`duplicateSearchQuery`, inkl. Escaping).
2. **[P2] PWA-Manifest-Icon-Größe falsch** – deklariert 192/512 px, PNG real 1254×1254 (Launcher hätten das Icon ggf. nicht gewählt). → auf `1254x1254` korrigiert.
3. **[P3] SW-Cache-Falle** – Cache `indieaner-v1` hätte Bestandsnutzer am alten Build gehalten. → `indieaner-v2`.
4. **[P2] Kein Boot-Nachweis** – weiße Seite nur per Overlay beobachtbar. → zwei jsdom-Boot-Tests ergänzt (Root + extracted), beide grün.
5. **[P2] Keine unabhängige Frequenzmessung** – bestehende Tests nutzten die App-eigene Detektion. → zwei QA-Testdateien mit eigener Autokorrelation, 10 Messungen gesamt.
6. **[P1] UI-Übergröße Loop-Station & Akkord-Pads** (Nutzerfeedback) → verdichtet: Slot-Karten `p-3→p-2.5`, `gap-2.5→gap-1.5`, Buttons `h-8→h-7`, Status/Transfer-Text kleiner, Grid `gap-3→gap-2`; Akkord-Pads `h-14→h-10`, eine Reihe (`grid-cols-7`) statt zwei, kleinere Schrift.

### Architektur / technische Schulden (bewusst nicht in dieser Runde geändert)

| # | Befund | Priorität |
|---|---|---|
| A1 | Root-App und MUSCAL liegen im selben Repo, aber in getrennten Build-Welten (Root-Vite vs. `google_drive/extracted`-Vite) – doppelte Infrastruktur, zwei Test-Setups | P3 |
| A2 | `JamMachine.tsx` wächst (~800 Zeilen) – UI, Audio, Mic, Drive-Logik in einer Datei; Aufteilung sinnvoll, sobald Jam stabil | P3 |
| A3 | Drive-Sync hält keine Versionshistorie (PATCH überschreibt) – bei Bedarf Revisions-Liste via Drive-Revisions-API | P3 |
| A4 | Google-Fonts-Preconnect im HTML bricht strikten „0 Requests"-Ansatz (bisher nicht als Fehler bewertet, aber dokumentieren) | P4 |

## Phase 5 – Abschluss

### Abnahmekriterium

> „Die Anwendung muss nicht nur technisch baubar sein, sondern ihre wesentlichen Funktionen müssen praktisch nachweisbar funktionieren."

| wesentliche Funktion | Status |
|---|---|
| App rendert (kein White-Screen) | ✅ nachgewiesen (jsdom) · ⚠️ echter Browser offen |
| Frequenzumwandlung 432/440/528 | ✅ messtechnisch nachgewiesen (eigene Messung) |
| Lokale Speicherung / JSON-Import-Export | ✅ nachgewiesen (Tests) |
| Drive-Sync (Code-Pfad) | ✅ unit-nachgewiesen · ⚠️ OAuth-Login offen |
| Offline-Nutzbarkeit | ✅ statisch nachgewiesen · ⚠️ Reload-Zyklus offen |
| Performance | ✅ 96,9× Echtzeit bei 10-min-Render · ⚠️ Langzeit-Livebetrieb offen |

### Offene Punkte nach Priorität (Auszug; Vollständigkeit im Enterprise Ledger)

1. **P1** – Echte Browser-Verifikation beider Apps (Chrome + Firefox): Rendering, Bedienelemente, Konsole, Reload.
2. **P1** – OAuth-Drive-Flow mit eigener Client-ID einmalig durchspielen (Login, Upload, Doppel-Upload, Offline-Abbruch).
3. **P2** – Mikrofon-Pfad (Pitch-Erkennung) im Browser gegen echte Gitarre prüfen.
4. **P2** – Langzeit-Stabilität: Speicher/CPU über 1 h Live-Betrieb, Mehrfach-Projekt.
5. **P3** – Technische Schulden A1–A4.

### Governance

- Änderungen gepusht auf `arena/29b91b5b-frequnzytunetool`, PR erstellt.
- **Nicht gemerged** – Merge erfordert grüne CI-Gates + ausdrückliche Freigabe des Owners (keine Selbstfreigabe).
- Keine Zugangsdaten/Geheimnisse in Commits, Berichten oder Logs (Secret-Scan 0 Treffer).
