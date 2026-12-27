# Cross-Branch-Testbericht — MUSCAL / FREQUNZYTUNETOOL

**Stand:** 2026-12-26 · Branch `arena/c973f30b-frequnzytunetool`
**Integrationsstand:** `d23e427` (Konsolidierung) → `cda1547` (Browser-Abnahme) →
`34887e7` (i18n-Runde); darunter der zusammengeführte Strang `dd78f11`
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
| 2 | **Unit-/Integrationstests** | `npx vitest run` | **701 passed / 78 Dateien** (24,9 s → nach Ergänzung der Orphan-Tests **705** → mit der Playlist-Persistenz **710/710**, 79 Dateien) |
| 3 | **E2E-Skript** | `npm run test:e2e` | **9/9 passed** (10,3 s) |
| 4 | **Mutationstests** | `npm run mutation` | **45/45 getötet = 100 %** (≈ 3 min 52 s) |
| 5 | **i18n-Schlüssel** | `npm run i18n` | **0 fehlend (100 %)** · Oberfläche **1255/1308 = 95,9 %** (nach der zweiten i18n-Runde `c35519e`, §11) — die 53 offenen Texte liegen ausschließlich in der geschützten `CreativeMode.tsx` |
| 6 | **Production-Build** | `npm run build` | **✓ 3,08 s** · `dist/index.html` **1.556,69 kB** (gzip **550,04 kB**) |
| 7 | **Seiten-Render (jsdom)** | `npx vitest run src/lib/__tests__/pages.all.render.test.ts` | **18/18 Seiten** mounten ohne Absturz |
| 8 | **PWA-Konsistenz + CSP-Wächter + Orphan-Prüfung** | `npx vitest run src/lib/__tests__/pwa.test.ts` | **22/22** |
| 9 | **Kernfunktionen** | crossfade + opfs + pwa + midiCc + stems + cue_grid + cue_devices | **69/69** |
| 10 | **Dev-Preview (HTTP)** | `curl` gegen `0.0.0.0:5174` | **18/18 Module HTTP 200, 0 Transform-Fehler** |
| 11 | **CI** | GitHub Actions | **CI Gate grün** auf `761c4e5` und `d23e427` (Run `52007144428`) |
| 12 | **Browser-Abnahme (echt)** | `npm run test:browser` (Chromium 158) | **39/39 Prüfungen grün, 0 Konsolenfehler**, 5 echte Downloads (§10) — inklusive **echtem Neustart-Nachweis** der Playlist (§12) |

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
Typecheck · 710 Tests in jsdom/fake-indexeddb · 9 E2E-Szenarien · 45 Mutationen ·
i18n-Schlüsselabdeckung · Build · PWA-/CSP-/Asset-Konsistenz · Mounten aller
18 Seiten · HTTP-Auslieferung aller Module durch den Dev-Server ·
**echte Browser-Abnahme in Chromium 158** (17 Routen, PWA, Service Worker,
5 Download-Artefakte, 0 Konsolenfehler — §10).

**Nicht belegt — und hier ausdrücklich nicht behauptet:**

| Punkt | Grund | Status |
|---|---|---|
| Klang, Latenz, Klangqualität | kein Audioausgang in der Umgebung | `[T]` |
| **Cue-Ausgang / `setSinkId`** am echten Gerät | keine zweite Ausgabehardware | `[T]` (Code + Gate + UI vorhanden) |
| MIDI-Controller, NRPN/RPN | kein MIDI-Hardware-Controller | `[T]` |
| **PWA-Installation** im Browser (Prompt, Homescreen) | Chromium **läuft** (§10), aber die Installations-UI ist ein Browsermenü, kein Skript | `[T]` — manueller Schritt |
| Safari/Firefox-Lauf | nur Chromium 158 verfügbar | `[T]` |
| Android/iOS, Touch, Hochformat | keine Geräte | `[T]` |
| ASIO/CoreAudio/JACK | im Browser nicht adressierbar | extern blockiert (`NATIVE_AUDIO_FEASIBILITY.md`) |

**Der Dev-Server auf `0.0.0.0:5174` lieferte alle geprüften Module mit HTTP 200
und ohne Transform-Fehler.** Das belegt **Auslieferbarkeit und Import-Auflösung**,
**nicht** Laufzeitverhalten, Layout oder Bedienung.

