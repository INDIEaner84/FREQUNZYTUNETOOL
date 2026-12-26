/**
 * Universal Contextual Help & Parameter Registry – Studio Generation 3.
 *
 * Zentrale Wissensarchitektur für alle Einstellungen, DSP-Parameter, Analysen & Symbole:
 *  - 3 global umschaltbare Erklärungsebenen: BEGINNER · ADVANCED · ENGINEERING
 *  - Strukturierte Parameter-Metadaten (Einheit, Wertebereich, Auswirkung, Anwendung, Risiken, Zusammenhänge)
 *  - Messwertbasierte Kontext-Hinweise (ausschließlich aus real vorhandenen Analysis-Daten!)
 *  - Vollständiges Coverage-Verzeichnis (STUDIO_PARAMETER_COVERAGE) ohne stille Lücken
 */
import { describeSound } from "@/lib/audio/soundWords";
import type { Analysis } from "./audio/analysis";
import { getGlossaryEntry, GLOSSARY, type GlossaryCategory, type GlossaryId } from "./glossary";
import { getLang } from "@/i18n";
import { HELP_EN } from "@/i18n/help.en";
import { HELP_CATEGORY_EN } from "@/i18n/helpCategories.en";
import type { HelpLevel } from "@/ui/theme";

export interface ParameterMetadata {
  unit: string;
  range: string;
  impact: string;
  useCase: string;
  risks: string;
  relations: string;
}

export interface HelpEntry {
  id: GlossaryId;
  term: string;
  category: GlossaryCategory;
  levels: {
    beginner: string;
    advanced: string;
    engineering: string;
  };
  meta: ParameterMetadata;
  example?: string;
}

/** Glossareintrag – bewusst strukturell, damit übersetzte Strings erlaubt sind. */
interface GlossaryEntryLike {
  term: string;
  short: string;
  detail: string;
  category: GlossaryCategory;
  example?: string;
}

interface SpecOverride {
  beginner?: string;
  advanced?: string;
  engineering: string;
  meta: ParameterMetadata;
}

