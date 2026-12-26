# Strang-Integration: Testprotokoll

Stand: 2026-12-26 · Branch `arena/2119af1b-frequnzytunetool` · Merge `1443e73`

Alle Befehle wurden in `google_drive/extracted/` ausgeführt. „Exit 0“ heißt:
der Prozess war erfolgreich; Zahlen sind aus der jeweiligen Ausgabe abgelesen.

## 1. Was automatisiert geprüft ist

| Befehl | Ergebnis | Aussage |
|---|---|---|
| `npx tsc --noEmit` | Exit 0, keine Ausgabe | Typen konsistent nach dem Merge (inkl. beider APIs in `store.ts`) |
| `npx vitest run` | **78 Dateien, 699 Tests, alle grün** | Verhalten in jsdom/Node, inkl. der übernommenen 298 Tests |
| `npx vitest run src/lib/__tests__/mastering.e2e.test.ts` | 9/9 grün | Render-/Mastering-Kette über die echte Store-API |
| `node tools/mutation-check.mjs` | **45/45 getötet (100 %)** | die Tests fangen gezielt eingebaute Fehler; 3 neue Mutanten stammen aus übernommenen Modulen |
| `node tools/i18n-coverage.mjs` | 955 Schlüssel benutzt, **0 fehlen**; Oberfläche 955/1157 = 82,5 % | kein unübersetzter `tr()`-Schlüssel; sichtbarer Rest deutsch (dokumentiert) |
| `npm run build` | Exit 0, `dist/index.html` 1.529,26 kB (gzip 538,84 kB) | Produktions-Build inkl. Singlefile-Inlining |
| `npm run verify` (Gesamtlauf) | Exit 0 | alle Schritte hintereinander: typecheck → test → e2e → mutation → i18n → build |

Neu in diesem Lauf: `src/lib/__tests__/pages.all.render.test.ts` mountet **alle
18 Seiten** (Studio, Analysis, MusicPage, TuningBrainwave, Mastering,
Reference, PlaylistDj, Presets, Projects, Settings, HelpCenter, Capture,
CreativeMode, PracticeRoom, Academy, PianoRoll, PartyMode, JamMachine) und
prüft, dass keine Fehlergrenze greift und das DOM gefüllt ist.

## 2. Dev-Server (Sichtprüfung „lädt überhaupt“)

```
$ npm run dev
VITE v7.3.8  ready in 286 ms
➜  Local:   http://localhost:5174/
➜  Network: http://169.254.0.21:5174/
```

Modul-Abrufe über HTTP (Vite-Transformation, also echter Syntax-/Import-Check
aller Seiten):

| URL | Status | Größe |
|---|---|---|
| `/src/main.tsx` | 200 | 9.489 B |
| `/src/App.tsx` | 200 | 142.354 B |
| `/src/pages/PianoRoll.tsx` | 200 | 70.563 B |
| `/src/pages/Academy.tsx` | 200 | 114.703 B |
| `/src/pages/Capture.tsx` | 200 | 68.839 B |
| `/src/pages/PracticeRoom.tsx` | 200 | 60.515 B |
| `/src/ui/JamMachine.tsx` | 200 | 192.186 B |
| `/src/pages/PlaylistDj.tsx` | 200 | 450.766 B |
| `/src/pages/CreativeMode.tsx` | 200 | 341.879 B |
| `/src/pages/Settings.tsx` | 200 | 203.194 B |
| `/src/ui/LiveVisuals.tsx` | 200 | 49.847 B |
| `/src/lib/opfsAudio.ts` | 200 | 9.993 B |
| `/src/lib/store.ts` | 200 | 461.629 B |

## 3. Was **nicht** geprüft ist (bewusst offen)

- **Klang und Latenz**: keine Audio-Hardware, kein zweites Ausgabegerät, kein
  `setSinkId`-Lauf am Gerät. Cue-Ausgang/Split-Cue sind nur über Code und
  Tests belegt.
- **MIDI-Hardware**: kein Controller angeschlossen; CC-Learn und
  Transport-Mapping sind über Parser-Tests und UI-Render belegt, nicht am
  Gerät.
- **Mikrofon/Loop-Aufnahme**: `getUserMedia` wird in jsdom nicht ausgeführt.
- **Andere Browser**: kein Safari-, Firefox- oder Mobile-Lauf.
- **Pixel/Layout**: jsdom rendert kein CSS; Aussehen ist ungeprüft.
- **GitHub Pages-Deploy**: Workflow ist vorhanden, aber die Pages-Quelle muss
  im Repository einmalig auf „GitHub Actions“ gestellt werden; ein Deploy ist
  in diesem Lauf nicht erfolgt.

## 4. Reproduktion

```bash
cd google_drive/extracted
npm ci
npm run verify          # alles in einem Lauf (~7 Minuten, Mutationstest ist der lange Teil)
node tools/mutation-check.mjs --list   # 45 Mutanten auflisten
node tools/i18n-coverage.mjs           # Übersetzungsstand inkl. Trefferliste
```

Rückweg zum Vorzustand, falls etwas nicht passt:

```bash
git reset --hard backup-mine-647ad35   # eigener Stand vor dem Merge
# oder einzelne Datei:
git checkout backup-mine-647ad35 -- google_drive/extracted/src/lib/store.ts
```
