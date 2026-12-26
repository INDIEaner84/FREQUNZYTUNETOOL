# Lokal herunterladen und installieren

MUSCAL besteht aus **einer** Web-App (React + Vite), die komplett im Browser läuft.
„Installieren" heißt deshalb: Projekt holen, lokal starten – und die App bei Bedarf als
**PWA** auf den Desktop/Startbildschirm legen. Einen `.exe`/`.dmg`-Installer gibt es
(noch) nicht, siehe Abschnitt 7.

---

## 1. Voraussetzungen

| Was | Version | Prüfen mit |
|---|---|---|
| Node.js | **≥ 20** (empfohlen 22 LTS) | `node -v` |
| npm | mit Node dabei (≥ 10) | `npm -v` |
| Git *(nur Variante A)* | beliebig | `git --version` |
| Browser | Chrome/Edge/Firefox aktuell (Safari eingeschränkt: kein `setSinkId`) | — |

Platz: ~400 MB mit `node_modules`. Internet braucht nur der erste `npm install` und der
optionale MP3-Encoder – **die App selbst läuft danach komplett offline.**

---

## 2. Variante A – mit Git (empfohlen, Updates per `git pull`)

```bash
git clone https://github.com/INDIEaner84/FREQUNZYTUNETOOL.git
cd FREQUNZYTUNETOOL/google_drive/extracted

# solange PR #6 noch nicht gemergt ist: den Arbeitsstand auschecken
git checkout arena/2119af1b-frequnzytunetool

npm install
npm run dev
```

→ **http://localhost:5174** (so steht es in `vite.config.ts`, `strictPort: true`).
Anderer Port nötig? `npm run dev -- --port 5175`.

> Die App liegt im Unterordner `google_drive/extracted` – nicht im Repo-Root.
> `main` enthält erst nach dem Merge von PR #6 alle hier beschriebenen Funktionen.

## 3. Variante B – ohne Git (ZIP)

1. GitHub → **Code → Download ZIP** (dabei den Branch `arena/2119af1b-frequnzytunetool` wählen).
2. ZIP entpacken, Terminal/PowerShell im Ordner `…/google_drive/extracted` öffnen.
3. `npm install` und `npm run dev` wie oben.

## 4. Produktionsbuild ansehen

```bash
npm run build      # Typecheck + Build → dist/
npm run preview    # http://localhost:5174 (ebenfalls 5174 – nicht gleichzeitig mit `npm run dev`)
```

`npm run build` erzeugt:

| Datei | Inhalt |
|---|---|
| `dist/index.html` | die **komplette App** (~1,3 MB, JS/CSS/Schriften inline) |
| `dist/manifest.webmanifest`, `dist/sw.js`, `dist/icon-*.png` | PWA-Installation + Offline-Cache |
| `dist/vendor/` | optionaler MP3-Encoder, **nur** wenn vorher geholt |

## 5. Als App installieren (PWA)

Voraussetzung: die Seite läuft über `http://localhost` **oder** HTTPS (Service Worker
sind auf `file://` gesperrt) – also `npm run dev` oder `npm run preview` laufen lassen.

| System | Weg |
|---|---|
| **Windows** (Chrome/Edge) | Icon „App installieren" in der Adressleiste → *Installieren*. Danach eigenes Fenster + Startmenü-Eintrag. |
| **macOS** (Chrome/Edge) | gleiches Icon → *Installieren*; alternativ Menü ⋮ → *Sichern und teilen → Seite als App installieren*. |
| **macOS** (Safari) | *Ablage → Zum Dock hinzufügen*. |
| **Android** | Chrome-Menü → *App installieren* / *Zum Startbildschirm hinzufügen*. |
| **iOS/iPadOS** | Teilen-Symbol → *Zum Home-Bildschirm*. |

Nach dem ersten Besuch liegt die App-Shell im Cache (`sw.js`) und startet offline.
Projekte, Presets und Sessions liegen in der **IndexedDB** des Browsers – also lokal
und ohne Konto.

### Nur die gebaute Datei weitergeben

