/**
 * Zentrales Fachglossar für Indieaner Mastering Studio.
 * Jeder Fachbegriff im GUI kann über <Term id="..." /> beim Überfahren
 * mit der Maus (oder Tastaturfokus) sofort erklärt werden.
 */

import { getLang } from "@/i18n";
import { GLOSSARY_EN } from "@/i18n/glossary.en";

const GLOSSARY_EN_TABLE = () => GLOSSARY_EN;

export type GlossaryCategory =
  | "Pegel & Loudness"
  | "Frequenz & EQ"
  | "Dynamik"
  | "Stereo & Phase"
  | "Musik-Intelligenz"
  | "Tuning & 432 Hz"
  | "Binaural & Isochron"
  | "DJ-Mix & Übergänge"
  | "Export & Technik";

export interface GlossaryEntry {
  term: string;
  short: string;
  detail: string;
  category: GlossaryCategory;
  example?: string;
}

export const GLOSSARY = {
  /* ---------------- Pegel & Loudness ---------------- */
  lufs: {
    term: "LUFS (Loudness Units relative to Full Scale)",
    short: "Wahrgenommene Lautheit nach menschlichem Gehör (Norm ITU-R BS.1770 / EBU R128).",
    detail: "Im Gegensatz zum einfachen Peak-Wert gewichtet LUFS Frequenzen ähnlich dem Ohr (K-Gewichtung) und misst Energie über Zeit. 1 LU entspricht genau 1 dB Pegelunterschied.",
    category: "Pegel & Loudness",
    example: "Typische Streaming-Ziele liegen bei −14 bis −16 LUFS, Club/CD oft bei −9 bis −11 LUFS.",
  },
  integrated_lufs: {
    term: "Integrated Loudness",
    short: "Gesamt-Durchschnittslautheit über den kompletten Track (mit Stille-Gating).",
    detail: "Nach BS.1770-4 werden leise Passagen unter −70 LUFS (absolutes Gate) und mehr als 10 LU unter dem Mittelwert (relatives Gate) ausgeblendet, damit lange Intros den Wert nicht verfälschen.",
    category: "Pegel & Loudness",
  },
  short_term_lufs: {
    term: "Short-Term Loudness",
    short: "Lautheit über ein gleitendes 3-Sekunden-Fenster.",
    detail: "Zeigt gut, wie laut einzelne Songteile (Strophe vs. Refrain) empfunden werden.",
    category: "Pegel & Loudness",
  },
  momentary_lufs: {
    term: "Momentary Loudness",
    short: "Kurzzeit-Lautheit über ein 400-ms-Fenster.",
    detail: "Reagiert schnell auf einzelne Drum-Schläge und Dynamikspitzen.",
    category: "Pegel & Loudness",
  },
  lra: {
    term: "LRA (Loudness Range)",
    short: "Lautheits-Spanne zwischen leisen und lauten Abschnitten in LU (EBU Tech 3342).",
    detail: "Berechnet den Abstand zwischen dem 10. und 95. Perzentil der gegateten Short-Term-Werte. Kleine Werte (< 4 LU) bedeuten sehr gleichmäßige, stark komprimierte Musik; hohe Werte (> 10 LU) große Makrodynamik.",
    category: "Pegel & Loudness",
  },
  true_peak: {
    term: "True Peak (dBTP)",
    short: "Tatsächlicher analoger Spitzenpegel inkl. Zwischen-Sample-Spitzen (4× Oversampling).",
    detail: "Zwischen zwei digitalen Samples kann das rekonstruierte Analogsignal höher ausschwingen als der Sample Peak. Ein Ceiling von −1,0 dBTP verhindert Verzerrungen bei MP3/AAC-Konvertierung und D/A-Wandlern.",
    category: "Pegel & Loudness",
  },
  sample_peak: {
    term: "Sample Peak (dBFS)",
    short: "Höchster einzelner digitaler Abtastwert relativ zur digitalen Vollaussteuerung (0 dBFS).",
    detail: "Werte ab 0 dBFS (Amplitude ≥ 1,0) bedeuten digitale Übersteuerung (Clipping). Sample Peak allein erkennt aber keine Inter-Sample-Peaks – dafür ist True Peak nötig.",
    category: "Pegel & Loudness",
  },
  rms: {
    term: "RMS (Root Mean Square)",
    short: "Effektivwert der elektrischen/digitalen Signalenergie über die Zeit.",
    detail: "Gibt die mittlere Durchschnittsleistung an. Anders als LUFS ohne Frequenzgewichtung.",
    category: "Pegel & Loudness",
  },
  crest: {
    term: "Crest-Faktor",
    short: "Abstand zwischen Spitzenpegel (Peak) und Durchschnittspegel (RMS) in dB.",
    detail: "Hohe Werte (> 12 dB) stehen für luftige, unkomprimierte Transienten; niedrige Werte (< 7 dB) deuten auf sehr dichte Kompression oder Limiting hin.",
    category: "Pegel & Loudness",
  },
  headroom: {
    term: "Headroom",
    short: "Verfügbare Pegelreserve zwischen dem höchsten Peak und der Grenze (0 dBFS bzw. Ceiling).",
    detail: "Genügend Headroom im Mix (z. B. −6 dBFS) gibt den Mastering-Prozessoren sauberen Arbeitsraum ohne frühzeitiges Clipping.",
    category: "Pegel & Loudness",
  },
  clipping: {
    term: "Clipping (Digitale Übersteuerung)",
    short: "Abschneiden von Signalspitzen oberhalb der digitalen Vollaussteuerung (≥ 1,0 / 0 dBFS).",
    detail: "Erzeugt harsche, unharmonische Verzerrungen. Bereits im Mix vorhandene harte Clips lassen sich im Mastering kaum noch reparieren.",
    category: "Pegel & Loudness",
  },
  dc_offset: {
    term: "DC-Offset (Gleichanteil)",
    short: "Dauerhafte Verschiebung der Wellenform aus der Nulllinie (0 Hz).",
    detail: "Verschwendet Headroom und kann zu Knacksern an Schnitten sowie asymmetrischer Kompression führen. Ein Highpass-Filter bei 20–35 Hz entfernt ihn sauber.",
    category: "Pegel & Loudness",
  },
  k_weighting: {
    term: "K-Gewichtung",
    short: "Zweistufiges Hörfilter der Norm ITU-R BS.1770 (Höhen-Shelf + Tiefpass-Hochpass).",
    detail: "Modelliert den akustischen Einfluss des menschlichen Kopfes und blendet sehr tiefe Frequenzen leicht aus, um Lautheit gehörrichtig zu messen.",
    category: "Pegel & Loudness",
  },
  loudness_match: {
    term: "Loudness-Match (A/B-Lautheitsabgleich)",
    short: "Spielt Original, Master und Referenz gleich laut ab – für objektive Klangbewertung.",
    detail: "Das menschliche Ohr empfindet lauteres Audio automatisch als „besser“. Loudness-Match gleicht nur die Abhörlautstärke an; die exportierte Master-Datei bleibt unverändert.",
    category: "Pegel & Loudness",
  },

  /* ---------------- Frequenz & EQ ---------------- */
  fft: {
    term: "FFT (Fast Fourier Transform)",
    short: "Mathematisches Verfahren, das ein Zeitsignal in seine einzelnen Frequenzen zerlegt.",
    detail: "Mit einem Hann-Fenster reduziert die FFT Leckeffekte und berechnet das Frequenzspektrum sowie Bandenergien.",
    category: "Frequenz & EQ",
  },
  spectral_centroid: {
    term: "Spektraler Schwerpunkt (Centroid)",
    short: "„Helligkeits-Mittelpunkt“ des Frequenzspektrums in Hz.",
    detail: "Niedrige Werte (< 1000 Hz) klingen warm/dunkel, hohe Werte (> 2500 Hz) hell, brillant oder scharf.",
    category: "Frequenz & EQ",
  },
  spectral_flatness: {
    term: "Spectral Flatness",
    short: "Maß dafür, wie rauschhaft (flach) oder tonal (spitz) ein Spektrum ist.",
    detail: "Nahe 0 dB entspricht weißem Rauschen; stark negative Werte bedeuten ausgeprägte Einzeltöne/Harmonien.",
    category: "Frequenz & EQ",
  },
  pink_noise_ref: {
    term: "Rosa-Rauschen-Referenz (−3 dB/Oktave)",
    short: "Natürliche spektrale Balance mit gleicher Energie pro Oktave.",
    detail: "Gut ausgewogene moderne Mixe verlaufen im Durchschnitt grob parallel zu Rosa Rauschen. Abweichungen sind Hinweise, aber nicht automatisch Fehler.",
    category: "Frequenz & EQ",
  },
  subbass: {
    term: "Subbass (20–60 Hz)",
    short: "Tiefster fühlbarer Bassbereich (Subwoofer, Kick-Fundament).",
    detail: "Zu viel Subbass frisst Headroom und bringt den Limiter früh zum Pumpen.",
    category: "Frequenz & EQ",
  },
  bass: {
    term: "Bass (60–250 Hz)",
    short: "Fundament und Druck von Kick, Bassgitarre und tiefen Synths.",
    detail: "Bestimmt Wärme und Punch. Überbetonung führt zu dröhnendem Klang.",
    category: "Frequenz & EQ",
  },
  low_mids: {
    term: "Low-Mids (250–500 Hz)",
    short: "Körper und Fülle – bei Überlagerung häufig Ursache für „Mulm“.",
    detail: "Viele Instrumente teilen sich diesen Bereich. Dezentes Absenken schafft Klarheit.",
    category: "Frequenz & EQ",
  },
  mids: {
    term: "Mitten (500 Hz–2 kHz)",
    short: "Kernbereich für Stimme, Gitarren, Klavier und Durchsetzungsfähigkeit.",
    detail: "Das menschliche Ohr ist hier besonders empfindlich.",
    category: "Frequenz & EQ",
  },
  high_mids: {
    term: "High-Mids / Präsenz (2–6 kHz)",
    short: "Sprachverständlichkeit, Attack und Präsenz – zu viel klingt harsch/ermüdend.",
    detail: "Zwischen 2,5 und 4,5 kHz liegt die höchste Gehörempfindlichkeit.",
    category: "Frequenz & EQ",
  },
  treble: {
    term: "Höhen (6–12 kHz)",
    short: "Brillanz, Hi-Hats, S-Laute und Detailauflösung.",
    detail: "Verleiht Frische, kann bei Übertreibung zischend wirken.",
    category: "Frequenz & EQ",
  },
  air: {
    term: "Air-Band (> 12 kHz)",
    short: "Oberste Luftigkeit, Seidigkeit und räumlicher Glanz.",
    detail: "Sanfte High-Shelf-Anhebung öffnet dunkle Mixe, ohne Härte in den oberen Mitten zu erzeugen.",
    category: "Frequenz & EQ",
  },
  highpass: {
    term: "Highpass-Filter (Hochpass / Low-Cut)",
    short: "Lässt hohe Frequenzen passieren und dämpft alles unterhalb der Grenzfrequenz.",
    detail: "Entfernt unhörbares Rumpeln (< 30 Hz) und DC-Offset, schafft sauberen Headroom für Kompressor und Limiter.",
    category: "Frequenz & EQ",
  },
  low_shelf: {
    term: "Low-Shelf-Filter",
    short: "Hebt oder senkt alle Frequenzen unterhalb der Eckfrequenz gleichmäßig an/ab.",
    detail: "Ideal für sanfte, musikalische Korrekturen des gesamten Bassfundaments.",
    category: "Frequenz & EQ",
  },
  high_shelf: {
    term: "High-Shelf-Filter",
    short: "Hebt oder senkt alle Frequenzen oberhalb der Eckfrequenz gleichmäßig an/ab.",
    detail: "Steuert Helligkeit und Air-Anteil des gesamten Masters.",
    category: "Frequenz & EQ",
  },
  parametric_eq: {
    term: "Parametrischer EQ (Bell / Glockenfilter)",
    short: "Gezielte Anhebung oder Absenkung rund um eine wählbare Frequenz.",
    detail: "Über Frequenz, Gain und Q-Faktor lässt sich der Eingriff von sehr schmalbandig (Resonanz) bis breitbandig (Klangfarbe) formen.",
    category: "Frequenz & EQ",
  },
  q_factor: {
    term: "Q-Faktor (Filtergüte)",
    short: "Bestimmt die Bandbreite eines Filters: niedrig = breit, hoch = schmal.",
    detail: "Im Mastering sind meist breite, musikalische Werte (Q = 0,6–1,8) üblich; hohe Werte (Q > 4) dienen zur Chirurgie einzelner Resonanzen.",
    category: "Frequenz & EQ",
  },
  biquad: {
    term: "Biquad-Filter (RBJ Cookbook)",
    short: "Digitales IIR-Filter zweiter Ordnung – Industriestandard für präzise Audio-EQs.",
    detail: "Benötigt nur 5 Koeffizienten und 2 Zustandsspeicher pro Kanal; mathematisch exakt nach dem Audio EQ Cookbook von Robert Bristow-Johnson.",
    category: "Frequenz & EQ",
  },

  /* ---------------- Dynamik ---------------- */
  compressor: {
    term: "Kompressor",
    short: "Verringert Pegelspitzen oberhalb des Thresholds und verdichtet den Klang.",
    detail: "Schafft Zusammenhalt („Glue“) und gleichmäßigere Lautheit, ohne hart abzuschneiden.",
    category: "Dynamik",
  },
  threshold: {
    term: "Threshold (Schwellenwert)",
    short: "Pegel in dB, ab dem der Kompressor zu arbeiten beginnt.",
    detail: "Je tiefer der Threshold, desto mehr Signalanteile werden komprimiert.",
    category: "Dynamik",
  },
  ratio: {
    term: "Ratio (Kompressionsverhältnis)",
    short: "Stärke der Pegelreduktion oberhalb des Thresholds (z. B. 2:1).",
    detail: "Bei 2:1 wird eine Überschreitung von 4 dB auf 2 dB reduziert. Mastering nutzt oft sanfte Ratios (1,3:1 bis 2,6:1).",
    category: "Dynamik",
  },
  attack: {
    term: "Attack (Einschwingzeit)",
    short: "Zeit in ms, bis der Kompressor auf Pegelspitzen reagiert.",
    detail: "Langsame Attack (15–40 ms) lässt Drum-Transienten durch; sehr schnelle Attack (< 5 ms) bändigt Spitzen sofort.",
    category: "Dynamik",
  },
  release: {
    term: "Release (Ausschwingzeit)",
    short: "Zeit in ms, bis der Kompressor nach Absinken des Pegels wieder loslässt.",
    detail: "Zu kurz erzeugt Pumpen/Verzerrung; zu lang hält die Lautstärke unnötig gedrückt.",
    category: "Dynamik",
  },
  knee: {
    term: "Knee (Übergangskurve)",
    short: "Weichheit des Einsatzes am Threshold (0 dB = Hard Knee, 6–12 dB = Soft Knee).",
    detail: "Ein weiches Knee setzt allmählich ein und klingt im Mastering deutlich unauffälliger.",
    category: "Dynamik",
  },
  makeup: {
    term: "Makeup-Gain",
    short: "Ausgangsverstärkung des Kompressors zum Ausgleich der Pegelreduktion.",
    detail: "Hebt das verdichtete Signal wieder auf Ausgangsniveau an.",
    category: "Dynamik",
  },
  gain_reduction: {
    term: "Gain Reduction (GR)",
    short: "Momentane Pegelabsenkung durch Kompressor oder Limiter in dB.",
    detail: "Im transparenten Mastering liegen Kompressor-GR oft bei 1–3 dB und Limiter-GR bei 1–4 dB.",
    category: "Dynamik",
  },
  transient: {
    term: "Transienten-Formung",
    short: "Betont oder glättet kurze Einschwing-Impulse (z. B. Kick, Snare, Zupfen).",
    detail: "Vergleicht eine schnelle und eine langsame Hüllkurve, um Anschläge gezielt herauszuarbeiten.",
    category: "Dynamik",
  },
  limiter: {
    term: "Brickwall-Limiter",
    short: "Sicherheits- und Lautheitsstufe am Kettenende, die das Ceiling strikt einhält.",
    detail: "Verhindert zuverlässig digitales Clipping und hebt bei Bedarf die Gesamtlautheit an.",
    category: "Dynamik",
  },
  ceiling: {
    term: "Ceiling (Ausgangsdecke)",
    short: "Maximal erlaubter Ausgangspegel des Limiters in dBTP.",
    detail: "−1,0 dBTP bietet Sicherheit für Streaming-Codecs (MP3/AAC/Opus) und D/A-Wandler.",
    category: "Dynamik",
  },
  lookahead: {
    term: "Lookahead (Vorausschau)",
    short: "Kurze Verzögerung (z. B. 5 ms), damit der Limiter Spitzen vor ihrem Eintreffen erkennt.",
    detail: "Ermöglicht verzerrungsarmes Abregeln ohne harte Clipping-Kanten.",
    category: "Dynamik",
  },
  pumping: {
    term: "Pumping",
    short: "Hörbares, rhythmisches „Atmen“ oder Einbrechen der Lautstärke.",
    detail: "Entsteht meist durch übermäßige Kompression oder ungünstige Release-Zeiten.",
    category: "Dynamik",
  },

  /* ---------------- Stereo & Phase ---------------- */
  correlation: {
    term: "Stereo-Korrelation (−1 bis +1)",
    short: "Misst die Phasenübereinstimmung zwischen linkem und rechtem Kanal.",
    detail: "+1 = identisches Mono, 0 = unabhängige Kanäle, negativ (< 0) = gegenphasig → Gefahr von Auslöschungen auf Mono-Lautsprechern (Club, Handy, Radio).",
    category: "Stereo & Phase",
  },
  mono_compat: {
    term: "Mono-Kompatibilität",
    short: "Fähigkeit eines Stereo-Mixes, in Mono ohne Klangverlust zusammenzufallen.",
    detail: "Bei Korrelation < 0,2 können ganze Instrumente oder Hallfahnen in Mono verschwinden.",
    category: "Stereo & Phase",
  },
  mid_side: {
    term: "Mid/Side (M/S-Verarbeitung)",
    short: "Zerlegt Stereo in Mitte (M = (L+R)/2) und Seite (S = (L−R)/2).",
    detail: "Über das S/M-Verhältnis lässt sich die Stereo-Breite fein dosieren, ohne das Panorama zu verschieben.",
    category: "Stereo & Phase",
  },
  stereo_width: {
    term: "Stereo-Breite (Width)",
    short: "Skalierung des Seiten-Signals: 0 = Mono, 1,0 = Original, > 1,0 = breiter.",
    detail: "Aggressive Verbreiterung schadet der Phasenlage – die Regel-Engine sperrt sie bei schlechter Korrelation.",
    category: "Stereo & Phase",
  },
  balance: {
    term: "L/R-Balance",
    short: "Pegelunterschied zwischen linkem und rechtem Kanal in dB.",
    detail: "Abweichungen > 1,5 dB ziehen das Klangbild hörbar zu einer Seite.",
    category: "Stereo & Phase",
  },

  /* ---------------- Musik-Intelligenz ---------------- */
  bpm: {
    term: "BPM (Beats Per Minute)",
    short: "Geschätztes musikalisches Tempo in Viertelschlägen pro Minute.",
    detail: "Ermittelt über Spectral-Flux-Onsets, Autokorrelation und Beat-Grid-Konsistenz. Doppel- oder Halbtempo werden als Kandidaten ausgewiesen.",
    category: "Musik-Intelligenz",
  },
  onset: {
    term: "Onset (Note-Einsatz / Impuls)",
    short: "Zeitpunkt, an dem ein neuer Ton oder Schlagzeugimpuls einsetzt.",
    detail: "Die Onset-Dichte (Onsets/s) zeigt, wie perkussiv oder flächig ein Stück ist und informiert die Mastering-Regeln.",
    category: "Musik-Intelligenz",
  },
  chroma: {
    term: "Chroma-Vektor (HPCP)",
    short: "Energieverteilung auf die 12 Halbtöne einer Oktave (C bis B), unabhängig von der Oktavlage.",
    detail: "Grundlage für algorithmische Tonart- und Akkordschätzung.",
    category: "Musik-Intelligenz",
  },
  krumhansl: {
    term: "Krumhansl-Schmuckler-Tonartprofil",
    short: "Psychometrische Referenzprofile (1990) für alle 24 Dur- und Moll-Tonarten.",
    detail: "Durch Korrelation des Chroma-Vektors mit allen 24 Rotationen wird die wahrscheinlichste Tonart inklusive Konfidenz geschätzt.",
    category: "Musik-Intelligenz",
  },
  ssm: {
    term: "Self-Similarity-Matrix (SSM)",
    short: "Ähnlichkeitskarte des Songs mit sich selbst über die Zeit.",
    detail: "Helle Diagonalen parallel zur Hauptdiagonale zeigen exakt wiederkehrende Passagen (z. B. Strophe/Refrain).",
    category: "Musik-Intelligenz",
  },
  novelty: {
    term: "Novelty-Segmentierung",
    short: "Erkennt strukturelle Umbruchstellen im Song anhand sprunghafter Merkmalsänderungen.",
    detail: "Teilt den Track objektiv in neutrale Abschnitte (A, B, C …), ohne einen Refrain blind zu behaupten.",
    category: "Musik-Intelligenz",
  },

  /* ---------------- Tuning & 432 Hz ---------------- */
  concert_pitch: {
    term: "Kammerton A4 (Stimmtonhöhe)",
    short: "Referenzfrequenz des eingestrichenen A (Standard ISO 16 = 440,00 Hz).",
    detail: "Alle übrigen Töne der gleichstufigen Stimmung leiten sich über f(n) = A4 · 2^((n−69)/12) davon ab. Indieaner misst den tatsächlichen Kammerton jedes Tracks auf ±0,1 Hz genau.",
    category: "Tuning & 432 Hz",
    example: "432 Hz liegt genau −31,77 Cent unter 440 Hz (Faktor 432/440 = 0,981818…).",
  },
  fundamental: {
    term: "Grundton (Fundamental-Frequenz)",
    short: "Tiefste dominante Partialfrequenz eines Klangs bzw. die tonale Basis des Stücks.",
    detail: "Durch hochauflösende FFT mit parabolischer Peak-Interpolation lassen sich Grundton und exakte Frequenzabweichung präzise bestimmen.",
    category: "Tuning & 432 Hz",
  },
  cent: {
    term: "Cent (ct)",
    short: "Feinmaß für Tonhöhenintervalle: 100 Cent = 1 Halbton, 1200 Cent = 1 Oktave.",
    detail: "Formel: Cent = 1200 · log₂(f_ziel / f_ist). Das menschliche Ohr unterscheidet im Mitteltonbereich etwa 5–10 Cent.",
    category: "Tuning & 432 Hz",
  },
  tuning_432: {
    term: "432-Hz-Stimmung (Verdi- / Naturstimmung)",
    short: "Alternative Kammerton-Referenz mit A4 = 432 Hz (−31,77 Cent gegenüber 440 Hz).",
    detail: "Entspricht einem mathematischen Faktor von exakt 432/440 = 54/55 ≈ 0,98181818. Oft als etwas wärmer und entspannter wahrgenommen; rein mathematisch eine exakte Transposition.",
    category: "Tuning & 432 Hz",
  },
  tuning_528: {
    term: "C5 = 528 Hz (A4 ≈ 443,99 Hz / 444 Hz)",
    short: "Stimmung, bei der das zweigestrichene C genau bei 528 Hz liegt.",
    detail: "In gleichstufiger Stimmung entspricht C5 = 528 Hz einem Kammerton A4 = 528 · 2^(−3/12) ≈ 443,994 Hz (+15,65 Cent über 440 Hz).",
    category: "Tuning & 432 Hz",
  },
  varispeed_sinc: {
    term: "Vari-Speed (Windowed-Sinc-Resampling)",
    short: "Mathematisch reinstes Umstimmen ohne Phasenartefakte (wie eine Bandmaschine).",
    detail: "Nutzt ein 64-Tap-Blackman-Harris-Sinc-Filter mit exaktem Frequenzverhältnis. Ändert bei 440 → 432 Hz das Tempo nur minimal (−1,82 %), bewahrt aber 100 % Transienten- und Phasenreinheit.",
    category: "Tuning & 432 Hz",
  },
  tempo_lock_wsola: {
    term: "Tempo-Lock (WSOLA + Sinc Pitch-Shift)",
    short: "Ändert die Tonhöhe exakt auf die Zielfrequenz bei unverändertem Tempo (BPM).",
    detail: "Kombiniert Waveform-Similarity Overlap-Add (WSOLA mit Korrelations-Einrastung) mit Windowed-Sinc-Resampling. Ideal, wenn BPM oder Synchronität exakt gleich bleiben müssen.",
    category: "Tuning & 432 Hz",
  },

  /* ---------------- Binaural & Isochron ---------------- */
  binaural: {
    term: "Binaurale Beats",
    short: "Zwei leicht unterschiedliche Frequenzen auf linkem und rechtem Ohr erzeugen eine wahrgenommene Schwebung.",
    detail: "Beispiel: Links 216 Hz, Rechts 222 Hz → das Gehirn verarbeitet die Differenz von 6 Hz (Theta). Funktioniert nur mit Kopfhörern! Achtung: senkt die Stereo-Korrelation.",
    category: "Binaural & Isochron",
  },
  isochronic: {
    term: "Isochrone Töne („Krone Beats“)",
    short: "Ein einzelner Ton wird in exaktem Rhythmus (z. B. 10 Hz) gleichmäßig ein- und ausgeblendet.",
    detail: "Durch die klaren Amplituden-Impulse deutlich wahrnehmbar und im Gegensatz zu Binauralen Beats auch über Lautsprecher und in Mono voll wirksam.",
    category: "Binaural & Isochron",
  },
  hemisync: {
    term: "Hemi-Sync / Mehrschicht-Komposition",
    short: "Gleichzeitige Schichtung mehrerer harmonischer Binaural-, Isochron- und Rausch-Ebenen.",
    detail: "Inspiriert vom Monroe-Prinzip und dem Open-Source-Sequenzer SBaGen: Mehrere konsonante Trägerfrequenzen + Frequenzrampen + sanftes Rosa/Braunes Rauschen verschmelzen organisch mit Musik.",
    category: "Binaural & Isochron",
  },
  carrier_freq: {
    term: "Trägerfrequenz (Carrier)",
    short: "Hörbare Grundfrequenz des Sinustons (optimal 100–320 Hz für Binaural-Wahrnehmung).",
    detail: "Kann automatisch harmonisch an die erkannte Tonart und den Kammerton des Tracks gekoppelt werden, damit keine Dissonanz entsteht.",
    category: "Binaural & Isochron",
  },
  beat_freq: {
    term: "Schwebungs- / Pulsfrequenz (Beat Hz)",
    short: "Frequenzdifferenz bzw. Pulsrate in Hz (Delta 0,5–4 · Theta 4–8 · Alpha 8–12 · Beta 12–30 · Gamma 40 Hz).",
    detail: "Mit Start- und End-Frequenz lassen sich sanfte Rampen über die gesamte Trackdauer erzeugen.",
    category: "Binaural & Isochron",
  },
  duty_cycle: {
    term: "Duty Cycle (Tastgrad)",
    short: "Anteil der „Ein“-Phase innerhalb eines isochronen Pulses (z. B. 50 % = halb an, halb aus).",
    detail: "Kürzere Werte (30–40 %) wirken schärfer/perkussiver; 50 % ist ausgewogen; > 60 % weicher.",
    category: "Binaural & Isochron",
  },
  pink_brown_noise: {
    term: "Rosa / Braunes Rauschen",
    short: "Warme, naturähnliche Rauschfarben (−3 dB bzw. −6 dB pro Oktave).",
    detail: "Klingt wie sanfter Regen oder Meeresrauschen und bettet Binaurale/Isochrone Töne angenehm ein.",
    category: "Binaural & Isochron",
  },

  /* ---------------- DJ-Mix & Übergänge ---------------- */
  camelot: {
    term: "Camelot Wheel (Harmonic Mixing)",
    short: "DJ-Notation für Tonarten (1A–12A Moll, 1B–12B Dur) entlang des Quintenzirkels.",
    detail: "Benachbarte Codes (z. B. 8A ↔ 7A, 9A oder 8B) harmonieren beim Übergang ohne schräge Tonart-Konflikte – komplett algorithmisch aus MICA abgeleitet.",
    category: "DJ-Mix & Übergänge",
  },
  equal_power: {
    term: "Equal-Power Crossfade",
    short: "Überblendung mit konstanter Gesamtlautstärke (Cosinus-/Sinus-Kurve).",
    detail: "Vermeidet das typische Lautstärke-Loch in der Mitte eines linearen Crossfades.",
    category: "DJ-Mix & Übergänge",
  },
  bass_swap: {
    term: "Bass-Swap (3-Band-EQ-Übergang)",
    short: "Klassische Club-Technik: Track B startet ohne Bass, am Mittelpunkt wird der Bass getauscht.",
    detail: "Verhindert, dass zwei Kickdrums/Bässe gleichzeitig spielen und den Tieftonbereich übersteuern oder auslöschen.",
    category: "DJ-Mix & Übergänge",
  },
  filter_sweep: {
    term: "Filter-Sweep-Übergang",
    short: "Dynamischer Tiefpass schließt Track A, während ein Hochpass Track B öffnet.",
    detail: "Funktioniert auch bei größeren Tempo- oder Stilwechseln sehr musikalisch.",
    category: "DJ-Mix & Übergänge",
  },
  beatmatch_ramp: {
    term: "Beatmatch & Tempo-Rampe",
    short: "Gleicht das Tempo von Track A schrittweise an Track B an und richtet die Beats aus.",
    detail: "Nutzt die MICA-BPM- und Beat-Positionen ohne KI, um einen nahtlosen rhythmischen Übergang zu berechnen.",
    category: "DJ-Mix & Übergänge",
  },
  echo_out: {
    term: "Echo-Out (Delay-Ausklang)",
    short: "Tempo-synchrones Hochpass-Echo lässt Track A schwebend ausklingen, während Track B einsetzt.",
    detail: "Beliebte DJ-Technik für starke BPM-Sprünge oder Genrewechsel.",
    category: "DJ-Mix & Übergänge",
  },
  vinyl_brake: {
    term: "Vinyl-Brake (Plattenspieler-Stopp)",
    short: "Bremst Track A exponentiell bis zum Stillstand ab, gefolgt vom direkten Drop von Track B.",
    detail: "Markanter, energiereicher Übergangseffekt für große Stilwechsel.",
    category: "DJ-Mix & Übergänge",
  },
  hard_cut: {
    term: "Hard Cut / Phrase-Drop",
    short: "Direkter, knackfreier Schnitt (15 ms Mikro-Fade) exakt am Ende einer Phrase.",
    detail: "Maximaler Kontrast ohne Überlappung – beliebt bei Hip-Hop, Rock und hohen Energiesprüngen.",
    category: "DJ-Mix & Übergänge",
  },
  noise_riser: {
    term: "Noise-Riser-Übergang",
    short: "Ein aufsteigend gefiltertes Rosa Rauschen überbrückt den Übergang und baut Spannung auf.",
    detail: "Typische elektronische DJ-Technik, die Übergänge auch ohne Beatmatch zusammenhält.",
    category: "DJ-Mix & Übergänge",
  },
  live_auto_dj: {
    term: "Live Auto-DJ (Dual-Deck-Player)",
    short: "Spielt deine lokale Musikbibliothek sofort live mit automatischen DJ-Übergängen ab – ohne vorheriges Rendering.",
    detail: "Zwei echte Web-Audio-Decks (Deck A & Deck B) wechseln sich nahtlos ab und steuern Crossfade, EQ, Filter, Echo und Vinyl-Brake in Echtzeit.",
    category: "DJ-Mix & Übergänge",
  },
  crossfader: {
    term: "DJ-Crossfader (Deck A ↔ Deck B)",
    short: "Überblendregler zwischen linkem Deck A (0 %) und rechtem Deck B (100 %) nach Equal-Power-Kurve.",
    detail: "Im Auto-DJ-Modus gleitet der Crossfader bei jedem Übergang automatisch; jederzeit lässt er sich auch manuell ziehen.",
    category: "DJ-Mix & Übergänge",
  },
  eq_kill: {
    term: "3-Band-EQ & Kill-Taster",
    short: "Senkt Bass (220 Hz), Mitten (1 kHz) oder Höhen (4 kHz) in Echtzeit ab oder schaltet ein Band per Kill komplett weg (−36 dB).",
    detail: "Mit „Low Kill“ lassen sich zwei Songs übereinander legen, ohne dass die Kickdrums kollidieren.",
    category: "DJ-Mix & Übergänge",
  },
  color_filter: {
    term: "DJ Color-Filter (LP / HP)",
    short: "Bipolarer Effektregler: nach links = resonanter Tiefpass (dumpf/warm), Mitte = aus, nach rechts = Hochpass (dünn/luftig).",
    detail: "Ideal für manuelle Build-ups und weiche Live-Übergänge zwischen verschiedenen Genres.",
    category: "DJ-Mix & Übergänge",
  },
  beat_loop: {
    term: "Beat-Loop (4 / 8 / 16 Beats)",
    short: "Wiederholt exakt 4, 8 oder 16 Taktschläge nahtlos anhand der MICA-BPM-Messung.",
    detail: "Verlängert Intros oder Outros live, um mehr Zeit für einen perfekten Übergang zu gewinnen.",
    category: "DJ-Mix & Übergänge",
  },
  hot_cue: {
    term: "Hot-Cue-Punkte",
    short: "Sofort-Sprungmarken zu erkannten Song-Abschnitten (Intro, Abschnitt B, C, Drop).",
    detail: "Automatisch aus der MICA-Strukturanalyse abgeleitet – ein Klick springt ohne Verzögerung exakt zur Stelle.",
    category: "DJ-Mix & Übergänge",
  },
  silence_trim: {
    term: "Auto-Silence-Trim (−50 dBFS)",
    short: "Erkennt und überspringt tote Stille am Anfang und Ende jedes Tracks.",
    detail: "Verhindert unangenehme Pausen vor DJ-Übergängen und sorgt für straffe, veröffentlichungsreife Master-Dateien.",
    category: "Export & Technik",
  },
  platform_target: {
    term: "Plattform-Zielprofil (Spotify, SoundCloud, Apple …)",
    short: "Konfigurierbare Praxis-Richtwerte für Ziellautheit (LUFS), Ceiling (dBTP), Sample-Rate und Bit-Tiefe.",
    detail: "Kein starrer Zwang, sondern dokumentierte Erfahrungswerte: Spotify/YouTube normalisieren um −14 LUFS, Apple Music um −16 LUFS, SoundCloud & Club spielen unnormalisiert druckvoller.",
    category: "Export & Technik",
  },
  playback_penalty: {
    term: "Plattform-Normalisierung (Playback-Prognose)",
    short: "Berechnet vorab, um wie viele dB ein Streaming-Dienst deinen Master bei Wiedergabe herunterregeln würde.",
    detail: "Ist dein Master −9 LUFS laut, dreht Spotify es um ca. −5 dB leiser. Ein angepasstes Master bewahrt stattdessen mehr Dynamik.",
    category: "Pegel & Loudness",
  },
  vu_meter: {
    term: "Live Stereo-VU-/Peak-Meter",
    short: "Echtzeit-Pegelanzeige für linken und rechten Kanal inkl. Clip-Warn-LED.",
    detail: "Speist sich direkt aus Web-Audio-AnalyserNodes am Ausgang des Studio- bzw. Live-DJ-Players.",
    category: "Pegel & Loudness",
  },
  live_432: {
    term: "Live-432-Hz-Wiedergabe",
    short: "Stimmt jeden Track deiner Musikbibliothek sofort beim Abspielen in Echtzeit auf 432 Hz (oder Wunsch-Hz) um.",
    detail: "Nutzt das exakte Verhältnis Ziel-Hz / gemessener Ist-Kammerton A4 direkt im Web-Audio-Resampler – ohne Wartezeit.",
    category: "Tuning & 432 Hz",
  },
  party_mode: {
    term: "Party Mode (Play · Mix · Create)",
    short: "Vereinfachte DJ- & Erlebnis-Oberfläche mit Klang-Szenen, Dual-Deck-Pult, Echtzeit-Visuals und Frequency Playground.",
    detail: "Teilt sich exakt dieselbe Audio-Engine und denselben Session-Zustand wie die Pro Extension. Ein Wechsel in den Pro-Modus unterbricht niemals die Wiedergabe.",
    category: "DJ-Mix & Übergänge",
  },
  pro_extension: {
    term: "Pro Extension (Master · Analyze · Control)",
    short: "Professionelle Audiowerkstatt mit vollständiger DSP-Mastering-Kette, Spektralanalyse, Referenz-Matching und QA.",
    detail: "Übernimmt nahtlos jeden im Party Mode geladenen Track, jede 432-Hz-Stimmung und jede gewählte Klang-Szene.",
    category: "Export & Technik",
  },
  adaptive_levels: {
    term: "Adaptive Oberfläche (Easy · DJ · Creative)",
    short: "Schaltet im Party Mode bedarfsgerecht mehr Werkzeuge frei – ohne den Modus zu wechseln.",
    detail: "Easy = sofort loshören & Klang-Szenen; DJ = 2 Decks, Crossfader, EQ-Drehregler, Loops & Beat-Sync; Creative = Frequency Playground & Modulation.",
    category: "DJ-Mix & Übergänge",
  },
  sound_scenes: {
    term: "Klang-Szenen (ScenePresetEngine)",
    short: "Dokumentierte, reproduzierbare DSP-Klangbilder mit einem Klick – inkl. Bypass und Neutral-Reset.",
    detail: "Deep Atmosphere, Club Energy, Frequency Lab (432 Hz) und Warm Analog setzen transparente Master-FX-Parameter statt willkürlicher Zufallswerte.",
    category: "DJ-Mix & Übergänge",
  },
  master_control: {
    term: "Master Control (Zentrale Steuerung)",
    short: "Einheitliche Steuerung für Wiedergabe, Klangstimmung (432/440/442/Custom Hz), Master FX und Party-Safe – in Party & Pro synchron.",
    detail: "Verändert den gemeinsamen Audio-Bus direkt und artefaktarm, ohne doppelte Audio-Graphen.",
    category: "Export & Technik",
  },
  party_safe: {
    term: "Party-Safe Schutzebene",
    short: "Echtzeit-True-Peak-Limiter, Übersteuerungswarnung, Rampen-Schutz gegen Pegelsprünge, Master-Mute & Sofort-Bypass.",
    detail: "Schützt Ohren und Lautsprecher beim Live-Experimentieren mit Filtern, Resonanzen und Effekten durch eine harte wählbare Decke (−1 / −3 / −6 dBTP).",
    category: "Dynamik",
  },
  beat_sync: {
    term: "Beat-Sync",
    short: "Passt das Tempo (BPM) eines Decks deterministisch an das andere Deck an (begrenzt auf ±16 %).",
    detail: "Nutzt die MICA-BPM-Messung ohne KI und fängt automatisch halbes/doppeltes Tempo ab.",
    category: "DJ-Mix & Übergänge",
  },
  reverb_send: {
    term: "Stereo-Reverb (Algorithmischer Raumhall)",
    short: "Erzeugt weiche Raumtiefe über eine deterministisch berechnete Stereo-Impulsantwort (Convolver).",
    detail: "Mit Hochpassfilter bei 180 Hz im Hall-Weg, damit der Bass klar und druckvoll bleibt.",
    category: "Stereo & Phase",
  },
  analog_warmth: {
    term: "Warm Analog (Harmonische Sättigung)",
    short: "Weiche tanh-Kennlinie mit 2× Oversampling für warme, analoge Obertöne ohne hartes Clipping.",
    detail: "Verdichtet Transienten sanft und verleiht digitalen Mixen angenehme Fülle.",
    category: "Dynamik",
  },
  one_click_improve: {
    term: "Ein-Klick-Workflow: „Mach den Sound besser“",
    short: "Analysiert den Track, erkennt echte Probleme, wendet regelbasierte DSP als Vorschau an und bietet lautheitsangepasstes A/B.",
    detail: "Du hörst Original vs. Verbessert gleich laut und entscheidest selbst über Übernahme oder Weiterbearbeitung im Pro-Modus.",
    category: "Export & Technik",
  },
  frequency_playground: {
    term: "Frequency Playground",
    short: "Experimenteller Echtzeit-Synthesizer für Wellenformen, Subharmonische, Obertöne, LFOs, Isochron-AM & Resonanz-Sweeps.",
    detail: "Trennt streng zwischen hörbarer Trägerfrequenz (z. B. 216/432 Hz) und Modulationsfrequenz (z. B. 8 Hz Amplitudenpuls).",
    category: "Binaural & Isochron",
  },
  party_session: {
    term: "Party-Session (Aufnehmen, Speichern, Fortsetzen)",
    short: "Speichert Playlist, Übergänge, Klang-Szene, 432-Hz-Stimmung & exakte Wiedergabeposition lokal in IndexedDB + Live-WAV-Aufnahme.",
    detail: "So kannst du einen Live-Mix direkt verlustfrei als 24-bit WAV mitschneiden oder die Session später exakt an derselben Stelle fortsetzen.",
    category: "DJ-Mix & Übergänge",
  },
  creative_mode: {
    term: "Creative Mode (Loops · Keyboard · Rhythmus · Playground)",
    short: "Kreativer Spiel- und Produktionsbereich direkt auf derselben Audio-Engine und demselben A4-Kammerton.",
    detail: "Enthält eine 4-Slot Loop Station (Mikrofon oder Master-Mix), ein polyphones Keyboard mit Web-MIDI-Support, Rhythmustrainer, Musical Challenge (1–4 Spieler) und den Frequency Playground.",
    category: "Musik-Intelligenz",
  },
  mix_personality: {
    term: "Mix-Persönlichkeit (MUSCAL Mix Intelligence)",
    short: "Beschreibt das musikalische Übergangsverhalten (z. B. Hypnotic Journey, Melodic Flow, Hard Techno Drive) statt starrer Genres.",
    detail: "Steuert deterministisch Übergangslänge, Camelot-Gewichtung, BPM-Gewichtung und den bevorzugten Übergangspool.",
    category: "DJ-Mix & Übergänge",
  },
  dramaturgy: {
    term: "Mix-Dramaturgie (Spannungsbogen)",
    short: "Ordnet die Playlist entlang einer Ziel-Energiekurve (z. B. Warm-up → Groove → Peak → Release).",
    detail: "Optimiert gleichzeitig die gemessene Energie, Camelot-Harmonik und BPM-Abstände zwischen Nachbartracks.",
    category: "DJ-Mix & Übergänge",
  },
  feel_control: {
    term: "Feel-Based Control",
    short: "Klangsteuerung über musikalische Adjektive wie „Wärmer“, „Räumlicher“, „Druckvoller“ oder „Hypnotischer“.",
    detail: "Übersetzt jeden Wunsch deterministisch in konkrete, dokumentierte Master-FX- und Übergangsänderungen (kein Black-Box-Effekt, jederzeit per Bypass/Reset rücksetzbar).",
    category: "DJ-Mix & Übergänge",
  },
  loop_station: {
    term: "4-Slot Live Loop Station",
    short: "Taktquantisierte Aufnahme von Loops (1, 2 oder 4 Takte) per Mikrofon oder direkt vom internen Synth/Master-Mix.",
    detail: "Mit Overdub, Mute, Lautstärke, Undo, 24-bit WAV-Export und direkter Übernahme in die DJ-Bibliothek oder ins Mastering Studio.",
    category: "Musik-Intelligenz",
  },
  musical_challenge: {
    term: "Musical Challenge (Call & Response)",
    short: "Spielerisches Gehör- & Melodietraining für 1–4 Spieler: MUSCAL spielt eine kurze Melodie in der gewählten Skala vor, du spielst sie nach.",
    detail: "Steigert die Länge mit jedem Level automatisch und vergibt Punkte für Tonhöhe & Trefferquote.",
    category: "Musik-Intelligenz",
  },
  assist_dj: {
    term: "Assist-DJ vs. Auto-DJ",
    short: "Auto-DJ fährt Übergänge vollautomatisch; Assist-DJ berechnet und erklärt den optimalen Übergang, du löst ihn aber selbst aus.",
    detail: "Optimal zum Lernen von DJ-Übergängen oder wenn du das Timing manuell kontrollieren willst.",
    category: "DJ-Mix & Übergänge",
  },
  master_versions: {
    term: "Master-Versionen (Historie & A/B)",
    short: "Speichert jeden Mastering-Durchlauf mit Plattform, Kammerton, Profil, LUFS, True Peak und QA-Status.",
    detail: "So vergleichst du mühelos z. B. ein Spotify-440-Hz-Master gegen ein SoundCloud-432-Hz-Master bei angeglichener Lautheit.",
    category: "Export & Technik",
  },
  sleep_timer: {
    term: "Sleep-Timer",
    short: "Stoppt die laufende Wiedergabe nach einer gewählten Minutenzahl mit sanftem Ausblenden.",
    detail: "Ideal für abendliche Playlists, Ambient-Sets oder Binaural/Isochron-Sessions.",
    category: "Export & Technik",
  },

  /* ---------------- Export & Technik ---------------- */
  sample_rate: {
    term: "Sample-Rate (Abtastrate)",
    short: "Anzahl der Audio-Messwerte pro Sekunde in Hz (z. B. 44 100 Hz = CD, 48 000 Hz = Video/Streaming).",
    detail: "Die höchste darstellbare Frequenz ist die Hälfte der Sample-Rate (Nyquist-Frequenz).",
    category: "Export & Technik",
  },
  bit_depth: {
    term: "Bit-Tiefe (PCM / Float)",
    short: "Auflösung jedes Samples: 16-bit ≈ 96 dB Dynamik, 24-bit ≈ 144 dB, 32-bit Float nahezu übersteuerungssicher.",
    detail: "Intern arbeitet Indieaner durchgehend in 32-bit Float. Erst beim PCM-Export wird quantisiert.",
    category: "Export & Technik",
  },
  dither: {
    term: "TPDF-Dither",
    short: "Minimalstes Dreiecks-Rauschen (±1 LSB), das Quantisierungs-Verzerrungen beim Wechsel auf 16/24-bit verhindert.",
    detail: "Wird nur bei tatsächlicher Bit-Tiefenreduktion (Float → PCM) angewendet, niemals bei 32-bit-Float-Export.",
    category: "Export & Technik",
  },
  resampling: {
    term: "Resampling (Abtastraten-Wandlung)",
    short: "Umrechnung eines Signals auf eine andere Sample-Rate mit Anti-Alias-Tiefpassfilter.",
    detail: "Verhindert hochfrequente Spiegelfrequenzen (Aliasing).",
    category: "Export & Technik",
  },
  qa: {
    term: "QA (Post-Render-Qualitätskontrolle)",
    short: "Automatische Nachmessung des fertigen Masters auf True Peak, Clipping, LUFS, DC-Offset und Phase.",
    detail: "Status PASS / WARNUNG / FAIL basiert ausschließlich auf tatsächlich gemessenen Werten.",
    category: "Export & Technik",
  },
  rule_engine: {
    term: "Regelbasierte Decision Engine",
    short: "Deterministisches Regelwerk mit IDs, Prioritäten und Grenzwerten – komplett ohne KI.",
    detail: "Jede Entscheidung lässt sich im Protokoll anhand konkreter Messwerte nachprüfen und manuell überschreiben.",
    category: "Export & Technik",
  },
  pwa_offline: {
    term: "Local-First PWA (Offline-Betrieb)",
    short: "Installierbare Web-App, die komplett im Browser läuft – ohne Cloud und ohne Upload.",
    detail: "Service Worker cached die App-Shell, IndexedDB speichert Projekte lokal auf deinem Gerät.",
    category: "Export & Technik",
  },
  input_gain: {
    term: "Input Gain (Eingangsverstärkung)",
    short: "Hebt oder senkt den Eingangspegel vor der gesamten Mastering-Kette in dB.",
    detail: "Steuert, wie heiß das Signal in EQ, Kompressor und Limiter fährt. Schafft bei übersteuertem Quellmaterial wichtigen Headroom.",
    category: "Pegel & Loudness",
  },
  output_gain: {
    term: "Output Gain (Ausgangsverstärkung)",
    short: "Feinpegel am Ende der Effektkette in dB.",
    detail: "Wird u. a. von der dokumentierten Auto-Normalisierung (2. Render-Durchlauf) genutzt, sofern genügend True-Peak-Reserve besteht.",
    category: "Pegel & Loudness",
  },
  eq_freq: {
    term: "EQ-Frequenz (Center / Cutoff Frequency)",
    short: "Wählt die Einsatz- oder Mittenfrequenz eines Equalizer-Bandes in Hz.",
    detail: "Bestimmt exakt, welcher Tonhöhenbereich vom Glocken-, Shelf- oder Hochpassfilter bearbeitet wird.",
    category: "Frequenz & EQ",
  },
  eq_gain: {
    term: "EQ-Gain (Anhebung / Absenkung)",
    short: "Stärke der Pegeländerung eines EQ-Bandes in dB (negativ = Absenkung, positiv = Anhebung).",
    detail: "Im Mastering führen bereits kleine Schritte von ±0,5 bis ±2,5 dB zu deutlich hörbaren, natürlichen Klangkorrekturen.",
    category: "Frequenz & EQ",
  },
  eq_slope: {
    term: "Filter-Flankensteilheit (Slope · 12 dB/Okt)",
    short: "Steilheit, mit der ein Hoch- oder Tiefpass Frequenzen jenseits der Eckfrequenz abdämpft.",
    detail: "Ein Biquad-Filter 2. Ordnung arbeitet mit 12 dB/Oktave (Butterworth Q = 0,7071) für phasenfreundliche, klingelfreie Filterung.",
    category: "Frequenz & EQ",
  },
  limiter_drive: {
    term: "Limiter Input Gain / Drive",
    short: "Zusätzlicher Schub vor der Brickwall-Begrenzung zur Steigerung der wahrgenommenen Lautheit.",
    detail: "Mehr Drive erhöht die Lautheit (LUFS), verringert aber ab ca. 3–5 dB Gain Reduction hörbar den Punch der Transienten.",
    category: "Dynamik",
  },
  goniometer: {
    term: "Goniometer (Stereo-Vektorskop / Lissajous)",
    short: "Zweidimensionale Darstellung des Stereofelds (Mitte vertikal, Seite horizontal).",
    detail: "Senkrechte Linie = reines Mono; runde/elliptische Wolke = ausgewogenes Stereo; waagerechte Lage = gefährliche Gegenphase.",
    category: "Stereo & Phase",
  },
  spectral_waterfall: {
    term: "Spektral-Wasserfall (Zeit-Frequenz-Spektrogramm)",
    short: "Zeigt den zeitlichen Verlauf aller Frequenzen über den kompletten Track per STFT-Farbkarte.",
    detail: "Macht Resonanzen, Bass-Energie, Hi-Hat-Dichte und strukturelle Übergänge über die Zeit auf einen Blick sichtbar.",
    category: "Frequenz & EQ",
  },
  signal_flow: {
    term: "Interaktiver Signalfluss (Processing Chain)",
    short: "Schrittweise Darstellung des exakten Audiowegs von Import über Analyse und DSP bis zum QA-Export.",
    detail: "Jeder Knoten zeigt seinen echten Status, Mess- bzw. Parameterwerte und erlaubt direkten Zugriff ohne versteckte Black-Box-Schritte.",
    category: "Export & Technik",
  },
  bpm_confidence: {
    term: "Tempo-Regelmäßigkeit & BPM-Konfidenz",
    short: "Zuverlässigkeitsmaß der automatischen Tempo- und Beatgrid-Erkennung (0–100 %).",
    detail: "Kombiniert die Autokorrelations-Stärke der Onset-Hüllkurve mit der Trefferquote auf dem geschätzten Viertelnoten-Raster.",
    category: "Musik-Intelligenz",
  },
  chord_estimation: {
    term: "Akkordschätzung (Chroma-Template-Matching)",
    short: "Taktweise Schätzung von Dur- und Moll-Dreiklängen inklusive Zweitkandidat und Konfidenz.",
    detail: "Vergleicht den 12-stufigen Chroma-Vektor per Pearson-Korrelation mit 24 harmonischen Referenz-Templates (ohne KI).",
    category: "Musik-Intelligenz",
  },
  master_intensity: {
    term: "Mastering-Intensität (0–100 %)",
    short: "Skaliert stufenlos die Eingriffstiefe des gewählten Klangprofils gegenüber einer neutralen Einstellung.",
    detail: "Interpoliert EQ-Gains, Kompressor-Threshold/Ratio/Makeup, Stereo-Weite und Limiter-Drive kontinuierlich zwischen 0 % und 100 %.",
    category: "Export & Technik",
  },
  help_level: {
    term: "Erklärungsebene (Beginner · Advanced · Engineering)",
    short: "Steuert global die fachliche Tiefe aller Tooltips und Hilfetexte im gesamten Studio.",
    detail: "Beginner erklärt anschaulich ohne Fachjargon; Advanced zeigt Misch-/Mastering-Praxis; Engineering liefert Mathematik, Normen und DSP-Formeln.",
    category: "Export & Technik",
  },
  learning_mode: {
    term: "Interaktiver Lernmodus (Guided Studio Tour)",
    short: "Schrittweiser, nicht-destruktiver Rundgang durch EQ, Kompressor, True Peak, Phase, LUFS und Signalfluss.",
    detail: "Verknüpft Wissen direkt mit den echten Anzeigen und Reglern, ohne deine laufende Audiobearbeitung ungewollt zu verstellen.",
    category: "Export & Technik",
  },
  reduced_motion: {
    term: "Bewegungsmodus (Reduced Motion)",
    short: "Reduziert oder deaktiviert Hintergrund-, Übergangs- und Pulsanimationen für ruhiges, ressourcenschonendes Arbeiten.",
    detail: "Respektiert automatisch die Systemeinstellung prefers-reduced-motion und lässt sich jederzeit manuell umschalten.",
    category: "Export & Technik",
  },
} as const satisfies Record<string, GlossaryEntry>;

export type GlossaryId = keyof typeof GLOSSARY;

/**
 * Liefert den Glossareintrag in der aktiven Sprache. Englische Felder kommen aus
 * `src/i18n/glossary.en.ts`; fehlt eine Übersetzung, bleibt der deutsche Text
 * stehen (nie leere Tooltips).
 */
export function getGlossaryEntry(id: GlossaryId): GlossaryEntry {
  const base = GLOSSARY[id];
  // Bewusst lazy importfrei: die Tabelle ist klein und wird gebündelt.
  const table = GLOSSARY_EN_TABLE();
  if (getLang() !== "en") return base;
  const over = table[id];
  return over ? { ...base, ...over } : base;
}

export const GLOSSARY_LIST: (GlossaryListEntry)[] = (
  Object.entries(GLOSSARY) as [GlossaryId, GlossaryEntry][]
).map(([id, entry]) => ({ id, ...entry }));

/** Wie `GLOSSARY_LIST`, aber in der aktiven Sprache. */
export function getGlossaryList(): GlossaryListEntry[] {
  return (Object.keys(GLOSSARY) as GlossaryId[]).map((id) => ({ id, ...getGlossaryEntry(id) }));
}

export type GlossaryListEntry = GlossaryEntry & { id: GlossaryId };
