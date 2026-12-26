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
`react-dom`, `clsx` und `tailwind-merge` (alle MIT-lizenziert) sowie die
Schriftpakete (SIL OFL 1.1) verwendet. Sämtliche DSP-/Analyse-Algorithmen sind
Eigenimplementierungen.

| Paket | Lizenz | Verwendung |
|---|---|---|
| `@fontsource-variable/unbounded` | SIL OFL 1.1 | Display-Schrift, lokal gebündelt (`src/fonts.css`), Latin-Subset |
| `@fontsource-variable/instrument-sans` | SIL OFL 1.1 | Fließtext, lokal gebündelt |
| `@fontsource-variable/jetbrains-mono` | SIL OFL 1.1 | Messwerte/Zahlen/Code, lokal gebündelt |

Die Schriften wurden zuvor zur Laufzeit von `fonts.googleapis.com` geladen; seit dem
Audit vom 2026-12-24 liegen sie lokal im Bundle (kein Drittanbieter-Request, echtes
Offline-Verhalten). Die OFL verlangt keine Quelloffenlegung dieses Projekts; die
Lizenztexte liegen den npm-Paketen bei.

### Optionaler MP3-Encoder (LAME) – Opt-in, nicht im Lieferumfang

Kein Browser stellt einen MP3-Encoder in WebCodecs bereit
(`AudioEncoder.isConfigSupported({ codec: "mp3" })` → `false`, vgl. MDN „Codec
selection"), ein Encoder ist also nur über LAME möglich. LAME steht unter der
**LGPL-2.1**. Damit die Grundregel dieses Projekts (keine Copyleft-Bindung im
Auslieferungsstand) gilt, ist der MP3-Export ein **Opt-in zur Laufzeit**:

| Punkt | Umsetzung |
|---|---|
| Code im Repo | **keiner** – `@breezystack/lamejs` ist keine `dependency`, das Bundle enthält keine LAME-Zeilen |
| Bezug | `node tools/fetch-lame.mjs` lädt `@breezystack/lamejs@1.2.7` per `npm pack` und legt `public/vendor/lame.min.js` + `LICENSE-lame.txt` ab (`public/vendor/` ist in `.gitignore`) |
| Laden | `src/lib/audio/mp3.ts` prüft per HEAD-Request und lädt die Datei dynamisch (`import(/* @vite-ignore */ url)`) – die Bibliothek bleibt als eigene Datei **ersetzbar** (LGPL-Anforderung) |
| UI | Ohne installierte Datei erscheint der MP3-Eintrag nicht; stattdessen steht der Installationsbefehl in der UI |
| Lizenztext | liegt nach dem Download in `public/vendor/LICENSE-lame.txt` (LGPL-2.1) |

Wer den MP3-Export nutzt, verteilt LAME mit und muss die LGPL-2.1-Bedingungen
einhalten (Lizenztext beilegen, Bibliothek austauschbar halten). Der verlustfreie
Standardweg – WAV (16/24-bit PCM mit TPDF-Dither, 32-bit Float) und **FLAC** –
bleibt davon unberührt und komplett frei von Copyleft-Code.

### FLAC-Encoder: Eigenimplementierung

Der FLAC-Export (`src/lib/audio/flac.ts`) ist eine eigene Umsetzung nach der offenen
Spezifikation (RFC 9639): STREAMINFO, Frame-Header mit CRC-8, Fixed-Prädiktor-Subframes
(Ordnung 0–4), Rice-kodierte Restwerte und CRC-16. Kein Fremdcode, keine Lizenzbindung –
FLAC selbst ist ein offenes Format ohne Patent-/Lizenzabgaben. Nachgewiesen bit-genau
gegen libFLAC über libsndfile (`tools/verify-flac.py`).

## Browser-APIs

Verwendete Web-Plattform-APIs (Web Audio API, OfflineAudioContext, IndexedDB,
Service Worker, File API) unterliegen keiner Projektlizenz; Spezifikationen siehe
`TECHNICAL_REFERENCES.md`.

## Fazit Lizenzkompatibilität

Da weder GPL- noch AGPL-Code übernommen wurde, ist das Projekt in seiner
Lizenzwahl frei. Eine zukünftige **direkte** Integration von Matchering,
Pedalboard oder Essentia würde eine GPL-3.0- bzw. AGPL-3.0-Kompatibilität des
Gesamtprojekts erfordern und ist daher bewusst nicht erfolgt.
