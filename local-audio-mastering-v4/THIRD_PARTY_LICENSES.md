# THIRD_PARTY_LICENSES – Indieaner Mastering Studio

## Grundsatz: Keine Quellcode-Übernahme

Die folgenden Open-Source-Projekte wurden **ausschließlich als konzeptionelle/technische
Referenz** untersucht (Architektur, DSP-Konzepte, Analyseverfahren). Es wurde **kein
Quellcode** aus diesen Projekten übernommen, kopiert oder abgeleitet. Damit entfalten
deren Lizenzen (GPL-3.0, AGPL-3.0) **keine Wirkung** auf dieses Projekt.

| Projekt | Lizenz | Rolle in diesem Projekt |
|---|---|---|
| [Matchering](https://github.com/sergree/matchering) | GPL-3.0 | Konzept-Referenz für referenzbasiertes Matching (Band-/Loudness-/Stereo-Vergleich mit begrenzter Korrektur). Eigenständig als regelbasierte, limitierte `buildReferenceCorrections()` umgesetzt. |
| [Spotify Pedalboard](https://github.com/spotify/pedalboard) | GPL-3.0 | Konzept-Referenz für Effektarchitektur (Kettenreihenfolge, Parametermodell). Eigenständige TypeScript-DSP-Implementierung in `src/lib/audio/dsp.ts`. |
| [Essentia](https://github.com/MTG/essentia) | AGPL-3.0 (Open-Source-Version) | Konzept-Referenz für Audio-Deskriptoren (RMS, Spektralenergie, spektrale Dynamik). Eigenständige Implementierung in `src/lib/audio/analysis.ts`. |
| [librosa](https://github.com/librosa/librosa) | ISC | Konzept-Referenz für Chroma/STFT-Verfahren. Eigenständige FFT- und Chroma-Implementierung in `src/lib/audio/music.ts`. |
| [aubio](https://github.com/aubio/aubio) | GPL-3.0 | Konzept-Referenz für Onset-Erkennung/Beat-Tracking. Eigenständige Spectral-Flux-/Autokorrelations-Implementierung. |
| [Sonic Visualiser](https://www.sonicvisualiser.org/) | GPL-2.0+ | Nur als analytisches Vergleichswerkzeug (Entwicklung), nicht eingebunden. |
| [Music21](https://github.com/cuthbertLab/music21) | BSD-2-Clause | Konzept-Referenz für harmonische Modellierung; nicht eingebunden. |
| [SBaGen / SBaGen+](https://github.com/ruanklein/sbagen-plus) | GPL-2.0 | Konzept-Referenz für sequenzierte Binaural-/Isochron-Schichtungen, Frequenzrampen und Rosa-Rausch-Teppiche. Eigenständig implementiert in `src/lib/audio/brainwave.ts`. |
| [Gnaural](https://sourceforge.net/projects/gnaural/) | GPL-2.0+ | Konzept-Referenz für programmierbare Binaural-Beats & Multi-Voice-Synthese. Eigenständig umgesetzt in `src/lib/audio/brainwave.ts`. |
| [Mixxx](https://mixxx.org/) | GPL-2.0+ | Konzept-Referenz für DJ-Mixing ohne KI: Equal-Power-Crossfade, 3-Band-EQ-Bass-Swap, Filter-Sweep, Echo-Out, Vinyl-Brake, Camelot-Sortierung und EBU-R128-Angleich. Eigenständig umgesetzt in `src/lib/audio/djmix.ts`. |
| [Rubber Band](https://breakfastquay.com/rubberband/) / [SoundTouch](https://www.surina.net/soundtouch/) | GPL-2.0+ / LGPL-2.1 | Konzept-Referenz für hochpräzises Pitch-Shifting & Time-Stretching (Keylock). Eigenständig als 64-Tap-Blackman-Harris-Sinc Vari-Speed & WSOLA umgesetzt in `src/lib/audio/tuning.ts`. |

## Laufzeitabhängigkeiten (npm)

Siehe `DEPENDENCY_AUDIT.md`. Zusammenfassung: Zur Laufzeit werden nur `react`,
`react-dom`, `clsx` und `tailwind-merge` (alle MIT-lizenziert) verwendet.
Sämtliche DSP-/Analyse-**Algorithmen** sind Eigenimplementierungen.

### Export-Encoder (WASM, dynamisch geladen) – Nachtrag 3

| npm-Paket | Eingebettete Bibliothek | Lizenz | Rolle |
|---|---|---|---|
| `@audio/encode-flac` 1.4.x | libFLAC (libflac.js) | MIT AND BSD-3-Clause | FLAC-Export 16/24-bit |
| `@audio/encode-ogg` 1.3.x | libvorbis (wasm-media-encoders) | MIT AND BSD-3-Clause AND Apache-2.0 | OGG-Vorbis-Export |
| `@audio/encode-mp3` 2.0.x | LAME 3.100 (wasm-media-encoders) | MIT AND **LGPL-2.0-or-later** AND Apache-2.0 | MP3-Export 64–320 kbps |

**LGPL-Hinweis zu LAME:** Die LAME-WASM-Datei wird **unverändert** mitgeliefert und von MUSCAL
ausschließlich als eigenständige Bibliothek per dynamischem `import()` genutzt (keine statische
Verlinkung, kein LAME-Quellcode in der Anwendung, keine Änderungen an LAME). Damit bleibt der
eigene Code frei von LGPL-Pflichten; die LGPL-Auflagen sind erfüllt: Lizenztext liegt dem Paket
bei (`node_modules/@audio/encode-mp3/LICENSE.lame`), Quellcode ist unter
<https://sourceforge.net/projects/lame/> verfügbar, und die Bibliothek ist austauschbar/entfernbar
(die App funktioniert ohne MP3-Modul mit WAV/FLAC/OGG weiter). Wer MP3 nicht ausliefern möchte,
entfernt das dynamische MP3-Modul aus `src/lib/audio/encodeExport.ts` – alle anderen Formate
bleiben unberührt.

## Browser-APIs

Verwendete Web-Plattform-APIs (Web Audio API, OfflineAudioContext, IndexedDB,
Service Worker, File API) unterliegen keiner Projektlizenz; Spezifikationen siehe
`TECHNICAL_REFERENCES.md`.

## Fazit Lizenzkompatibilität

Da weder GPL- noch AGPL-Code übernommen wurde, ist das Projekt in seiner
Lizenzwahl frei. Eine zukünftige **direkte** Integration von Matchering,
Pedalboard oder Essentia würde eine GPL-3.0- bzw. AGPL-3.0-Kompatibilität des
Gesamtprojekts erfordern und ist daher bewusst nicht erfolgt.