/** Präzise Engineering- & Parameter-Spezifikationen für alle DSP-, Analyse- und Studio-Kernelemente. */
const ENGINEERING_SPECS: Partial<Record<GlossaryId, SpecOverride>> = {
  /* --- Pegel & Loudness --- */
  lufs: {
    beginner: "Zeigt dir, wie laut ein Song für das menschliche Ohr wirklich klingt – viel verlässlicher als eine normale Spitzenanzeige.",
    advanced: "Standardmaß für Streaming und Mastering. 1 LU entspricht exakt 1 dB Pegeländerung unter Berücksichtigung der Ohr-Empfindlichkeit.",
    engineering: "ITU-R BS.1770-4: L_K = −0,691 + 10·log₁₀(∑ G_i · z_i) nach K-Gewichtung (High-Shelf +4 dB @ 1682 Hz + RLB-HP @ 38 Hz).",
    meta: { unit: "LUFS", range: "−70,0 bis 0,0 LUFS", impact: "Bestimmt die wahrgenommene Gesamtlautheit und Streaming-Normalisierung.", useCase: "Zielabgleich für Spotify (−14 LUFS), Apple (−16 LUFS) oder Club (−8,5 LUFS).", risks: "Zu hohe LUFS-Ziele erzwingen starkes Limiting und kosten Transienten-Dynamik.", relations: "Direkt gekoppelt an Input/Output Gain, Kompressor-Makeup und True-Peak-Ceiling." },
  },
  integrated_lufs: {
    beginner: "Die Durchschnittslautstärke deines gesamten Songs vom Anfang bis zum Ende (Stille zählt nicht mit).",
    advanced: "Hauptreferenzwert für Streaming-Dienste. Leise Intros oder Pausen verfälschen das Ergebnis dank zweistufigem Gating nicht.",
    engineering: "400-ms-Blöcke (75 % Overlap, 100-ms-Schritt), absolutes Gate Γ_a = −70 LUFS und relatives Gate Γ_r = L_KG − 10 LU.",
    meta: { unit: "LUFS", range: "−70,0 bis 0,0 LUFS", impact: "Entscheidet über die Playback-Absenkung auf Streaming-Plattformen.", useCase: "Endkontrolle der Master-Lautheit über den gesamten Track.", risks: "Kurze extrem laute Drops können den Gesamtwert dominieren – zusätzlich Short-Term prüfen.", relations: "Basis für Loudness-Match (A/B) und Regel GAIN-01 / NORM-01." },
  },
  short_term_lufs: {
    beginner: "Zeigt die Lautstärke der letzten 3 Sekunden – perfekt, um Strophe und Refrain zu vergleichen.",
    advanced: " Macht den dramaturgischen Lautheitsverlauf sichtbar und entlarvt überkomprimierte Refrains.",
    engineering: "Ungegatetes gleitendes Integrationsfenster T = 3,0 s (30 × 100-ms-K-Energieblöcke) nach EBU R128.",
    meta: { unit: "LUFS", range: "−70,0 bis 0,0 LUFS", impact: "Zeigt lokale Lautheitsunterschiede zwischen Songabschnitten.", useCase: "Prüfen, ob der Drop/Chorus sich spürbar von der Strophe abhebt.", risks: "Wenn Strophe und Chorus identische Short-Term-Werte haben, fehlt oft musikalische Steigerung.", relations: "Grundlage für die Berechnung der Loudness Range (LRA)." },
  },
  momentary_lufs: {
    beginner: "Reagiert blitzschnell (0,4 Sekunden) auf einzelne laute Schläge wie Kick oder Snare.",
    advanced: "Hilft beim Aufspüren kurzer Lautheitsspitzen, die den Limiter kurzzeitig stark belasten.",
    engineering: "Gleitendes 400-ms-Rechteckfenster (4 × 100-ms-Blöcke) der K-gewichteten mittleren quadratischen Energie.",
    meta: { unit: "LUFS", range: "−70,0 bis 0,0 LUFS", impact: "Erfasst kurzzeitige Impulsenergie im Hörbereich.", useCase: "Kontrolle von Kick-/Snare-Spitzen und kurzen Akzenten.", risks: "Nicht als Zielwert für komplettes Track-Gain verwenden.", relations: "Ergänzt True Peak und Crest-Faktor." },
  },
  lra: {
    beginner: "Zeigt den Unterschied zwischen leisen und lauten Teilen im Song. Groß = viel Abwechslung, klein = durchgehend gleich laut.",
    advanced: "Misst die Makrodynamik in LU. Club-Tracks liegen oft bei 3–6 LU, akustische/orchestrale Werke bei 8–18 LU.",
    engineering: "EBU Tech 3342: Differenz zwischen 95. und 10. Perzentil der gegateten Short-Term-Loudness-Verteilung (abs. −70 LUFS, rel. −20 LU).",
    meta: { unit: "LU", range: "0,0 bis 25,0 LU", impact: "Beschreibt den großräumigen Spannungsbogen des Stücks.", useCase: "Beurteilung, ob Kompression die Songdramaturgie flachdrückt.", risks: "LRA < 2,5 LU wirkt auf Dauer ermüdend.", relations: "Steuert zusammen mit Crest-Faktor die Regeln DYN-01 und DYN-03." },
  },
  true_peak: {
    beginner: "Der allerhöchste echte Spitzenwert. Bleibt er unter −1,0 dBTP, verzerrt dein Song auch nach MP3-/Streaming-Umwandlung nicht.",
    advanced: "Erkennt Zwischen-Sample-Spitzen (Inter-Sample Peaks), die zwischen zwei digitalen Messpunkten über 0 dBFS hinausschießen.",
    engineering: "ITU-R BS.1770 Annex 2: 4× Polyphasen-FIR-Oversampling (64 Taps, 16 Taps/Phase, Blackman-Fenster, DC-normiert auf 1,0).",
    meta: { unit: "dBTP", range: "−60,0 bis +3,0 dBTP", impact: "Schützt vor Rekonstruktions- und Codec-Clipping (AAC/Ogg/MP3).", useCase: "Einstellung des Limiter-Ceilings (−1,0 dBTP Standard, −2,0 dBTP für laute Streaming-Master).", risks: "Werte > −0,3 dBTP führen bei verlustbehafteten Encodern fast sicher zu Verzerrungen.", relations: "Wird vom Brickwall-Limiter begrenzt und im QA-Check QA-TP nachgemessen." },
  },
  sample_peak: {
    beginner: "Der höchste digitale Einzelwert in der Audiodatei. Ab 0,0 dBFS schneidet das Signal digital ab.",
    advanced: "Zeigt digitale Vollaussteuerung an, übersieht aber bis zu +3 dB höhere analoge Rekonstruktionsspitzen zwischen Samples.",
    engineering: "L_SP = 20·log₁₀(max_n |x[n]|) im ursprünglichen Abtastraster f_s ohne Interpolation.",
    meta: { unit: "dBFS", range: "−∞ bis 0,0 dBFS", impact: "Erkennt hartes PCM-Clipping am Abtastraster.", useCase: "Schneller Import-Check auf bereits übersteuerte Mix-Exporte.", risks: "Allein unzureichend für Streaming-Mastering – immer True Peak mitprüfen.", relations: "Untergrenze für True Peak (True Peak ≥ Sample Peak)." },
  },
  crest: {
    beginner: "Misst, wie knackig Schlagzeug und Anschläge im Vergleich zur Durchschnittslautstärke herausstechen.",
    advanced: "Hoher Crest (> 12 dB) = lebendige Transienten; niedriger Crest (< 7,5 dB) = bereits stark verdichteter Mix.",
    engineering: "C_dB = 20·log₁₀(x_peak / x_rms) über sämtliche Kanäle; reiner Sinuston hat exakt 3,01 dB Crest.",
    meta: { unit: "dB", range: "3,0 bis 24,0 dB", impact: "Indikator für Mikrodynamik und Transienten-Freiheit.", useCase: "Entscheidungshilfe für Kompressor-Ratio und Limiter-Drive.", risks: "Zu starkes Limiting drückt den Crest-Faktor nach unten und lässt Drums leblos wirken.", relations: "Wird von Regel DYN-01 ausgewertet, um Überkompression zu verhindern." },
  },
  input_gain: {
    beginner: "Regelt die Lautstärke ganz am Anfang der Kette – wie der Eingangsregler am Mischpult.",
    advanced: "Bestimmt den Arbeitspunkt nachfolgender Dynamikstufen und schafft bei heißen Mixes sauberen Headroom.",
    engineering: "Lineare Sample-Multiplikation y[n] = x[n] · 10^(G_in / 20) in 32-bit IEEE-754 Float vor allen Filterstufen.",
    meta: { unit: "dB", range: "−12,0 bis +12,0 dB", impact: "Verschiebt den Pegel in den Kompressor-Threshold und Limiter.", useCase: "Pegelkorrektur zu leiser (−18 LUFS) oder zu heißer Mixe.", risks: "Hohe positive Werte treiben Kompressor und Limiter stärker in die Sättigung.", relations: "Arbeitet direkt mit Kompressor-Threshold und Regeln GAIN-01/GAIN-02 zusammen." },
  },
  output_gain: {
    beginner: "Feinregler für die Endlautstärke ganz am Schluss der Kette.",
    advanced: "Dient zum präzisen Zielabgleich, solange genügend Abstand zum True-Peak-Ceiling vorhanden ist.",
    engineering: "Nachgeschaltete Skalierung y[n] = x_lim[n] · 10^(G_out / 20) mit anschließendem NaN/Inf-Sanitizer.",
    meta: { unit: "dB", range: "−12,0 bis +12,0 dB", impact: "Ändert den Endpegel exakt linear (inkl. True Peak!).", useCase: "Feinabgleich im 2. Normalisierungs-Durchlauf (NORM-01) oder gezieltes Absenken.", risks: "Positives Output-Gain NACH dem Limiter hebt auch den True Peak an!", relations: "Für mehr Lautheit bei festem Ceiling lieber Limiter-Input-Gain statt Output-Gain erhöhen." },
  },

  /* --- Frequenz & EQ --- */
  highpass: {
    beginner: "Filtert tiefes, unhörbares Rumpeln ganz unten weg, damit der Bass sauber und aufgeräumt klingt.",
    advanced: "Entfernt Sub-Rumpeln und DC-Offset unterhalb von 25–40 Hz und entlastet Kompressor sowie Limiter spürbar.",
    engineering: "Biquad-Hochpass 2. Ordnung (12 dB/Okt, Q = 0,7071 Butterworth) in Transposed Direct Form II nach RBJ Cookbook.",
    meta: { unit: "Hz", range: "20 bis 200 Hz", impact: "Dämpft tieffrequente Energie unterhalb der Grenzfrequenz.", useCase: "25–35 Hz auf der Summe gegen Trittschall/DC; höher nur als Spezialeffekt.", risks: "Zu hohe Grenzfrequenz (> 55 Hz) dünnt Kickdrum und Subbass hörbar aus.", relations: "Wird von Regel DC-01 automatisch bei erkanntem Gleichanteil aktiviert." },
  },
  low_shelf: {
    beginner: "Dreht den gesamten Bassbereich sanft lauter (wärmer/fetter) oder leiser (aufgeräumter).",
    advanced: "Gleichmäßige Anhebung/Absenkung unterhalb der Eckfrequenz (ca. 90–115 Hz) für natürliche tonale Balance.",
    engineering: "RBJ-Low-Shelf-Biquad (S = 1, Q ≈ 0,7071) mit Verstärkungsfaktor A = 10^(dBgain/40).",
    meta: { unit: "dB", range: "−8,0 bis +8,0 dB", impact: "Verändert das gesamte Tieftonfundament inklusive Subbass.", useCase: "±1 bis ±2,5 dB zur Anpassung dünner oder überladener Bässe.", risks: "Starke Anhebung frisst massiv Limiter-Headroom.", relations: "Wird von Regel EQ-LOW-01 und dem Referenz-Matching kontrolliert gesteuert." },
  },
  high_shelf: {
    beginner: "Macht den gesamten oberen Klangbereich luftiger und heller oder sanfter und weicher.",
    advanced: "Hebt oder senkt das Air- und Brillanzband ab ~11–12 kHz ohne schmalbandige Resonanzspitzen.",
    engineering: "RBJ-High-Shelf-Biquad 2. Ordnung nahe Nyquist mit frequenzbegrenztem Pre-Warping ω₀ = 2π·f_c/f_s.",
    meta: { unit: "dB", range: "−8,0 bis +8,0 dB", impact: "Steuert Glanz, Offenheit und Luftigkeit über dem Präsenzbereich.", useCase: "+0,5 bis +2 dB für edlen „Air“-Glanz; −1 dB bei spitzen Becken.", risks: "Zu viel Boost verstärkt Rauschen und Zischlaute (Sibilanten).", relations: "Ergänzt Band 3 (Höhen-Bell) und Regel EQ-AIR-01." },
  },
  parametric_eq: {
    beginner: "Ein gezielter Klangregler (Glockenfilter), mit dem du genau einen bestimmten Tonbereich anhebst oder absenkst.",
    advanced: "Drei vollparametrische Bell-Bänder ermöglichen präzises Aufräumen von Mulm (300 Hz) oder Härte (3 kHz).",
    engineering: "Kaskadierte Peaking-EQ-Biquads H(z) = (b₀ + b₁z⁻¹ + b₂z⁻²)/(1 + a₁z⁻¹ + a₂z⁻²) mit exakt symmetrischer Güte.",
    meta: { unit: "Hz / dB / Q", range: "40–16 000 Hz · ±12 dB · Q 0,3–8,0", impact: "Formt gezielt die tonale Balance in Mitten und Höhen.", useCase: "Schmalbandiges Absenken störender Resonanzen; breitbandiges Formen der Klangfarbe.", risks: "Hohe Boosts mit hohem Q erzeugen unnatürliches Filter-Klingeln.", relations: "Sitzt vor dem Kompressor – EQ-Boosts erhöhen dort die Kompression in diesem Frequenzbereich!" },
  },
  eq_freq: {
    beginner: "Bestimmt die Tonhöhe, an der dieses EQ-Band eingreift (links = tief/dumpf, rechts = hoch/hell).",
    advanced: "Typische Zonen: 250–450 Hz (Boxiness/Mulm), 1–2,5 kHz (Durchsetzung), 2,5–5 kHz (Schärfe/Präsenz), 8–12 kHz (Brillanz).",
    engineering: "Normierte Kreisfrequenz ω₀ = 2π·f₀/f_s, intern geklemmt auf [10 Hz, f_s/2 − 10 Hz] zur garantierten Stabilität.",
    meta: { unit: "Hz", range: "40 bis 16 000 Hz", impact: "Verschiebt das Zentrum der Glockenkurve auf der Frequenzachse.", useCase: "Aufsuchen von Störfrequenzen oder gezielte Präsenzbetonung.", risks: "Falsch gewählte Frequenz lässt das eigentliche Problem ungelöst.", relations: "Wirkt zusammen mit Gain (Stärke) und Q-Faktor (Breite)." },
  },
  eq_gain: {
    beginner: "Wie stark der gewählte Tonbereich lauter (+) oder leiser (−) gemacht wird.",
    advanced: "Im Mastering gilt: Absenkungen klingen oft unauffälliger als starke Anhebungen.",
    engineering: "Scheitelverstärkung G_dB; im Peaking-Filter bestimmt A = 10^(G_dB/40) das Pol-/Nullstellen-Verhältnis α·A zu α/A.",
    meta: { unit: "dB", range: "−12,0 bis +12,0 dB", impact: "Ändert die spektrale Energie rund um die Bandfrequenz.", useCase: "−1 bis −3 dB gegen Mulm/Härte; +0,5 bis +2 dB für sanfte Betonung.", risks: "Eingriffe > ±4 dB im Mastering deuten meist auf ein Mix-Problem hin.", relations: "Beeinflusst direkt das Spektrum und den nachfolgenden Kompressor." },
  },
  q_factor: {
    beginner: "Regelt die Breite der Glocke: kleiner Wert = breiter, weicher Hügel; großer Wert = schmale Spitze.",
    advanced: "Q = 0,6–1,4 eignet sich für musikalische Klangformung; Q > 3,0 für gezieltes Herausziehen einzelner Störtöne.",
    engineering: "Gütefaktor Q = f₀ / Δf; bestimmt den Bandbreitenparameter α = sin(ω₀) / (2·Q) des Biquad-Filters.",
    meta: { unit: "Q (dimensionslos)", range: "0,3 bis 8,0", impact: "Steuert Flankensteilheit und Phasenverlauf um die Mittenfrequenz.", useCase: "Breit (0,8) zum Anheben, schmaler (2,0–5,0) zum Entschärfen.", risks: "Sehr hohe Q-Werte (> 5) bei Anhebungen klingen schnell nasal/resonierend.", relations: "Bestimmt den Wirkungsradius von EQ-Frequenz und EQ-Gain." },
  },

  /* --- Dynamik --- */
  compressor: {
    beginner: "Macht laute Spitzen etwas leiser, damit der gesamte Song dichter, runder und wie aus einem Guss klingt.",
    advanced: "Summenkompressor für subtilen „Glue“ (1–3 dB Gain Reduction). Verbindet Einzelinstrumente zu einer kompakten Einheit.",
    engineering: "Stereo-gekoppelter Feed-Forward-Spitzenwertdetektor max(|L|,|R|) in dB mit Soft-Knee-Kennlinie und Einpol-Ballistik.",
    meta: { unit: "Modul", range: "Aktiv / Bypass", impact: "Verdichtet den Dynamikumfang und formt das Hüllkurvenverhalten.", useCase: "Sanfte Summenverdichtung (Ratio 1,4:1 bis 2,5:1).", risks: "Zu starke Einstellung raubt Punch und erzeugt hörbares Pumpen.", relations: "Arbeitet vor Transient-Stufe und Brickwall-Limiter." },
  },
  threshold: {
    beginner: "Die Lautstärke-Schwelle: Erst was lauter als dieser Wert ist, wird vom Kompressor sanft gebremst.",
    advanced: "Stelle den Threshold so ein, dass die Gain-Reduction-Anzeige nur bei lauten Schlägen 1–3 dB ausschlägt.",
    engineering: "Arbeitspunkt T_dB im Pegelrechner Δ = L_in,dB − T_dB; steuert den Einsatz der Soft-Knee-Parabel.",
    meta: { unit: "dB", range: "−50,0 bis 0,0 dB", impact: "Bestimmt, welcher Anteil des Signals komprimiert wird.", useCase: "Typisch −18 bis −26 dB je nach Eingangspegel des Mixes.", risks: "Zu tiefer Threshold (−40 dB) komprimiert permanent auch leise Passagen platt.", relations: "Abhängig von Input Gain, Ratio und Knee." },
  },
  ratio: {
    beginner: "Bestimmt, wie kräftig der Kompressor oberhalb der Schwelle zupackt (1:1 = gar nicht, 2:1 = sanft, 4:1 = kräftig).",
    advanced: "Für transparentes Mastering sind kleine Verhältnisse (1,3:1 bis 2,2:1) ideal.",
    engineering: "Steigungsfaktor R der statischen Kennlinie: G_c = Δ · (1 − 1/R) oberhalb des Kniebereichs.",
    meta: { unit: ":1", range: "1,0:1 bis 8,0:1", impact: "Skaliert die Stärke der Pegelreduktion über dem Threshold.", useCase: "1,4:1 (Neutral), 2,0:1 (Warm), 2,5–3,0:1 (Club/Powerful).", risks: "Hohe Ratios (> 4:1) auf der Summe wirken schnell eng und unnatürlich.", relations: "Wird von Regel DYN-01 bei niedrigem Crest-Faktor automatisch begrenzt." },
  },
  attack: {
    beginner: "Wie schnell der Kompressor zupackt: Langsam (20–35 ms) lässt Schlagzeug-Knackigkeit durch, schnell (< 5 ms) bremst Spitzen sofort.",
    advanced: "Einer der wichtigsten Regler für Groove und Punch auf dem Master-Bus.",
    engineering: "Exponentieller Glättungskoeffizient α_att = exp(−1 / (f_s · t_att)) für steigende Gain-Reduction-Flanken.",
    meta: { unit: "ms", range: "0,5 bis 100,0 ms", impact: "Entscheidet, ob Transienten ungebremst passieren oder abgerundet werden.", useCase: "20–35 ms für knackige Drums; 5–12 ms zum Zähmen spitzer Anschläge.", risks: "Zu kurze Attack (< 3 ms) macht Kick und Snare stumpf.", relations: "Regel DYN-02 schützt perkussives Material durch Attack ≥ 18 ms." },
  },
  release: {
    beginner: "Wie schnell der Kompressor oder Limiter nach einem lauten Schlag wieder loslässt.",
    advanced: "Sollte zum Songtempo passen, damit die Lautstärke im Rhythmus natürlich „mitatmet“.",
    engineering: "Exponentieller Rücklaufkoeffizient α_rel = exp(−1 / (f_s · t_rel)) der Hüllkurven- bzw. Gain-Glättung.",
    meta: { unit: "ms", range: "20 bis 1000 ms", impact: "Steuert die Erholungsgeschwindigkeit der Verstärkung.", useCase: "120–200 ms für schnelles, modernes Material; 250–400 ms für ruhige, weiche Verdichtung.", risks: "Zu kurz (< 35 ms) verzerrt tiefe Basswellen; zu lang drückt Folge-Beats weg.", relations: "Wechselwirkt stark mit Threshold und Tempo (BPM)." },
  },
  knee: {
    beginner: "Macht den Übergang in die Kompression butterweich statt ruckartig.",
    advanced: "Ein Soft Knee (6–12 dB) beginnt schon leicht unter dem Threshold sanft mitzuarbeiten – ideal fürs Mastering.",
    engineering: "Quadratische Interpolation im Intervall [−W/2, +W/2] um den Threshold: G_c = (Δ + W/2)² / (2W) · (1 − 1/R).",
    meta: { unit: "dB", range: "0,0 bis 24,0 dB", impact: "Glättet den Knickpunkt der Kompressionskennlinie.", useCase: "8–12 dB für unsichtbaren Mastering-Glue; 0–3 dB für griffige Club-Kontrolle.", risks: "Kaum Risiken – sehr breites Knee startet die Kompression bereits früh.", relations: "Arbeitet unmittelbar mit Threshold und Ratio zusammen." },
  },
  makeup: {
    beginner: "Hebt die Gesamtlautstärke nach dem Kompressor wieder um das an, was vorher leiser geregelt wurde.",
    advanced: "Gleicht den Pegelverlust der Gain Reduction aus, sodass das verdichtete Signal voller wirkt.",
    engineering: "Konstante Ausgangsmultiplikation g_m = 10^(M_dB / 20) nach Anwendung der Hüllkurvendämpfung.",
    meta: { unit: "dB", range: "0,0 bis 12,0 dB", impact: "Erhöht den Durchschnittspegel vor dem Limiter.", useCase: "Auf den typischen Durchschnitts-GR-Wert (z. B. 1–2,5 dB) einstellen.", risks: "Zu hohes Makeup-Gain überfährt den nachfolgenden Brickwall-Limiter.", relations: "Treibt zusammen mit Limiter-Input-Gain die Endlautheit." },
  },
  limiter: {
    beginner: "Die unsichtbare Sicherheitsdecke ganz am Schluss: Macht den Song laut und verhindert 100 % zuverlässig Übersteuerung.",
    advanced: "Lookahead-Brickwall-Limiter, der Pegelspitzen vorausschauend abfängt, bevor sie das Ceiling überschreiten.",
    engineering: "Verzögerungsleitung N = ⌈t_la · f_s⌉ + monotones Sliding-Window-Maximum (O(1)-Deque) über alle Kanäle.",
    meta: { unit: "Modul", range: "Aktiv (empfohlen)", impact: "Garantiert die maximale Ausgangsamplitude und steigert LUFS.", useCase: "Immer als letzte Dynamikstufe vor dem Export aktiv lassen.", risks: "Deaktivierung bei positivem Gain kann zu digitalem Clipping führen.", relations: "Wird von Regel LIM-01 überwacht und per 4×-True-Peak im QA geprüft." },
  },
  ceiling: {
    beginner: "Die absolute Obergrenze für die Spitzen deines Masters (Standard −1,0 dBTP für Spotify, YouTube & Co.).",
    advanced: "Lässt Headroom für die spätere Umwandlung in MP3/AAC/Ogg, bei der kleine Zusatzspitzen entstehen.",
    engineering: "Linearer Grenzwert c = 10^(C_dB / 20); Zielverstärkung g_target = min(1, c / peak_window).",
    meta: { unit: "dBTP", range: "−14,0 bis −0,1 dBTP", impact: "Setzt den maximal möglichen Spitzenpegel der Master-Datei.", useCase: "−1,0 dBTP für Streaming, −2,0 dBTP bei sehr lauten Streaming-Mastern, −0,3 dBTP für CD.", risks: "Werte nahe 0,0 dBTP erzeugen Inter-Sample-Verzerrungen auf Consumer-Geräten.", relations: "Geprüft durch QA-TP (4×-Oversampling-Nachmessung)." },
  },
  lookahead: {
    beginner: "Gibt dem Limiter ein paar Millisekunden „Vorschau“, damit er laute Spitzen weich und verzerrungsfrei abfangen kann.",
    advanced: "3–6 ms Lookahead verhindern harte Klick-Artefakte an steilen Drum-Transienten.",
    engineering: "Fensterbreite N Samples der Deque-Maximalwertsuche bei identischer Latenzkompensation im Ringpuffer.",
    meta: { unit: "ms", range: "0,5 bis 20,0 ms", impact: "Bestimmt die Vorlaufzeit der Verstärkungsabsenkung vor einem Peak.", useCase: "5,0 ms als ausgewogener Mastering-Standard.", risks: "Zu kurz (< 1 ms) kann bei tiefen Bässen leichte Verzerrung erzeugen; zu lang weicht Transienten vorab auf.", relations: "Arbeitet mit Limiter-Release und Ceiling zusammen." },
  },
  limiter_drive: {
    beginner: "Schiebt den Song kräftiger gegen die Limiter-Decke – macht ihn lauter, bei Übertreibung aber flacher.",
    advanced: "Hauptwerkzeug für die finale Lautheit. Beobachte dabei die rote Limiter-Gain-Reduction-Kurve.",
    engineering: "Vorverstärkung g_in = 10^(G_lim / 20) unmittelbar vor der Sliding-Window-Spitzenerkennung.",
    meta: { unit: "dB", range: "0,0 bis 12,0 dB", impact: "Steigert direkt Integrated LUFS auf Kosten des Crest-Faktors.", useCase: "1–4 dB für druckvolle moderne Master.", risks: "Ab > 5–6 dB Gain Reduction hörbare Sättigung und Verlust von Kick-Punch.", relations: "Alternative zur Auto-Normalisierung (NORM-01)." },
  },

  /* --- Stereo & Phase --- */
  correlation: {
    beginner: "Zeigt, ob links und rechts gut zusammenarbeiten (+1 = top, unter 0 = Achtung: auf Mono-Boxen löscht sich Sound aus!).",
    advanced: "Ein gesunder Stereo-Mix liegt im Schnitt zwischen +0,4 und +0,95 und fällt möglichst nie längere Zeit unter 0.",
    engineering: "Energienormierter Pearson-Korrelationskoeffizient r = ∑(L−μ_L)(R−μ_R) / √(∑(L−μ_L)² · ∑(R−μ_R)²) ∈ [−1, +1].",
    meta: { unit: "r (dimensionslos)", range: "−1,00 bis +1,00", impact: "Direktes Maß für Phasenlage und Mono-Kompatibilität.", useCase: "Kontrolle vor und nach jeder Stereo-Verbreiterung.", risks: "r < 0 führt auf Smartphone-, Club- oder Smart-Speakern zu hohlem Klang und Bassverlust.", relations: "Steuert Regel WIDTH-01 und QA-Check QA-CORR." },
  },
  mid_side: {
    beginner: "Trennt das Signal in die Mitte (Gesang, Kick, Bass) und die Seiten (Raum, breite Synths, Gitarren).",
    advanced: "Erlaubt gezielte Breitensteuerung ohne Verschiebung der Links/Rechts-Balance.",
    engineering: "Orthogonale Hadamard-Transformation M = (L+R)/2, S = (L−R)/2; Rücktransformation L' = M + w·S, R' = M − w·S.",
    meta: { unit: "Faktor / dB", range: "Width 0,00 bis 1,50", impact: "Skaliert das Energieverhältnis zwischen Seiten- und Mittensignal.", useCase: "1,02–1,12 für dezente Öffnung im Mastering; 0,00 für reinen Mono-Check.", risks: "Werte > 1,25 schwächen die Phantommitte und senken die Phasenkorrelation.", relations: "Direkt sichtbar im Goniometer und Korrelationsverlauf." },
  },
  goniometer: {
    beginner: "Ein Radarbild für die Breite deiner Musik: Aufrecht = stabil in der Mitte, kreisförmig = schön breit, flach liegend = Phasenproblem.",
    advanced: "Klassisches Studio-Vektorskop zur sofortigen Beurteilung von Stereobreite, Asymmetrien und Gegenphasigkeit.",
    engineering: "Um 45° gedrehte Lissajous-Projektion: x = (L − R)/√2 (Side), y = (L + R)/√2 (Mid) aus echten Sample-Paaren.",
    meta: { unit: "M/S-Ebene", range: "Normiert −1,0 bis +1,0", impact: "Reine Echtzeit-/Analyse-Visualisierung (verändert das Audio nicht).", useCase: "Visuelle Prüfung im Stereo Lab während A/B- und Mono-Checks.", risks: "Breite horizontale Ausbrüche über die ±45°-Achsen zeigen Mono-Auslöschung.", relations: "Ergänzt Korrelationsmesser und L/R-Balance." },
  },
  spectral_waterfall: {
    beginner: "Eine Wärmebildkarte deiner Musik über die Zeit: Unten der Bass, oben die Höhen, von links nach rechts der Songverlauf.",
    advanced: "Macht durchgehende Störresonanzen (horizontale helle Linien) sowie Klicks/Drops (vertikale Linien) sofort erkennbar.",
    engineering: "Kurzzeit-Fourier-Transformation (STFT, Hann-Fenster) auf logarithmischer Frequenzachse [20 Hz .. f_s/2] mit dBFS-Farbskala.",
    meta: { unit: "Hz × s × dBFS", range: "20 Hz–20 kHz · −90 bis 0 dBFS", impact: "Reine Diagnose-Visualisierung aus echten Kanal-Samples.", useCase: "Zeitgenaues Aufspüren von Mulm, Zischlauten oder Frequenzlöchern (mit Zoom & Klick-Seek).", risks: "Keine – verändert keine Audiodaten.", relations: "Verknüpft Zeitachse (Waveform) und Frequenzachse (FFT-Spektrum)." },
  },
};

