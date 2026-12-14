# E2E-Test (Headless-Chromium)

Der End-to-End-Test prüft MUSCAL v4 im echten Browser: Import → Analyse → Mastering →
Export (WAV/FLAC/OGG/MP3), Rundgang durch alle Pro-Seiten und Workspaces, ID3-Cover im
Studio und in der DJ-Playlist, sowie „keine JS-Fehler".

## Voraussetzungen
- gebaute App (`npm run build`) – per statischem Server ausliefern, z. B.
  `python3 -m http.server 4180 --bind 127.0.0.1 --directory dist` (oder Dev-Server `npm run dev`)
- Chromium-Binary (`CHROME_PATH`, hier `/tmp/chromium` mit Libs unter `/tmp/chromium-libs/lib`)
  und `playwright-core` (auflösbar über `node_modules` des Repo-Roots; keine Test-Abhängigkeit
  der App selbst – `package.json` von v4 bleibt unverändert)
- Test-Fixtures:
  - `/tmp/e2e/testmix.wav` (6 s Stereo-Testsignal) und `/tmp/e2e/cover_test.mp3`
    (ID3v2.4 + APIC-Cover) – Letzteres erzeugt `node e2e/make_cover_mp3.mjs`
    (benötigt `@audio/encode-mp3`, bereits Projektabhängigkeit).

## Ausführen
```bash
E2E_URL=http://127.0.0.1:4180/ CHROME_PATH=/tmp/chromium CHROME_LIBS=/tmp/chromium-libs/lib \
  node e2e/e2e.mjs
```
Ergebnis: 29 Einzelprüfungen (PASS/FAIL) plus die heruntergeladenen Exporte unter
`/tmp/e2e/downloads`. Letzter Lauf gegen den Produktions-Build: **29/29 PASS**.

Externe Verifikation der Downloads (Beispiel, `soundfile`/libsndfile):
```python
import soundfile as sf, numpy as np
w, _ = sf.read("/tmp/e2e/downloads/testmix_master_neutral_24bit_44.1k.wav", dtype="float64")
f, _ = sf.read("/tmp/e2e/downloads/testmix_master_neutral_24bit_44.1k.flac", dtype="float64")
print(np.abs(w - f).max())  # 1.1920928955078125e-07 = 1 LSB24 (reine TPDF-Dither-Differenz)
```
