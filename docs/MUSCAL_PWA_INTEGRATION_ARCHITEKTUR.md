# MUSCAL MUSIC — PWA INTEGRATION MASTER EXTENSION
**Verbindliche Architekturprüfung & Integration in den MUSIC MASTER LONG RUN**

> Stand: 2026-12-15 · Branch `arena/c973f30b-frequnzytunetool`, HEAD `372ec5e`
> · Python 3.11.2 · **Diese Arena dokumentiert ausschließlich** (§1/§12: keine
> Implementierung, keine eigenständigen Commits/Pushes/Merges, keine
> Implementierungsfreigabe). Alle Befunde frisch gegen das Repository geprüft.
> Ergänzt `docs/ARENA_ITERATION_1_5_MUSCAL_ARCHITEKTUR.md` (dort Phasen 0–20).

**STATUS:** ✅ vorhanden & nachgewiesen · 🔶 teilweise · ❌ Lücke · ⚠️ Risiko

---

## 1. BASELINE UND GOVERNANCE

### 1.1 Repository- & Sitzungsstand (§1)
| Prüfung | Befund |
|---|---|
| HEAD / Branch | `372ec5e` (Iterations-Doku) · `arena/c973f30b-frequnzytunetool` |
| Working Tree | **Nur §13.3-Block** (4 Dateien, Owner-keep) — keine Konflikte mit PWA-Arbeit |
| Python | **3.11.2** (Build-/Script-Umgebung; PWA selbst ist JS/TS) |
| GUI-Quelle | `google_drive/extracted/` — React17 + Vite + Tailwind, Einstieg `src/main.tsx` → `App.tsx`, **17 Seiten** (`src/pages/`), State-Routing via `setPage()` |
| Frontend-Architektur | Vite **`vite-plugin-singlefile`** (Build = **eine HTML-Datei**) + `public/`-Assets; `dist/` enthält `index.html`, `manifest.webmanifest`, `sw.js`, `icon-512.png` |
| Laufende Arena-Arbeiten | §13.3-Block (Composer) · PR#4 (`local-audio-mastering-v4/`, eigene PWA mit `sw.js`+Manifest) · PR#2 (`src/audio/`) — **keine Datei-Überlappung mit `google_drive/extracted/`** |