/** Erzeugt für jeden beliebigen Glossar-Eintrag garantiert alle 3 Ebenen + strukturierte Parameter-Metadaten. */
function synthesizeDefaultSpec(id: GlossaryId, base: GlossaryEntryLike): HelpEntry {
  const ov = ENGINEERING_SPECS[id];
  if (ov) {
    return {
      id,
      term: base.term,
      category: base.category,
      levels: {
        beginner: ov.beginner ?? base.short,
        advanced: ov.advanced ?? base.detail,
        engineering: ov.engineering,
      },
      meta: ov.meta,
      example: "example" in base ? base.example : undefined,
    };
  }

  // Kategorie-spezifische technische Vertiefung & Metadaten für alle übrigen 70+ Einträge
  const catDefaults: Record<GlossaryCategory, { engPrefix: string; meta: ParameterMetadata }> = {
    "Pegel & Loudness": {
      engPrefix: "Deterministische Pegel-/Energiemessung in 32-bit IEEE-754 Float nach ITU-R BS.1770-4 / EBU R128.",
      meta: { unit: "dB / LUFS", range: "−120 bis 0 dBFS", impact: "Beeinflusst Aussteuerung, Headroom und wahrgenommene Lautheit.", useCase: "Pegelkontrolle bei Import, Mastering und A/B-Vergleich.", risks: "Fehleinschätzung führt zu Clipping oder zu leisem Export.", relations: "Verknüpft mit Input/Output Gain, Limiter und QA." },
    },
    "Frequenz & EQ": {
      engPrefix: "Spektral- bzw. IIR-Biquad-Signalverarbeitung (4096-Punkt-Hann-FFT bzw. RBJ Transposed Direct Form II).",
      meta: { unit: "Hz / dB", range: "20 Hz bis 20 kHz", impact: "Bestimmt Klangfarbe, Präsenz und tonale Ausgewogenheit.", useCase: "Spektralanalyse und gezielte Frequenzkorrektur.", risks: "Übermäßige Anhebungen erzeugen Resonanzen und kosten Headroom.", relations: "Wechselwirkt mit Spektrumanalyse und Summenkompressor." },
    },
    "Dynamik": {
      engPrefix: "Nichtlineare Hüllkurven-Signalverarbeitung im Sample-Bereich ohne Lookahead-Artefakte oder NaN-Zustände.",
      meta: { unit: "dB / ms", range: "Dynamikbereich 0–24 dB", impact: "Formt Transienten, Verdichtung und Spitzenbegrenzung.", useCase: "Kontrolle von Mikro- und Makrodynamik im Mastering und Live-Betrieb.", risks: "Überbearbeitung führt zu Pumping oder flachen Transienten.", relations: "Kombiniert Kompressor, Transient-Stufe, Limiter und Party-Safe." },
    },
    "Stereo & Phase": {
      engPrefix: "Zweikanalige Phasen-, Korrelations- und Mid/Side-Vektoranalyse L/R ↔ M/S.",
      meta: { unit: "dB / Korrelation r", range: "r ∈ [−1, +1] · Width 0–150 %", impact: "Steuert Räumlichkeit, Phantommitte und Mono-Kompatibilität.", useCase: "Prüfung und feine Dosierung der Stereobühne.", risks: "Negative Phasenlage verursacht Auslöschungen in Mono.", relations: "Überwacht durch Goniometer, Mono-Check und Regel WIDTH-01." },
    },
    "Musik-Intelligenz": {
      engPrefix: "Rein algorithmische Merkmalsextraktion (STFT @ 22,05 kHz, Spectral Flux, ACF, HPCP-Chroma, Kosinus-SSM) – ohne KI.",
      meta: { unit: "BPM / Konfidenz %", range: "55–200 BPM · 0–100 %", impact: "Liefert musikalischen Kontext für Struktur, Harmonik und Mastering-Regeln.", useCase: "Tempo-, Tonart-, Akkord- und Abschnittsübersicht.", risks: "Algorithmische Schätzung – bei atonalem/rubato Material Konfidenz beachten.", relations: "Speist Regeln DYN-02/DYN-03 sowie Camelot-DJ-Mixing." },
    },
    "Tuning & 432 Hz": {
      engPrefix: "16384-Pt-FFT mit parabolischer Log-Peak-Interpolation; Resampling via 64-Tap-Blackman-Harris-Sinc bzw. Stereo-WSOLA.",
      meta: { unit: "Hz / Cent (ct)", range: "380,00–480,00 Hz (±150 ct)", impact: "Ändert exakt die Kammerton-Referenz A4 bei voller Phasenreinheit.", useCase: "Umstimmen zwischen 440 Hz, 432 Hz, 443,99 Hz (528-Hz-C) oder Custom.", risks: "Vari-Speed ändert die Dauer minimal (−1,82 % bei 432 Hz); Tempo-Lock hält BPM exakt.", relations: "Getrennt von Sample-Rate; wird in QA-TUNE nachgemessen." },
    },
    "Binaural & Isochron": {
      engPrefix: "Phasenkontinuierliche Doppel-Oszillator-Synthese bzw. Raised-Cosine-/Trapez-Amplitudenmodulation in 32-bit Float.",
      meta: { unit: "Hz / dB", range: "Carrier 60–600 Hz · Beat 0,5–45 Hz", impact: "Erzeugt psychoakustische Schwebungen oder rhythmische Amplitudenpulse.", useCase: "Fokus-, Entspannungs- oder Klangexperiment-Layer (Solo oder im Track).", risks: "Binaurale Beats senken L/R-Korrelation und erfordern Kopfhörer; Isochron ist 100 % mono-stabil.", relations: "Harmonisch koppelbar an MICA-Tonart und A4-Kammerton." },
    },
    "DJ-Mix & Übergänge": {
      engPrefix: "Deterministische Web-Audio-Dual-Deck- & Offline-Crossfade-DSP (Equal-Power cos/sin, 220-Hz-LR-Split, Biquad-Sweeps).",
      meta: { unit: "Sekunden / BPM / Camelot", range: "Übergang 1–24 s · 1A–12B", impact: "Gestaltet nahtlose Live- und Offline-Übergänge zwischen Tracks.", useCase: "Auto-DJ, Assist-DJ, Party-Pult und kompletter Mixset-WAV-Export.", risks: "Große BPM-/Tonart-Sprünge erfordern Echo-Out, Filter-Sweep oder Vinyl-Brake statt Beatmatch.", relations: "Nutzt MICA-BPM, Camelot-Distanz, Silence-Trim und Party-Safe." },
    },
    "Export & Technik": {
      engPrefix: "Deterministische Local-First-Pipeline (PCM/IEEE-Float WAV-Codec, TPDF-Dither ±1 LSB, IndexedDB & Service Worker).",
      meta: { unit: "Hz / bit", range: "44,1–96 kHz · 16/24-bit PCM & 32-bit Float", impact: "Sichert verlustfreie Ausgabequalität, Transparenz und Offline-Verfügbarkeit.", useCase: "Plattformgerechter Master-Export, Projektverwaltung und barrierefreie Bedienung.", risks: "Dither nur bei PCM-Reduktion (16/24-bit) aktivieren – wird automatisch korrekt gesteuert.", relations: "Abschluss der Kette nach bestandener Post-Render-QA." },
    },
  };

  const enDefaults = getLang() === "en" ? HELP_CATEGORY_EN[base.category as string] : undefined;
  const def: { engPrefix: string; meta: ParameterMetadata } = enDefaults
    ? {
        engPrefix: enDefaults.engPrefix,
        meta: {
          unit: enDefaults.meta.unit ?? catDefaults[base.category].meta.unit,
          range: enDefaults.meta.range ?? catDefaults[base.category].meta.range,
          impact: enDefaults.meta.impact ?? catDefaults[base.category].meta.impact,
          useCase: enDefaults.meta.useCase ?? catDefaults[base.category].meta.useCase,
          risks: enDefaults.meta.risks ?? catDefaults[base.category].meta.risks,
          relations: enDefaults.meta.relations ?? catDefaults[base.category].meta.relations,
        },
      }
    : catDefaults[base.category];
  return {
    id,
    term: base.term,
    category: base.category,
    levels: {
      beginner: base.short,
      advanced: `${base.short} ${base.detail}`,
      engineering: `${base.detail} Technische Umsetzung: ${def.engPrefix}`,
    },
    meta: def.meta,
    example: "example" in base ? base.example : undefined,
  };
}

