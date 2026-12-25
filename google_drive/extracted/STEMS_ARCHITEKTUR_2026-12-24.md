# Stem-Architektur: Was ist echt, was ist Filter? — 2026-12-24

Auftrag Phase 4 verlangt eine ehrliche Trennung zwischen drei Dingen, die im
Sprachgebrauch oft vermischt werden. Diese Datei hält den Ist-Stand fest, damit
weder Oberfläche noch Doku mehr behaupten, als der Code leistet.

## 1. Drei Ebenen, klar getrennt

| Ebene | Was passiert technisch | Was man damit machen kann | Was NICHT geht |
|---|---|---|---|
| **Frequenzband** (`bass` ≤ 180 Hz, `mid` 180 Hz–4 kHz, `high` ≥ 4 kHz) | Linkwitz-artige Trennung im Frequenzbereich (FFT/Filter), Summe der Bänder ≈ Original | Bässe absenken, Höhen zähmen, Band solo hören, Band exportieren | Kick von Bassline trennen — beide liegen im Tiefband |
| **Mid/Side** (`center` = (L+R)/2, `side` = (L−R)/2) | Summen-/Differenzbildung | Phantommitte betonen/absenken (Stimme, Kick, Snare), Breite ändern | Instrumente trennen, die nicht mittig oder nicht seitenverkehrt liegen |
| **Echte Quellentrennung** | trainiertes Trennmodell (z. B. Demucs/Spleeter), GPU/CPU-intensiv | Vocals/Drums/Bass/Instruments einzeln | — **existiert hier nicht** |

**Konsequenz im Produkt:** Die Oberfläche heißt „Stem-Mixer – Kanalzüge pro Band bzw.
Mitte/Seite" und sagt im Klartext, dass es keine Quellentrennung ist. Exportdateien
tragen `_stem_<band>` bzw. `_stemmix_<modus>` im Namen. Es gibt keinen Knopf, der
„Vocals solo" verspricht.

## 2. Warum Bänder und Mid/Side nie gleichzeitig summiert werden

Beide Zerlegungen sind vollständige, aber unterschiedliche Beschreibungen desselben
Signals. Addiert man `bass + mid + high + center + side`, zählt die Energie doppelt
(messbar ca. +6 dB und Kammfilter-Artefakte). Der Stem-Mixer arbeitet deshalb mit
**genau einer aktiven Zerlegung** (`stemMix.mode: "bands" | "ms"`). Der zugehörige
Mutant `STEM-DOUBLE` in `tools/mutation-check.mjs` prüft, dass ein versehentliches
Addieren beider Familien sofort einen Test rot macht.

## 3. Messwerte (eine Maschine, Node 20, keine GPU)

Material: 42 s Stereo, 44,1 kHz, synthetischer Mix (90 Hz + 1,2 kHz + 9 kHz).

| Größe | Wert | Anmerkung |
|---|---|---|
| `splitStems` Laufzeit | **342 ms** | 5 Kanäle, FFT-basiert, ohne GPU |
| `analyzeAudio` Laufzeit | **835 ms** | inkl. LUFS/True-Peak/Spektrum |
| Speicher für alle 5 Stems | **≈ 70,7 MB** Float32 | 5 × 2 × 42 s × 44 100 × 4 B; das ist der eigentliche Kostentreiber |
| Heap-Delta | ≈ 0,9 MB | Float32Array liegt außerhalb des JS-Heaps |
| Zusätzliche Latenz im Live-Betrieb | **keine** | Stems werden offline aus dem Master berechnet, nicht live im Deck |

Ehrliche Einordnung: Bei einem 5-Minuten-Track sind es grob 0,5 GB für alle Stems,
wenn man sie gleichzeitig hält. Deshalb werden Stems **on demand** berechnet, nicht
dauerhaft vorgehalten; der Stem-Mix erzeugt eine neue Master-Version statt den Master
zu überschreiben.

## 4. Qualität der Zerlegung

- Bänder überlappen an den Flanken minimal → Rekonstruktion ist nicht bitgleich,
  sondern pegelneutral innerhalb ±1,5 LUFS (Test in `workflows.e2e.test.ts`, Workflow 5).
- Alle stumm geschaltet → **kein** Ergebnis (kein „Stille-Master"), die Aktion wird mit
  Warnung abgelehnt.
- Mute/Gain wirken nachweislich auf den Pegel: Bass stumm → messbar leiser; Höhen
  −24 dB → messbar leiser. Genau das prüfen die Mutanten `STEM-MUTE` und `STEM-DOUBLE`.

## 5. Was für echte Separation nötig wäre (nicht Teil dieses Auftrags)

1. Trennmodell (ONNX/WASM oder WebGPU) mit Lizenz- und Größenprüfung (100–300 MB).
2. Qualitäts-Gate: SDR-Messung gegen Referenzstems, nicht „klingt gut".
3. CPU-/Latenzbudget: realistisch 1–5× Echtzeit auf CPU; für Live-Decks ungeeignet,
   für Offline-Mastering machbar.
4. Speicherstrategie: Stems streamen oder als Dateien halten, nicht im RAM.

Bis das entschieden ist, bleibt es bei Bändern + Mid/Side — mit klarem Namen.