### 1.2 Vorhandener PWA-Ansatz — **Ist vorhanden, aber in Mastering-Manier** ✅/⚠️
| Element | Befund | Beleg |
|---|---|---|
| Manifest | ✅ vorhanden: `display:standalone`, `start_url:"."`, `scope:"."`, icons any+maskable, theme/background `#0e1116` | `public/manifest.webmanifest` |
| ⚠️ Manifest-Inkonsistenzen | **Name „Indieaner Mastering Studio"** (≠ Produktname „MUSCAL Music") · `sizes:"1254x1254"` bei Datei `icon-512.png` (falsche Angabe) · kein `id`-Feld (Update-Identität) | wie oben |
| Service Worker | ✅ 41 Zeilen: App-Shell-Precache (`./`, index.html, manifest, icon), Cache-First + Stale-While-Revalidate, **Fonts-Host erlaubt**, Offline-Fallback auf `index.html` | `public/sw.js` |
| ⚠️ SW-Update still | `skipWaiting()` + `clients.claim()` **ohne Nutzer-Dialog** — bricht §7 („transparentes Update, ungesicherte Änderungen prüfen") | `sw.js:12,20` |
| SW-Registrierung | ✅ in `main.tsx` (`.catch()`-geschützt) | `src/main.tsx:13-15` |
| Install-Prompt | ✅ `beforeinstallprompt`-Handler + SW-Status in Settings | `src/pages/Settings.tsx:72-73` |
| Quota-Anzeige | ✅ `navigator.storage.estimate()` | `src/lib/storage.ts:178-179` |
| ⚠️ Externe Fonts | Google-Fonts-`preconnect`+Stylesheet im `<head>` — **Drittaufruf beim Start** (DSGVO-Transfer, Offline nur via SW-Cache nach erstem Laden) | `index.html:11-16` |
| ❌ Keine CSP | kein `Content-Security-Policy`-Meta/Header | `index.html` |
| ❌ Kein URL-Router | `setPage()` im State — **Back/Forward/Deep-Links funktionieren nicht** (Refresh = Startseite, Share-Links ungenau) | `App.tsx:468` u.ö. |

### 1.3 Komponenten-Inventar (wiederwendbar für PWA)
Audio: `dsp.ts`, `liveDj.ts`, `masterBus.ts`, `analysis.ts`, `creative.ts`, `eaiCapture.ts` · MIDI: `midi.ts` (`requestMIDIAccess`) · Library: `store.ts`+`storage.ts` (IDB **v8**) · Sync: `driveSync.ts` (Jams) · Patterns/Ideen: IDB `ideas*` · Lernstand: IDB v7.

### 1.4 Browser-/Gerätekompatibilität — **Theorie, nicht getestet** (ehrlich)
⚠️ **Keine realen Geräte-Tests in dieser Session möglich** (kein Browser/Hardware). Untenstehende Matrizen = API-Doku + Architekturfolge; jede Zeile ist als *theoretisch* gekennzeichnet, bis ein Device-Test stattfindet (Offener Punkt wie „Preview-Abnahme"/„MIDI-Hardware").

---

## 2. PWA-ZIELARCHITEKTUR

**Ein MUSCAL Core, fünf Zugriffsschichten, keine parallelen Systeme:**

```
┌─ Zugriffsschichten (adaptive UI) ─────────────────────────────┐
│ Desktop-Browser · Desktop-PWA · Mobile-Browser ·              │
│ Smartphone-PWA · Tablet-PWA                                   │
├─ Adaptive Shell (Breakpoints, Touch-Targets, Nav) ────────────┤
│ src/App.tsx (Page-State) + responsive Klassen + Feature-Gates │
├─ MUSCAL CORE (unverändert, bereits vorhanden) ────────────────┤
│ Song-Objekt · store.ts · IDB v8 · createMidiEngine ·          │
│ liveDj · dsp/masterBus · Analysis A-Klasse · Intent-Router    │
└───────────────────────────────────────────────────────────────┘
```
- ✅ **Kern existiert plattformunabhängig** (kein Plattform-Code in `lib/`).
- 🔶 Adaptive UI: Tailwind-Breakpoints in11/17 Seiten; **DJ-Studio nur 3 Breakpoints** (§6-Lücke).
- 🔶 Feature-Gates: MIDI (`requestMIDIAccess` existiert ≠ überall verfügbar) — **Gate fehlt als Konzept** (heute: Fehler-Toast statt degradierter UI).
- ⛔ Keine Separat-Apps: PR#4s `local-audio-mastering-v4/` ist ein **anderes Produkt** (Mastering), wird nicht zur Music-PWA zusammengeführt (kein Auftrag, fremde Session).

---

## 3. AUDIO-ENGINE & ECHTZEIT (Browser vs. nativ)

### 3.1 Ist-Technik
| Komponente | Technik | Beleg |
|---|---|---|
| Kontext/Rendering | `AudioContext` (Web Audio), Puffer-basiert | `dsp.ts`/`masterBus.ts` |
| Worklet | ✅ **AudioWorklet mit ScriptProcessor-Fallback** (Recorder + Capture) | `masterBus.ts:136,507` · `eaiCapture.ts:264,315` |
| ScriptProcessor (alt) | 🔶 weiterhin Produktivpfad in `creative.ts:338` (deprecated, aber universell) | `creative.ts` |
| Mehrquellen-Sync | ✅ Masterbus-Router (Deck A/B, Cue, Metronom auf einem Context) | `masterBus.ts` |
| Beatmatching/Crossfade | ✅ Deck-Rate + Crossfader-Rampe (liveDj) | `liveDj.ts` |

### 3.2 Browserseitig zuverlässig / Grenzen
| Funktion | Browser | Einschätzung |
|---|---|---|
| Wiedergabe, EQ, Crossfade, Loop, Cue | Alle modernen | ✅ zuverlässig |
| DJ-Decks A/B Echtzeit (Rate, Seek) | Alle | ✅ (getestet in jsdom-Tests; **Gerätestoff offen**) |
| Hintergrundwiedergabe | Android-Chrome ✅ · iOS Safari ab14+ (Media-Session nötig) · Desktop ✅ | 🔶 **Media-Session-API nicht implementiert** (0 Treffer) → auf Handy stoppt Wiedergabe bei Sperre ohne sie |
| Tab-Wechsel/Autosuspend | Alle pausieren Context bei Inaktivität | 🔶 **Wake-Lock/`resume()`-Handling nicht implementiert** |
| Sample-Rate/Gerätewahl | `setSinkId` nur Chrome/Edge; iOS nicht | 🔶 Fallback Default-Out |
| Latenz | `baseLatency`/`outputLatency` messbar | ❌ **keine Messung/Anzeige** |
| Native Vorteile | Lower-Latency, Core-Audio/ASIO, Background-Audio, MIDI-Geräte-Freigabe | Nur als **Desktop-Wrapper (Tauri/Electron)** sinnvoll — ⛔ nicht Teil dieser Iteration |

### 3.3 Messbare Kriterien (Abnahme, wenn implementiert)
- Kaltstart bis hörbare Wiedergabe ≤ 1,5 s (P95, Mittelklasse-Android, SW-Warmstart ≤ 0,5 s)
- Kein Context-Suspend während aktiver Wiedergabe > 30 s Tab-Wechsel (Android-Test)
- Audio-Abbrüche = 0 in 30-min-DJ-Simulation (Auto-DJ)
- Worklet-Pfad wo verfügbar, sichtbar in Einstellungen („Audio-Pfad: Worklet/ScriptProcessor")

---

## 4. MIDI & HARDWARE — Kompatibilitätsmatrix

**Klassen:** **[1]** standardisiert & breit · **[2]** browserabhängig · **[3]** experimentell · **[4]** nur nativ sinnvoll/vorhanden

| Fähigkeit | Klasse | Desktop-Chrome/Edge | Firefox | Safari (macOS/iOS) | Android-Browser | Begründung |
|---|---|---|---|---|---|---|
| Web MIDI Input/Output | **[2]** | ✅ | ✅ (seit FF116, Linux evtl. ohne ALSA) | ❌ **nicht implementiert** | ⚠️ Chrome Android ja (Geräte-Permission), sonst unzuverlässig | `navigator.requestMIDIAccess` in `midi.ts` |
| MIDI-Clock (Eingabe) | **[2]** | ✅ | eingeschränkt | ❌ | ⚠️ | keine native Clock-Unterstützung, Messages manuell |
| Transport (Start/Stop/Clock) | **[2]** | ✅ | ✅ | ❌ | ⚠️ | über CC/SysEx-Messages |
| DJ-Controller (HID/MIDI) | **[2]/[4]** | MIDI-Controller ✅ | ✅ | ❌ | USB-OTG ⚠️ | Mapping-Tab vorhanden (Controller-Mapping `26a5158`) |
| WebHID | **[3]** | ✅ (Chrome) | ❌ | ❌ | ❌ | **0 Treffer im Code — nicht implementiert** |
| MIDI-Aufnahme/-Wiedergabe | **[2]** | ✅ | ✅ | ❌ | ⚠️ | über `createMidiEngine`; **Gerätetest offen** (kein Hardware) |
| Web Bluetooth (MIDI-BLE) | **[3]** | ✅ | ❌ | ⚠️ iOS eingeschränkt | ✅ | nicht implementiert |

**Verbindliche Regel:** Safari/iOS = **kein MIDI** → die Anwendung darf dort **nicht degradieren**: MIDI-Sektionen werden per Feature-Gate ausgeblendet/„nicht verfügbar" statt Fehlersturm (Abnahme K-3). **Keine nicht vorhandene Hardware-Kompatibilität behauptet** — alle Gerätezeilen bleiben „Theorie bis Gerätetest".

---

## 5. OFFLINE-FIRST & SYNCHRONISATION

### 5.1 Klassifizierung (A–E) — Ist-Zuordnung
| Klasse | Inhalt | Status heute | Ziel |
|---|---|---|---|
| **A. Offline verfügbare App** | App-Shell | ✅ SW precached Shell; **Single-File-Build** =1 HTML-Datei, ideal für Cache | ✅ halten |
| **B. Offline Metadaten/Projekte** | Songs, Cues, Notes, Ideas, Patterns, Lernstand | ✅ **alles in IndexedDB (v7/v8), keine Pflicht-Netzwerkaufrufe** | ✅ halten |
| **C. Offline Audiodateien** | Import-Dateien | 🔶 Audio liegt als Nutzer-Datei im Browser-File-System/Objekt-URL — **nach Refresh neu importieren** (kein File-System-API-Persistenz) | P2: OPFS/`showOpenFilePicker`-Persistenz optional |
| **D. Online erforderliche KI** | — | ⛔ **kein System-Teil** (KI-frei) | bleibt leer |
| **E. Sync-Pflichtig** | Drive-Jams (`driveSync.ts`) | 🔶 Sync nur für Jams, manuell/OCR-gesteuert; Songs/Patterns **kein Sync** | P2: JSON-Backup manuell (Paket G ✅) statt automatischem Cloud-Sync |

**Standardlokal:** Song-Metadaten, Analysen, Cues, Patterns, Lernstand, Einstellungen, Themes.
**Nutzer-Auswahl nötig:** Audiodateien für Offline (Dateigröße!) — heute: implizit (Import), **keine explizite „für Offline merken"-Option** (Lücke, P2).

### 5.2 Speicher, Quota, Eviction, Datenschutz
- ✅ `storage.estimate()` existiert (`storage.ts:178`) — **UI-Nutzung unklar** (Settings zeigt keinen Beleg im Code-Sichtfeld) 🔶
- ⚠️ **Quota-Eviction:** ohne `navigator.storage.persist()` darf der Browser IDB löschen → **Datenverlustrisiko** (heute: 0 Aufrufe von `persist()` = Lücke, P0)
- ⚠️ Cookies/Transfers: nur Google-Fonts extern (§1.2) — sonst keine Dritten
- Wiederherstellung nach Abstürzen: ✅ IDB-Transaktionen + Drafts (`ideasDrafts`, `analysis` onDemand) — **Crash-Recovery-Dialog fehlt** (P1)

### 5.3 Sync-Konzept (Ziel, ohne zweite Datenquelle)
1. **Lokal ist Quelle der Wahrheit** (IDB) — Sync ist Transport, nie zweite DB.
2. Konflikterkennung über `history[]`/`auditLog`-Zeitstempel + `analysisVersion` (bereits vorhandene Felder).
3. Automatischer Sync nur für kleine JSON-Objekte; **Audio nie automatisch**.
4. Bestehendes `exportSongLibrary` (JSON v1) = Synchronisations-Export (manuell) — erweitern um Diff-Import (bereits via `mergeSongImport` ✅).

---

## 6. RESPONSIVE MUSIC UX

**Prinzip (§6/MUSCAL): situativ relevantes zeigen — nicht Desktop verkleinern.**

### 6.1 Ist-Befund
- ✅ Mobile-Nav existiert (`mobileNavOpen` in `App.tsx:468`), Breakpoints in 11/17 Seiten.
- ❌ **PlaylistDj nur 3 Breakpoints** — DJ-Layout faktisch Desktop-fest (§6-Prüfauftrag „nicht einfach verkleinern" → **nicht erfüllt**).
- ❌ Kein Touch-Target-Audit (Buttons teils `text-[9.5px]`-Detail-Labels — zu klein für Finger).

### 6.2 Ziel je Schicht
| Schicht | Konzept (spezifiziert, nicht implementiert) |
|---|---|
| **Desktop** | Status quo: Dual-Deck, Wellenformen, Cue-Liste, Composer/MIDI, Bibliothek; Panel-/Mehrfenster-Konzept nur wo sinnvoll (z. B. Bibliothek ↔ Player nebeneinander — heute Tabs) |
| **Tablet** | Ein-Deck-Primärblick + Mini-B-Drop; Crossfader groß; Arrangement vereinfacht (Sections-Liste statt Fläche); Touch-Ziele ≥ 44 px |
| **Smartphone** | Primär: Bibliothek, Songinfo+Analyse, Cue/Abschnitte, Academy, Jam (PracticeRoom), Ideen-Schnellerfassung; **DJ = kompakter „Ein-Deck"-Modus** (A fokussiert, B als Ablage, nur Cue/Loop/Crossfader-Fade), Wellenform scrollbar statt zwei Spalten |

### 6.3 DJ-Decks auf kleinen Displays (spezifiziert)
Nicht verkleinern, sondern **umstaffieren**: ① Wellenform A (Vollbreite) ② Tempo/Cue/Loop-Grid als Bottom-Sheet ③ B-Deck als Karte „auflegen" (Tap = Laden) ④ EQ/Filter als Kontext-Overlay nur bei Tap auf „MIX" ⑤ Metronom/Key immer sichtbar (Mini-Leiste).

---

## 7. PWA-INSTALLATION & LIFECYCLE

| Punkt | Ist | Zielvertrag |
|---|---|---|
| Installierbarkeit | ✅ Manifest+SW+Icons vorhanden; Prompt-Handler in Settings | ✅ halten; Manifest korrigieren (Name „MUSCAL Music", `sizes` ehrlich, `id`) |
| Startverhalten | ✅ `start_url:"."`, SW-Shell | Standalone-Start ohne Netz ≤ 1 s (nach Erstbesuch) |
| Update-Strategie | ⚠️ `skipWaiting()` **stillschweigend** | **Neuer Vertrag:** SW wartet auf Nutzer-Bestätigung („Update verfügbar" → Button) — erst dann `skipWaiting`; vorher **universelles „Ungesicherte Änderungen?"-Check** (IDB-Drafts zählen) |
| Sichere Aktualisierung | 🔶 IDB überlebt SW-Wechsel (Cache-Version `indieaner-v2` löscht nur Cache) ✅ | Crash-/Update-Verlust-Test (Abnahme K-1) |
| Offline-Start | ✅ (Shell precached, Fallback index.html) | K-2 |
| Fehler/Wiederherstellung | 🔶 SW `catch → cached/index.html`; **App-seitiger Crash-Recovery-Dialog fehlt** | P1 |
| Berechtigungen | 🔶 MIDI-Prompt implizit; **kein Berechtigungs-Center** | P3: „Berechtigungen" in Settings (MIDI, Notifications, Storage) |

---

## 8. SICHERHEIT & DATENTRANSPARENZ

| Punkt | Status | Befund/Vertrag |
|---|---|---|
| HTTPS/Secure Context | ✅ Pflicht (Arena-Preview + Deployment); Web MIDI braucht Secure Context → dokumentieren | verbindlich |
| CSP | ❌ **fehlt** | P1: Meta-CSP: `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'` (Feintuning bei Implementierung; Single-File-Build erlaubt strikte `script-src 'self'`) |
| Origins/CORS | ✅ nur eigener Origin + Fonts (SW erlaubt nur `fonts.`) | halten |
| MIDI/HW-Berechtigungen | 🔶 implizit | P3 Berechtigungs-Center |
| Lokale Speicherung | ✅ IDB, kein Server | halten |
| Zugriffsschutz | 🔶 Single-User-Browserprofil | dokumentiert (wie Iteration 1/5, Phase 16) |
| Datenlöschung | ✅ je Objekt + Restore | P2: „Alle lokalen Daten löschen"-Button in Settings prüfen (Vorhandensein verifizieren bei Implementierung) |
| Sync-Sicherheit | 🔶 Drive-OCR manuell | halten; nie automatisch |
| Schutz vor Datenverlust | ⚠️ **kein `storage.persist()`, stilles SW-Update** | P0/P1 wie oben |
| **Transparenzprinzip** | ✅ „alles lokal" belegt; einziger Dritttransfer = Google-Fonts | **P0: Fonts self-hosten** (DSGVO + Offline-Ehrlichkeit) |

**Shadow-/KI-System:** ⛔ existiert nicht (KI-frei) — Transparenzliste: *lokal:* alles außer Fonts · *übertragen:* nur Fonts (heute) · *analysiert:* alles deterministisch lokal · *Shadow:* keins.

---

## 9. FUNKTIONSMATRIX (6 Plattformen)

Legende: **V** Verfügbarkeit · **O** Offline · **H** Hardware · **P** Performance · **UX** Qualität · **F** Fallback · **[T]** Theorie (nicht gerätgetestet)

| Funktion | D-Browser | D-PWA | And-Browser | And-PWA | iOS-Browser | iOS-PWA | Einschränkung/Fallback |
|---|---|---|---|---|---|---|---|
| App-Start/Shell | ✅[T] | ✅ | ✅[T] | ✅ | ✅[T] | ✅ iOS16.4+ | Single-File-Shell; iOS-PWA: keine SW-Updates im Hintergrund (App-Store-Update-Zyklus des Browsers) |
| Bibliothek/Analyse/Cues (IDB) | ✅[T] | ✅ | ✅ | ✅ | ✅ | ✅ | Speicher-Eviction ohne `persist()` ⚠️ |
| Audio-Wiedergabe/Mastering | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ iOS-PWA Audio ok | Hintergrund: Android ok, iOS braucht Media-Session (fehlt) |
| DJ-Decks A/B, Crossfade | ✅ | ✅ | ✅ | ✅ Touch schlecht (Layout) | ✅ | ✅ | **UX mobil = größte Lücke** (§6) |
| MIDI-Eingabe/-Ausgabe | ✅ Chrome/FF | ✅ | ⚠️ Chrome Android | ⚠️ | ❌ | ❌ | Feature-Gate „MIDI nicht verfügbar" (K-3) |
| Controller-Mapping | ✅ | ✅ | ⚠️ USB-OTG | ⚠️ | ❌ | ❌ | Mapping-Tab sichtbar lassen, Eingabe gesperrt |
| Piano Roll (falls P3′) | ✅ | ✅ | ✅ Touch grob | ✅ | ✅ | ✅ | Touch = Tap-Grid, kein Drag-Feintuning |
| Patterns/Ideen offline | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Drafts automatisch |
| Lernstand/Academy | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | |
| Install/Update | Chrome✅ FF⚠️ (Android-Install unzuverlässig) | ✅ | Chrome✅ | ✅ | Safari✅ „Zum Home-Bildschirm" | ✅ | iOS-PWA-Update = Neuladen des Browsers |
| Quota-Transparent | ✅ estimate() | ✅ | ✅ | ✅ | ✅ | ✅ | Anzeige in Settings ergänzen (P2) |

**Freigegebene Aussage:** getestet = nur jsdom-/Build-Ebene; **alle Gerätezeilen [T]** bis Owner-Abnahme auf echten Geräten.

---

## 10. OPEN-SOURCE-BENCHMARK (browserbasiert)

| Projekt | Lizenz | Browser? | Übernehmbares Konzept | Integrationsaufwand |
|---|---|---|---|---|
| **Mixxx** | GPL-2.0+ | Desktop-Qt | Deck-Modell, Cue-Typen, Transition-Regeln (**schon nachgebaut**: camelotScore/Recipes) | Konzepte ✅ (kein Code) |
| **Ardour** | GPL-2.0+ | nein | Session-/Transport-Modell | Inspiration |
| **LMMS** | GPL-2.0+ | ehem. Experiment | Pattern/Song-Struktur | Inspiration |
| **MuseScore 4** | GPL-3.0 | nein | Notations-UI (Piano-Roll-Referenz) | Inspiration |
| **KDE Minuet** | GPL-2.0 | nein | Gehörbildungs-Übungsaufbau | Konzepte (Academy) |
| **LenMus** | GPL-3.0 | nein | Theorie-Übungen | Konzepte |
| **Tone.js** (ergänzend) | MIT | ✅ Web Audio | Sequencing-Abstraktion | ❌ nicht nötig (eigener Masterbus reicht; neue Dep erst nach Lizenzverifikation) |
| **v4-PR (`local-audio-mastering-v4`)** | Teil des Repos | ✅ eigene PWA | eigenes `sw.js`+Manifest+e2e — **fremde Session, anderes Produkt** | nur Vergleichsreferenz, keine Übernahme |

**Regel bestätigt:** keine Übernahme allein aus Funktionsähnlichkeit; GPL/NC → Konzepte; MIT geprüft → ok.

---

## 11. ARCHITEKTURVERTRÄGE & ABNAHMEKRITERIEN

| # | Vertrag | Inhalt | Messbare Abnahme |
|---|---|---|---|
| **V-1** | **PWA Application Shell** | Single-File-Shell + Manifest korrigiert (Name `MUSCAL Music`, ehrliche `sizes`, `id`) + SW-Cache `muscal-v1` | Lighthouse-Install-Score ≥ 90; SW-Cache enthält Shell; Inkonsistenzen belegt |
| **V-2** | **Audio Engine** | Ein AudioContext/Masterbus (Status quo); Worklet-first mit ScriptProcessor-Fallback; Pfad-Anzeige | Krit. §3.3 (Kaltstart, keine Abbrüche); Fallback-Test |
| **V-3** | **MIDI/HID-Adapter** | `createMidiEngine` = einzige MIDI-Instanz; Feature-Gate `midiAvailable`; WebHID out of scope | App startet & funktioniert **vollständig ohne** `requestMIDIAccess` (Mock-Test, heute ✅ getestet); Gate-UI sichtbar |
| **V-4** | **Offline Storage** | IDB = einzige Persistenz; **`storage.persist()` anfragen**; Quota-UI | Test: persist() angefragt; Quota-Anzeige in Settings; A–E-Klassifizierung eingehalten |
| **V-5** | **Synchronisation** | Lokal führt; JSON-Backup/Restore als Sync; Drive nur Jams; Konflikt = history-Vergleich | Reimport behält Nutzeränderungen (Test ✅ existiert) + Diff-Import-Test |
| **V-6** | **Responsive GUI** | Breakpoint-Vertrag: Smartphone ≤ 640 = Kompakt-Layouts (DJ-Ein-Deck §6.3); Touch-Ziele ≥ 44 px | visuelles Abnahmeprotokoll (Owner, echte Geräte) |
| **V-7** | **Geräte-/Feature-Erkennung** | zentrale `features.ts` (`midi`, `worklet`, `wakeLock`, `mediaSession`, `persist`) — **eine Quelle**, keine verstreuten `typeof`-Checks | UI zeigt Feature-Status; fehlende Features = dezente Ausblendung |
| **V-8** | **Permissions** | Berechtigungs-Center (MIDI, Storage, ggf. Notifications) mit Erklärung + Widerruf | Widerruf → App läuft weiter (degradiert) |
| **V-9** | **Update Lifecycle** | Kein stilles `skipWaiting`; Update-Dialog + „ungesicherte Änderungen?"-Check (IDB-Drafts) | Test: SW-Update ohne Nutzeraktion führt **nicht** zu sofortigem Reload; Draft-Zähler korrekt |
| **V-10** | **Fehlerbehandlung** | Fehlschlag isoliert pro Subsystem (Audio ✅, MIDI ✅, SW ✅ neu: Update-Toast); nie weißer Screen | Crash-Szenario-Test: IDB defekt → Meldung + Reparaturpfad |

**Verbindliche Abnahmekriterien des Auftrags → Nachweis:**
1. *Projekt geht bei Update nicht verloren* → V-9 + IDB-Überlebenstest (Cache-Löschung löscht nicht IDB — belegt durch SW-Code, der nur `caches` löscht ✅).
2. *Offline-Projekte öffnen offline* → V-4 + SW-Shell-Test (heute ✅ strukturell).
3. *Browser ohne Web MIDI beeinträchtigt nichts* → V-3 + Mock-Test (heute ✅ `midi.test.ts`).
4. *Fehlende HW transparent* → V-7/V-8 (UI-Text, keine Behauptung).
5. *Audio/MIDI unabhängig degradierbar* → V-2/V-3 getrennte Gates.
6. *Desktop nicht beschnitten* → V-6: Desktop-Layout unverändert, mobile Sonderfälle nur `md:`-Verzweigungen.

---

## 12. ABSCHLUSS — KONSOLIDIERUNG, ROADMAP, HANDOVER

### 12.1 Ergebnisliste (12 Punkte des Auftrags)
1. **PWA-Ist-Zustand** ✅ §1.2 (Shell/SW/Manifest/Install/Quota vorhanden, aber Mastering-Manier: stilles Update, falscher Manifest-Name, kein Router, Fonts extern)
2. **Zielarchitektur** ✅ §2 (ein Core, fünf Schichten)
3. **Plattform-/Kompatibilitätsmatrix** ✅ §4 + §9 (Theorie gekennzeichnet)
4. **Audio-/MIDI-Bewertung** ✅ §3 + §4 (Worklet-Fallback gut; Hintergrund/Wake/Messung offen; MIDI-Klassen1–4)
5. **Offline-/Sync-Konzept** ✅ §5 (A–E, lokal führt, persist() fehlt)
6. **Responsive UX** ✅ §6 (DJ-Ein-Deck-Konzept, Touch-Audit)
7. **Sicherheit/Transparenz** ✅ §8 (CSP fehlt, Fonts = einziger Dritttransfer)
8. **Architekturverträge** ✅ §11 (V-1…V-10)
9. **Test-/Abnahme** ✅ §3.3 + §11 (K-1…K-6)
10. **Konflikte mit Bestandsmodulen** ✅ §12.3
11. **Roadmap P0–P4** ✅ §12.2
12. **Coding-Arena-Handover** ✅ §12.4

### 12.2 Priorisierte Roadmap (mit Begründung/Abhängigkeit/Risiko/Abnahme)
| Prio | Maßnahme | Begründung | Abhängigkeit | Risiko | Abnahme |
|---|---|---|---|---|---|
| **P0-a** | `storage.persist()` anfragen + Quota-UI in Settings | **Datenverlustrisiko** (Eviction) | keine | gering (Permission-Dialog) | Test-Call + Anzeige |
| **P0-b** | Fonts self-hosten (in Bundle) | DSGVO-Transfer + Offline-Ehrlichkeit | Single-File-Build | gering (Bundle +) | 0 externe Requests beim Start (SW-Log) |
| **P0-c** | Zentrale `features.ts` (Feature-Gates) | Basis für alle folgenden Gates | keine | gering | einheitliche Erkennung, Tests |
| **P1-a** | Manifest korrigieren (Name `MUSCAL Music`, `sizes` ehrlich, `id`) | Install-Identität/Update | keine | gering | Install-Dialog zeigt korrekten Namen |
| **P1-b** | **Update-Dialog statt `skipWaiting`** + Draft-Check | §7 verbindlich; Schutz ungesicherter Änderungen | P0-a (Drafts) | mittel (UX-Verzögerung gewollt) | K-1-Test |
| **P1-c** | URL-Router (`history.pushState`/`useSearchParams`) | Back/Deep-Links/Refresh (PWA-Grundfunktion) | keine | mittel (Refactor App.tsx) | Back-Button navigiert, Refresh behält Seite |
| **P1-d** | CSP-Meta + Crash-Recovery-Hinweis | §8/§7 | P0-b | mittel (Inline-Styles prüfen) | CSP-Report ohne Verstöße |
| **P2-a** | DJ-Mobile-Layout (§6.3 Ein-Deck) | größte UX-Lücke | P1-c? (nein) | hoch (Layout-Arbeit) | Owner-Abnahme am Handy |
| **P2-b** | Media-Session + Wake-Lock-Gate | Hintergrund-/Sperren-Wiedergabe | P0-c | gering | Android-Sperre spielt weiter |
| **P2-c** | Quota-/Speicher-Center + „Offline merken"-Option für Audios | §5 | P0-a | mittel (OPFS-Arbeit) | C-Klasse messbar |
| **P2-d** | Touch-Target-Audit (≥44 px) | §6 | P2-a | gering | Audit-Liste + Fixes |
| **P3** | MIDI-Gate-UI + Berechtigungs-Center; Latenz-/Pfad-Anzeige | §4/§3 | P0-c | gering | K-3/K-4 |
| **P4** | Tablet-Layouts; optional `setSinkId`-Gerätewahl | §6 | P2-a | mittel | Owner-Abnahme |

### 12.3 Konflikte mit bestehenden MUSCAL-Modulen (offen dokumentiert)
1. **§13.3-Block** (Composer, uncommittet) — nicht anfassen; Router-Refactor (P1-c) berührt `App.tsx` **nicht** die §13.3-Dateien (`CreativeMode` wird nur indirekt gerendert — Konfliktprävention: Route-Änderung ohne Seiteninhalte).
2. **PR#4** (`local-audio-mastering-v4/`) — eigenes SW/Manifest; **nicht zusammenführen** (anderes Produkt). Name „Indieaner" im Manifest stammt aus dieser Mastering-Linie → Namenskorrektur in der Music-App (P1-a) erzeugt **keinen** Konflikt mit PR#4 (andere Dateien).
3. **PR#2** (`src/audio/`) — fremdes Modul; PWA berührt es nicht.
4. **Single-File-Build** vs. SW-Precache: bei Single-File ist die Shell1 Datei — **vereinfacht** V-1; aber `viteSingleFile` inlines CSS/JS → strikte CSP möglich (Chance, kein Konflikt).
5. **Keine redundante Datenbank:** alle PWA-Maßnahmen bleiben bei IDB v8 (kein zweites Schema), Sync = vorhandenes JSON-Backup (kein paralleles Sync-System).

### 12.4 CODING-ARENA-HANDOVER (zusammenhängend, gebündelt)

**Geprüfte Baseline:** HEAD `372ec5e`; PWA-Grundsubstanz vorhanden (SW41 Z., Manifest, Install, Quota-Estimate); Build single-file; Audio Worklet+Fallback; MIDI `createMidiEngine`; IDB v8; kein Router; kein persist(); kein CSP; Fonts extern; SW still `skipWaiting`.

**Bestätigte Architekturentscheidungen:** ein Core/fünf Schichten · IDB = einzige DB · lokal führt, JSON-Backup = Sync · MIDI-Klassen1–4 mit Feature-Gate · AI/KI bleibt draußen · Audio/MIDI unabhängig degradierbar · Desktop bleibt vollwertig.

**Ausstehende Zustimmung (Owner):** Router-Technik (pushState vs. Hash) · DJ-Mobile-Konzept §6.3 Freigabe · Media-Session Umfang · „Offline merken" für Audios ja/nein · Manifest-Name finale Form · PR#2/#4-Mergereihenfolge (unverändert offen).

**Arbeitspakete (gebündelt, in Reihenfolge):**
- **PA · Fundament:** `storage.persist()` + Quota-UI · Fonts self-hosten · `features.ts` · Manifest-Korrektur. *Dateien:* `storage.ts`, `Settings.tsx`, `index.html`/CSS, `public/manifest.webmanifest`, neue `src/lib/features.ts`. *Abnahme:* P0-Tabelle.
- **PB · Update & Router:** Update-Dialog (SW-Registrierung in `main.tsx` umbauen: `updatefound`→Dialog→`skipWaiting`+`postMessage`) · Draft-Zähler (bestehende IDB-Drafts zählen) · URL-Router in `App.tsx`. *Abnahme:* K-1, Back-Button-Test, Refresh-Test.
- **PC · Sicherheit:** CSP-Meta · Crash-Hinweis · Berechtigungs-Center (P3-Teil). *Abnahme:* CSP ohne Verstöße.
- **PD · Mobile DJ & Touch:** Ein-Deck-Layout §6.3 in `PlaylistDj.tsx` · Touch-Audit · Media-Session/Wake-Lock. *Abnahme:* Owner-Handy-Abnahme (offen, echtes Gerät nötig).
- **PE · Speicher-Center:** Quota-Detail, „Offline merken" (OPFS/DateiHandle-Persistenz), „Alle Daten löschen". *Abnahme:* C-Klasse + Löschtest.

**Testanforderungen:** Vitest für `features.ts`/persist-Mock/SW-Update-Flow (jsdom) · bestehende 377 Tests bleiben grün · neue Tests: Draft-Zähler, Router-Push (jsdom `pushState`), Feature-Gate ohne MIDI (existierendes `midi.test.ts` erweitern).
**Sicherheitsanforderungen:** keine neuen externen Requests (außer behobene Fonts) · keine Keys · A-Klasse unberührt · Sync nie automatisch.
**Stop-Bedingungen:** §13.3/PR#2/PR#4 antippen · neue Dependency ohne Lizenzprüfung · Testrot · unbelegte Kompatibilitätsbehauptung („[T]"-Regel).
**Erforderliche Freigaben:** PA–PE je ask_user vor Commit; Geräte-Abnahmen (PD) = Owner auf echtem Gerät; **diese Architektur-Phase selbst erteilt keine Implementierungsfreigabe** (§12 des Auftrags).

---

*Erkenntnisse konsolidiert in: `ARENA_ITERATION_1_5_MUSCAL_ARCHITEKTUR.md` (Referenz), `MUSCAL_KONSOLIDIERUNG_2026-12-14.md` (SSOT), Ledger-Nachtrag.*