const REGISTRY_CACHE = new Map<string, HelpEntry>();

export function getHelpEntry(id: GlossaryId): HelpEntry {
  const lang = getLang();
  const key = `${lang}:${id}`;
  const cached = REGISTRY_CACHE.get(key);
  if (cached) return cached;

  // Glossarwerte in der aktiven Sprache, daraus die Ebenen synthetisieren …
  const base = getGlossaryEntry(id);
  const entry = synthesizeDefaultSpec(id, base);

  // … und, wenn vorhanden, die englische Langfassung darüberlegen.
  if (lang === "en") {
    const over = HELP_EN[id];
    if (over) {
      entry.levels = {
        beginner: over.beginner ?? entry.levels.beginner,
        advanced: over.advanced ?? entry.levels.advanced,
        engineering: over.engineering ?? entry.levels.engineering,
      };
      if (over.meta) entry.meta = { ...entry.meta, ...over.meta };
    }
  }

  REGISTRY_CACHE.set(key, entry);
  return entry;
}

export function getAllHelpEntries(): HelpEntry[] {
  return (Object.keys(GLOSSARY) as GlossaryId[]).map((id) => getHelpEntry(id));
}

export const HELP_LEVEL_LABELS: Record<HelpLevel, { short: string; label: string; desc: string }> = {
  beginner: { short: "Einsteiger", label: "Beginner", desc: "Einfach & anschaulich ohne Fachjargon" },
  advanced: { short: "Praxis", label: "Advanced", desc: "Misch- & Mastering-Praxis und Klangwirkung" },
  engineering: { short: "DSP / Mathe", label: "Engineering", desc: "Formeln, Normen, Einheiten & Algorithmen" },
};

