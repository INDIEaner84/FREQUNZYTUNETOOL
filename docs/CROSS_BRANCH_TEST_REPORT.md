# Cross-Branch-Testbericht — MUSCAL / FREQUNZYTUNETOOL

**Stand:** 2026-12-26 · Branch `arena/c973f30b-frequnzytunetool`
**Integrationsstand:** `dd78f11` (Fast-Forward auf den zusammengeführten Strang) + die
in diesem Bericht beschriebenen Ergänzungen
**Zugehörig:** [`CROSS_BRANCH_INTEGRATION_REPORT.md`](CROSS_BRANCH_INTEGRATION_REPORT.md)

> **Lesehinweis zur Ehrlichkeit:** Jede Zahl unten ist ein **Messwert aus einem Lauf
> in diesem Arbeitsbaum**, kein übernommenes Zitat. Was nur **automatisiert** geprüft
> wurde, ist als solches markiert; was **Geräte** oder einen **echten Browser**
> braucht, steht in §7 und ist **nicht** behauptet.

---

## 1 · Geprüfte Ausgangsstände (verifiziert, nicht übernommen)

| Rolle | Ref | Commit | Stand |
|---|---|---|---|
| **Eigener Strang (dieser Branch, vor der Integration)** | `arena/c973f30b-frequnzytunetool` | `761c4e5` | Crossfade, OPFS, PWA-Wächter, CSP |
| **Vergleichsstrang (PR#6)** | `arena/2119af1b-frequnzytunetool` | `dd78f11` | FLAC/MP3, i18n, E2E, Cue/Grid, Stems, MIDI-CC |
| **Gemeinsamer Vorfahre** | — | `3ad13fa` (`origin/main`) | Basis beider Stränge |
| **Merge-Commit der Parallel-Session** | — | `1443e73` | „Merge arena/c973f30b-frequnzytunetool" |

**Abweichung von der Auftragsangabe (verifiziert, nicht übernommen):**
Der Auftrag nannte `647ad35` als HEAD des Vergleichsstrangs und `1f21d63` als
Vergleichsstand. Gemessen:

- `1f21d63` **existiert** in diesem Repository (Commit der Parallel-Absprache) —
  der Auftrag bezeichnete ihn als Vergleichsstand.
- Der Vergleichsstrang ist **nicht** bei `647ad35` stehen geblieben, sondern auf
  **`dd78f11`** weitergezogen (`test/docs: Merge-Abnahme abgesichert und dokumentiert`).
- Beide Werte wurden vor der Arbeit per `git rev-parse`/`git cat-file` geprüft.

**Entscheidende Feststellung:** `git rev-list --left-right --count HEAD...pr6-local`
→ `0  25`, und `git merge-base` = **mein eigener HEAD**. Der Vergleichsstrang
**enthielt meinen Branch bereits vollständig** (Merge-Commit `1443e73`). Es gab
also **keinen unaufgelösten Merge-Konflikt** mehr, sondern nur noch einen
**Abgleichs- und Prüfauftrag** — plus echte Restarbeiten (siehe §5).

---

## 2 · Was in dieser Session verändert wurde (und was nicht)

| Änderung | Art | Begründung |
|---|---|---|
| **Fast-Forward** `761c4e5 → dd78f11` | Branch-Historie | Der Vergleichsstrang enthielt meinen Branch bereits; der integrierte Stand wurde auf meinen Branch geholt, damit **ein** Stand existiert |
| **`src/pages/CreativeMode.tsx`**: §13.3-Änderung per `git apply --3way` auf die neue Basis gehoben | Arbeitsbaum, **uncommittet** | Der §13.3-Block ist Owner-gesperrt („liegen lassen"); er musste den Merge überleben, ohne committet zu werden |
| **`src/lib/__tests__/pwa.test.ts`**: +4 Tests „Verwaiste-Asset-Prüfung" | committet | Die Icon-Entscheidung des Merges (§11 im Integrationsbericht) war dokumentiert, aber **nicht erzwungen** — jetzt ist sie ein Test |
| **`docs/CROSS_BRANCH_INTEGRATION_REPORT.md` / `docs/CROSS_BRANCH_TEST_REPORT.md`** | committet | Phase G des Auftrags |
| **PR#6, PR#2, PR#4, `main`** | **unangetastet** | Auftragsregeln 6–9 |

### 2.1 Nachweis: der §13.3-Block hat den Merge überlebt

Der Block bestand aus 4 Dateien mit uncommitteten Änderungen. Ein Merge, der
`src/pages/CreativeMode.tsx` anfasst, blockiert bei uncommitteten Änderungen —
deshalb wurde **genau diese eine Datei** geparkt (Patch + Dateikopie unter
`/tmp/sec133/`), der Rest blieb unberührt:

```
Vorher (Arbeitsbaum, SHA-256):
  docs/COMPOSER_ARCHITEKTUR.md                        5d52ef0d…9607
  src/lib/composer/library.ts                         11bd0b6e…4a1d
  src/lib/composer/__tests__/library.test.ts          e0dbe807…d07e
  src/pages/CreativeMode.tsx                          aa7b67dc…7f4a1d
```

Nach dem Fast-Forward und `git apply --3way`:

- `git apply --3way` → **„Applied patch … cleanly"**, **0 Konfliktmarken**
- §13.3-Hunks weiterhin vorhanden: `composerGrowthStats`-Import (Z. 36),
  `setGrowth(composerGrowthStats(list))` (Z. 120), Speicheranzeige (Z. 1065–1069)
- PR#6-Inhalte derselben Datei erhalten: **54** `tr()`-Aufrufe
- Diff gegen HEAD: **+13/−2** — genau die §13.3-Änderung, nichts von PR#6
- Alle 4 Dateien stehen am Ende **weiterhin als uncommittet** in `git status`

---

## 3 · Vollständige Prüfkette (alle Läufe aus diesem Arbeitsbaum)

Ausgeführt in `google_drive/extracted/`, **sequenziell** (Mutationstool nie parallel
zu einem Testlauf — Fallstrick 4 der Parallel-Session).

| # | Prüfung | Befehl | Ergebnis |
|---|---|---|---|
| 1 | **Typecheck** | `npx tsc --noEmit` | **0 Fehler** |
| 2 | **Unit-/Integrationstests** | `npx vitest run` | **701 passed / 78 Dateien** (24,9 s → nach Ergänzung der Orphan-Tests **705**) |
| 3 | **E2E-Skript** | `npm run test:e2e` | **9/9 passed** (10,3 s) |
| 4 | **Mutationstests** | `npm run mutation` | **45/45 getötet = 100 %** (≈ 3 min 52 s) |
| 5 | **i18n-Schlüssel** | `npm run i18n` | **0 fehlend (100 %)** · Oberfläche **955/1157 = 82,5 %** |
| 6 | **Production-Build** | `npm run build` | **✓ 3,24 s** · `dist/index.html` **1.530,02 kB** (gzip **539,12 kB**) |
| 7 | **Seiten-Render (jsdom)** | `npx vitest run src/lib/__tests__/pages.all.render.test.ts` | **18/18 Seiten** mounten ohne Absturz |
| 8 | **PWA-Konsistenz + CSP-Wächter + Orphan-Prüfung** | `npx vitest run src/lib/__tests__/pwa.test.ts` | **22/22** |
| 9 | **Kernfunktionen** | crossfade + opfs + pwa + midiCc + stems + cue_grid + cue_devices | **69/69** |
| 10 | **Dev-Preview (HTTP)** | `curl` gegen `0.0.0.0:5174` | **18/18 Module HTTP 200, 0 Transform-Fehler** |
| 11 | **CI** | GitHub Actions | **CI Gate grün** auf `761c4e5`; auf dem integrierten Stand folgt der Push dieses Berichts |

**Abweichungen zu den Angaben des Parallel-Berichts (nachgemessen, nicht übernommen):**

| Kennzahl | Parallel-Bericht | Dieser Lauf | Erklärung |
|---|---|---|---|
| Tests | 699 | **701** | `dd78f11` (nach dem Merge) fügte 2 Tests hinzu; dieser Lauf misst `dd78f11` |
| Quellzeilen `src/` | 49.157 | **49.305** | + `dd78f11`; **zusätzlich** die uncommittete §13.3-Änderung in `CreativeMode.tsx` |
| Build | 1.529,26 kB / gzip 538,84 kB | **1.530,02 kB / gzip 539,12 kB** | Differenz durch die uncommittete §13.3-Änderung, die in den Build eingeht |

---

## 4 · Funktionsnachweis der konsolidierten Kernbereiche

Nicht „der Testlauf ist grün", sondern: **was prüft welcher Test, und was bleibt offen.**

### 4.1 Crossfade der Synth-Layer (`src/lib/audio/creative.ts`)

| Prüfung | Test | Ergebnis |
|---|---|---|
| Equal-Power-Gains: t=0 → nur A, t=1 → nur B | `crossfade.test.ts` | ✓ |
| t=0,5 → beide 1/√2 (≈ −3 dB), a²+b² = 1 (konstante Leistung) | `crossfade.test.ts` | ✓ |
| Paar-Modus: Position 0 → 1 Layer (2 Oszillatoren), 1 → 1 Layer, 0,5 → **2 Layer (4 Oszillatoren)** | `crossfade.test.ts` | ✓ |
| `setVoice()` → zurück im Einzelstimmen-Modus (Abwärtskompatibilität) | `crossfade.test.ts` | ✓ |
| Position wird auf [0,1] begrenzt | `crossfade.test.ts` | ✓ |

**Was das nicht belegt:** die **Hörprobe** (A/B mit Ohr, Pegelgleichheit im Raum).
Weiterhin `[T]` — kein Audioausgang in dieser Umgebung.

### 4.2 OPFS-Spiegel (`src/lib/opfsAudio.ts`)

| Prüfung | Test | Ergebnis |
|---|---|---|
| Gate erkennt OPFS, wenn `storage.getDirectory` existiert | `opfsAudio.test.ts` | ✓ |
| Roundtrip: WAV schreiben → lesen → Sample-Rate/Channels/Datenlänge identisch | `opfsAudio.test.ts` | ✓ |
| `listOpfsAudio` liefert IDs ohne Endung | `opfsAudio.test.ts` | ✓ |
| `deleteAudioFromOpfs` / `clearOpfsAudio` | `opfsAudio.test.ts` | ✓ |
| Unbekannte ID → `null`, **kein** Fehler | `opfsAudio.test.ts` | ✓ |
| **Ohne OPFS: alle Funktionen sind ehrliche No-Ops** (`false`/`null`/`[]`) | `opfsAudio.test.ts` | ✓ |
| Mutation `OPFS-ALWAYS-SUPPORTED` wird getötet | `npm run mutation` | ✓ |

**Verbindung in der App geprüft:** `store.ts` → `saveAudioToOpfs` (best effort beim
Speichern), `storage.ts` → `deleteAudioFromOpfs` (Aufräumen beim Löschen),
`features.opfs` als Gate, Settings-Panel „Offline-Audio-Spiegel (OPFS)".

**Was das nicht belegt:** das Verhalten mit **echter Browser-Quote** und echten
Dateisystem-Berechtigungen → `[T]`.

### 4.3 PWA / Service Worker / Icons

| Prüfung | Test | Ergebnis |
|---|---|---|
| Manifest gültiges JSON, Pflichtfelder, `display: standalone` | `pwa.test.ts` | ✓ |
| **Jedes** deklarierte Icon existiert **und hat die behauptete Pixelgröße** | `pwa.test.ts` | ✓ |
| 192 und 512 vorhanden, mindestens ein `maskable` | `pwa.test.ts` | ✓ |
| Service Worker precacht **jedes** Manifest-Icon + Shell | `pwa.test.ts` | ✓ |
| Cache-Name versioniert, keine externen Ressourcen im SW | `pwa.test.ts` | ✓ |
| CSP vorhanden und restriktiv (`default-src 'self'`) | `pwa.test.ts` | ✓ |
| **Wächter:** jede externe Herkunft im Quellcode ist CSP-erlaubt **oder** begründet dokumentiert | `pwa.test.ts` (5 Tests) | ✓ |
| **Neu:** keine verwaiste Datei in `public/` (Ausnahme: benannte Buildquellen) | `pwa.test.ts` (4 Tests) | ✓ |

**Wirksamkeitsnachweis beider Wächter** (jeweils in einer Kopie des Baums bzw.
mit temporärer Datei, Branch danach unverändert):

| Probe | Erwartung | Ergebnis |
|---|---|---|
| `https://cdn.example-neu.com` temporär in `src/lib/audio/djmix.ts` | Fehlschlag | **1 failed** — Meldung nennt Origin **und** Datei |
| PR#6-`index.html` ohne CSP | Fehlschlag | **2 failed** (alter CSP-Test + Wächter) |
| `public/ghost-asset.png` temporär abgelegt | Fehlschlag | **1 failed** — „Verwaiste Datei(en) in public/: ghost-asset.png" |

**Aufgelöster Cache-Konflikt:** Beide Stränge hatten unabhängig auf `indieaner-v3`
erhöht, bei unterschiedlicher Shell-Liste → gleicher Name bei anderem Inhalt hätte
bei Bestandsnutzern die alte Shell stehen lassen. Der integrierte Stand nutzt
**`indieaner-v4`**; `activate` löscht fremde Caches. Ein Audit über `public/`
(Manifest ↔ Precache ↔ `index.html` ↔ Dateibestand) findet **keine** Inkonsistenz
und **keinen** verwaisten Cache-Eintrag.

**Was das nicht belegt:** die tatsächliche Installation im Browser, die
Cache-Invalidierung bei einem echten Versionswechsel, Offline-Start → `[T]`.

### 4.4 Weitere konsolidierte Bereiche (gezielt nachgeprüft)

| Bereich | Beleg |
|---|---|
| FLAC-Encoder (eigener Encoder, RFC 9639) | `flac.test.ts` ✅ · `tools/verify-flac.py` ✅ |
| Stems (Band/Center, **keine** neuronale Trennung) | `stems.test.ts` 9/9 ✅ |
| MIDI-CC mit Learn-Modus (7-Bit-CC, **kein** NRPN/RPN) | `midiCc.test.ts` 7/7 ✅ |
| Cue-/Grid-System, Cue-Ausgang | `cue_grid.test.ts` 13/13 ✅ · `cue_devices.test.ts` 5/5 ✅ |
| i18n (DE/EN) | Schlüssel 0 fehlend; Oberfläche 82,5 % ✅ |
| Master-E2E (Export pegelneutral, Stale-Discard) | 9/9 ✅ |

---

## 5 · Abgleich der Aussagen des Parallel-Berichts (Spot-Checks)

Der Parallel-Bericht (`docs/CROSS_BRANCH_INTEGRATION_REPORT.md`, Abschnitte 4–12)
wurde **nicht übernommen**, sondern stichprobenartig nachgemessen:

| Behauptung im Parallel-Bericht | Nachprüfung | Ergebnis |
|---|---|---|
| „`sw.js` mit Cache `indieaner-v4`" | `grep 'const CACHE'` | **bestätigt** ✅ |
| „`icon-maskable-512` bleibt; `icon-1254` wird nicht deklariert" | Manifest + Inventar | **bestätigt** ✅ (Datei im Repo, nicht im Manifest/Precache) |
| „`@fontsource-variable/*` bleiben; die statischen `@fontsource/*` entfallen" | `git grep fontsource` + `npm ci` | **bestätigt** ✅ — nur Variable-Pakete installiert; `src/fonts.css` bindet sie per `@font-face` ein; `productization.test.ts` sichert das ab |
| „Crossfade erhalten" | `grep` in `creative.ts` + 9 Tests | **bestätigt** ✅ |
| „OPFS-Hook in `store.ts` und `storage.ts`" | `grep` | **bestätigt** ✅ |
| „i18n-Oberfläche 82,5 %" | `npm run i18n` | **bestätigt** ✅ (955/1157) |
| „Mutationstest 45/45" | `npm run mutation` | **bestätigt** ✅ |
| „keine`allowedHosts: true`" | `vite.config.ts` | **bestätigt** ✅ (feste Port-/Preview-Bindung) |
| „CSP vorhanden" | `index.html` | **bestätigt** ✅ |

**Eine Einschränkung, die der Parallel-Bericht nicht nennt** (hier ergänzt):
`icon-1254.png` (987 kB) liegt als **Buildquelle** im Repo — sie wird weder vom
Manifest noch vom Precache referenziert. Das ist eine bewusste Entscheidung
(kein Cache-Ballast), war aber bis jetzt **nirgends erzwungen**. Der neue
Orphan-Test macht sie jetzt überprüfbar.

---

## 6 · Konsolidierungsentscheidungen dieser Session

| Punkt | Entscheidung | Begründung |
|---|---|---|
| **Branch-Historie** | Fast-Forward auf `dd78f11` statt eines zweiten Merges | Der Vergleichsstrang enthielt meinen Branch bereits (`merge-base` = mein HEAD). Ein erneuter Merge hätte dieselben Bäume erneut gemergt — ohne Erkenntnisgewinn, mit Konfliktrisiko. |
| **`@fontsource` vs. `@fontsource-variable`** | **Variable** bleibt (Fremdseite) | `src/fonts.css` bindet genau die Variable-Dateien per `@font-face` ein; `productization.test.ts` prüft das; die statischen Pakete werden von keinem Import mehr gebraucht. Beide Varianten sind OFL — die Entscheidung ist **technisch**, nicht lizenzrechtlich. |
| **Service-Worker-Cache** | `indieaner-v4` bleibt | Kollision ausdrücklich aufgelöst (§4.3). |
| **`icon-1254.png`** | **bleibt im Repo** (Buildquelle), nicht im Manifest/Precache | Die Parallel-Session hat das bewusst entschieden; die Datei ist Quelle für `tools_make_icons.py` und das Logo des Profil-READMEs. Wird jetzt durch den Orphan-Test als Buildquelle **begründet** geführt. |
| **§13.3-Block** | bleibt **uncommittet** | Owner-Entscheidung „liegen lassen (später)". Rekonstruiert per 3-Wege-Patch, byte-nah belegt (§2.1). |
| **PR#2 / PR#4** | nicht angefasst | Fremde Branches, beide `CONFLICTING`; Mergereihenfolge ist Owner-Entscheidung. |
| **`main`** | nicht angefasst | Auftragsregel 8. |

---

## 7 · Automatisiert geprüft vs. tatsächlich ausgeführt

**Automatisiert belegt (in diesem Lauf gemessen):**
Typecheck · 705 Tests in jsdom/fake-indexeddb · 9 E2E-Szenarien · 45 Mutationen ·
i18n-Schlüsselabdeckung · Build · PWA-/CSP-/Asset-Konsistenz · Mounten aller
18 Seiten · HTTP-Auslieferung aller Module durch den Dev-Server.

**Nicht belegt — und hier ausdrücklich nicht behauptet:**

| Punkt | Grund | Status |
|---|---|---|
| Klang, Latenz, Klangqualität | kein Audioausgang in der Umgebung | `[T]` |
| **Cue-Ausgang / `setSinkId`** am echten Gerät | keine zweite Ausgabehardware | `[T]` (Code + Gate + UI vorhanden) |
| MIDI-Controller, NRPN/RPN | kein MIDI-Hardware-Controller | `[T]` |
| **PWA-Installation** im Browser | Chromium-Download **netzwerkseitig blockiert** (nur github/npm/pypi erlaubt); `npx playwright install chromium` schlägt fehl | `[T]` — externes Hindernis |
| Echter Browser-Durchklick (Klick auf „WAV exportieren", Download) | wie oben | `[T]` |
| Safari/Firefox-Lauf | keine Browser verfügbar | `[T]` |
| Android/iOS, Touch, Hochformat | keine Geräte | `[T]` |
| ASIO/CoreAudio/JACK | im Browser nicht adressierbar | extern blockiert (`NATIVE_AUDIO_FEASIBILITY.md`) |

**Der Dev-Server auf `0.0.0.0:5174` lieferte alle geprüften Module mit HTTP 200
und ohne Transform-Fehler.** Das belegt **Auslieferbarkeit und Import-Auflösung**,
**nicht** Laufzeitverhalten, Layout oder Bedienung.

---

## 8 · Offene Probleme (transparent, nicht beschönigt)

| # | Problem | Wirkung | Priorität |
|---|---|---|---|
| 1 | **202 sichtbare Texte ohne `tr()`** → EN-Modus bleibt an diesen Stellen deutsch (82,5 % Oberflächenabdeckung) | Sprachumschaltung unvollständig | mittel |
| 2 | **Restdeutsch in `en.ts`/Rohliteralen** (z. B. „Mitten“, „Höhen“, „Referenz laden“) | sichtbar im EN-Modus | mittel |
| 3 | **202 sichtbare Texte** verteilen sich auf PlaylistDj (48), CreativeMode (48), Academy (25), Capture (20), PracticeRoom (16), PianoRoll (15) | Konkretisierung für #1 | — |
| 4 | **Chromium nicht installierbar** → kein echter Browser-Abnahmepfad in dieser Umgebung | Browser-Abnahme bleibt `[T]` | Umgebung |
| 5 | **Playlist-Reihenfolge** wird über Neustart nicht dauerhaft gespeichert | Sessions nur | niedrig |
| 6 | **i18n-Oberfläche** schrumpfte durch die Übernahme der neuen Seiten (100 % → 82,5 %) | bewusste Abwägung, aber sichtbar | mittel |

---

## 9 · Empfohlener nächster Schritt

1. **Owner-Browser-Abnahme** auf dem integrierten Stand: Jam, Academy, PianoRoll,
   Capture, Master-Export, PWA-Installation, Cue-Ausgang und MIDI-Controller.
2. **i18n-Runde**: die 202 Texte nach der Trefferliste aus
   `node tools/i18n-coverage.mjs` in `tr()` fassen — der zweitgrößte sichtbare
   Qualitätshebel nach der Integration.
3. **Externe Schalter** (nur mit Freigabe): `VITE_STRIPE_PAYMENT_LINK`,
   `VITE_GOOGLE_CLIENT_ID`, GitHub Pages → „GitHub Actions“.
4. **PR#6 abschließen**: der Strang enthält jetzt den vollständigen integrierten
   Stand; ein Merge in `main` bleibt bewusst offen (Owner-Freigabe).

<sub>Alle Zahlen sind Messwerte aus den Läufen dieses Berichts (Arbeitsbaum
`arena/c973f30b-frequnzytunetool`, integrierter Stand `dd78f11` + Orphan-Tests).
Keine Angabe stammt aus einer Gerätemessung — es gab keine.</sub>