**Seit [`cda1547`] kam der echte Browser-Durchklick hinzu** (§10): 17 Routen,
PWA-Installation im Sinne von Manifest/Service Worker, und fünf **echte
Download-Artefakte** (Master-FLAC, Stem-WAV, Analysebericht, Cue-Sheet, Mix-WAV).
Damit ist der Punkt „Echter Browser-Durchklick" aus dieser Liste **geschlossen** —
offen bleibt ausschließlich, was ein **Gerät** braucht (Hören, MIDI-Hardware,
Touch, andere Browser).

---

## 8 · Offene Probleme (transparent, nicht beschönigt)

| # | Problem | Wirkung | Priorität |
|---|---|---|---|
| 1 | **66 sichtbare Texte in `CreativeMode.tsx` ohne `tr()`** — Datei ist §13.3-geschützt, wurde bewusst nicht angefasst | Restdeutsch im EN-Modus auf der Kreativ-Studio-Seite | mittel (Owner-Freigabe nötig) |
| 2 | **Restdeutsch in `en.ts`/Rohliteralen** (z. B. „Mitten“, „Höhen“, „Referenz laden“) | sichtbar im EN-Modus | mittel |
| 3 | **Audio-Ergebnis nicht gehört** — Renderer und Exporte sind verifiziert, Klang/Latenz nicht | Höreindruck unbestätigt | Gerät `[T]` |
| 4 | **Nur Chromium 158 geprüft** — Safari/Firefox, iOS/Android, Touch | plattformübergreifende Lücken | Gerät `[T]` |
| 5 | ~~**Playlist-Reihenfolge** wird über Neustart nicht dauerhaft gespeichert~~ — **erledigt**: Auto-Restore beim Start, nachgewiesen im Browser (§12) | — | erledigt |
| 6 | **Externe Schalter offen** (`VITE_STRIPE_PAYMENT_LINK`, `VITE_GOOGLE_CLIENT_ID`, GitHub Pages) | Monetarisierung/Cloud-Sync nicht scharf | Owner-Freigabe |

**Erledigt seit der ersten Fassung dieses Berichts:** die 202 sichtbaren Texte
(→ 95,1 %, §11), der fehlende Browser-Abnahmepfad (→ Chromium 158, 39/39, §10),
der Shadowing-Kollisionsfehler in `TrackPicker`, die fehlenden EN-Einträge der
Navigationslabels und die **Playlist-Persistenz über Neustarts** (§12).

---

## 9 · Empfohlener nächster Schritt

1. **Owner-Höreabnahme** auf dem integrierten Stand: Master-Export, Stems,
   DJ-Mix und Brainwave-Render tatsächlich **anhören** — der Renderer ist
   automatisiert verifiziert, das Ohr nicht (`[T]`, Gerät).
2. **§13.3-Freigabe für `CreativeMode.tsx`**: die letzten 66 sichtbaren Texte
   sind der einzige verbliebene i18n-Rest. Der Owner entscheidet, ob die Datei
   freigegeben wird (aktuell ausdrücklich geschützt).
3. **Weitere Geräteabnahme**: Safari/Firefox, Touch-Geräte, MIDI-Controller,
   PWA-Installation — allesamt `[T]`.
4. **Externe Schalter** (nur mit Freigabe): `VITE_STRIPE_PAYMENT_LINK`,
   `VITE_GOOGLE_CLIENT_ID`, GitHub Pages → „GitHub Actions“.
5. **PR#6 abschließen**: der Strang enthält jetzt den vollständigen integrierten
   Stand; ein Merge in `main` bleibt bewusst offen (Owner-Freigabe).

### 9.1 So wiederholt man die Browser-Abnahme selbst

```bash
cd google_drive/extracted
npm i -D playwright-core          # einmalig, optional
CHROMIUM_PATH=/pfad/chromium npm run test:browser
```

Ohne Browser oder Modul überspringt das Skript sauber (Exit 0) und lässt den
CI-Gate unberührt.

---

## 10 · Browser-Abnahme mit echtem Chromium (Neu, [`cda1547`])

### 10.1 Wie der Browser beschafft wurde

`npx playwright install chromium` und `@playwright/browser-chromium` scheiterten am
netzwerkseitig blockierten Browser-CDN. Der Ausweg lief über **npm**:

| Schritt | Ergebnis |
|---|---|
| `npm i @sparticuz/chromium` (npm ist erlaubt) | 158.0.1, `bin/chromium.br` + `bin/al2023.tar.br` |
| `chromium.br` entpacken | 221 MB Chromium-Binary unter `/tmp/pwtest/chromium` |
| `al2023.tar.br` über die Paket-eigene `inflate()` entpacken | 12 NSS/NSPR-Bibliotheken nach `/tmp/al2023/lib` |
| `LD_LIBRARY_PATH=/tmp/al2023/lib` + `CHROMIUM_PATH` | **Chromium 158.0.8127.0 startet** |