/**
 * Liefert eine kontextbezogene Empfehlung AUSSCHLIESSLICH auf Basis tatsächlich
 * gemessener Audio-Werte des aktuell geladenen Tracks (niemals erfundene Werte!).
 */
export function getContextualMeasurementHint(
  id: GlossaryId,
  analysis: Analysis | null | undefined,
  masterAnalysis?: Analysis | null
): string | null {
  const a = masterAnalysis ?? analysis;
  if (!a || a.samples === 0) return null;

  switch (id) {
    case "lufs":
    case "integrated_lufs":
      return `Aktuelle Messung: ${a.integratedLufs.toFixed(2)} LUFS (LRA ${a.lra.toFixed(1)} LU).`;
    case "true_peak":
    case "ceiling":
      return a.truePeakDb > -1.0
        ? `Messwert: ${a.truePeakDb.toFixed(2)} dBTP – liegt über −1,0 dBTP! Limiter-Ceiling auf ≤ −1,0 dBTP setzen.`
        : `Messwert: ${a.truePeakDb.toFixed(2)} dBTP – ausreichender Codec-Headroom vorhanden.`;
    case "sample_peak":
    case "clipping":
      return a.hardClipSamples > 0
        ? `Messwert: ${a.samplePeakDb.toFixed(2)} dBFS mit ${a.hardClipSamples} harten Clip-Samples im Signal.`
        : `Messwert: ${a.samplePeakDb.toFixed(2)} dBFS (0 harte Clips).`;
    case "crest":
    case "compressor":
    case "ratio":
      return a.crestDb < 8.0
        ? `Gemessener Crest-Faktor: ${a.crestDb.toFixed(1)} dB (bereits dicht) → niedrige Ratio (≤ 1,5:1) empfohlen.`
        : `Gemessener Crest-Faktor: ${a.crestDb.toFixed(1)} dB → gesunder Spielraum für sanfte Verdichtung.`;
    case "correlation":
    case "mono_compat":
    case "stereo_width":
    case "mid_side":
    case "goniometer":
      if (a.channelCount < 2) return "Aktuelles Signal ist Mono (1 Kanal).";
      return a.corrMean < 0.25
        ? `Warnung aus Messung: Ø Korrelation ${a.corrMean.toFixed(2)} (Min ${a.corrMin.toFixed(2)}) – keine Stereo-Verbreiterung über 1,00 wählen!`
        : `Messwert: Ø Korrelation ${a.corrMean.toFixed(2)} · S/M ${a.msRatioDb > -90 ? a.msRatioDb.toFixed(1) + " dB" : "Mono"} (mono-kompatibel).`;
    case "dc_offset":
    case "highpass": {
      const dc = Math.max(...a.dcOffset.map(Math.abs));
      return dc > 0.0025
        ? `Messwert: DC-Offset ${(dc * 100).toFixed(2)} % erkannt → Highpass ab 30–35 Hz empfohlen.`
        : `Messwert: DC-Offset ${(dc * 100).toFixed(3)} % (unauffällig).`;
    }
    case "spectral_centroid":
    case "fft":
      return `${describeSound(a.spectralCentroid, a.spectralFlatnessDb)} Messwert: ${a.spectralCentroid.toFixed(0)} Hz (Flatness ${a.spectralFlatnessDb.toFixed(1)} dB).`;
    default:
      return null;
  }
}

