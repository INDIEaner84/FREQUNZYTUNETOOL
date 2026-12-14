# TECHNICAL_REFERENCES – Indieaner Mastering Studio

Normen, Verfahren und Dokumente, auf denen die Eigenimplementierungen beruhen.

## Loudness & Pegel
- **ITU-R BS.1770-4** – „Algorithms to measure audio programme loudness and true-peak audio level“.
  Umsetzung: K-Gewichtung (zwei Biquad-Stufen, Koeffizientenformeln für beliebige Sampleraten),
  400-ms-Blöcke mit 75 % Überlapp, absolutes −70-LUFS-Gate, relatives −10-LU-Gate.
  → `src/lib/audio/analysis.ts`
- **EBU R 128** – Loudness-Normalisierung; Kalibrierung 0 dBFS (997 Hz Sinus) ↔ Referenz.
- **EBU Tech 3342** – Loudness Range (LRA): Perzentile P10/P95 der gegateten Short-Term-Loudness.
- **True Peak**: 4-fach-Oversampling mit 64-Tap-Polyphasen-FIR (Blackman-Fenster, phasenweise DC-normalisiert).
  → `truePeakChannel()` in `src/lib/audio/dsp.ts`

## Filter & Dynamik
- **RBJ Audio EQ Cookbook** (Robert Bristow-Johnson) – Biquad-Koeffizienten für Peaking, Shelfs,
  Highpass/Lowpass/Notch. → `calcBiquad()` in `src/lib/audio/dsp.ts`
- **Feed-forward-Kompressor** mit Soft-Knee (dB-Domäne), Einpol-Attack/Release-Ballistik, Makeup-Gain.
- **Lookahead-Brickwall-Limiter**: Sliding-Window-Maximum (monotone Deque) über das Lookahead-Fenster,
  verzögerter Ausgabepuffer, exponentielles Release. Deterministisch, keine NaN-Pfade.
- **Dither**: TPDF (±1 LSB) ausschließlich bei echter Bit-Tiefenreduktion (Float → 16/24-bit PCM).

## Musikalische Analyse (MICA)
- **Onset Detection / Beat Tracking**: Spectral Flux (STFT 2048/512 @ 22,05 kHz), adaptive
  Peak-Picking-Schwelle (lokaler Mittelwert + 1,2σ), Mindestabstand 90 ms.
- **Tempo**: Autokorrelation der Flux-Hüllkurve über 55–200 BPM, Perzeptions-Boost 80–160 BPM,
  Kandidaten inkl. halbem/doppeltem Tempo; Beat-Phasenalignierung an Onsets.
- **Chroma/HPCP**: FFT-Bin-Mapping auf Pitch-Klassen (Bezug C0 = 16,35 Hz), 55 Hz–5 kHz.
- **Tonart**: Korrelation mit **Krumhansl & Schmuckler (1990)** Dur/Moll-Profilen (24 Rotationen),
  Konfidenz aus Abstand zum Zweitkandidaten.
- **Akkorde**: Kosinus-Ähnlichkeit gegen 24 Dur/Moll-Triaden-Templates je Takt;
  Top-2-Kandidaten mit Konfidenz (explizit als Schätzung gekennzeichnet).
- **Songstruktur**: Self-Similarity-Matrix (Chroma + Zentroid + RMS + Flux pro Sekunde),
  Novelty-Kurve (Feature-Derivat, Foote-Prinzip, vgl. **Foote 2000**), Peak-Picking mit 5-s-Mindestabstand,
  greedy Clustering (Kosinus > 0,55) → neutrale Abschnittsbezeichnungen A/B/C.
- **Dokumentierte Grenzen**: keine sichere Instrumentenerkennung ohne Modelle → Hypothesen mit
  Messgrundlage; Taktmaß 4/4 als Annahme gekennzeichnet; emotionale Wirkung nur als getrennte Heuristik.

## Kammerton-Analyse & Präzisions-Pitching (432 Hz etc.)
- **A4-Messung**: 16384-Punkt-FFT (Hann-Fenster), parabolische Log-Magnituden-Interpolation um
  prominente tonale Partialtöne (65–3600 Hz), Gauß-geglättetes 0,5-Cent-Histogramm → Sub-0,1-Hz-Genauigkeit.
  → `analyzeTuning()` in `src/lib/audio/tuning.ts`
- **Vari-Speed-Umstimmung**: 64-Tap-Windowed-Sinc-Resampling mit 4-Term-Blackman-Harris-Fenster
  (> 92 dB Sperrdämpfung), 1024-Phasen-LUT, Anti-Alias-Filter bei Up-Pitching (`ratio > 1`).
- **Tempo-Lock-Umstimmung**: Stereo-gekoppeltes WSOLA (Waveform Similarity Overlap-Add, 36-ms-Hann-Fenster,
  50 % Overlap, Kreuzkorrelations-Einrastung) + 64-Tap-Sinc-Resampling → exakte Zielfrequenz bei unverändertem BPM.

## Binaurale Beats, Isochrone Töne & Hemi-Sync
- **Binaural**: phasenkontinuierliche Integration `f_L = f_c − f_b(t)/2`, `f_R = f_c + f_b(t)/2` mit
  klickfreien linearen Frequenzrampen (`beatStartHz → beatEndHz`).
- **Isochron**: Amplitudenmodulation mit wählbarer Hüllkurve (Raised-Cosine, Trapez mit Anti-Klick-Flanken,
  Sinus-AM) und Tastgrad (Duty Cycle 20–80 %), 100 % mono- und lautsprecherkompatibel.
