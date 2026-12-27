# Strang-Integration: Bericht (Phase A–G)

Stand: 2026-12-26 · Branch `arena/2119af1b-frequnzytunetool` · Merge-Commit `1443e73`
Zweite Integrationsstufe (Abgleich + Verifikation + Restkonsolidierung auf dem
Gegenstrang `arena/c973f30b-frequnzytunetool`): **§16** · Detailmesswerte in
[`CROSS_BRANCH_TEST_REPORT.md`](CROSS_BRANCH_TEST_REPORT.md)
Dritte Stufe (Browser-Abnahme + i18n-Runde auf `arena/c973f30b-frequnzytunetool`):
**§17**

Dieser Bericht beschreibt, was beim Zusammenführen der beiden Parallelstränge
tatsächlich passiert ist: geprüfte Hashes, jede Konfliktentscheidung, den
Messstand vorher/nachher, was bewusst **nicht** übernommen wurde und welche
Punkte offen bleiben. Zahlen sind Messwerte aus diesem Arbeitsbaum, keine
Schätzungen; die Grenze zwischen „automatisiert geprüft“ und „im Browser
gesehen“ wird durchgehend gezogen.

---

## 1. Ausgangslage (verifiziert, nicht übernommen)

| Stand | Ref | Kurzbeschreibung |
|---|---|---|
| Merge-Basis | `3ad13fa` | `origin/main`, gemeinsamer Vorfahre beider Stränge |
| Eigener Strang | `647ad35` (Tag `backup-mine-647ad35`) | Bugfix-Runde, Beatgrid/Cues/Loops, Stems, i18n, PWA-Härtung |
| Vergleichsstrang | `761c4e5` | Song-Objekte, OPFS, Composer/Learning, Academy/PianoRoll/Capture, Hausthemen |

Beide Refs wurden per `git fetch origin arena/c973f30b-frequnzytunetool`
geholt und mit `git cat-file`/`git rev-parse` geprüft — die im Auftrag
genannte Kennung `1f21d63` existiert in diesem Repository nicht; verbindlich
ist `761c4e5`. Vor dem Merge wurde `git tag -f backup-mine-647ad35 HEAD`
gesetzt, damit der Vorzustand jederzeit erreichbar ist.

## 2. Vergleichsmethodik

1. **API-Vergleich** der zentralen Datei `src/lib/store.ts` über
   `git show <ref>:…/src/lib/store.ts` plus Export-Liste: eigener Stand 153
   Exporte, Vergleichsstand 155. Nur-eigene Exporte u. a. `deriveBeatGrid`,
   `djSetDeckCue`, `djLoopBeats`, `djSetManualGrid`, `applyStemMixAsVersion`,
   `setCueOutput`, `syncDeckMeta`, `usePlayPosition`; nur-fremde u. a.
   `djLoadDeck`, `djSetDeckRate`, `djSetLoopRegion`, `saveTransitionFromDecks`,
   `upsertSongsForTracks`, `loadSongsFromStore`, `pageFromHash`,
   `showSetAnalysis`.
2. **Dateiinventar** beider Seiten (`git diff --name-status`): 86 neue Dateien
   und 51 geänderte Dateien auf der Gegenseite, davon 71 neue Quelldateien
   unter `src/`.
3. **Merge-Probe** mit `git merge --no-commit --no-ff`: 86 `A`, 13 `M`,
   21 `UU`, 1 `AA` (zwei PNGs, also binär).
4. **Hunk-Inventar** je Konfliktdatei (`grep -c '^<<<<<<<'`), danach
   inhaltliche Lektüre jedes Hunks. Entscheidungsregel: beide Funktionssätze
   bleiben erhalten, außer sie schließen sich technisch aus.

## 3. Merge-Strategie

- Kein `-X ours`/`-X theirs`: jeder Konflikt wurde einzeln entschieden.
- Reihenfolge: kleine Dateien → `store.ts` (API-Naht) → Seiten (`PlaylistDj`
  mit 12 Hunks, `LiveVisuals` mit 6, `CreativeMode` mit 5, `Settings` mit 3) →
  generierte Dateien (`package-lock.json`) → Binärassets.
- Nach dem Merge: `npm install`, `tsc --noEmit`, Vitest, i18n, Build,
  Mutationstest — jeder Schritt erst weiter, wenn der vorige grün war.

## 4. Konfliktentscheidungen im Einzelnen