/* ============================================================================
 * AUTOMATISIERTES PARAMETER- & EINSTELLUNGS-COVERAGE-VERZEICHNIS
 * Jede Einstellung der Anwendung ist hier explizit mit helpId registriert
 * oder mit begründetem exemptReason dokumentiert (keine stillen Lücken!).
 * ============================================================================ */

export interface SettingCoverageItem {
  settingKey: string;
  area: string;
  label: string;
  status: "registered" | "exempt";
  helpId?: GlossaryId;
  exemptReason?: string;
}

export const STUDIO_PARAMETER_COVERAGE: SettingCoverageItem[] = [
  // 1. Mastering DSP Chain
  { settingKey: "chain.inputGainDb", area: "Mastering DSP", label: "Input Gain", status: "registered", helpId: "input_gain" },
  { settingKey: "chain.highpass.on", area: "Mastering DSP", label: "Highpass Aktiv/Bypass", status: "registered", helpId: "highpass" },
  { settingKey: "chain.highpass.freq", area: "Mastering DSP", label: "Highpass Grenzfrequenz", status: "registered", helpId: "highpass" },
  { settingKey: "chain.highpass.slope", area: "Mastering DSP", label: "Highpass Slope (12 dB/Okt)", status: "registered", helpId: "eq_slope" },
  { settingKey: "chain.lowShelf.gainDb", area: "Mastering DSP", label: "Low-Shelf Gain", status: "registered", helpId: "low_shelf" },
  { settingKey: "chain.bands.freq", area: "Mastering DSP", label: "Parametric EQ Frequenz", status: "registered", helpId: "eq_freq" },
  { settingKey: "chain.bands.gainDb", area: "Mastering DSP", label: "Parametric EQ Gain", status: "registered", helpId: "eq_gain" },
  { settingKey: "chain.bands.q", area: "Mastering DSP", label: "Parametric EQ Q-Faktor", status: "registered", helpId: "q_factor" },
  { settingKey: "chain.highShelf.gainDb", area: "Mastering DSP", label: "High-Shelf Gain", status: "registered", helpId: "high_shelf" },
  { settingKey: "chain.comp.thresholdDb", area: "Compressor", label: "Compressor Threshold", status: "registered", helpId: "threshold" },
  { settingKey: "chain.comp.ratio", area: "Compressor", label: "Compressor Ratio", status: "registered", helpId: "ratio" },
  { settingKey: "chain.comp.attackMs", area: "Compressor", label: "Compressor Attack", status: "registered", helpId: "attack" },
  { settingKey: "chain.comp.releaseMs", area: "Compressor", label: "Compressor Release", status: "registered", helpId: "release" },
  { settingKey: "chain.comp.kneeDb", area: "Compressor", label: "Compressor Knee", status: "registered", helpId: "knee" },
  { settingKey: "chain.comp.makeupDb", area: "Compressor", label: "Compressor Makeup Gain", status: "registered", helpId: "makeup" },
  { settingKey: "chain.transient.amountDb", area: "Transient", label: "Transient Attack-Betonung", status: "registered", helpId: "transient" },
  { settingKey: "chain.stereo.width", area: "Stereo", label: "Stereo Width (M/S)", status: "registered", helpId: "mid_side" },
  { settingKey: "chain.limiter.ceilingDb", area: "Limiter", label: "Limiter True-Peak Ceiling", status: "registered", helpId: "ceiling" },
  { settingKey: "chain.limiter.inputGainDb", area: "Limiter", label: "Limiter Input Gain / Drive", status: "registered", helpId: "limiter_drive" },
  { settingKey: "chain.limiter.lookaheadMs", area: "Limiter", label: "Limiter Lookahead", status: "registered", helpId: "lookahead" },
  { settingKey: "chain.limiter.releaseMs", area: "Limiter", label: "Limiter Release", status: "registered", helpId: "release" },
  { settingKey: "chain.outputGainDb", area: "Mastering DSP", label: "Output Gain", status: "registered", helpId: "output_gain" },

  // 2. Audio Analysis & Visuals
  { settingKey: "analysis.integratedLufs", area: "Audio Analysis", label: "Integrated LUFS", status: "registered", helpId: "integrated_lufs" },
  { settingKey: "analysis.shortTermMaxLufs", area: "Audio Analysis", label: "Short-Term LUFS", status: "registered", helpId: "short_term_lufs" },
  { settingKey: "analysis.momentaryMaxLufs", area: "Audio Analysis", label: "Momentary LUFS", status: "registered", helpId: "momentary_lufs" },
  { settingKey: "analysis.lra", area: "Audio Analysis", label: "Loudness Range (LRA)", status: "registered", helpId: "lra" },
  { settingKey: "analysis.rmsDb", area: "Audio Analysis", label: "RMS Pegel", status: "registered", helpId: "rms" },
  { settingKey: "analysis.samplePeakDb", area: "Audio Analysis", label: "Sample Peak", status: "registered", helpId: "sample_peak" },
  { settingKey: "analysis.truePeakDb", area: "Audio Analysis", label: "True Peak", status: "registered", helpId: "true_peak" },
  { settingKey: "analysis.crestDb", area: "Audio Analysis", label: "Crest-Faktor", status: "registered", helpId: "crest" },
  { settingKey: "analysis.spectralCentroid", area: "Audio Analysis", label: "Spectral Centroid", status: "registered", helpId: "spectral_centroid" },
  { settingKey: "analysis.spectralFlatnessDb", area: "Audio Analysis", label: "Spectral Flatness", status: "registered", helpId: "spectral_flatness" },
  { settingKey: "analysis.corrMean", area: "Stereo Lab", label: "Phasenkorrelation", status: "registered", helpId: "correlation" },
  { settingKey: "analysis.balanceDb", area: "Stereo Lab", label: "L/R-Balance", status: "registered", helpId: "balance" },
  { settingKey: "analysis.goniometer", area: "Stereo Lab", label: "Goniometer / Vektorskop", status: "registered", helpId: "goniometer" },
  { settingKey: "analysis.waterfall", area: "Audio Analysis", label: "Spectral Waterfall", status: "registered", helpId: "spectral_waterfall" },

  // 3. Music Intelligence (MICA)
  { settingKey: "music.bpm", area: "Music Intelligence", label: "BPM / Tempo", status: "registered", helpId: "bpm" },
  { settingKey: "music.regularity", area: "Music Intelligence", label: "BPM-Konfidenz / Regelmäßigkeit", status: "registered", helpId: "bpm_confidence" },
  { settingKey: "music.onsets", area: "Music Intelligence", label: "Beat- & Onset-Erkennung", status: "registered", helpId: "onset" },
  { settingKey: "music.chroma", area: "Music Intelligence", label: "Chroma-Vektoren", status: "registered", helpId: "chroma" },
  { settingKey: "music.key", area: "Music Intelligence", label: "Tonartschätzung", status: "registered", helpId: "krumhansl" },
  { settingKey: "music.chords", area: "Music Intelligence", label: "Akkordschätzung", status: "registered", helpId: "chord_estimation" },
  { settingKey: "music.sections", area: "Music Intelligence", label: "Songstruktur (Novelty/SSM)", status: "registered", helpId: "novelty" },

  // 4. Mastering Workflow, Tuning, Brainwave, DJ & System
  { settingKey: "mastering.platformId", area: "Mastering", label: "Plattform-Zielprofil", status: "registered", helpId: "platform_target" },
  { settingKey: "mastering.profile", area: "Mastering", label: "Mastering-Profil & Regel-Engine", status: "registered", helpId: "rule_engine" },
  { settingKey: "mastering.intensity", area: "Mastering", label: "Mastering-Intensität", status: "registered", helpId: "master_intensity" },
  { settingKey: "mastering.signalFlow", area: "Mastering", label: "Interaktive Signalkette", status: "registered", helpId: "signal_flow" },
  { settingKey: "mastering.loudnessMatch", area: "Mastering", label: "Loudness-Match A/B", status: "registered", helpId: "loudness_match" },
  { settingKey: "export.sampleRate", area: "Export", label: "Export Sample-Rate", status: "registered", helpId: "sample_rate" },
  { settingKey: "export.bitDepth", area: "Export", label: "Export Bit-Tiefe", status: "registered", helpId: "bit_depth" },
  { settingKey: "export.dither", area: "Export", label: "TPDF-Dither", status: "registered", helpId: "dither" },
  { settingKey: "tuning.targetA4Hz", area: "Tuning", label: "Kammerton A4 / 432 Hz", status: "registered", helpId: "tuning_432" },
  { settingKey: "tuning.pitchMode", area: "Tuning", label: "Vari-Speed Sinc vs. WSOLA", status: "registered", helpId: "varispeed_sinc" },
  { settingKey: "brainwave.binaural", area: "Brainwave", label: "Binaurale Beats", status: "registered", helpId: "binaural" },
  { settingKey: "brainwave.isochronic", area: "Brainwave", label: "Isochrone Töne", status: "registered", helpId: "isochronic" },
  { settingKey: "brainwave.hemisync", area: "Brainwave", label: "Hemi-Sync Mehrschicht", status: "registered", helpId: "hemisync" },
  { settingKey: "dj.crossfader", area: "DJ Mix", label: "DJ Crossfader", status: "registered", helpId: "crossfader" },
  { settingKey: "dj.eqKill", area: "DJ Mix", label: "3-Band-EQ & Kill", status: "registered", helpId: "eq_kill" },
  { settingKey: "dj.colorFilter", area: "DJ Mix", label: "DJ Color-Filter", status: "registered", helpId: "color_filter" },
  { settingKey: "dj.beatSync", area: "DJ Mix", label: "Beat-Sync", status: "registered", helpId: "beat_sync" },
  { settingKey: "dj.camelot", area: "DJ Mix", label: "Camelot Harmonic Mixing", status: "registered", helpId: "camelot" },
  { settingKey: "masterControl.partySafe", area: "Master Control", label: "Party-Safe Schutzebene", status: "registered", helpId: "party_safe" },
  { settingKey: "system.helpLevel", area: "Hilfesystem", label: "Erklärungsebene (3-stufig)", status: "registered", helpId: "help_level" },
  { settingKey: "system.learningMode", area: "Hilfesystem", label: "Interaktiver Lernmodus", status: "registered", helpId: "learning_mode" },
  { settingKey: "system.motionMode", area: "Accessibility", label: "Reduced Motion Modus", status: "registered", helpId: "reduced_motion" },
  { settingKey: "ui.presetNameInput", area: "UI Allgemein", label: "Freitextfeld Preset-/Session-Name", status: "exempt", exemptReason: "Selbsterklärendes Standard-Texteingabefeld mit Placeholder." },
  { settingKey: "ui.masterVolumeSlider", area: "UI Allgemein", label: "Abhör-Lautstärkeregler", status: "exempt", exemptReason: "Standard-Abhörlautstärke mit eindeutigem Lautsprecher-Symbol und aria-label." },
];