- **Hemi-Sync / Mehrschicht**: gleichzeitige Überlagerung mehrerer harmonisch gekoppelter Träger (aus
  MICA-Tonart & Kammerton abgeleitet) + Paul-Kellet-7-Pol-Rosa-Rauschen / Braunes Rauschen.
  → `src/lib/audio/brainwave.ts`

## DJ-Mixing & Playlist-Auto-Tuning (ohne KI)
- **Camelot Wheel**: deterministisches Mapping aller 24 Dur/Moll-Tonarten auf `1A–12A / 1B–12B` inkl.
  harmonischer Distanzfunktion & Greedy-Set-Sortierung.
- **8 Übergangs-DSP-Algorithmen**: Equal-Power, 220-Hz-Bass-Swap, dynamischer LP/HP-Filter-Sweep,
  Beatmatch-Tempo-Rampe, ¾-Beat-Hochpass-Echo-Out, exponentielle Vinyl-Brake, 15-ms-Hard-Cut, Bandpass-Noise-Riser.
- **Regelgestützte Zufallsauswahl**: gewichteter Zufall innerhalb des Nutzer-Pools anhand von ΔBPM und
  Camelot-Kompatibilität. → `src/lib/audio/djmix.ts`

## Komprimierte Export-Formate (FLAC / OGG Vorbis / MP3)
- **FLAC** (`@audio/encode-flac`, libFLAC via libflac.js): 16/24-Bit, Kompressionsstufe 5, Kanal-
  weises Einspeisen in Blöcken; der von `head()` gelieferte Stream-Header (fLaC-Magic + STREAMINFO)
  wird **über** Offset 0 geschrieben. → `encodeCompressed()` in `src/lib/audio/encodeExport.ts`
- **OGG Vorbis** (`@audio/encode-ogg`, libvorbis via wasm-media-encoders): VBR-Qualität −1…10.
- **MP3** (`@audio/encode-mp3`, LAME 3.100 via wasm-media-encoders): Bitraten 64…320 kbps (CBR),
  Info/Xing-Header über Offset 0; Quellen > 48 kHz werden zuvor mit dem eigenen Sinc-Resampler auf
  48 kHz gebracht (im Export-Protokoll als Hinweis vermerkt). Optional ID3v2-Tag inkl. `APIC`
  (`meta.pictures`). Lizenz: LAME LGPL-2.0-or-later → siehe `THIRD_PARTY_LICENSES.md`.
- **Gemeinsam:** alle drei Encoder werden per dynamischem `import()` erst beim Export geladen und
  nach Gebrauch mit `free()` freigegeben. `renderExport()` arbeitet immer auf einer Kopie der
  Kanäle (DC-Blocker/True-Peak-Safety mutieren die Quelle nicht) → wiederholte Exporte sind bitgleich.
- **Verifikation:** per `soundfile` (libsndfile) dekodiert – FLAC `PCM_24`, OGG `VORBIS`,
  MP3 `MPEG_LAYER_III`, alle 44,1 kHz Stereo, exakte Länge; WAV↔FLAC max. Δ = 1 LSB24
  (reine TPDF-Dither-Differenz), OGG/MP3 Δ ≈ −34/−39 dB RMS bei Korrelation > 0,9998.

## Web MIDI (Creative Mode)
- **Web MIDI API** (ohne Bibliothek): Note On/Off (Velocity → Gain), **Pitch-Bend** als 14-Bit-Wert
  (`data[1] | data[2] << 7`, Mitte 8192) → ±2 Halbtöne (`noteFreqWithBend`), **CC 1** (Modulationsrad)
  und **CC 7** (Channel Volume) → Lautstärke-Skalierung, **CC 64** (Sustain-Pedal, Noten werden bis
  zum Loslassen gehalten), **CC 120/123** (All Sound Off / All Notes Off). Siehe `creative.ts`
  (`applyMidiCC`, `applyMidiPitchBend`) und `CreativeMode.tsx`.

## Browser-Technologie
- MDN: [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API),
  [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext)
  (hier: bandbegrenztes Resampling beim Export),
  [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet) (geprüft; für den
  Offline-Mastering-Pfad wurde bewusst eine deterministische Sample-Domain-Kette gewählt),
  [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/IndexedDB), Service Worker, File API.
- Wiedergabe: `AudioBufferSourceNode` mit Gain-Kompensation für lautheitsangepassten A/B-Vergleich
  (Trim = Ziel-LUFS − Varianten-LUFS, ±18 dB geklemmt) – exportierte Dateien bleiben unverändert.
- Canvas-2D-Darstellungen: Farben werden vor dem Zeichnen über `resolveCanvasColor`/`withAlpha`
  (`src/ui/canvasColor.ts`) in konkrete Hex-/rgba-Werte aufgelöst, da Canvas 2D kein
  `var(--color-…)`/`color-mix()` akzeptiert.

## Speicher- & Leistungsstrategie
- Blockweises Rendering (131 072 Samples/Block) mit UI-Yield (`setTimeout(0)`) – kein Web-Worker
  nötig, keine UI-Blockade; Originaldaten werden kopiert, nie mutiert.
- Analyse mit begrenzter Frame-Anzahl (≤ 800 Spektrum-Frames, äquidistant über den Track),
  Loudness-Vorwärtssummen pro 100-ms-Block statt voller Zwischenpuffer.
- Export: Resampling nur bei Zielraten-Wechsel; Dither nur bei Bit-Tiefenreduktion.
