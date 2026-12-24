/**
 * Englische Fassung des Fachglossars (Schlüssel = Glossar-ID).
 * Fehlt ein Feld, bleibt der deutsche Text stehen – nie leere Tooltips.
 */
import type { GlossaryTable } from "./contentTypes";

export const GLOSSARY_EN: GlossaryTable = {
  fft: {
    term: "FFT (Fast Fourier Transform)",
    short: "Mathematical method that splits a time signal into its individual frequencies.",
    detail: "With a Hann window the FFT reduces leakage and computes the frequency spectrum and band energies.",
  },
  spectral_centroid: {
    term: "Spectral centroid",
    short: "“Brightness centre” of the frequency spectrum in Hz.",
    detail: "Low values (< 1000 Hz) sound warm/dark, high values (> 2500 Hz) bright, brilliant or sharp.",
  },
  spectral_flatness: {
    term: "Spectral flatness",
    short: "Measure of how noise-like (flat) or tonal (peaky) a spectrum is.",
    detail: "Close to 0 dB corresponds to white noise; strongly negative values mean pronounced single tones/harmonics.",
  },
  pink_noise_ref: {
    term: "Pink-noise reference (−3 dB/octave)",
    short: "Natural spectral balance with equal energy per octave.",
    detail:
      "Well-balanced modern mixes run roughly parallel to pink noise on average. Deviations are hints, but not automatically mistakes.",
  },
  subbass: {
    term: "Sub-bass (20–60 Hz)",
    short: "Deepest tangible bass range (subwoofer, kick foundation).",
    detail: "Too much sub-bass eats headroom and makes the limiter pump early.",
  },
  bass: {
    term: "Bass (60–250 Hz)",
    short: "Foundation and punch of kick, bass guitar and low synths.",
    detail: "Determines warmth and punch. Over-emphasis leads to a boomy sound.",
  },
  low_mids: {
    term: "Low mids (250–500 Hz)",
    short: "Body and fullness – when crowded, often the cause of “mud”.",
    detail: "Many instruments share this range. A subtle cut creates clarity.",
  },
  mids: {
    term: "Mids (500 Hz–2 kHz)",
    short: "Core range for vocals, guitars, piano and assertiveness.",
    detail: "The human ear is especially sensitive here.",
  },
  high_mids: {
    term: "High mids / presence (2–6 kHz)",
    short: "Speech intelligibility, attack and presence – too much sounds harsh/tiring.",
    detail: "Between 2.5 and 4.5 kHz lies the highest hearing sensitivity.",
  },
  treble: {
    term: "Treble (6–12 kHz)",
    short: "Brilliance, hi-hats, sibilance and detail resolution.",
    detail: "Adds freshness, but can hiss when overdone.",
  },
  air: {
    term: "Air band (> 12 kHz)",
    short: "Topmost airiness, silkiness and spatial shine.",
    detail: "A gentle high-shelf lift opens dark mixes without adding hardness in the upper mids.",
  },
  highpass: {
    term: "High-pass filter (low cut)",
    short: "Lets high frequencies through and attenuates everything below the cut-off frequency.",
    detail:
      "Removes inaudible rumble (< 30 Hz) and DC offset, creating clean headroom for compressor and limiter.",
  },
  low_shelf: {
    term: "Low-shelf filter",
    short: "Boosts or cuts all frequencies below the corner frequency evenly.",
    detail: "Ideal for gentle, musical corrections of the entire bass foundation.",
  },
  high_shelf: {
    term: "High-shelf filter",
    short: "Boosts or cuts all frequencies above the corner frequency evenly.",
    detail: "Controls brightness and the air share of the whole master.",
  },
  parametric_eq: {
    term: "Parametric EQ (bell filter)",
    short: "Targeted boost or cut around a selectable frequency.",
    detail:
      "Via frequency, gain and Q factor the intervention can be shaped from very narrow (resonance) to broad (timbre).",
  },
  q_factor: {
    term: "Q factor (filter quality)",
    short: "Determines the bandwidth of a filter: low = broad, high = narrow.",
    detail:
      "Mastering mostly uses broad, musical values (Q = 0.6–1.8); high values (Q > 4) are for surgery on individual resonances.",
  },
  biquad: {
    term: "Biquad filter (RBJ cookbook)",
    short: "Digital second-order IIR filter – the industry standard for precise audio EQs.",
    detail:
      "Needs only 5 coefficients and 2 state variables per channel; mathematically exact per Robert Bristow-Johnson’s Audio EQ Cookbook.",
  },
  eq_freq: {
    term: "EQ frequency (centre / cut-off)",
    short: "Selects the onset or centre frequency of an equaliser band in Hz.",
    detail: "Determines exactly which pitch range the bell, shelf or high-pass filter processes.",
  },
  eq_gain: {
    term: "EQ gain (boost / cut)",
    short: "Strength of the level change of an EQ band in dB (negative = cut, positive = boost).",
    detail:
      "In mastering even small steps of ±0.5 to ±2.5 dB lead to clearly audible, natural tonal corrections.",
  },
  eq_slope: {
    term: "Filter slope (12 dB/oct)",
    short: "Steepness with which a high- or low-pass attenuates frequencies beyond the corner frequency.",
    detail:
      "A second-order biquad works at 12 dB/octave (Butterworth Q = 0.7071) for phase-friendly filtering without ringing.",
  },
  spectral_waterfall: {
    term: "Spectral waterfall (time–frequency spectrogram)",
    short: "Shows the course of all frequencies over the whole track as an STFT colour map.",
    detail:
      "Makes resonances, bass energy, hi-hat density and structural transitions visible at a glance over time.",
  },
  correlation: {
    term: "Stereo correlation (−1 to +1)",
    short: "Measures the phase agreement between the left and right channel.",
    detail:
      "+1 = identical mono, 0 = independent channels, negative (< 0) = out of phase → risk of cancellation on mono speakers (club, phone, radio).",
  },
  mono_compat: {
    term: "Mono compatibility",
    short: "Ability of a stereo mix to collapse to mono without losing sound.",
    detail: "At a correlation < 0.2 whole instruments or reverb tails can disappear in mono.",
  },
  mid_side: {
    term: "Mid/side (M/S processing)",
    short: "Splits stereo into centre (M = (L+R)/2) and side (S = (L−R)/2).",
    detail: "The S/M ratio allows fine dosing of stereo width without shifting the panorama.",
  },
  stereo_width: {
    term: "Stereo width",
    short: "Scaling of the side signal: 0 = mono, 1.0 = original, > 1.0 = wider.",
    detail: "Aggressive widening harms the phase – the rule engine blocks it when correlation is poor.",
  },
  balance: {
    term: "L/R balance",
    short: "Level difference between left and right channel in dB.",
    detail: "Deviations > 1.5 dB audibly pull the image to one side.",
  },
  reverb_send: {
    term: "Stereo reverb (algorithmic room)",
    short: "Creates soft spatial depth via a deterministically computed stereo impulse response (convolver).",
    detail: "With a high-pass at 180 Hz in the reverb path so the bass stays clear and punchy.",
  },
  goniometer: {
    term: "Goniometer (stereo vectorscope / Lissajous)",
    short: "Two-dimensional display of the stereo field (centre vertical, side horizontal).",
    detail:
      "Vertical line = pure mono; round/elliptical cloud = balanced stereo; horizontal position = dangerous anti-phase.",
  },
  lufs: {
    term: "LUFS (Loudness Units relative to Full Scale)",
    short: "Perceived loudness as heard by the human ear (ITU-R BS.1770 / EBU R128).",
    detail:
      "Unlike a plain peak value, LUFS weights frequencies similarly to the ear (K-weighting) and measures energy over time. 1 LU equals exactly 1 dB of level change.",
    example: "Typical streaming targets are −14 to −16 LUFS, club/CD often −9 to −11 LUFS.",
  },
  integrated_lufs: {
    term: "Integrated Loudness",
    short: "Overall average loudness across the entire track (with silence gating).",
    detail:
      "Per BS.1770-4, quiet passages below −70 LUFS (absolute gate) and more than 10 LU below the average (relative gate) are excluded so a long intro does not skew the value.",
  },
  short_term_lufs: {
    term: "Short-Term Loudness",
    short: "Loudness over a sliding 3-second window.",
    detail: "Shows well how loud individual parts of a song (verse vs. chorus) feel.",
  },
  momentary_lufs: {
    term: "Momentary Loudness",
    short: "Short-term loudness over a 400-ms window.",
    detail: "Reacts quickly to individual drum hits and dynamic peaks.",
  },
  lra: {
    term: "LRA (Loudness Range)",
    short: "Loudness spread between quiet and loud passages in LU (EBU Tech 3342).",
    detail:
      "Computes the distance between the 10th and 95th percentile of the gated short-term values. Small values (< 4 LU) mean very even, heavily compressed music; high values (> 10 LU) mean large macro-dynamics.",
  },
  true_peak: {
    term: "True Peak (dBTP)",
    short: "The actual analogue peak level including inter-sample peaks (4× oversampling).",
    detail:
      "Between two digital samples the reconstructed analogue signal can swing higher than the sample peak. A ceiling of −1.0 dBTP prevents distortion in MP3/AAC conversion and in D/A converters.",
  },
  sample_peak: {
    term: "Sample Peak (dBFS)",
    short: "Highest single digital sample relative to digital full scale (0 dBFS).",
    detail:
      "Values from 0 dBFS (amplitude ≥ 1.0) mean digital overload (clipping). Sample peak alone does not catch inter-sample peaks – that is what true peak is for.",
  },
  rms: {
    term: "RMS (Root Mean Square)",
    short: "Effective value of the electrical/digital signal energy over time.",
    detail: "Reports the mean average power. Unlike LUFS, without frequency weighting.",
  },
  crest: {
    term: "Crest factor",
    short: "Distance between peak level and average level (RMS) in dB.",
    detail:
      "High values (> 12 dB) stand for airy, uncompressed transients; low values (< 7 dB) suggest very dense compression or limiting.",
  },
  headroom: {
    term: "Headroom",
    short: "Available level reserve between the highest peak and the limit (0 dBFS or ceiling).",
    detail:
      "Enough headroom in the mix (e.g. −6 dBFS) gives the mastering processors clean working space without early clipping.",
  },
  clipping: {
    term: "Clipping (digital overload)",
    short: "Cutting off signal peaks above digital full scale (≥ 1.0 / 0 dBFS).",
    detail:
      "Produces harsh, inharmonic distortion. Hard clips already present in the mix can hardly be repaired in mastering.",
  },
  dc_offset: {
    term: "DC offset",
    short: "Permanent shift of the waveform away from the zero line (0 Hz).",
    detail:
      "Wastes headroom and can cause clicks at edits and asymmetric compression. A high-pass filter at 20–35 Hz removes it cleanly.",
  },
  k_weighting: {
    term: "K-weighting",
    short: "Two-stage hearing filter of ITU-R BS.1770 (high shelf + high-pass/low-pass).",
    detail:
      "Models the acoustic influence of the human head and gently attenuates very low frequencies so loudness is measured the way it is heard.",
  },
  loudness_match: {
    term: "Loudness match (A/B loudness alignment)",
    short: "Plays original, master and reference at the same loudness – for objective judgement.",
    detail:
      "The human ear automatically perceives louder audio as “better”. Loudness match only aligns the monitoring level; the exported master file stays untouched.",
  },
  playback_penalty: {
    term: "Platform normalisation (playback prediction)",
    short: "Predicts in advance by how many dB a streaming service would turn your master down.",
    detail:
      "If your master is −9 LUFS, Spotify turns it down by roughly −5 dB. A master adapted to the target keeps more dynamics instead.",
  },
  vu_meter: {
    term: "Live stereo VU / peak meter",
    short: "Real-time level display for the left and right channel including a clip warning LED.",
    detail: "Fed directly from Web Audio AnalyserNodes at the output of the studio or live DJ player.",
  },
  input_gain: {
    term: "Input gain",
    short: "Raises or lowers the input level before the entire mastering chain in dB.",
    detail:
      "Controls how hot the signal drives the EQ, compressor and limiter. Creates important headroom with overdriven source material.",
  },
  output_gain: {
    term: "Output gain",
    short: "Fine level at the end of the effect chain in dB.",
    detail:
      "Used among other things by the documented auto-normalisation (second render pass), provided enough true-peak reserve remains.",
  },
  compressor: {
    term: "Compressor",
    short: "Reduces level peaks above the threshold and densifies the sound.",
    detail: "Creates cohesion (“glue”) and more even loudness without hard cut-offs.",
  },
  threshold: {
    term: "Threshold",
    short: "Level in dB at which the compressor starts working.",
    detail: "The lower the threshold, the more of the signal gets compressed.",
  },
  ratio: {
    term: "Ratio (compression ratio)",
    short: "Strength of level reduction above the threshold (e.g. 2:1).",
    detail: "At 2:1 an overshoot of 4 dB is reduced to 2 dB. Mastering often uses gentle ratios (1.3:1 to 2.6:1).",
  },
  attack: {
    term: "Attack",
    short: "Time in ms until the compressor reacts to level peaks.",
    detail: "A slow attack (15–40 ms) lets drum transients through; a very fast attack (< 5 ms) tames peaks immediately.",
  },
  release: {
    term: "Release",
    short: "Time in ms until the compressor lets go again after the level falls.",
    detail: "Too short creates pumping/distortion; too long keeps the level pressed down unnecessarily.",
  },
  knee: {
    term: "Knee",
    short: "Softness of the onset at the threshold (0 dB = hard knee, 6–12 dB = soft knee).",
    detail: "A soft knee engages gradually and sounds considerably less obvious in mastering.",
  },
  makeup: {
    term: "Makeup gain",
    short: "Output gain of the compressor to compensate for the level reduction.",
    detail: "Raises the densified signal back to its original level.",
  },
  gain_reduction: {
    term: "Gain reduction (GR)",
    short: "Current level reduction by compressor or limiter in dB.",
    detail: "In transparent mastering, compressor GR is often 1–3 dB and limiter GR 1–4 dB.",
  },
  transient: {
    term: "Transient shaping",
    short: "Emphasises or smooths short attack impulses (e.g. kick, snare, plucks).",
    detail: "Compares a fast and a slow envelope to work out attacks in a targeted way.",
  },
  limiter: {
    term: "Brickwall limiter",
    short: "Safety and loudness stage at the end of the chain that strictly holds the ceiling.",
    detail: "Reliably prevents digital clipping and raises overall loudness when needed.",
  },
  ceiling: {
    term: "Ceiling (output ceiling)",
    short: "Maximum permitted output level of the limiter in dBTP.",
    detail: "−1.0 dBTP offers safety for streaming codecs (MP3/AAC/Opus) and D/A converters.",
  },
  lookahead: {
    term: "Lookahead",
    short: "Short delay (e.g. 5 ms) so the limiter sees peaks before they arrive.",
    detail: "Allows low-distortion gain reduction without hard clipping edges.",
  },
  pumping: {
    term: "Pumping",
    short: "Audible rhythmic “breathing” or collapse of the level.",
    detail: "Usually caused by excessive compression or unfavourable release times.",
  },
  party_safe: {
    term: "Party-safe protection layer",
    short:
      "Real-time true-peak limiter, overload warning, ramp protection against level jumps, master mute and instant bypass.",
    detail:
      "Protects ears and speakers during live experimentation with filters, resonances and effects via a hard, selectable ceiling (−1 / −3 / −6 dBTP).",
  },
  analog_warmth: {
    term: "Warm analogue (harmonic saturation)",
    short: "Soft tanh curve with 2× oversampling for warm analogue overtones without hard clipping.",
    detail: "Gently densifies transients and gives digital mixes a pleasant fullness.",
  },
  limiter_drive: {
    term: "Limiter input gain / drive",
    short: "Extra push before brickwall limiting to increase perceived loudness.",
    detail:
      "More drive raises loudness (LUFS) but from about 3–5 dB gain reduction it audibly reduces transient punch.",
  },
};