/* ============================================================================
 * STUDIO PARAMETER SCHEMA – EINE zentrale Datenquelle für Einstellungen & Hilfe
 * Jeder Eintrag beschreibt einen realen Regler (Pfad wie "comp.ratio") mit
 * Einheit, Min/Max, Standardwert, Help-ID, Abhängigkeiten und Warnungen.
 * Aus diesem Schema werden Tooltips, Help Center und das Handbuch generiert.
 * ============================================================================ */

export interface ParameterSchemaEntry {
  key: string;                 // technischer Pfad, z. B. "comp.ratio"
  name: string;
  module: "Input/Output" | "Highpass" | "EQ" | "Compressor" | "Transient" | "Stereo" | "Limiter" | "Mastering" | "Tuning" | "Brainwave" | "DJ" | "Rack";
  unit: string;
  min: number | null;
  max: number | null;
  defaultValue: number | null;
  helpId: GlossaryId;
  dependsOn: string[];
  warnings: string[];
}

export const STUDIO_PARAMETER_SCHEMA: ParameterSchemaEntry[] = [
  { key: "inputGainDb", name: "Input Gain", module: "Input/Output", unit: "dB", min: -12, max: 12, defaultValue: 0, helpId: "input_gain", dependsOn: ["comp.thresholdDb", "limiter.inputGainDb"], warnings: ["Hebt den Pegel in alle nachfolgenden Stufen inkl. Limiter."] },
  { key: "outputGainDb", name: "Output Gain", module: "Input/Output", unit: "dB", min: -12, max: 12, defaultValue: 0, helpId: "output_gain", dependsOn: ["limiter.ceilingDb"], warnings: ["Hebt nach dem Limiter auch den True Peak an."] },
  { key: "highpass.freq", name: "Highpass-Grenzfrequenz", module: "Highpass", unit: "Hz", min: 20, max: 200, defaultValue: 28, helpId: "highpass", dependsOn: ["rackOrder"], warnings: ["Werte > 55 Hz dünnen Kick & Subbass aus."] },
  { key: "lowShelf.gainDb", name: "Low-Shelf Gain", module: "EQ", unit: "dB", min: -8, max: 8, defaultValue: 0, helpId: "low_shelf", dependsOn: ["rackOrder"], warnings: ["Starke Anhebung frisst Limiter-Headroom."] },
  { key: "bands.freq", name: "Parametric EQ Frequenz", module: "EQ", unit: "Hz", min: 40, max: 16000, defaultValue: 1000, helpId: "eq_freq", dependsOn: ["bands.gainDb", "bands.q"], warnings: [] },
  { key: "bands.gainDb", name: "Parametric EQ Gain", module: "EQ", unit: "dB", min: -12, max: 12, defaultValue: 0, helpId: "eq_gain", dependsOn: ["bands.q"], warnings: ["Mehr als ±4 dB im Mastering deuten meist auf Mix-Probleme."] },
  { key: "bands.q", name: "Q-Faktor", module: "EQ", unit: "Q", min: 0.3, max: 8, defaultValue: 1.0, helpId: "q_factor", dependsOn: ["bands.gainDb"], warnings: ["Q > 5 bei Anhebung klingt schnell resonant."] },
  { key: "highShelf.gainDb", name: "High-Shelf Gain", module: "EQ", unit: "dB", min: -8, max: 8, defaultValue: 0, helpId: "high_shelf", dependsOn: ["rackOrder"], warnings: ["Zu viel Boost verstärkt Rauschen & Sibilanten."] },
  { key: "comp.thresholdDb", name: "Compressor Threshold", module: "Compressor", unit: "dB", min: -50, max: 0, defaultValue: -20, helpId: "threshold", dependsOn: ["comp.ratio", "inputGainDb"], warnings: ["Zu tiefer Threshold komprimiert dauerhaft."] },
  { key: "comp.ratio", name: "Compressor Ratio", module: "Compressor", unit: ":1", min: 1, max: 8, defaultValue: 1.4, helpId: "ratio", dependsOn: ["comp.thresholdDb"], warnings: ["Ratios > 4:1 auf der Summe wirken schnell eng."] },
  { key: "comp.attackMs", name: "Compressor Attack", module: "Compressor", unit: "ms", min: 0.5, max: 100, defaultValue: 30, helpId: "attack", dependsOn: ["comp.releaseMs"], warnings: ["Zu kurz (< 3 ms) beschneidet Transienten."] },
  { key: "comp.releaseMs", name: "Compressor Release", module: "Compressor", unit: "ms", min: 20, max: 1000, defaultValue: 280, helpId: "release", dependsOn: ["comp.attackMs"], warnings: ["Zu kurz erzeugt Pumpen/Verzerrung."] },
  { key: "comp.kneeDb", name: "Compressor Knee", module: "Compressor", unit: "dB", min: 0, max: 24, defaultValue: 8, helpId: "knee", dependsOn: ["comp.thresholdDb"], warnings: [] },
  { key: "comp.makeupDb", name: "Compressor Makeup Gain", module: "Compressor", unit: "dB", min: 0, max: 12, defaultValue: 0, helpId: "makeup", dependsOn: ["limiter.inputGainDb"], warnings: ["Zu hohes Makeup überfährt den Limiter."] },
  { key: "transient.amountDb", name: "Transient Attack-Betonung", module: "Transient", unit: "dB", min: 0, max: 6, defaultValue: 0, helpId: "transient", dependsOn: ["comp.attackMs", "rackOrder"], warnings: ["Kann Spitzenpegel anheben."] },
  { key: "stereo.width", name: "Stereo Width (M/S)", module: "Stereo", unit: "Faktor", min: 0, max: 1.5, defaultValue: 1.0, helpId: "mid_side", dependsOn: ["correlation"], warnings: ["Werte > 1,25 senken die Phasenkorrelation."] },
  { key: "limiter.ceilingDb", name: "Limiter Ceiling", module: "Limiter", unit: "dBTP", min: -14, max: -0.1, defaultValue: -1.0, helpId: "ceiling", dependsOn: ["outputGainDb", "rackOrder"], warnings: ["Werte > −0,3 dBTP erzeugen Codec-/Inter-Sample-Verzerrung."] },
  { key: "limiter.inputGainDb", name: "Limiter Input Gain / Drive", module: "Limiter", unit: "dB", min: 0, max: 12, defaultValue: 0, helpId: "limiter_drive", dependsOn: ["limiter.ceilingDb"], warnings: ["Ab > 5–6 dB Gain Reduction leidet der Kick-Punch."] },
  { key: "limiter.lookaheadMs", name: "Limiter Lookahead", module: "Limiter", unit: "ms", min: 0.5, max: 20, defaultValue: 5, helpId: "lookahead", dependsOn: ["limiter.releaseMs"], warnings: ["Zu kurz (< 1 ms) kann bei Bässen verzerren."] },
  { key: "limiter.releaseMs", name: "Limiter Release", module: "Limiter", unit: "ms", min: 20, max: 500, defaultValue: 120, helpId: "release", dependsOn: ["limiter.lookaheadMs"], warnings: ["Zu kurz erzeugt Pumpen."] },
  { key: "rackOrder", name: "Modular Processing Rack – Reihenfolge", module: "Rack", unit: "Permutation", min: null, max: null, defaultValue: null, helpId: "signal_flow", dependsOn: ["limiter.ceilingDb", "comp.ratio"], warnings: ["Steht der Limiter nicht am Ende, ist das Ceiling nicht abschließend garantiert."] },
  { key: "mastering.intensity", name: "Mastering-Intensität", module: "Mastering", unit: "%", min: 0, max: 100, defaultValue: 70, helpId: "master_intensity", dependsOn: ["profile"], warnings: [] },
  { key: "profile", name: "Mastering-Klangprofil", module: "Mastering", unit: "Preset", min: null, max: null, defaultValue: null, helpId: "rule_engine", dependsOn: ["intensity"], warnings: ["Manuelle Änderungen setzen das Profil auf „Manuell“."] },
  { key: "settings.targetLufs", name: "Ziel-Lautheit", module: "Mastering", unit: "LUFS", min: -24, max: -6, defaultValue: -14, helpId: "integrated_lufs", dependsOn: ["settings.ceilingDb"], warnings: [] },
  { key: "settings.ceilingDb", name: "True-Peak-Zielwert", module: "Mastering", unit: "dBTP", min: -6, max: -0.1, defaultValue: -1.0, helpId: "true_peak", dependsOn: ["settings.targetLufs"], warnings: [] },
  { key: "masterTargetHz", name: "Kammerton A4 (Ziel)", module: "Tuning", unit: "Hz", min: 380, max: 480, defaultValue: 432, helpId: "concert_pitch", dependsOn: ["masterTuningMode"], warnings: ["Ändert die Tonhöhe real – getrennt von der Sample-Rate."] },
  { key: "brainwave.carrierHz", name: "Brainwave Trägerfrequenz", module: "Brainwave", unit: "Hz", min: 60, max: 600, defaultValue: 216, helpId: "carrier_freq", dependsOn: ["brainwave.isoRateHz"], warnings: [] },
  { key: "brainwave.isoRateHz", name: "Isochrone Pulsrate", module: "Brainwave", unit: "Hz", min: 0.5, max: 40, defaultValue: 8, helpId: "beat_freq", dependsOn: ["brainwave.carrierHz"], warnings: ["Getrennt von der hörbaren Trägerfrequenz behandeln!"] },
  { key: "dj.crossfader", name: "DJ Crossfader", module: "DJ", unit: "0–1", min: 0, max: 1, defaultValue: 0.5, helpId: "crossfader", dependsOn: ["dj.lowDb"], warnings: [] },
  { key: "dj.lowDb", name: "Deck Low-EQ", module: "DJ", unit: "dB", min: -18, max: 6, defaultValue: 0, helpId: "eq_kill", dependsOn: ["dj.crossfader"], warnings: [] },
];

