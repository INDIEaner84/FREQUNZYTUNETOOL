# HANDOVER — MUSCAL / FREQUNZYTUNETOOL

**Für:** die nächste Session, die an diesem Repo arbeitet
**Stand:** Branch `arena/c973f30b-frequnzytunetool`, HEAD `b13a8d4` (gepusht, CI grün)

> ## ⚠️ DIESER ABSCHNITT IST HISTORISCH — bitte zuerst die beiden neuen Berichte lesen
>
> Dieser Handover beschrieb den Stand **vor** der Cross-Branch-Konsolidierung.
> Inzwischen gilt:
> - **§2 (Merge-Konflikte mit PR#6) ist ABGEHANDELT** — alle Konflikte wurden von der
>   Parallel-Session im Merge `1443e73` entschieden, der Cache-Konflikt ist über
>   `indieaner-v4` aufgelöst, die CSP ist wieder da, Crossfade/OPFS sind erhalten.
> - **Der integrierte Stand ist jetzt auch auf diesem Branch** (Fast-Forward auf `dd78f11`).
> - **Aktuelle Fakten:** [`CROSS_BRANCH_INTEGRATION_REPORT.md`](CROSS_BRANCH_INTEGRATION_REPORT.md)
>   (Abschnitt 16 = zweite Integrationsstufe) und
>   [`CROSS_BRANCH_TEST_REPORT.md`](CROSS_BRANCH_TEST_REPORT.md) (alle Messwerte).
> - Die Abschnitte 3–10 unten bleiben als **Handbuch** gültig (§13.3-Sperre,
>   Fallstricke, Owner-Vorgaben) — die **Zahlen** in §1 sind jedoch überholt.
**Zweck:** vollständiger Anschluss ohne Doppelarbeit — inklusive der Stellen, an denen
eine andere Session parallel arbeitet (PR#6).

> **Es gibt zwei Handover — beide lesen.**
> 1. **dieses** (`docs/HANDOVER_SESSION.md`) — Stand **dieser** Branch (`arena/c973f30b-frequnzytunetool`).
> 2. **der Parallel-Session**: `google_drive/extracted/HANDOVER_2026-12-26.md` (im PR#6-Branch `arena/2119af1b-frequnzytunetool` @ `647ad35`).
>    Das ist der **eigentliche Handover der Parallel-Arbeit** (PR#6) und detaillierter.
>    **§2 dieses Dokuments ist die Brücke zwischen beiden** — dort steht, was beim
>    Zusammenführen der beiden Branches zu tun ist.

> **Grundregel dieses Projekts (Owner-Entscheidung, gilt fort):**
> „Alles bitte ohne Rückfragen in einem Durchgang – wenn Probleme auftreten, dann das Nächst weiter."
> Commit + Push am Durchgangsende. **Keine unbelegten Erfolgsbehauptungen.**
> Was nicht verifizierbar ist, wird als **offen** markiert, nie als erledigt.

---

## 1 · Kurzfassung: Wo steht das Projekt?

| Bereich | Stand |
|---|---|
| **Anwendungscode** | `google_drive/extracted/` — React 19 + Vite 7 + Tailwind 4 + TypeScript 5.9, PWA, **ohne KI**, **ohne externe Requests** |
| **Verifiziert** | `tsc --noEmit` = **0 Fehler** · **464/464 Tests** grün (51 Testdateien) · `npm run build` grün (≈2,8 s) · CI Gate grün auf jedem Push |
| **Doku** | `docs/MUSCAL_MASTER_LONG_RUN_2_0.md` = Master-Doku mit ehrlicher Offen-Liste (Stand: Abschluss-Welle) · `docs/HANDOVER_SESSION.md` = **dieses** Dokument · `google_drive/extracted/HANDOVER_2026-12-26.md` = Handover der **Parallel-Session** (PR#6) |
| **Dev-Preview** | Vite läuft auf `0.0.0.0:5174` (Arena-Preview, aus einer früheren Runde) — **HTTP 200**, die neuen Module (`opfsAudio.ts`, `creative.ts`, `Settings.tsx`, `PianoRoll.tsx`) werden sauber transformiert (keine Transform-Fehler). Port belegt → nicht einfach neu starten, erst den alten Prozess beenden |
| **Ledger** | Google Doc `1dQtgfok0Uen7Qs89ngcJu7zbeo6eg_Gnu8ex0xRdqcA` (Fortschritts-Ledger, chronologisch) |
| **Offen (Code)** | **Nichts**, was ohne Owner-Entscheidung oder Gerät umsetzbar wäre |

### Letzte Commits (Kette, alle gepusht)

```
b697c73 docs: Profil-README-Abschnitt (Vorbereitung + Token-Blockade ehrlich dokumentiert)
e0d80d1 ci: Profil-README-Publish idempotent + lokales Skript (tools/publish_profile_readme.sh)
4ce3c55 fix(ci): ungültige Workflow-Permission 'administration' entfernt
5bf6092 ci: Profil-README-Workflow + Quelle (docs/PROFILE_README.md)
22ef9f7 feat(Abschluss-Welle): P6.4-Crossfade, P7.2 OPFS-Offline-Audio, PWA-Rest-Prüfung
4218e2b feat(W5–W6): Nächste 10 Schritte – Recording-Workflow, Lernspiele, Sync-Queue, WakeLock, Semantik, Bibliothek-Consumer
f1d51ec docs: Offen-Liste konsistent …
6b14ee0 feat(UX): „Das Deck bestimmt das Ziel" …
```

### Was in `22ef9f7` (letzte Code-Welle) dazugekommen ist

| Item | Umsetzung | Tests |
|---|---|---|
| **P6.4-Crossfade** (Stimmen A/B) | `src/lib/audio/creative.ts` auf **Layer-Architektur** umgebaut. `crossfadeGains(t)` = Equal-Power (cos/sin; t=0,5 → 1/√2 ≈ −3 dB, konstante Gesamtleistung). `setVoicePair(a,b)` + `setCrossfadePosition(t)` → beide Stimmen **gleichzeitig**, Pegel getrennt; `setVoice()` → Einzelstimmen-Modus (rückwärtskompatibel). UI: `src/pages/PianoRoll.tsx` animiert die Position (0–2000 ms, Standard 600 ms) per `requestAnimationFrame` + Cleanup beim Unmount | 9 (`src/lib/audio/__tests__/crossfade.test.ts`) |
| **P7.2 OPFS-Offline-Audio** | NEU `src/lib/opfsAudio.ts`: `opfsSupported/saveAudioToOpfs/loadAudioFromOpfs/deleteAudioFromOpfs/listOpfsAudio/clearOpfsAudio`. **IndexedDB bleibt Primärquelle**, OPFS nur zusätzlicher Spiegel (best effort beim Speichern, Aufräumen beim Löschen). Ohne OPFS = **jede** Funktion ehrliches No-Op (`false`/`null`/`[]`). Settings-Panel „Offline-Audio-Spiegel (OPFS)" + Gate `features.opfs` | 8 (`src/lib/__tests__/opfsAudio.test.ts`) |
| **PWA-Rest-Prüfung** | Manifest-Icons korrigiert (vorher nur **ein** Icon mit 1254 px) → jetzt `icon-192.png` (20 KB), `icon-512.png` (166 KB), `icon-1254.png` (987 KB, Original). 512 px per Box-Filter aus der Quelle erzeugt: `google_drive/extracted/tools_make_icons.py` (**reines Python, kein PIL**). `sw.js`: Cache `indieaner-v2` → **`indieaner-v3`**, Precache enthält alle Icons. `index.html`: Favicon 192 + 512, Apple-Touch 192 | 13 (`src/lib/__tests__/pwa.test.ts`) |

---

## 2 · ~~Parallel-Arbeit: PR#6~~ → **ABGEHANDELT** (siehe Bericht §16)

> **Status:** erledigt. Der Vergleichsstrang hat diesen Branch bereits gemergt
> (`1443e73`), der integrierte Stand wurde per Fast-Forward hierher geholt,
> alle Konflikte sind entschieden und **unabhängig nachgemessen**. Die
> nachfolgenden Abschnitte beschreiben den **Zustand vor** der Integration
> und bleiben nur als Begründung/Historie lesbar.

**Eine andere Session arbeitet parallel an PR#6:**
`MUSCAL Studio: FLAC-Export (bit-genau verifiziert), MP3 als Opt-in (LGPL-frei), komplettes DE/EN-i18n`
→ Head `arena/2119af1b-frequnzytunetool` @ **`647ad35`** („Handover: Stand 2026-12-26 fuer die naechste Session"),
Base `main`, **134 Dateien**, **OPEN / MERGEABLE / NICHT gemergt**, Arbeitsbaum dort sauber.

**Zahlen sind branchspezifisch — kein Widerspruch:**

| Kennzahl | diese Branch (`arena/c973f30b…`) | PR#6-Branch (`arena/2119af1b…`) |
|---|---|---|
| Tests | **464 / 51 Dateien** | **383 / 41 Dateien** |
| Build | `dist/index.html` 1.515,98 kB (gzip 613,98 kB) | 1.353,20 kB (gzip 484,14 kB) |
| Mutationstests | — (Tool bringt PR#6 erst mit) | **42/42 getötet** |
| i18n-Coverage | — | **952/952 (100 %)** |
| E2E | — | **9/9** |
| TS/TSX-Umfang | — | **36.682 Zeilen** |
| `store.ts` | kleiner | **2.985 Zeilen, 167 Exporte** |

→ Beide Zahlen wurden **live gemessen** (nicht abgeschrieben). Die Differenz ist
**kein Fehler**, sondern unterschiedlicher Funktionsumfang der beiden Branches.
Nach einem Merge ist **neu zu messen** — nicht die eine Zahl übernehmen.

**Die 5 Merge-Stolperfallen aus §2.2 wurden gegen `647ad35` neu geprüft und sind
alle 5 weiterhin gültig** (Cache-Kollision, `pwa.test.ts`-Bruch, `creative.ts`-Konflikt,
OPFS-Hooks, Font-Dependency).

Zum Prüfen des Overlaps lokal holen:
```bash
git fetch origin "pull/6/head:pr6-local"     # nur Referenz, kein Merge!
git diff --name-only origin/main...pr6-local -- google_drive/extracted/src | head -40
```

### 2.1 Überschneidungsliste (29 Dateien — **Konfliktpotenzial**)

```
index.html · package.json · package-lock.json · public/manifest.webmanifest · public/sw.js
public/icon-192.png · public/icon-512.png
src/App.tsx · src/main.tsx · src/index.css · src/theme-tokens.css · vite.config.ts
src/lib/audio/creative.ts · src/lib/audio/djmix.ts · src/lib/audio/intelligence.ts
src/lib/audio/liveDj.ts · src/lib/helpRegistry.ts · src/lib/storage.ts · src/lib/store.ts
src/lib/audio/__tests__/muscal_intelligence.test.ts
src/pages/CreativeMode.tsx · src/pages/Home.tsx · src/pages/MusicPage.tsx
src/pages/PlaylistDj.tsx · src/pages/Settings.tsx
src/ui/JamMachine.tsx · src/ui/LiveVisuals.tsx · src/ui/StudioMonitor.tsx · src/ui/WelcomeAssistant.tsx
```

### 2.2 Die fünf konkreten Stolperfallen beim Merge

| # | Konflikt | Warum | Was zu tun ist |
|---|---|---|---|
| **1** | **Service-Worker-Cache-Name kollidiert** | Unsere Branch nutzt `indieaner-v3`, PR#6 nutzt **auch** `indieaner-v3` — aber mit **anderem SHELL-Inhalt** (PR#6: `icon-maskable-512.png`, ohne `icon-1254.png`). Ein bereits installierter SW behält den alten Cache unter gleichem Namen → **stale Assets** (falsche Icons/HTML) | Beim Merge auf **`indieaner-v4`** hochziehen (Cache-Name + `SHELL`-Liste gemeinsam) |
| **2** | **`pwa.test.ts` vs. `sw.js`/Manifest** | Unser Test prüft: *jedes* Manifest-Icon muss im SW-Precache stehen und die deklarierte Pixelgröße haben. Gewinnt **unser** Manifest (mit `icon-1254.png`) gegen **PR#6's** `sw.js` → Test **schlägt fehl**. Gewinnt PR#6's Manifest, bleibt `public/icon-1254.png` (987 KB) **verwaist** im Repo | Entweder `icon-1254.png` + Manifest-Eintrag **entfernen** (PR#6 hat bereits 192/512/maskable) **oder** `sw.js`-Shell um `icon-1254.png` ergänzen. Beides prüfen: `npx vitest run src/lib/__tests__/pwa.test.ts` |
| **3** | **`creative.ts` (unser Crossfade)** | Unsere Branch hat die Synth-Engine **neu strukturiert** (Layer-Architektur). PR#6 ändert dieselbe Datei (+59 Zeilen) → **echter Merge-Konflikt**, nicht nur Text | Nach dem Merge zwingend `src/lib/audio/__tests__/crossfade.test.ts` laufen lassen (9 Tests). `crossfadeGains`/`setVoicePair`/`setCrossfadePosition` müssen erhalten bleiben |
| **4** | **`store.ts` / `storage.ts` / `Settings.tsx` (unsere OPFS-Hooks)** | PR#6 schreibt `store.ts` **massiv** um (+1012 Zeilen), `storage.ts` +65, `Settings.tsx` +296 → unsere drei Hooks gehen im Konflikt verloren oder brechen | Nach dem Merge prüfen: (a) `saveProject` → `saveAudioToOpfs(...)`, (b) `deleteProject` → `deleteAudioFromOpfs(id)`, (c) Settings-Panel + `features.opfs` in der Funktionsliste. Test: `npx vitest run src/lib/__tests__/opfsAudio.test.ts` |
| **5** | **Schriftarten-Dependency** | Wir: `@fontsource/instrument-sans` (statisch). PR#6: `@fontsource-variable/instrument-sans` (**variable**). Gewinnt eine Seite, bricht die andere (`npm ci` + Build) | Nach dem Merge **eine** Variante wählen (Empfehlung: die variable, weil PR#6 sie umfassend umstellt) und `package-lock.json` neu erzeugen lassen. Lizenz: fontsource = **OFL**, beide Varianten OK |
| **6** | **CSP wird von PR#6 entfernt** (NEU, empirisch gefunden) | PR#6's `index.html` enthält **keine** `Content-Security-Policy` mehr — und **nirgends sonst** (weder `vite.config.ts` noch die Workflows: `git grep -i content-security-policy pr6-local` = **0 Treffer**). Unsere Branch hat sie als `<meta http-equiv>` in `index.html`. Merge → **CSP fällt still weg** | **CSP aus unserer `index.html` wiederherstellen** (1 Zeile). Unser `pwa.test.ts` schlägt sonst genau bei diesem Punkt fehl — der Test ist der Wächter. **Owner-Frage:** bewusste Abschaffung oder Versehen? Siehe auch **6a** |

| **6a** | **Die CSP ist strenger als das Feature-Set — betrifft BEIDE Branches** | Unsere CSP (`default-src 'self'; script-src 'self'; …; connect-src 'self' ws: wss:`) erlaubt **keine** Google-Endpunkte. `src/lib/driveSync.ts` (in **beiden** Branches identisch, **nicht** in der Überschneidung) nutzt aber `https://www.googleapis.com/drive/v3` (Z. 17, `fetch` → `connect-src`) und lädt `https://accounts.google.com/gsi/client` (Z. 45, `<script src>` → `script-src` + `frame-src` für das GIS-Frame). → **Der Jam-Upload nach Google Drive wäre im ausgelieferten Build durch die CSP blockiert.** Das ist **kein Merge-Konflikt**, sondern ein bestehender Widerspruch in unserem Stand | Die Owner-Frage ist also nicht „CSP ja/nein", sondern: **CSP behalten UND minimal erweitern** — `connect-src 'self' https://www.googleapis.com`, `script-src 'self' https://accounts.google.com`, `frame-src https://accounts.google.com`. Alternativ: Drive-Sync als „bewusst deaktiviert" dokumentieren und die Endpunkte **nicht** freigeben. **Statisch belegt (CSP-Zeile vs. URLs), nicht im Browser verifiziert → `[T]`.** |

**Gegenprobe am PR#6-Head `647ad35` (neu gemessen, nicht behauptet):**

| Behauptung | Prüfkommando | Ergebnis @ `647ad35` |
|---|---|---|
| Cache-Kollision | `git show pr6-local:google_drive/extracted/public/sw.js \| grep 'const CACHE'` | `indieaner-v3` → **Kollision bestätigt** |
| Manifest ohne `icon-1254.png` | `git show pr6-local:.../manifest.webmanifest \| grep -A6 '"icons"'` | nur `icon-192`, `icon-512`, `icon-maskable-512` → **bestätigt** |
| Unser Crossfade fehlt dort | `git show pr6-local:.../creative.ts \| grep -cE 'crossfadeGains\|setVoicePair\|setCrossfadePosition'` | **0** → Konflikt bestätigt, Crossfade nach Merge neu einarbeiten |
| Unsere OPFS-Hooks fehlen dort | `grep -cE 'opfsAudio' storage.ts store.ts` (PR#6-Stand) | **0 / 0** → beide Hooks nach Merge neu einarbeiten |
| PR#6 kennt unsere neuen Module nicht | `git ls-tree -r --name-only pr6-local \| grep -E 'opfsAudio\|pwa\.test'` | **keine Treffer** → `opfsAudio.ts` + `pwa.test.ts` überleben als neue Dateien, müssen aber gegen das **gemergte** Manifest/SW bestehen |

**Überschneidung bleibt 29 Dateien** (unverändert gegenüber `fb85e80`; PR#6 ist auf
134 Dateien gewachsen, die neuen 2 sind `HANDOVER_2026-12-26.md` + `MUTATION_REPORT.md`).

#### 2.2.1 Empirische Merge-Simulation (provoziert, nicht behauptet)

Die beiden gefährlichsten Konflikte wurden **nachgestellt** — PR#6's Dateien in eine
Kopie des Baums gelegt und `pwa.test.ts` laufen gelassen. Ergebnisse:

| Szenario | Dateien aus PR#6 | Ergebnis |
|---|---|---|
| **A** | `manifest.webmanifest` + `sw.js` + `index.html` (+ `icon-192/512/maskable-512`) | **12/13 grün, 1 Fehlschlag:** „setzt eine restriktive Content-Security-Policy" → **PR#6 entfernt die CSP** (Konflikt #6, oben). Die Icon-Prüfungen bestehen, weil PR#6's Icons die *richtigen* Pixelgrößen haben |
| **B** | nur `sw.js` (Manifest + `icon-1254.png` von uns) | **1 Fehlschlag:** „precacht alle Icons, die das Manifest referenziert" → `icon-1254.png` fehlt in PR#6's SW-Shell (Konflikt #2) |
| **C (Fix)** | keine (Manifest + `sw.js` + `index.html` von uns) | **13/13 grün** → der Fix-Pfad ist tragfähig |

**Konsequenz für die Merge-Reihenfolge:** Wer PR#6 zuerst mergt, muss danach
(a) die **CSP** zurück in `index.html` und (b) die **Icon-Frage** entscheiden
(`icon-1254.png` entfernen **oder** in die SW-Shell aufnehmen) — sonst schlägt
`pwa.test.ts` **rot** und der Merge wirkt unfertig, obwohl die App läuft.

Reproduktion (ohne den eigenen Branch anzufassen):
```bash
git fetch origin "pull/6/head:pr6-local"
rm -rf /tmp/mergesim && mkdir -p /tmp/mergesim
cd google_drive/extracted && tar --exclude=node_modules --exclude=dist -cf - . | (cd /tmp/mergesim && tar xf -)
ln -s "$PWD/node_modules" /tmp/mergesim/node_modules
cd /home/user/FREQUNZYTUNETOOL
for f in public/manifest.webmanifest public/sw.js index.html; do
  git show "pr6-local:google_drive/extracted/$f" > "/tmp/mergesim/$f"; done
cd /tmp/mergesim && npx vitest run src/lib/__tests__/pwa.test.ts
```

#### 2.2.2 Der Wächter, der den CSP-Konflikt überhaupt erst sichtbar macht

Damit die Konflikte nicht erst beim Merge auffallen, ist in `src/lib/__tests__/pwa.test.ts`
ein **CSP-Wächter** ergänzt (5 Tests, insgesamt dort jetzt 18):

- scannt **alle** Laufzeit-Dateien in `src/` (ohne `__tests__`) nach externen Herkunft
  → aktuell genau **3 Vorkommen, alle in `src/lib/driveSync.ts`**
- jede externe Herkunft muss **entweder** von der CSP erlaubt sein **oder** mit
  Begründung in `DOCUMENTED_EXCEPTIONS` stehen (Begründungspflicht, > 20 Zeichen)
- die Ausnahmen müssen zu Herkunft passen, die es im Code **wirklich** gibt
  (keine verwaisten Einträge)
- die CSP selbst muss vorhanden und restriktiv sein (`default-src 'self'`)

**Der Wächter ist nicht leer — beides nachgewiesen (in einer Kopie des Baums,
nicht auf dem Branch):**

| Probe | Erwartung | Ergebnis |
|---|---|---|
| `https://cdn.example-neu.com` temporär in `src/lib/audio/djmix.ts` injiziert | Fehlschlag | **1 failed** — Meldung nennt Origin **und Datei**: „Externe Herkunft ohne CSP-Erlaubnis und ohne Begründung: https://cdn.example-neu.com (src/lib/audio/djmix.ts)" |
| PR#6's `index.html` (ohne CSP) eingesetzt | Fehlschlag | **2 failed** — der alte CSP-Test *und* der neue Wächter („expected 0 to be greater than 0") |
| unser Stand | grün | **18/18** |

→ Eine neue externe Herkunft kann künftig **nicht mehr still** dazukommen, und das
Entfernen der CSP wird **doppelt** zuverlässig gemeldet.

### 2.3 Was PR#6 mitbringt (nützlich, nicht duplizieren)

- Neue Testabdeckung: **40 Testdateien** (u. a. `flac.test.ts`, `id3.test.ts`, `i18n.test.ts`, `exportReproducibility.test.ts`, `mastering.e2e.test.ts`, `persistence.e2e.test.ts`, `uiWiring.test.ts`, `audioLifecycle.test.ts`) + `fake-indexeddb` als Dev-Dependency
- Neue npm-Skripte: `typecheck`, `test`, `test:e2e`, `mutation`, `i18n`, **`verify`** (= typecheck + test + e2e + mutation + i18n + build)
- `tools/mutation-check.mjs` + `tools/i18n-coverage.mjs` — **Mutationstests und i18n-Abdeckungs-Check** sind dort bereits implementiert → nicht neu bauen
- `icon-maskable-512.png` (Android-Adaptive) — die Idee, die unser Manifest noch nicht hatte

### 2.4 Merge-Regeln in diesem Projekt

- **PR#2** (`arena/f0047d98-frequnzytunetool`, Phase-Vocoder/Signalsmith/Klanggabel) und **PR#4** (`arena/v4-audit-themes`, v4-Audit-Fixes) sind **fremde Branches**, beide `CONFLICTING` → **nicht mergen**, nicht anfassen
- **PR-Mergereihenfolge ist eine Owner-Entscheidung** und steht noch aus
- **Merges nur mit ausdrücklicher Freigabe des Owners** (Owner-Vorgabe, aus der Parallel-Session
  bestätigt) — in dieser Session wurde **nichts** gemergt
- **„Store nicht umbauen"** (Owner-Vorgabe): `store.ts` nur minimal anpassen — gilt auch für
  die Konfliktlösung in §2.2
- Vor jedem Merge: `npx tsc --noEmit`, `npx vitest run`, `npm run build` — und danach **die drei Punkte 1–5 aus §2.2 abarbeiten**

---

## 3 · 🔒 Nicht anfassen: §13.3 (Owner-Entscheidung „liegen lassen")

Der Arbeitsbaum enthält **4 absichtlich uncommittete Dateien**. Sie sind der
**gesperrte §13.3-Block** (Globales Undo + Composer-Bibliothek-Änderungen):

```
 docs/COMPOSER_ARCHITEKTUR.md
 google_drive/extracted/src/lib/composer/library.ts
 google_drive/extracted/src/lib/composer/__tests__/library.test.ts
 google_drive/extracted/src/pages/CreativeMode.tsx
```

**Regeln:**
- **Nicht committen.** Nicht stashen, nicht verwerfen, nicht zurücksetzen.
- **Keine UI-Neuentwicklung in `CreativeMode.tsx`.**
- `docs/COMPOSER_ARCHITEKTUR.md` ist read-only ok (nur lesen).
- Inhalt des Blocks (zur Info, **nicht** verändern): `composerGrowthStats()` (reale Objekt-/Versions-/Take-/Section-Zahlen, grobe JSON-Byte-Schätzung), Anzeige im Bibliothek-Panel, Doku-Statuszeilen zu §13.1/§13.3/§13.4.
- **Vor jedem Commit:** `git status` prüfen und **genau diese 4 Dateien nicht** stagen (`git add <explizite Pfade>` statt `git add -A`).

---

## 4 · Offene Punkte (ehrlich, mit Begründung)

### 4.1 Owner-Entscheidungen (nicht selbst entscheiden)

| Thema | Status |
|---|---|
| H19-Rest: Laya-Navigation, Section-Nutzerlabels, Collab-Jam, **PR-Mergereihenfolge**, Feature-Freeze-Umfang bis 09.01.2027, nativer Desktop-Wrapper (Electron/Tauri), KI-Freigabe P8.5 | offen — Owner |
| P7.5 Cross-Device | offen — Infrastruktur-Vorbehalt |
| P8.5 Audio Intelligence / Instrumententrennung | offen — nur bei KI-Freigabe |
| Lizenzkonzept (kommerziell) | nur Konzepte, keine Umsetzung |

### 4.2 `[T]` = hier nicht testbar (Browser-/Geräteabnahmen)

Mobile-DJ-Ein-Deck-Endlayout · Deck-UX/Touch/DnD · Fehlerbild-Echttest im Browser ·
Android-Hintergrund (`setPositionState` ✓, Gerät fehlt) · MIDI-Clock-Gerätetest ·
Piano-Roll-Klick/Loop · **Crossfade-Hörprobe** · **OPFS-Abnahme in echtem Chrome** ·
**PWA-Installation im Browser** · **Ausgabegeräte-Abnahme (`setSinkId`)**.

> Diese Punkte sind **nicht** als erledigt zu dokumentieren. Wer sie nicht
> selbst gemessen hat, schreibt `[T]`.

### 4.3 Chrome-only

`setSinkId` (Ausgabegeräte-Wahl) — **Code ist fertig** (`masterBus.setOutputDevice`,
Settings-UI „Ausgabegeräte suchen", Gate `features.setSinkId`); offen ist nur die
**Geräte-Abnahme**. Die alte Doku behauptete „noch offen" → in
`docs/MUSCAL_MASTER_LONG_RUN_2_0.md` bereits korrigiert.

---

## 5 · GitHub-Profil-README — vorbereitet, 1 manueller Klick fehlt

**Ziel:** `https://github.com/INDIEaner84` soll eine Vorstellung zeigen → dafür braucht
GitHub ein öffentliches Repo **mit exakt demselben Namen wie der Account**:
`INDIEaner84/INDIEaner84`.

**Inhalt ist fertig:** `docs/PROFILE_README.md` (Vorstellung, 6 Prinzipien,
Projekt-Tabelle aller 10 echten Repos, MUSCAL-Stand, Werkzeuge, ehrliche Offen-Liste)
+ Logo (`google_drive/extracted/public/icon-1254.png` → `assets/muscal-logo.png`).

**Blockade (nicht automatisierbar):** Der Token in dieser Umgebung ist ein
**GitHub-App-Installationstoken** (`arena-ai-coding-agent`) mit `contents: write`
auf *alle* Repos, aber **ohne `createRepository`**:

```
POST /user/repos           → HTTP 403 "Resource not accessible by integration"
gh repo create INDIEaner84/INDIEaner84 → GraphQL: Could not resolve to a Repository
```
Auch der Workflow-Token (`secrets.GITHUB_TOKEN`) darf **kein** Repo anlegen.

**Einmaliger Handgriff (Owner):**
1. https://github.com/new → Repository-Name `INDIEaner84` → **Public** → Create
2. Danach läuft automatisch:
   - `bash tools/publish_profile_readme.sh` (Publish per Contents-API), **oder**
   - der Workflow `.github/workflows/profile-readme.yml` (läuft bereits **grün**, idempotent;
     Trigger: Push auf `docs/PROFILE_README.md`, `repository_dispatch` mit
     `event_type=profile-readme`, manuell), **oder**
   - `bash tools/watch_profile_repo.sh` (wartet und publiziert dann)

---

## 6 · Befehle (immer in `google_drive/extracted/`)

```bash
cd google_drive/extracted

npx tsc --noEmit          # strikt, 0 Fehler
npx vitest run            # 459 Tests, 51 Dateien
npx vitest run src/lib/__tests__/pwa.test.ts        # PWA-Konsistenz
npx vitest run src/lib/__tests__/opfsAudio.test.ts   # OPFS
npx vitest run src/lib/audio/__tests__/crossfade.test.ts  # Crossfade
npm run build             # Produktions-Bundle (dist/)
```

Nach PR#6-Merge zusätzlich (Skripte aus PR#6):
```bash
npm run verify    # typecheck + test + e2e + mutation + i18n + build
```

**Push:**
```bash
git add <explizite Pfade>     # NIE git add -A (siehe §13.3-Block!)
git commit -m "…"
git push origin arena/c973f30b-frequnzytunetool
```

**Regeln:** Nur auf dem aktuellen Branch arbeiten und pushen. Kein Wechsel auf
`main` oder andere Branches. PRs nur aus diesem Branch eröffnen.

---

## 7 · Stolperfallen, die in dieser Session Zeit gekostet haben

1. **Python-Batch-Patches:** Bricht eine Assertion ab, gehen **alle** Patches der Datei verloren →
   **pro Patch/pro Datei ein eigenes Skript** mit `assert src.count(old) == 1`.
2. **Anker exakt zitieren:** Die Dateien enthalten Umlaute/typografische Anführungszeichen
   (`„ "`). Anker immer per Bash-`sed`/Grep **aus der Datei** kopieren, nie tippen.
3. **Float-Vergleiche:** `cos(π/2)` = 6,1e-17 ≠ 0 → in Tests `toBeCloseTo`, nicht `toEqual`.
4. **TypeScript 5.9 + `Uint8Array<ArrayBufferLike>`:** `new Blob([uint8])` typfehler → Kopie in
   `new Uint8Array(len)` + `.buffer` erzeugen.
5. **`FileSystemDirectoryHandle.getDirectory` existiert nicht** → `getDirectoryHandle` (der TS-DOM-Typ
   `getDirectory` ist der Legacy-`FileSystemDirectoryEntry`-Typ).
6. **Kein PIL/Pillow in der Sandbox** → PNG-Decode/Resize/Encode in reinem Python
   (`google_drive/extracted/tools_make_icons.py`, Box-Filter).
7. **`file`-Befehl fehlt** → PNG-Größen per Python-`struct` aus dem IHDR-Chunk lesen.
8. **jsdom/Node ohne Browser-APIs:** `navigator.storage`, `localStorage`, `AudioContext` fehlen →
   immer ehrliche Gates + In-Memory-Fallback, Tests mit `vi.stubGlobal`.
9. **Workflow-YAML:** `permissions:` kennt **kein** `administration` → der ganze Workflow-Parse
   schlägt fehl (lief als „workflow file issue", nicht als Step-Fehler).
10. **GitHub-Token:** Installationstoken ≠ PAT → `createRepository` fehlt; `gh` meldet das als
    GraphQL-„Could not resolve" (irreführend, sieht wie „Repo fehlt" aus).

### 7.1 Fallstricke aus der Parallel-Session (PR#6) — dort gesammelt, hier übernommen

Die Parallel-Session hat 12 eigene Fallstricke dokumentiert
(`google_drive/extracted/HANDOVER_2026-12-26.md` §7). Die **hier fehlenden** ergänzen:

11. **`vi.resetModules()` ist Pflicht**, wenn Singletons (`getAudioContext()`, Store, `masterBus`)
    frisch sein sollen — sonst testet man den Zustand des vorigen Tests mit.
12. **Fake-Timer + Audio-Uhr:** `FakeAudioContext.currentTime` muss mitlaufen, sonst sind
    Positions-Asserts **stillschweigend `0`** und der Test grün ohne Aussage.
13. **Mutationstool (`tools/mutation-check.mjs`, PR#6):** die `find`-Strings müssen **exakt einmal**
    vorkommen — nach Umformulierungen bricht der Lauf mit „Fundstelle 0× statt 1×" ab.
    Mutanten **mitpflegen**, nicht das Tool aufweichen.
14. **Mutationstool nie parallel zu einem Testlauf starten** — es schreibt kurzzeitig in
    Quelldateien und stellt sie danach wieder her.
15. **`require('fake-indexeddb/package.json')` scheitert** (`ERR_PACKAGE_PATH_NOT_EXPORTED`) →
    Version aus `package.json` lesen.
16. **`gh pr edit` ist veraltet** → PR-Beschreibung per
    `gh api -X PATCH repos/…/pulls/6 -F body=@datei`.
17. **jsdom-Lücken:** kein `ResizeObserver`, kein `matchMedia`, kein `setSinkId`, kein 2D-Kontext →
    im Harness stubben; **nicht** als App-Fehler interpretieren.
18. **i18n-Coverage zählt nur `tr("…")`** — rohe deutsche Literale fallen nicht auf
    (PR#6: Restdeutsch im EN-Modus, u. a. „Mitten", „Höhen", „Referenz laden", „Abschnitt A").

### 7.2 Owner-Vorgaben, die aus der Parallel-Session dazukommen

- **„Store nicht umbauen"** — an `store.ts` nur **gezielte, minimale** Eingriffe (1–6 Zeilen),
  keine Struktur-Änderungen. Das schränkt die Konfliktlösung in §2.2 Punkt 4 ein:
  die OPFS-Hooks müssen **minimal** in PR#6's `store.ts`/`storage.ts` eingehängt werden.
- **„Merges nur mit ausdrücklicher Freigabe"** — PR#6 bleibt offen, bis der Owner entscheidet.
  Das gilt für **alle** Branches, auch für PR#2/#4.

---

## 8 · Projekt-Eigenheiten, die man kennen muss

- **KI-frei** (Owner-Entscheidung): Analyse, Mastering, Transitions, Lernlogik sind
  **regelbasiert und deterministisch**. Keine KI-Stubs, kein „Pseudo-Hören".
- **Simulation ≠ DSP:** Alles, was nach echtem DSP klingt, muss echtes DSP sein.
  Rechenmodelle (z. B. Smart-Beat) sind **Konzept**, nicht implementiert.
- **Versionen dürfen nie still überschrieben werden** (§5-Leitregel 1): jede Composer-Änderung
  hängt eine neue Version an.
- **Exportformat für Patterns ist `.mid`** (Owner-Entscheidung).
- **„Das Deck bestimmt das Ziel, die Bibliothek liefert den Inhalt":** Track-Auswahl zielt
  immer auf ein Deck; **Laden startet nicht automatisch** (Abspielen bleibt separate Aktion).
- **Lokal first:** IndexedDB = Primärquelle, OPFS = Spiegel, Service Worker = App-Shell,
  restriktive CSP, **keine externen Requests, keine Telemetrie**.
- **Feature-Gates:** eine Quelle der Wahrheit ist `src/lib/features.ts`. Fehlende Fähigkeiten
  degradieren das UI, die App bleibt benutzbar.
- **H19-„Wahrheitsregel":** Der Nutzer erfindet bewusst Szenarien (Laya-Styling) — wir bauen
  **keine** Renderer dafür, solange das nicht als Ziel bestätigt ist.
- **Doku-Disziplin:** `docs/MUSCAL_MASTER_LONG_RUN_2_0.md` (Master) und der Google-Doc-Ledger
  werden **pro Welle** mitgeführt — erledigte Items werden aus der Offen-Liste **entfernt**,
  nicht nur ergänzt.

---

## 9 · Konkrete Vorschläge für die nächste Session (ohne Owner-Entscheidung machbar)

1. **PR#6-Merge vorbereiten** (Mergi-Reihenfolge ist Owner-Sache, die *Vorbereitung* nicht):
   Konflikte in `creative.ts`, `store.ts`, `storage.ts`, `Settings.tsx`, `package.json` auflösen,
   danach §2.2 Punkte 1–5 abarbeiten und `npm run verify` fahren.
2. **`icon-1254.png` entscheiden** (987 KB verwaist nach PR#6-Merge) — entweder entfernen oder
   in Manifest + SW-Shell aufnehmen.
3. **CSP-Wächter** — ✅ **erledigt** in dieser Session (`pwa.test.ts`, 5 Tests, in
   §2.2.2 dokumentiert und mit zwei Proben als wirksam nachgewiesen).
   **Weiterhin offen:** der **verwaiste-Asset**-Check (Datei in `public/`, die weder im
   Manifest noch in der SW-Shell steht) — der würde `icon-1254.png` nach dem Merge
   automatisch melden statt manuell zu entscheiden.
4. **Crossfade-Hörprobe vorbereiten** (A/B mit gleicher Tonart, gleicher Velocity, nur Stimme
   A vs. B, Pegel-Messung) — damit die `[T]`-Abnahme in einem Durchgang machbar ist.
5. **Mutationstests/i18n-Check** aus PR#6 übernehmen (dort schon vorhanden) statt neu bauen.
6. **Die offenen Punkte der Parallel-Session nicht doppelt bearbeiten** (siehe deren Handover §6):
   neuronale Stems (widerspricht der KI-Frei-Regel), ASIO/CoreAudio/JACK, Mehrspur-DAW-Timeline,
   Jogwheel/NRPN/RPN/MPE, Arrangement/Automation/MIDI-Learn, Playlist-Persistenz über Neustart,
   Klick auf WAV/FLAC/MP3-Export, Cue-Gerätewahl per Klick, echter Browser-/Hardware-Test,
   Restdeutsch im EN-Modus.
7. **Externe Schritte** (kein Code, aus `AUDIT_STATUS` §5 der Parallel-Session):
   `VITE_STRIPE_PAYMENT_LINK`, `VITE_GOOGLE_CLIENT_ID`, GitHub Pages aktivieren,
   optional `node tools/fetch-lame.mjs` für MP3.
8. **CSP-Frage dem Owner vorlegen** (neu, aus der Merge-Simulation): PR#6 entfernt die
   `Content-Security-Policy` **komplett** (kein Ersatz in `vite.config.ts`/Workflows).
   Ohne CSP ist die „100 % lokal, keine externen Requests"-Zusage des Projekts im
   ausgelieferten HTML **nicht mehr erzwungen**. Das ist eine Sicherheitsentscheidung,
   keine Formalie → **Owner fragen, nicht stillschweigend übernehmen.**
9. **Reihenfolge-Empfehlung für den Owner** (Faktenlage, keine eigenmächtige Merge-Reihenfolge):
   Wer **unsere Branch zuerst** merged, bekommt die CSP + die Icon-Wächtertests;
   wer **PR#6 zuerst** merged, muss beides nachträglich nachziehen.
   Die 29 Überschneidungsdateien und die 3 reproduzierten Fehlschläge liegen in §2.2.1.

---

## 10 · Kontaktpunkte

| Wo | Was |
|---|---|
| `docs/MUSCAL_MASTER_LONG_RUN_2_0.md` | Master-Doku: Architektur, Wellen, **Offen-Liste** (letzter Abschnitt = Abschluss-Welle) |
| `docs/COMPOSER_ARCHITEKTUR.md` | Composer-Architektur (§13 = Risiken/offene Fragen) — **read-only**, siehe §3 |
| `docs/PROFILE_README.md` | Quelle des GitHub-Profil-READMEs |
| `docs/LIZENZEN.md`, `google_drive/extracted/THIRD_PARTY_LICENSES.md`, `DEPENDENCY_AUDIT.md` | Lizenz-Nachweise (fontsource = OFL ✓) |
| Google Doc `1dQtgfok0Uen7Qs89ngcJu7zbeo6eg_Gnu8ex0xRdqcA` | Fortschritts-Ledger (chronologisch, pro Welle) |
| `gh pr list` | PR#2 / PR#4 / PR#6 — **Reihenfolge = Owner-Entscheidung** |

<sub>Erstellt am Ende der Session „Crossfade + OPFS + PWA + Profil-README".
Verifizierter Stand: `tsc` 0 · 459/459 Tests · Build grün · CI grün (HEAD `b697c73`).</sub>