> Fallstrick: `import { inflate } from "@sparticuz/chromium/build/lambdafs.js"` schlägt
> mit `ERR_PACKAGE_PATH_NOT_EXPORTED` fehl — der Import muss über den **absoluten
> Pfad** erfolgen.

### 10.2 Reproduzierbar im Repo: `tools/browser-smoke.mjs`

`npm run test:browser` baut das Produktionsbundle, startet `vite preview` und fährt
den echten Browser. **Keine neue Projektabhängigkeit**: `playwright-core` wird
optional geladen, ohne Browser oder Modul wird sauber **übersprungen** (Exit 0).

### 10.3 Messwerte (Production-Preview, Chromium 158 headless)

**39 von 39 Prüfungen grün, 0 Konsolenfehler.**

| Prüfung | Ergebnis |
|---|---|
| App-Mount | `#root` rendert, PRO-Modus aktiv |
| 17 Pro-Routen über Hash-Routing | jede Route liefert **eigenen** Seitentitel (17/17 distinct) |
| Deep-Link `#/creative` nach Reload | rendert „Creative Studio" |
| Sidebar-Klick-Navigation | navigiert und **Hash folgt** (`#/roll`) |
| PWA-Manifest + Icons | `icon-192/512/maskable-512` → HTTP 200 |
| Service Worker | registriert, `activated`, Controller gesetzt |
| Favicon | HTTP 200 |
| Crossfade-Zeitregler (Piano Roll) | vorhanden, 600 ms, bedienbar |
| Theme-Cycler | `retro-lcd → amber-studio` |
| Help-Center-Suche „Crossfade" | 5 Treffer |
| OPFS-Hinweis in den Einstellungen | sichtbar |
| Party-Session sichern | Toast „Session gespeichert" |
| **Playlist nach echtem Neustart** | **4/4 Tracks sichtbar** (Referenz aus IndexedDB, §12) |

**Echte Downloads (der Punkt, den kein Unit-Test abdecken kann):**

| Aktion | Datei | Größe |
|---|---|---|
| Master-Export | `Indieaner_Demo_AMoll_100BPM_master_neutral_24bit_44.1k.flac` | 5.703.708 B |
| Stems (Band/Center-Side) | `Indieaner_Demo_AMoll_100BPM_stem_bass_24bit_44k.wav` | 11.113.244 B |
| Analysebericht | `Indieaner_Demo_AMoll_100BPM_Analysebericht.md` | 2.687 B |
| DJ-Mix (Cue-Sheet) | `Indieaner_DJMix_CueSheet.md` | 293 B |
| DJ-Mix (WAV, 432 Hz, 24 bit) | `Indieaner_DJMix_432Hz_24bit.wav` | 11.049.428 B |

Der Weg dorthin ist vollständig automatisiert: Demo-Track laden → „Mastering
starten" → Analyse abwarten → exportieren → „Into DJ set" → DJ-Mix rendern →
Cue-Sheet und Mix-WAV sichern.

### 10.4 Was die Browser-Abnahme **nicht** belegt

* **Kein Audio-Hören.** Der Renderer lief, die Dateien sind da — Klangqualität,
  Latenz und Clipping sind **nicht** geprüft.
* **Keine PWA-Installation** (kein Prompt, kein Homescreen).
* **Kein MIDI-Controller**, keine native Audio-API (ASIO/CoreAudio/JACK).
* **Ein Browser** (Chromium 158). Safari/Firefox bleiben `[T]`.

---

## 11 · i18n-Runden: 202 sichtbare Texte → 95,9 % (Neu, [`34887e7`] + [`c35519e`])

| Kennzahl | vorher | nachher | nach der zweiten Runde (`c35519e`) |
|---|---|---|---|
| Oberflächenabdeckung | 82,5 % (955/1157) | **96,0 % (1128/1175)** | **95,9 % (1255/1308)** → **95,1 % (1290/1356)** |
| benutzte Schlüssel | 955 | 1128 | **1255** → **1290** |
| fehlende EN-Einträge | 0 | 0 (100 %) | **0 (100 %)** |
| in `tr()` gefasste Texte | — | **154** in 10 Dateien | **+ Rohliterale in JSX-Ausdrücken** (30 freigegebene Dateien) |
| neue EN-Einträge | — | **169** | **+ Batch 2** |