/** Automatischer Coverage-Check: jede Zahl-/Zustandseinstellung der DSP-Kette ist im Schema erklärt. */
export function getSchemaCoverageGaps(): string[] {
  const required = [
    "inputGainDb", "outputGainDb", "highpass.freq", "lowShelf.gainDb", "bands.freq", "bands.gainDb",
    "bands.q", "highShelf.gainDb", "comp.thresholdDb", "comp.ratio", "comp.attackMs", "comp.releaseMs",
    "comp.kneeDb", "comp.makeupDb", "transient.amountDb", "stereo.width", "limiter.ceilingDb",
    "limiter.inputGainDb", "limiter.lookaheadMs", "limiter.releaseMs", "rackOrder",
  ];
  const have = new Set(STUDIO_PARAMETER_SCHEMA.map((s) => s.key));
  return required.filter((k) => !have.has(k));
}

/**
 * Erklärt die Unsicherheit algorithmischer Schätzungen (MICA/Tuning) – nur auf Basis realer Konfidenzwerte.
 */
export function getUncertaintyHint(
  id: GlossaryId,
  music: { bpm: number; regularity: number; keyName: string; keyConfidence: number; keyRunnerUp: string; chords: { conf: number }[] } | null | undefined,
  tuningConfidence?: number | null
): string | null {
  if (id === "bpm" || id === "bpm_confidence" || id === "onset") {
    if (!music) return null;
    if (music.regularity < 0.5) {
      return `Unsicherheit: Rhythmus-Regelmäßigkeit nur ${Math.round(music.regularity * 100)} % – halbes/doppeltes Tempo oder Rubato sind möglich. Keine sichere Tempo-Aussage.`;
    }
    return null;
  }
  if (id === "krumhansl" || id === "chroma") {
    if (!music) return null;
    if (music.keyConfidence < 0.38) {
      return `Unsicherheit: Tonart-Konfidenz nur ${Math.round(music.keyConfidence * 100)} % – ${music.keyName} ist eine Schätzung; Alternative: ${music.keyRunnerUp}.`;
    }
    return null;
  }
  if (id === "chord_estimation") {
    if (!music || music.chords.length === 0) return null;
    const avg = music.chords.reduce((s, c) => s + c.conf, 0) / music.chords.length;
    if (avg < 0.5) {
      return `Unsicherheit: mittlere Akkord-Konfidenz nur ${Math.round(avg * 100)} % – Akkorde sind mehrdeutig (z. B. Septakkorde, Inversionen).`;
    }
    return null;
  }
  if (id === "concert_pitch" || id === "tuning_432") {
    if (tuningConfidence === null || tuningConfidence === undefined) return null;
    if (tuningConfidence < 0.35) {
      return `Unsicherheit: Kammerton-Konfidenz nur ${Math.round(tuningConfidence * 100)} % – wenig tonales Material oder stark perkussiver Track; Messwert mit Vorsicht verwenden.`;
    }
    return null;
  }
  return null;
}

/** Generiert aus der zentralen Registry ein vollständiges Nachschlage-Handbuch (Markdown). */
export function generateHandbookMarkdown(): string {
  const lines: string[] = [];
  lines.push("# MUSCAL · Indieaner Mastering Studio – Handbuch & Parameter-Referenz", "");
  lines.push(`Automatisch generiert aus der zentralen Help- & Parameter-Registry am ${new Date().toLocaleString("de-DE")}.`);
  lines.push("Alle Erklärungen, Einheiten und Risiken stammen aus derselben Datenquelle wie die Bedienoberfläche.", "");
  lines.push("## Teil A – Messwerte, DSP-Module & Fachbegriffe", "");
  for (const entry of getAllHelpEntries()) {
    lines.push(`### ${entry.term}`, `*Kategorie: ${entry.category}*`, "");
    lines.push(`- **Beginner:** ${entry.levels.beginner}`);
    lines.push(`- **Advanced:** ${entry.levels.advanced}`);
    lines.push(`- **Engineering:** ${entry.levels.engineering}`);
    lines.push(`- **Einheit / Bereich:** ${entry.meta.unit} · ${entry.meta.range}`);
    lines.push(`- **Wirkung:** ${entry.meta.impact}`);
    lines.push(`- **Praxis:** ${entry.meta.useCase}`);
    lines.push(`- **Risiken:** ${entry.meta.risks}`);
    lines.push(`- **Zusammenhänge:** ${entry.meta.relations}`, "");
  }
  lines.push("## Teil B – Zentrales Parameter-Schema (Regler-Metadaten)", "");
  lines.push("| Schlüssel | Name | Modul | Einheit | Min | Max | Standard | Abhängigkeiten | Warnungen |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  for (const s of STUDIO_PARAMETER_SCHEMA) {
    lines.push(`| \`${s.key}\` | ${s.name} | ${s.module} | ${s.unit} | ${s.min ?? "–"} | ${s.max ?? "–"} | ${s.defaultValue ?? "–"} | ${s.dependsOn.join(", ") || "–"} | ${s.warnings.join(" ") || "–"} |`);
  }
  lines.push("", "## Teil C – Verzeichnis geprüfter Einstellungen (Coverage)", "");
  for (const c of STUDIO_PARAMETER_COVERAGE) {
    lines.push(c.status === "registered" ? `- **${c.area}** · \`${c.settingKey}\` (${c.label}) → Hilfe: \`${c.helpId}\`` : `- **${c.area}** · \`${c.settingKey}\` (${c.label}) → bewusst selbsterklärend: ${c.exemptReason}`);
  }
  lines.push("", "## Teil D – Interaktive Lernlektionen", "");
  for (const l of TEACH_TOPICS) lines.push(`- **${l.title}** – ${l.question}`);
  lines.push("", "## Teil E – Datenquellen & Normen", "");
  lines.push("- ITU-R BS.1770-4 / EBU R128, EBU Tech 3342 (Loudness, True Peak, LRA)");
  lines.push("- RBJ Audio EQ Cookbook (Biquad-Filter), Lookahead-Sliding-Window-Limiter");
  lines.push("- 64-Tap-Blackman-Harris-Sinc-Resampling, Stereo-WSLOA, 16384-Punkt-FFT-Tuning");
  lines.push("- Alle Werte stammen aus lokalen, deterministischen Berechnungen – keine KI, keine Cloud.");
  return lines.join("\n");
}

/** Kompakte Lernmodus-Themenliste für Handbuch & Tests (unabhängig von UI-Imports). */
export const TEACH_TOPICS = [
  { title: "Signalfluss & Non-Destructive Prinzip", question: "Wie fließt mein Song durch das Studio?" },
  { title: "Equalizer (Frequenz, Gain & Q)", question: "Was macht ein Equalizer im Mastering?" },
  { title: "Kompressor & Transienten", question: "Wie verdichtet ein Kompressor ohne Pumpen?" },
  { title: "True Peak & Brickwall-Limiter", question: "Warum ist True Peak (−1,0 dBTP) so wichtig?" },
  { title: "Phasenkorrelation & Goniometer", question: "Was bedeutet Mono-Kompatibilität?" },
  { title: "LUFS-Normalisierung & ehrliches A/B", question: "Wie funktioniert gehörrichtige Lautheit?" },
];