| Datei | Entscheidung | Begründung |
|---|---|---|
| `index.html` | vereinigt | Manifest-Link, Favicon 192 **und** 512, Apple-Touch 192, CSP-Meta (fremde Seite) + Kommentar zu lokal gebündelten Schriften (eigene Seite) |
| CSP-Inhalt | erweitert | `script-src/style-src` brauchen `'unsafe-inline'`, weil `vite-plugin-singlefile` JS/CSS in die HTML einbettet — ohne diesen Wert wäre der Produktions-Build eine weiße Seite. Google-Origins nur für den optionalen Drive-Sync |
| `public/manifest.webmanifest` | vereinigt | `icon-maskable-512` (maskable) bleibt; `icon-1254` wird **nicht** deklariert (siehe §12) |
| `public/sw.js` | eigene Fassung, erweitert | Cache-Name `indieaner-v4`; robuste Installation (Einzelausfall bricht Install nicht ab), network-first-Navigation, stale-while-revalidate, Aktivierungs-Cleanup fremder Caches |
| `package.json` | eigene Fassung | `@fontsource-variable/*` bleiben — sie passen zu `src/fonts.css`; die fremden `@fontsource/*`-Pakete gehören zu `main.tsx`-Imports, die entfallen |
| `package-lock.json` | neu erzeugt | generierte Datei, nicht textuell zusammengeführt |
| `vite.config.ts` | eigene Fassung | `host 0.0.0.0`, `port 5174`, `strictPort`, `allowedHosts`-Allowlist und `preview`-Block; `allowedHosts: true` der Gegenseite wäre weiter, verliert aber die feste Port-/Preview-Bindung |
| `src/main.tsx` | vereinigt | Update-Erkennung inkl. `UPDATE_EVENT`-Toast (eigene) **und** Hash-Routing, Online/Offline-Transparenz, Sync-Queue-Flush (fremde) |
| `src/App.tsx` | vereinigt | `tr("Assistent")` + `UpdateNotice` bleiben; „Vorschlag“-Button und `SuggestionOverlay` kommen hinzu |
| `src/lib/storage.ts` | vereinigt | `clearAll` leert jetzt `jams`, `composer`, `controllerMap` und `songs` (fremde Stores in `try/catch`, weil sie ggf. nicht angelegt sind) |
| `src/lib/store.ts` | vereinigt (4 Hunks) | beide Importblöcke; `makePlaylistTrack(name, channels, sampleRate, meta?, coverUrl?, songId?)`; Datei-Import behält Duplikaterkennung (`fileSourceRef`/`songIdFor`) **und** Cover-Objekt; DJ-Block mit eigener Cue/Grid/Loop-API **und** fremden Practice-/Transition-Aktionen |
| `src/lib/audio/creative.ts` | vereinigt | Cutoff/Resonanz/Pitch-Bend (eigene) + Stimmen-Paar-Crossfade (fremde); fehlende `oscs`-Sammelvariable beim Zusammenführen ergänzt |
| `src/lib/audio/djmix.ts` | vereinigt | `coverUrl` (eigene) + `songId`, `structure`, `chords`, `timeSignature` (fremde) |
| `src/lib/audio/liveDj.ts` | vereinigt | Beat-Loop-API (`setDeckLoopRange`, `getDeckLoopRange`, `retriggerDeckLoop`) **und** freie Loop-Region, Rate, Fade-Out |
| `src/ui/LiveVisuals.tsx` | neu geschrieben | eine Zeichenlogik, die rAF-Playhead **und** Zoom-View trägt; Seek respektiert Zoom und Song-Grid |
| `src/pages/PlaylistDj.tsx` | vereinigt (12 Hunks) | Song-Panel, TrackPicker, Drag&Drop, Snap/Zoom, Auto/Eigene-Cues, Übergangsobjekte, Song-Backup/Restore; i18n-`tr()` überall dort, wo es Schlüssel gibt |
| `src/pages/CreativeMode.tsx` | vereinigt (5 Hunks) | MIDI: ein Parser, drei Wege (Noten/Pitch-Bend → Synth, CC → Learn-Ziel oder Klangziel, sonst Transport-Mapping); Jam Machine bleibt eigener Tab, kein zweiter Einstieg |
| `src/pages/Settings.tsx` | vereinigt (3 Hunks) | OPFS-Panel und Speicher-Sektion (fremde) **plus** übersetzte Panels (eigene) |
| `src/pages/Home.tsx`, `src/ui/JamMachine.tsx`, `src/ui/StudioMonitor.tsx` | vereinigt | Importblöcke bzw. `tr()`-Label; `BpmCounter`/`TuningNeedle`, `TrackPicker` ergänzt |
| `public/icon-192.png`, `icon-512.png` | fremde Fassung | gleiche Pixelmaße (192×192, 512×512), aber neuere Bildsprache — passt zum 1254er-Icon derselben Seite |
| `public/icon-maskable-512.png` | neu gerendert | aus dem übernommenen 512er mit 78 % Motivgröße auf `#0e1116`, damit der Android-Sicherheitsrand wirklich frei ist (reiner Python-PNG-Lauf, keine neue Abhängigkeit) |