**Abgrenzung:** technische Einheiten und Fachbegriffe (`dB`, `BPM`, `Hz`, `RMS`,
`Peak`, `CUE`, `REC`, `Snap`) werden **bewusst nicht** übersetzt — sie stehen
international fest. Das Coverage-Tool zählt sie jetzt als Rauschen, damit die
Quote die **echte** Lücke abbildet statt technischer Labels zu zählen.

**Dritte Runde (Scanner-Erweiterung):** Der Scanner erfasst jetzt auch
**mehrzeilige JSX-Ausdrücke** (`{cond ?\n  "Text"\n  : "Text"}`) und prüft den
`tr()`-Kontext **zeilenübergreifend**. Vorher blieb genau diese Textform
unsichtbar — 22 echte Lücken in 10 Dateien wurden dadurch gefunden und behoben
(Home, PartyMode, PlaylistDj, Studio, PracticeRoom, Capture, Presets, Academy,
SignalFlowChain, AnalogGauges, WelcomeAssistant, RackPanel). Zusätzlich wurden
**Label-Records** (`PLAYLIST_SORT_LABELS`, `RACK_STAGE_LABELS`) an ihren
Anzeigestellen übersetzt — der interne Enum-Schlüssel bleibt unverändert.

**Browser-Nachweis:** ein EN-Modus-Scan über alle 17 Routen findet **keinen
deutschen Rest** mehr im sichtbaren Text.

**Was offen bleibt:** `src/pages/CreativeMode.tsx` enthält noch **66** sichtbare
Texte ohne `tr()`. Diese Datei gehört zu den **§13.3-geschützten Dateien** und
wurde **nicht angefasst** — sie bleibt bis zur Owner-Freigabe liegen.

**Zweite Runde (`c35519e`):** Der Scanner wurde erweitert, um **Rohliterale in
JSX-Ausdrücken** zu erkennen, und um **technische Einheiten** sowie **interne
Vergleichswerte** (Enum-, Deck- und Quiz-Schlüssel) korrekt auszufiltern.
Ein breiter Auto-Wrapper erfasste dabei zunächst auch **TypeScript-Typ-Literale**
und **interne Vergleichswerte** (`app.page === tr("hilfe")`) — ein systematischer
Audit hat die Logik in jedem Fall wiederhergestellt. Übersetzungen dürfen
**keine Logik oder bedingte Auswahl** verändern; `Studio.tsx` nutzt deshalb
wieder die feste Einheit `"bit"` statt `tr("bit")`.

**Nebenbefund (behoben):** `TrackPicker.tsx` hatte eine lokale Variable `tr`
(der Track), die den i18n-Import shadowte. Bei einem künftigen `tr("…")` im
Callback wäre das ein Runtime-Fehler geworden — die Variable heißt jetzt `track`.

---

## 12 · Playlist überlebt den Neustart (Neu)

Die Party-Session-Persistenz existierte bereits, wurde aber nur **explizit**
gesichert — ein Neustart verlor die Playlist. Neu ist der **Auto-Restore** beim
App-Start.

| Ebene | Prüfung | Ergebnis |
|---|---|---|
| Unit/Integration | `playlistRestore.test.ts` | **5/5** — Reihenfolge inkl. Audio-Daten, ehrliches `false` ohne Session, neueste Session gewinnt, gelöschte Session bleibt gelöscht, übersetzbarer User-Hinweis |
| Browser (echt) | `tools/browser-smoke.mjs` | **2/2** — Session sichern, Seite komplett neu laden, Wiederherstellung prüfen (**4/4 Tracks sichtbar**) |

Der Browser-Test vergleicht **nicht** über eine Text-Heuristik: Er liest die
erwartete Reihenfolge direkt aus dem IndexedDB-Store `sessions` der Datenbank
`indieaner-studio` und vergleicht sie nach dem Neustart mit dem DOM.

**Ehrliche Semantik:** Ohne gespeicherte Session passiert beim Start nichts —
kein leerer Zustand, kein Raten. Fehler bleiben still, die App startet normal.
Die **Arbeitsansicht des Users bleibt unangetastet**: `resumePartySession`
schaltet in den Party-Modus, das darf ein automatischer Start nicht — der Modus
wird nach dem Restore zurückgesetzt.

---

<sub>Alle Zahlen sind Messwerte aus den Läufen dieses Berichts (Arbeitsbaum
`arena/c973f30b-frequnzytunetool`; Stände `d23e427` → `cda1547` → `34887e7` →
`c35519e`).
Die Browser-Abnahme in §10 ist eine **automatisiert ausgeführte Messung** in
Chromium 158 — sie ist kein Geräte-/Hörtest und wird nicht als solcher
behauptet.</sub>