`dist/` lässt sich als Ganzes kopieren. Bitte über einen lokalen Server ausliefern,
nicht per Doppelklick auf `index.html`:

```bash
npx serve dist          # oder: python3 -m http.server -d dist 8080
```

Grund: Service Worker, „App installieren" und der dynamische MP3-Import brauchen
`http(s)://`; unter `file://` startet die App zwar meist, aber ohne Offline-Cache und
ohne MP3-Export.

## 6. Optional: MP3-Export und Konfiguration

**MP3** (LAME, LGPL – bewusst nicht im Repo/Bundle, deshalb Opt-in):

```bash
node tools/fetch-lame.mjs     # → public/vendor/lame.min.js (gitignored)
npm run build                 # danach ist MP3 im Export-Panel wählbar
```

Löschen der Datei schaltet MP3 wieder ab. Lizenztext landet daneben in
`public/vendor/LICENSE-lame.txt`.

**Stripe-Link / Google-Client-ID** (beides optional):

```bash
cp .env.example .env
# VITE_STRIPE_PAYMENT_LINK=…   → Kauf-Button erscheint
# VITE_GOOGLE_CLIENT_ID=…      → Drive-Sync ohne manuelle Eingabe
```

## 7. Was es (noch) nicht gibt

- **Kein Installer (.exe/.dmg/AppImage) und kein eigenständiges Programm.** Ein
  Desktop-Wrapper allein würde kein anderes Audio-Backend mitbringen
  (kein ASIO/JACK) – Aufwand, Lizenzen und Go/No-Go stehen in
  `NATIVE_AUDIO_FEASIBILITY.md`.
- **Kein App Store / kein Signaturzertifikat** – die PWA-Installation ist der
  vorgesehene Weg.

## 8. Fünf-Minuten-Abnahme nach der Installation

1. **Import**: „Datei laden" → beliebige WAV/MP3/FLAC-Datei. Cover aus dem ID3-Tag
   erscheint in der Bibliothek (falls im Tag vorhanden).
2. **Mastering**: Profil wählen → *Mastering starten* → QA-Status prüfen (PASS/WARN).
3. **Export**: WAV/FLAC exportieren; bei geholtem LAME zusätzlich MP3.
4. **DJ**: Playlist füllen → Deck starten → **CUE**-Taste (mit Cue-Ausgang oder
   Split-Cue aus den Einstellungen).
5. **Sprache**: oben rechts DE/EN umschalten – alle Seiten inkl. Glossar wechseln.

## 9. Wenn etwas klemmt

| Symptom | Ursache / Lösung |
|---|---|
| `Port 5174 is already in use` | es läuft schon ein Dev-Server (oder `npm run preview`): alten Prozess beenden oder `npm run dev -- --port 5175` |
| `EBADENGINE`-Warnung oder merkwürdige Syntaxfehler | Node zu alt (Ziel: ≥ 20) → Node 22 LTS installieren |
| Build bricht mit Typfehlern ab | `npm ci` statt `npm install`, dann erneut `npm run build` |
| „App installieren" fehlt | Seite über `http://localhost`/HTTPS aufrufen, nicht `file://`; in Firefox gibt es keinen Install-Button (dort nur Lesezeichen) |
| Kein Cue-Klang | Einstellungen → Cue-Ausgang wählen **oder** Split-Cue einschalten; in Safari fehlt `setSinkId` → Split-Cue nutzen |
| MP3-Option fehlt | `node tools/fetch-lame.mjs` ausführen und neu bauen |
| Schriften wirken falsch | lokal gebündelt (`src/fonts.css`); Hard-Reload (Strg/Cmd + Shift + R) |

## 10. Deinstallation

- PWA: im Browser die installierte App öffnen → *Deinstallieren* (Chromium) bzw. vom
  Home-Bildschirm entfernen (iOS/Android).
- Projekt: Ordner löschen. Lokale Projektdaten liegen in der Browser-IndexedDB –
  vorher in der App unter *Projekte* exportieren, sonst sind sie mit dem Profil weg.