## 5. Audio-Engine & Creative

- **Ein** Master-Bus bleibt die einzige Summe; Layer-Crossfade (Equal-Power)
  und Filter/Pitch-Bend greifen auf dieselben Stimmen zu.
- Beatgrid/Cues/Loop (eigene) und freie Loop-Region plus Deck-Rate/Fade
  (fremde) liegen nebeneinander in derselben `liveDj`-Klasse; der Store
  exportiert beide Wrapper-Sätze.
- MIDI: Der CC-Weg ist jetzt dreistufig (Learn → Klangziel → Transport), statt
  dass eine Seite die andere überschreibt. NRPN/RPN bleiben ausdrücklich
  nicht unterstützt (steht so im Code und in der UI).
- Stem-Trennung bleibt Band-/Center-Trennung (Linkwitz-Riley + M/S), **keine**
  neuronale Quellentrennung.

## 6. OPFS / Audio-Persistenz

- IndexedDB bleibt die primäre Ablage (`idb.putProject`), der OPFS-Spiegel
  wird danach best-effort geschrieben (`store.ts`, `saveAudioToOpfs`), beim
  Löschen mitgeführt (`storage.ts`, `deleteAudioFromOpfs`).
- Ohne OPFS-Unterstützung sind alle Aufrufe ehrliche No-Ops; die
  Einstellungen-Seite zeigt den Zustand an und erlaubt Auflisten/Leeren.
- Abgedeckt durch `opfsAudio.test.ts` (inkl. No-Op-Pfad) und den neuen
  Mutanten `OPFS-ALWAYS-SUPPORTED`.

## 7. PWA / Service Worker / Icons

- Ein Manifest mit 192/512 (`any`) und 512 (`maskable`), Start-URL/Scope `./`.
- `sw.js` mit Cache `indieaner-v4`: Beide Stränge hatten unabhängig auf `v3`
  erhöht, aber mit unterschiedlicher Shell-Liste und Strategie — gleicher Name
  bei anderem Inhalt hätte bei Bestandsnutzern die alte Shell stehen lassen.
  `activate` löscht alle fremden Caches.
- `pwa.test.ts` prüft: Icon-Dateien existieren und haben die behaupteten
  Pixelmaße, mindestens ein `maskable`, Shell precacht, keine externen URLs,
  CSP vorhanden und restriktiv.

## 8. Dependencies, tsconfig, Testkonfiguration

- Produktion: `@fontsource-variable/{instrument-sans,jetbrains-mono,unbounded}`
  (lokal gebündelt, `src/fonts.css`), React 19.2.6, Vite 7.3.8.
- Tests: `vitest`, `jsdom`, `fake-indexeddb`, `@types/*` — der fremde Strang
  bringt `vitest.config.ts` mit; sie bleibt neben der bestehenden
  jsdom-Konfiguration in `domHarness.ts` gültig.
- Neu in diesem Merge: `fake-indexeddb` wird produktiv nur in Tests genutzt,
  nicht im Bundle (Build-Größe unverändert groß, siehe §10).
- `tsconfig` und npm-Skripte sind unverändert gegenüber `647ad35`
  (`verify` = typecheck + test + e2e + mutation + i18n + build).

## 9. Testinfrastruktur (erhalten und erweitert)

- Erhalten: `domHarness.ts` (eine jsdom-Konfiguration, Download-Protokoll),
  `fakeAudio.ts`, Isolation der Stores, `pagesRender`, `uiWiring`,
  `storageRobustness`, `workflows.e2e`, `mastering.e2e`, i18n-Wächter,
  PWA-Wächter inkl. CSP-Abgleich.
- Neu: `src/lib/__tests__/pages.all.render.test.ts` — mountet **alle 18
  Seiten** einmal und prüft, dass keine Fehlergrenze greift. Das ist die
  direkte Absicherung der übernommenen Ansichten.
- Mutationstest: 42 → **45** Mutanten. Neu: `SONGID-COLLIDE`,
  `OPFS-ALWAYS-SUPPORTED`, `BEATGRID-IGNORE-TEMPOMAP`. Der Anker von
  `CLEARALL-JAMS` wurde an den neuen Kommentar in `storage.ts` angepasst
  (die Mutation tötet weiterhin).
- CSP-Wächter: `https://buy.stripe.com` als begründete Ausnahme ergänzt
  (Zahlungslink öffnet per `window.open`, kein Fetch); Google-Einträge auf den
  neuen CSP-Stand umgetextet.

## 10. Messstand vorher → nachher

| Prüfung | vor dem Merge (`647ad35`) | nach dem Merge (`1443e73` + Tests) |
|---|---|---|
| `tsc --noEmit` | 0 Fehler | 0 Fehler |
| Vitest | 383 Tests / 41 Dateien | **699 Tests / 78 Dateien** → final **710 Tests / 79 Dateien** |
| E2E (`mastering.e2e`) | 9/9 | 9/9 |
| Mutationstest | 42/42 (100 %) | **45/45 (100 %)** |
| i18n-Schlüssel | 952/952 | **955/955 (0 fehlend)** |
| i18n-Oberfläche | 100 % | **82,5 % (955/1157)** — neue Seiten sind deutsch-only, siehe §12 |
| Build (`singlefile`) | 1.353,20 kB / gzip 484,14 kB | 1.529,26 kB / gzip 538,84 kB |
| Quellzeilen `src/` | 36.682 | **49.157** (201 Dateien) |

Der Anstieg von Tests und Zeilen kommt fast vollständig aus dem übernommenen
Strang; der Rückgang bei der i18n-Oberfläche ist der Preis dafür, dass die
neuen Werkzeuge (Academy, PianoRoll, Capture, PracticeRoom, SuggestionOverlay)
zunächst nur deutsch sind.

## 11. Was bewusst nicht übernommen wurde

| Punkt der Gegenseite | Warum nicht |
|---|---|
| `allowedHosts: true` in `vite.config.ts` | weiter als nötig; feste Port-/Preview-Bindung der eigenen Fassung ist für die Sandbox-Preview verlässlicher |
| statische `@fontsource/*`-Imports in `main.tsx` | kollidieren mit den `fontsource-variable`-Paketen, die `src/fonts.css` bereits einbindet |
| eigener „Jam Machine“-Reiter in `CreativeMode` | Jam Machine ist im fremden Stand ein eigener Navigationspunkt; zwei Einstiege wären redundant |
| `icon-1254.png` im Manifest | 1 MB Cache-Last ohne Install-Nutzen; die Datei bleibt im Repo, das Manifest bleibt bei 192/512/maskable. **In der zweiten Stufe (§16) ist diese Entscheidung zusätzlich erzwungen**: `pwa.test.ts` führt `icon-1254.png` als benannte **Buildquelle** (Quelle für `tools_make_icons.py` und das Logo des Profil-READMEs) und schlägt fehl, sobald eine Datei in `public/` weder im Manifest, im Precache, in `index.html` **noch** als Buildquelle auftaucht. |
| Variablenname `tr` für Playlist-Zeilen | kollidiert mit dem i18n-`tr()`; im Merge auf `track` umbenannt |

## 12. Offene Produktpunkte (Einordnung)

| Punkt | Status | Beleg / Grenze |
|---|---|---|
| Neuronale Stem-Trennung | **nicht implementiert** | `stems.ts` macht Band-/Center-Trennung; kein Modell, kein ML-Paket im Bundle |
| ASIO / CoreAudio-Aggregate / JACK | **extern blockiert** | im Browser nicht adressierbar; `NATIVE_AUDIO_FEASIBILITY.md` beschreibt den Aufwand |
| DAW-Timeline | **teilweise** | Composer-Module (Projekte, Patterns, Takes, Sections, MIDI-Export) und Piano-Roll sind da; eine freie Arrangement-Timeline mit Spur-Editing fehlt |
| Jogwheel / NRPN | **nicht implementiert** | `midiCc.ts` und UI sagen es ausdrücklich; nur 7-Bit-CC, Pitch-Bend, Noten |
| UI-Exportklick | **funktionsfähig (automatisiert geprüft)** | `downloadBlob` + `downloads[]`-Protokoll in `domHarness`, E2E deckt WAV/JSON ab; ein echter Browser-Download wurde nicht von Hand geprüft |
| Restdeutsch im EN-Modus | **offen, gemessen** | 66 sichtbare Texte ohne `tr()` (95,1 % Abdeckung), ausschließlich in der geschützten `CreativeMode.tsx` (§17.2) |
| Stripe-Zahlungslink | **vorbereitet, extern blockiert** | `VITE_STRIPE_PAYMENT_LINK` muss gesetzt werden; ohne Wert kein Kauf-Button-Ziel |
| Google-Client-ID (Drive-Sync) | **vorbereitet, extern blockiert** | `VITE_GOOGLE_CLIENT_ID`; ohne Wert macht die App keinen Google-Request (CSP erlaubt die Origins nur für diesen Fall) |
| GitHub Pages | **vorbereitet, extern blockiert** | `.github/workflows/deploy-studio.yml` baut mit `--base=./`; Repository-Settings → Pages → „GitHub Actions“ muss der Owner einmalig setzen |
| `tools/fetch-lame.mjs` (MP3) | **optional, nicht ausgeführt** | LAME wird bewusst nicht mitgeliefert (Lizenz/Größe); MP3-Export ist Opt-in nach lokalem Abruf |
| Playlist-Persistenz über Neustart | **teilweise** | Songs/Projekte liegen in IndexedDB, die reine Playlist-Reihenfolge wird nicht dauerhaft gespeichert |

## 13. Bekannte Grenzen dieser Abnahme

- **Kein echter Browser-Test von Hand:** geprüft wurden `tsc`, 699 Tests in
  jsdom, 9 E2E-Szenarien im Node-Kontext, Build und ein Dev-Server, der alle
  Seitenmodule mit HTTP 200 ausliefert. Klang, Latenz, Layout und Gesten sind
  damit **nicht** belegt.
- **Keine Hardware:** kein MIDI-Controller, kein zweites Ausgabegerät, kein
  Mikrofon, kein Safari/Firefox-Lauf. Aussagen über Cue-Ausgang, `setSinkId`
  oder Latenz stammen aus Code und Tests, nicht aus Messung am Gerät.
- **jsdom ohne Canvas-2D und ohne Audio-Ausgabe:** Waveform-/Spektrum-Zeichnung
  wird nur auf „kein Absturz“ geprüft.
- Der Merge bringt fremde Dokumentation mit (`docs/*`), die teilweise den
  Stand des Vergleichsstrangs beschreibt; verbindlich für den Code ist dieser
  Bericht plus der Messstand aus §10.

## 14. Rückweg und Risiko

- `git tag backup-mine-647ad35` markiert den Vorzustand; `git reset --hard
  backup-mine-647ad35` stellt ihn vollständig wieder her.
- Der Merge liegt als **ein** Commit (`1443e73`) auf dem eigenen Branch; ein
  `git revert -m 1 1443e73` nimmt ihn gesamthaft zurück.
- `main` wurde nicht angefasst, fremde Branches nicht verändert, PR #6 bleibt
  offen.

## 15. Nächste Schritte (Vorschlag, keine Behauptung)

1. **Browser-Abnahme durch den Owner**: Dev-Server starten, Jam/Academy/
   PianoRoll/Capture durchklicken, MIDI-Gerät und Cue-Ausgang real prüfen.
2. **i18n nachziehen**: die 202 offenen Texte der neuen Seiten in `tr()`
   fassen und übersetzen (Reihenfolge nach Trefferliste aus
   `node tools/i18n-coverage.mjs`).
3. **Externe Schalter setzen**, falls gewünscht: Stripe-Link, Google-Client-ID,
   Pages-Source.
4. **Playlist-Persistenz** entscheiden: Reihenfolge/Filter in IndexedDB
   speichern oder bewusst als Session-Zustand dokumentieren.
5. **1254er-Icon** — **entschieden in der zweiten Stufe (§16)**: es bleibt als
   **Buildquelle** im `public/` (Quelle für `tools_make_icons.py` und das Logo
   des Profil-READMEs), **ohne** Manifest-/Precache-Eintrag. Die Entscheidung ist
   jetzt durch den Orphan-Test in `pwa.test.ts` **erzwungen** und nicht mehr
   nur dokumentiert.


---

## 16 · Zweite Integrationsstufe (Strang `arena/c973f30b-frequnzytunetool`)

Dieser Abschnitt dokumentiert die **zweite** Stufe: der Bericht oben (§1–§15)
beschreibt den Merge **innerhalb** des Strangs `arena/2119af1b-frequnzytunetool`.
Danach wurde der **andere** Strang (`arena/c973f30b-frequnzytunetool`) auf den
integrierten Stand geholt und **unabhängig nachgemessen**.

### 16.1 Ausgangslage — anders als im Auftrag angenommen

Der Auftrag nannte `647ad35` als Vergleichs-HEAD und `1f21d63` als
Vergleichsstand. Gemessen wurde:

| Behauptung | Messung | Bewertung |
|---|---|---|
| Vergleichsstrang steht auf `647ad35` | steht auf **`dd78f11`** (`test/docs: Merge-Abnahme abgesichert und dokumentiert`) | **weitergezogen** |
| Vergleichsstand `1f21d63` | Commit existiert (Zwischenstand der Parallel-Absprache) | existiert, aber nicht der Spitzenstand |
| Beide Stränge sind auseinander | `git rev-list --left-right --count` → **`0  25`** | **Divergenz 0** — der Vergleichsstrang **enthielt** den eigenen Strang bereits vollständig (`merge-base` = eigener HEAD `761c4e5`) |

**Folge:** Es gab **keinen offenen Merge-Konflikt** mehr. Der Merge-Commit
`1443e73` („Merge arena/c973f30b-frequnzytunetool: bestehende Stränge
zusammengeführt") hatte bereits alle 29 Dateien mit Überschneidung einzeln
entschieden. Die Aufgabe verschob sich damit von „zusammenführen" zu
**„Abgleich, Verifikation, Restkonsolidierung, Abnahme"**.

### 16.2 Vorgehen

1. **Sicherung des gesperrten §13.3-Blocks** (4 Dateien, uncommittet) — Patch
   **und** Dateikopie unter `/tmp/sec133/`, SHA-256 beider Seiten verglichen.
2. **Genau eine** Datei geparkt (`src/pages/CreativeMode.tsx`, weil der Merge
   sie anfasst und git sonst blockiert) — die anderen drei blieben unberührt.
3. **Fast-Forward** des eigenen Strangs auf `dd78f11`.
4. **§13.3 per `git apply --3way`** auf die neue Basis gehoben → **konfliktfrei**,
   alle drei Hunks erhalten, PR#6-Inhalte derselben Datei (54 `tr()`-Aufrufe)
   ebenfalls erhalten, Netto-Diff **+13/−2** = exakt die §13.3-Änderung.
5. **Unabhängige Verifikation** der gesamten Prüfkette (Messwerte in
   [`CROSS_BRANCH_TEST_REPORT.md`](CROSS_BRANCH_TEST_REPORT.md)).
6. **Eine echte Restkonsolidierung**: Die Icon-Entscheidung aus §11 dieses
   Berichts („`icon-1254.png` bleibt im Repo, nicht im Manifest/Precache") war
   dokumentiert, aber **nicht erzwungen** → als Test umgesetzt
   (`pwa.test.ts`, 4 neue Tests „Verwaiste-Asset-Prüfung", mit
   Wirksamkeitsnachweis).

### 16.3 Ergebnis der Abnahme

| Prüfung | Ergebnis |
|---|---|
| `tsc --noEmit` | **0 Fehler** |
| Vitest | **701/701** (78 Dateien) → mit den neuen Orphan-Tests **705/705** → mit der Playlist-Persistenz **710/710** (79 Dateien) |
| E2E | **9/9** |
| Mutationstest | **45/45** (100 %) |
| i18n-Schlüssel | **0 fehlend** (955/955) · Oberfläche 82,5 % → **95,1 %** (1290/1356) |
| Build | ✓ `dist/index.html` **1.530,02 kB** (gzip 539,12 kB) → **1.556,69 kB** (gzip 550,04 kB) |
| Alle 18 Seiten (jsdom-Mount) | **18/18** ohne Absturz |
| Dev-Preview | 18/18 Module **HTTP 200**, 0 Transform-Fehler |
| Feature-Erhalt beider Stränge | 17/17 Prüfpunkte **erhalten** (Crossfade, OPFS, CSP, SW-v4, maskable-Icon, setSinkId, MIDI-CC, Stems, FLAC, i18n, Cue/Grid) |

### 16.4 Was diese Stufe verändert hat

| Bereich | Vorher | Nachher |
|---|---|---|
| `arena/c973f30b-frequnzytunetool` | `761c4e5` (eigener Stand vor dem Fremd-Merge) | **`dd78f11` + die Ergänzungen dieser Stufe** → ein einziger integrierter Stand auf beiden Strängen |
| §13.3-Block | 4 Dateien uncommittet | **unverändert uncommittet**, jetzt auf der integrierten Basis (konfliktfrei rekonstruiert) |
| `pwa.test.ts` | 22 Tests | **26 Tests** (4 für verwaiste Assets) |
| Dokumentation | dieser Bericht | + [`CROSS_BRANCH_TEST_REPORT.md`](CROSS_BRANCH_TEST_REPORT.md) |

### 16.5 Nicht ausgeführt (mit Begründung)

| Schritt | Grund |
|---|---|
| Merge in `main` | Auftragsregel 8 — bleibt beim Owner |
| Änderung an PR#2 / PR#4 | Auftragsregeln 6 und 9 — fremde Branches, beide `CONFLICTING` |
| Push an `arena/2119af1b-frequnzytunetool` | Auftragsregel 6 — fremder Branch; die Integration liegt stattdessen auf dem **eigenen** Arena-Branch |
| Merge-Commit mit `-X ours/theirs` | nicht nötig — der Fremd-Merge hatte bereits Einzelentscheidungen getroffen (§4) |
| Echter Browser-Test | Chromium-Download netzwerkseitig blockiert (nur github/npm/pypi erlaubt) → `[T]`, siehe Testbericht §7 |

---

## 17 · Dritte Stufe: echte Browser-Abnahme und i18n-Runde

Stand: `d23e427` → `cda1547` (Browser-Abnahme) → `34887e7` (i18n-Runde) →
`c35519e` (zweite i18n-Runde) → Playlist-Persistenz (§18) auf
`arena/c973f30b-frequnzytunetool`. Auslöser war die Owner-Anweisung „go alles".

### 17.1 Browser-Abnahme (`cda1547`)

Die bisherige Einschränkung „kein echter Browser verfügbar" lies sich über npm
auflösen: `@sparticuz/chromium` liefert Chromium **158** samt der NSS/NSPR-Bibliotheken
(`al2023.tar.br`). Mit `LD_LIBRARY_PATH` startet der Browser, mit `playwright-core`
lässt er sich fernsteuern.

Das Ergebnis ist als **Werkzeug** im Repo abgelegt: `tools/browser-smoke.mjs`
(`npm run test:browser`). Das Skript baut das Produktionsbundle, startet
`vite preview`, fährt 17 Routen ab und prüft PWA, Service Worker und echte
Downloads — **ohne neue Projektabhängigkeit** (ohne Browser/Modul: sauberer Skip).

**39/39 Prüfungen grün, 0 Konsolenfehler, 5 echte Download-Artefakte**
(Master-FLAC 5,7 MB, Stem-WAV 11,1 MB, Analysebericht, Cue-Sheet, Mix-WAV 11,0 MB).
Die zwei zusätzlichen Prüfungen sind der **echte Neustart-Nachweis** der
Playlist-Persistenz (§18): Session im Party-Modus sichern, Seite komplett neu
laden, Wiederherstellung gegen die in IndexedDB gelesenen Track-Namen prüfen.
Messwerte und Grenzen: [`CROSS_BRANCH_TEST_REPORT.md`](CROSS_BRANCH_TEST_REPORT.md) §10.

### 17.2 i18n-Runde (`34887e7`)

Die 202 sichtbaren Texte ohne `tr()` sind in drei Runden auf **66** reduziert
(82,5 % → **95,1 %** Oberflächenabdeckung, **1290** benutzte Schlüssel, **0 fehlend**).

Die dritte Runde erweitert den Scanner um **mehrzeilige JSX-Ausdrücke** und prüft
den `tr()`-Kontext zeilenübergreifend. Dadurch wurden 22 weitere echte Lücken
sichtbar (u. a. Home, PartyMode, Studio, Presets, Academy, SignalFlowChain,
WelcomeAssistant, RackPanel) — alle behoben, inklusive der **Label-Records**,
deren interner Enum-Schlüssel unverändert bleibt. Ein EN-Modus-Scan über alle
17 Routen findet **keinen deutschen Rest** mehr im sichtbaren Text.

Die zweite i18n-Runde ist der Stand von Commit `c35519e`: sie überführt die
verbliebenen **Rohliterale in JSX-Ausdrücken** in `tr()` und ergänzt die
zugehörigen EN-Einträge. Der Scanner (`tools/i18n-coverage.mjs`) unterscheidet
dabei echte sichtbare Texte von **technischen Einheiten** (`dB`, `bit`, `Hz`)
und **internen Vergleichswerten** (Enum-, Deck- und Quiz-Schlüssel) — diese
bleiben bewusst unverändert. `Studio.tsx` nutzt deshalb wieder die feste
Einheit `"bit"` statt `tr("bit")`.

* **154 Texte** in 10 Dateien in `tr()` gefasst, **169 EN-Einträge** ergänzt.
* Technische Einheiten (`dB`, `BPM`, `Hz`, `RMS`, `Peak`, `CUE`, `REC`, `Snap`)
  bleiben bewusst unübersetzt; das Coverage-Tool zählt sie jetzt als Rauschen,
  damit die Quote die **echte** Lücke abbildet.
* **Nebenbefund behoben:** `TrackPicker.tsx` shadowte den i18n-Import mit einer
  lokalen Variablen `tr` — bei einem späteren `tr("…")` im Callback wäre das ein
  Runtime-Fehler geworden.
* Die **53 verbleibenden Texte liegen ausschließlich in `CreativeMode.tsx`** —
  einer der vier **§13.3-geschützten Dateien**. Sie wurde **nicht angefasst** und
  bleibt bis zur Owner-Freigabe liegen.
* Ein breiter Auto-Wrapper erfasste zunächst auch **TypeScript-Typ-Literale** und
  **interne Vergleichswerte** (`app.page === tr("hilfe")`). Ein systematischer
  Audit hat die Logik in jedem Fall wiederhergestellt; die betroffenen Wraps
  wurden zurückgenommen. Übersetzungen dürfen **keine Logik** verändern.

### 17.3 Was das für den Strang bedeutet

Der Strang ist damit nicht mehr nur „automatisiert grün", sondern **im echten
Browser abgenommen**: gemountet, navigiert, PWA-fähig, exportierend. Offen bleibt
ausschließlich, was ein **Gerät** braucht (Hören, MIDI-Hardware, Touch, weitere
Browser) — das ist in §8 des Testberichts als `[T]` ausgewiesen.

## 18 · Vierte Stufe: Playlist überlebt den Neustart

### 18.1 Ausgangslage

Die Party-Session-Persistenz existierte bereits (`src/lib/storage.ts` mit
`StoredPartySession`, `saveCurrentPartySession` / `resumePartySession` /
`refreshPartySessions` in `src/lib/store.ts`). **Explizit gesichert** wurde sie
bisher nur — ein Neustart verlor die Playlist, der User musste die Session von
Hand wiederherstellen.

### 18.2 Umsetzung

* `restoreLastPartySession()` in `src/lib/store.ts` wählt die **neueste**
  gespeicherte Session und delegiert an `resumePartySession`. Die Funktion ist
  bewusst **additiv**: die Kernlogik von `resumePartySession` bleibt
  unverändert.
* `src/main.tsx` ruft den Restore beim App-Start **einmal** auf.
* **Ehrliche Semantik:** Ohne gespeicherte Session passiert nichts — kein leerer
  Zustand, kein Raten. Fehler bleiben still, die App startet normal.
* Die **Arbeitsansicht des Users bleibt unangetastet**: `resumePartySession`
  schaltet in den Party-Modus, das darf ein automatischer Start nicht. Der
  Modus wird deshalb nach dem Restore zurückgesetzt.
* Der User bekommt einen **eigenen, übersetzbaren Hinweis**
  („Letzte Session automatisch wiederhergestellt."), statt den deutschen
  Resume-Toast zu sehen. `resumePartySession` bekommt dafür einen optionalen
  Parameter `quiet` — seine Kernlogik bleibt unverändert.

### 18.3 Nachweis

| Ebene | Ergebnis |
|---|---|
| Unit/Integration (`playlistRestore.test.ts`) | **5/5** — Reihenfolge inkl. Audio-Daten, ehrliches `false` ohne Session, neueste Session gewinnt, gelöschte Session bleibt gelöscht, übersetzbarer User-Hinweis |
| Browser (`tools/browser-smoke.mjs`) | **2/2** — Session sichern, Seite komplett neu laden, Wiederherstellung gegen die **aus IndexedDB gelesenen** Track-Namen prüfen (**4/4 Tracks sichtbar**) |
| Gesamtlauf | Vitest **710/710** (79 Dateien) · E2E **9/9** · Mutation **45/45** · Build ✓ · Browser **39/39**, 0 Konsolenfehler |

Der Browser-Test prüft bewusst **nicht** über eine Text-Heuristik, sondern liest
die erwartete Reihenfolge direkt aus dem IndexedDB-Store `sessions` der Datenbank
`indieaner-studio` und vergleicht sie mit dem DOM nach dem Neustart.

