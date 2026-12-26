/**
 * Englische Fassung des Fachglossars (Schlüssel = Glossar-ID).
 * Fehlt ein Feld, bleibt der deutsche Text stehen – nie leere Tooltips.
 */
import type { GlossaryTable } from "./contentTypes";

export const GLOSSARY_EN: GlossaryTable = {
  camelot: {
    term: "Camelot wheel (harmonic mixing)",
    short: "DJ notation for keys (1A–12A minor, 1B–12B major) along the circle of fifths.",
    detail:
      "Neighbouring codes (e.g. 8A ↔ 7A, 9A or 8B) blend without key clashes – derived entirely algorithmically from MICA.",
  },
  equal_power: {
    term: "Equal-power crossfade",
    short: "Blend with constant overall loudness (cosine/sine curve).",
    detail: "Avoids the typical loudness dip in the middle of a linear crossfade.",
  },
  bass_swap: {
    term: "Bass swap (3-band EQ transition)",
    short: "Classic club technique: track B starts without bass, the bass is swapped at the midpoint.",
    detail: "Prevents two kicks/basses playing at once and overloading or cancelling the low end.",
  },
  filter_sweep: {
    term: "Filter-sweep transition",
    short: "A dynamic low-pass closes track A while a high-pass opens track B.",
    detail: "Works very musically even across larger tempo or style changes.",
  },
  beatmatch_ramp: {
    term: "Beatmatch & tempo ramp",
    short: "Gradually aligns the tempo of track A to track B and lines up the beats.",
    detail: "Uses MICA BPM and beat positions without AI to compute a seamless rhythmic transition.",
  },
  echo_out: {
    term: "Echo out (delay tail)",
    short: "Tempo-synced high-pass echo lets track A fade out floating while track B enters.",
    detail: "A popular DJ technique for large BPM jumps or genre changes.",
  },
  vinyl_brake: {
    term: "Vinyl brake (turntable stop)",
    short: "Brakes track A exponentially to a standstill, followed by the direct drop of track B.",
    detail: "A striking, high-energy transition effect for major style changes.",
  },
  hard_cut: {
    term: "Hard cut / phrase drop",
    short: "Direct, click-free cut (15 ms micro fade) exactly at the end of a phrase.",
    detail: "Maximum contrast without overlap – popular in hip-hop, rock and big energy jumps.",
  },
  noise_riser: {
    term: "Noise-riser transition",
    short: "A rising filtered pink noise bridges the transition and builds tension.",
    detail: "A typical electronic DJ technique that holds transitions together even without beatmatching.",
  },
  live_auto_dj: {
    term: "Live auto-DJ (dual-deck player)",
    short: "Plays your local music library live with automatic DJ transitions – without prior rendering.",
    detail:
      "Two real Web Audio decks (deck A & deck B) alternate seamlessly and control crossfade, EQ, filter, echo and vinyl brake in real time.",
  },
  crossfader: {
    term: "DJ crossfader (deck A ↔ deck B)",
    short: "Blend control between left deck A (0 %) and right deck B (100 %) along an equal-power curve.",
    detail: "In auto-DJ mode the crossfader glides automatically on every transition; you can always take over manually.",
  },
  eq_kill: {
    term: "3-band EQ & kill switches",
    short: "Cuts bass (220 Hz), mids (1 kHz) or highs (4 kHz) in real time, or removes a band entirely via kill (−36 dB).",
    detail: "With “low kill” two songs can be layered without their kicks colliding.",
  },
  color_filter: {
    term: "DJ colour filter (LP / HP)",
    short:
      "Bipolar effect control: left = resonant low-pass (dull/warm), centre = off, right = high-pass (thin/airy).",
    detail: "Ideal for manual build-ups and smooth live transitions between different genres.",
  },
  beat_loop: {
    term: "Beat loop (4 / 8 / 16 beats)",
    short: "Repeats exactly 4, 8 or 16 beats seamlessly based on the MICA BPM measurement.",
    detail: "Extends intros or outros live to gain more time for a perfect transition.",
  },
  hot_cue: {
    term: "Hot cues",
    short: "Instant jump markers to detected song sections (intro, section B, C, drop).",
    detail: "Derived automatically from the MICA structure analysis – one click jumps exactly there without delay.",
  },
  party_mode: {
    term: "Party mode (play · mix · create)",
    short: "Simplified DJ and experience interface with sound scenes, dual-deck mixer, real-time visuals and the frequency playground.",
    detail:
      "Shares exactly the same audio engine and session state as the Pro extension. Switching to Pro mode never interrupts playback.",
  },
  adaptive_levels: {
    term: "Adaptive interface (easy · DJ · creative)",
    short: "Reveals more tools in party mode as needed – without switching mode.",
    detail:
      "Easy = listen right away with sound scenes; DJ = 2 decks, crossfader, EQ knobs, loops and beat sync; creative = frequency playground and modulation.",
  },
  sound_scenes: {
    term: "Sound scenes (ScenePresetEngine)",
    short: "Documented, reproducible DSP sound images with one click – including bypass and neutral reset.",
    detail:
      "Deep Atmosphere, Club Energy, Frequency Lab (432 Hz) and Warm Analogue set transparent master-FX parameters instead of arbitrary random values.",
  },
  beat_sync: {
    term: "Beat sync",
    short: "Deterministically matches the tempo (BPM) of one deck to the other (limited to ±16 %).",
    detail: "Uses the MICA BPM measurement without AI and automatically catches half/double tempo.",
  },
  party_session: {
    term: "Party session (record, save, resume)",
    short: "Stores playlist, transitions, sound scene, 432 Hz tuning and exact playback position locally in IndexedDB plus a live WAV recording.",
    detail: "Record a live mix losslessly as 24-bit WAV or resume the session later at exactly the same spot.",
  },
  mix_personality: {
    term: "Mix personality (MUSCAL mix intelligence)",
    short: "Describes the musical transition behaviour (e.g. hypnotic journey, melodic flow, hard techno drive) instead of fixed genres.",
    detail: "Deterministically controls transition length, Camelot weighting, BPM weighting and the preferred transition pool.",
  },
  dramaturgy: {
    term: "Mix dramaturgy (tension curve)",
    short: "Orders the playlist along a target energy curve (e.g. warm-up → groove → peak → release).",
    detail: "Optimises measured energy, Camelot harmony and BPM distances between neighbouring tracks at the same time.",
  },
  feel_control: {
    term: "Feel-based control",
    short: "Sound control via musical adjectives such as “warmer”, “more spacious”, “punchier” or “more hypnotic”.",
    detail:
      "Translates each wish deterministically into concrete, documented master-FX and transition changes (no black box, always reversible via bypass/reset).",
  },
  assist_dj: {
    term: "Assist-DJ vs. auto-DJ",
    short: "Auto-DJ runs transitions fully automatically; assist-DJ computes and explains the optimal transition, but you trigger it.",
    detail: "Ideal for learning DJ transitions or when you want to control the timing manually.",
  },
  silence_trim: {
    term: "Auto silence trim (−50 dBFS)",
    short: "Detects and skips dead silence at the start and end of every track.",
    detail: "Prevents awkward pauses before DJ transitions and produces tight, release-ready master files.",
  },
  platform_target: {
    term: "Platform target profile (Spotify, SoundCloud, Apple …)",
    short: "Configurable practical targets for loudness (LUFS), ceiling (dBTP), sample rate and bit depth.",
    detail:
      "Not a rigid rule but documented experience: Spotify/YouTube normalise around −14 LUFS, Apple Music around −16 LUFS, SoundCloud and clubs play unnormalised and punchier.",
  },
  pro_extension: {
    term: "Pro extension (master · analyse · control)",
    short: "Professional audio workshop with a complete DSP mastering chain, spectral analysis, reference matching and QA.",
    detail: "Takes over any track, 432 Hz tuning and sound scene loaded in party mode without interruption.",
  },
  master_control: {
    term: "Master control (central control)",
    short: "Unified control for playback, tuning (432/440/442/custom Hz), master FX and party-safe – synchronised in party and Pro.",
    detail: "Changes the shared audio bus directly and with few artefacts, without duplicate audio graphs.",
  },
  one_click_improve: {
    term: "One-click workflow: “make the sound better”",
    short: "Analyses the track, detects real problems, applies rule-based DSP as a preview and offers loudness-matched A/B.",
    detail: "You hear original vs. improved at equal loudness and decide yourself whether to accept or continue in Pro mode.",
  },
  master_versions: {
    term: "Master versions (history & A/B)",
    short: "Stores every mastering run with platform, concert pitch, profile, LUFS, true peak and QA status.",
    detail: "Compare e.g. a Spotify 440 Hz master against a SoundCloud 432 Hz master at matched loudness with ease.",
  },
  sleep_timer: {
    term: "Sleep timer",
    short: "Stops playback after a chosen number of minutes with a gentle fade-out.",
    detail: "Ideal for evening playlists, ambient sets or binaural/isochronic sessions.",
  },
  sample_rate: {
    term: "Sample rate",
    short: "Number of audio samples per second in Hz (e.g. 44,100 Hz = CD, 48,000 Hz = video/streaming).",
    detail: "The highest representable frequency is half the sample rate (Nyquist frequency).",
  },
  bit_depth: {
    term: "Bit depth (PCM / float)",
    short: "Resolution of each sample: 16-bit ≈ 96 dB dynamic range, 24-bit ≈ 144 dB, 32-bit float nearly overload-proof.",
    detail: "Internally Indieaner works in 32-bit float throughout. Quantisation happens only on PCM export.",
  },
  dither: {
    term: "TPDF dither",
    short: "Minimal triangular noise (±1 LSB) that prevents quantisation distortion when reducing to 16/24-bit.",
    detail: "Applied only when the bit depth is actually reduced (float → PCM), never for 32-bit float export.",
  },
  resampling: {
    term: "Resampling (sample-rate conversion)",
    short: "Conversion of a signal to another sample rate with an anti-alias low-pass filter.",
    detail: "Prevents high-frequency mirror images (aliasing).",
  },
  qa: {
    term: "QA (post-render quality control)",
    short: "Automatic re-measurement of the finished master for true peak, clipping, LUFS, DC offset and phase.",
    detail: "Status PASS / WARNING / FAIL is based exclusively on actually measured values.",
  },
  rule_engine: {
    term: "Rule-based decision engine",
    short: "Deterministic rule set with IDs, priorities and limits – completely without AI.",
    detail: "Every decision can be verified in the log against concrete measurements and overridden manually.",
  },
  pwa_offline: {
    term: "Local-first PWA (offline operation)",
    short: "Installable web app that runs entirely in the browser – no cloud, no upload.",
    detail: "The service worker caches the app shell, IndexedDB stores projects locally on your device.",
  },
  signal_flow: {
    term: "Interactive signal flow (processing chain)",
    short: "Step-by-step view of the exact audio path from import through analysis and DSP to the QA export.",
    detail:
      "Every node shows its real status, measurement or parameter values and allows direct access with no hidden black-box steps.",
  },
  master_intensity: {
    term: "Mastering intensity (0–100 %)",
    short: "Continuously scales the intervention depth of the selected tonal profile relative to a neutral setting.",
    detail:
      "Interpolates EQ gains, compressor threshold/ratio/makeup, stereo width and limiter drive continuously between 0 % and 100 %.",
  },
  help_level: {
    term: "Explanation level (beginner · advanced · engineering)",
    short: "Controls the technical depth of all tooltips and help texts across the studio.",
    detail:
      "Beginner explains vividly without jargon; advanced shows mixing/mastering practice; engineering delivers maths, standards and DSP formulas.",
  },
  learning_mode: {
    term: "Interactive learning mode (guided studio tour)",
    short: "Step-by-step, non-destructive tour through EQ, compressor, true peak, phase, LUFS and signal flow.",
    detail: "Links knowledge directly to the real displays and controls without unintentionally changing your audio work.",
  },
  reduced_motion: {
    term: "Motion mode (reduced motion)",
    short: "Reduces or disables background, transition and pulse animations for calm, resource-friendly work.",
    detail: "Automatically respects the system setting prefers-reduced-motion and can be toggled manually at any time.",
  },
  bpm: {
    term: "BPM (beats per minute)",
    short: "Estimated musical tempo in quarter-note beats per minute.",
    detail:
      "Derived from spectral-flux onsets, autocorrelation and beat-grid consistency. Double or half tempo is reported as candidate values.",
  },
  onset: {
    term: "Onset (note attack / impulse)",
    short: "Moment at which a new note or drum impulse starts.",
    detail:
      "Onset density (onsets/s) shows how percussive or sustained a piece is and informs the mastering rules.",
  },
  chroma: {
    term: "Chroma vector (HPCP)",
    short: "Energy distribution across the 12 semitones of an octave (C to B), independent of octave register.",
    detail: "Basis for algorithmic key and chord estimation.",
  },
  krumhansl: {
    term: "Krumhansl-Schmuckler key profile",
    short: "Psychometric reference profiles (1990) for all 24 major and minor keys.",
    detail:
      "By correlating the chroma vector against all 24 rotations, the most probable key is estimated including a confidence value.",
  },
  ssm: {
    term: "Self-similarity matrix (SSM)",
    short: "Similarity map of the song with itself over time.",
    detail: "Bright diagonals parallel to the main diagonal show exactly recurring passages (e.g. verse/chorus).",
  },
  novelty: {
    term: "Novelty segmentation",
    short: "Detects structural turning points in the song from abrupt feature changes.",
    detail: "Splits the track objectively into neutral sections (A, B, C …) instead of blindly claiming a chorus.",
  },
  creative_mode: {
    term: "Creative mode (loops · keyboard · rhythm · playground)",
    short: "Creative play and production area on the same audio engine and the same A4 concert pitch.",
    detail:
      "Contains a 4-slot loop station (microphone or master mix), a polyphonic keyboard with Web MIDI support, a rhythm trainer, the musical challenge (1–4 players) and the frequency playground.",
  },
  loop_station: {
    term: "4-slot live loop station",
    short: "Beat-quantised loop recording (1, 2 or 4 bars) via microphone or straight from the internal synth/master mix.",
    detail:
      "With overdub, mute, volume, undo, 24-bit WAV export and direct transfer into the DJ library or the mastering studio.",
  },
  musical_challenge: {
    term: "Musical challenge (call & response)",
    short:
      "Playful ear and melody training for 1–4 players: MUSCAL plays a short melody in the chosen scale, you play it back.",
    detail: "Extends the length automatically each level and awards points for pitch and hit rate.",
  },
  bpm_confidence: {
    term: "Tempo regularity & BPM confidence",
    short: "Reliability measure of the automatic tempo and beat-grid detection (0–100 %).",
    detail:
      "Combines the autocorrelation strength of the onset envelope with the hit rate on the estimated quarter-note grid.",
  },
  chord_estimation: {
    term: "Chord estimation (chroma template matching)",
    short: "Bar-by-bar estimation of major and minor triads including a second candidate and confidence.",
    detail:
      "Compares the 12-step chroma vector against 24 harmonic reference templates using Pearson correlation (no AI).",
  },
  concert_pitch: {
    term: "Concert pitch A4",
    short: "Reference frequency of the A above middle C (standard ISO 16 = 440.00 Hz).",
    detail:
      "All other notes of equal temperament derive from it via f(n) = A4 · 2^((n−69)/12). Indieaner measures the actual concert pitch of every track to ±0.1 Hz.",
    example: "432 Hz lies exactly −31.77 cents below 440 Hz (factor 432/440 = 0.981818…).",
  },
  fundamental: {
    term: "Fundamental (fundamental frequency)",
    short: "Lowest dominant partial frequency of a sound, i.e. the tonal basis of the piece.",
    detail:
      "High-resolution FFT with parabolic peak interpolation allows precise determination of the fundamental and its exact frequency deviation.",
  },
  cent: {
    term: "Cent (ct)",
    short: "Fine measure for pitch intervals: 100 cents = 1 semitone, 1200 cents = 1 octave.",
    detail:
      "Formula: cents = 1200 · log₂(f_target / f_actual). The human ear distinguishes roughly 5–10 cents in the mid range.",
  },
  tuning_432: {
    term: "432 Hz tuning (Verdi / natural tuning)",
    short: "Alternative concert-pitch reference with A4 = 432 Hz (−31.77 cents versus 440 Hz).",
    detail:
      "Corresponds to a mathematical factor of exactly 432/440 = 54/55 ≈ 0.98181818. Often perceived as slightly warmer and more relaxed; mathematically an exact transposition.",
  },
  tuning_528: {
    term: "C5 = 528 Hz (A4 ≈ 443.99 Hz / 444 Hz)",
    short: "Tuning in which the C two octaves above middle C sits exactly at 528 Hz.",
    detail:
      "In equal temperament C5 = 528 Hz corresponds to a concert pitch A4 = 528 · 2^(−3/12) ≈ 443.994 Hz (+15.65 cents above 440 Hz).",
  },
  varispeed_sinc: {
    term: "Vari-speed (windowed-sinc resampling)",
    short: "Mathematically purest retuning without phase artefacts (like a tape machine).",
    detail:
      "Uses a 64-tap Blackman-Harris sinc filter with an exact frequency ratio. At 440 → 432 Hz the tempo changes only minimally (−1.82 %), but transient and phase purity stay at 100 %.",
  },
  tempo_lock_wsola: {
    term: "Tempo lock (WSOLA + sinc pitch shift)",
    short: "Changes the pitch exactly to the target frequency while keeping the tempo (BPM) unchanged.",
    detail:
      "Combines waveform-similarity overlap-add (WSOLA with correlation locking) with windowed-sinc resampling. Ideal when BPM or sync must stay exactly the same.",
  },
  live_432: {
    term: "Live 432 Hz playback",
    short: "Retunes any track in your music library to 432 Hz (or your preferred Hz) instantly during playback.",
    detail:
      "Uses the exact ratio target Hz / measured actual concert pitch A4 directly in the Web Audio resampler – with no waiting time.",
  },
  binaural: {
    term: "Binaural beats",
    short: "Two slightly different frequencies on the left and right ear create a perceived beat.",
    detail:
      "Example: 216 Hz left, 222 Hz right → the brain processes the 6 Hz difference (theta). Works only with headphones! Note: it lowers stereo correlation.",
  },
  isochronic: {
    term: "Isochronic tones (“Krone beats”)",
    short: "A single tone is faded in and out evenly in an exact rhythm (e.g. 10 Hz).",
    detail:
      "The clear amplitude impulses are easily perceived and, unlike binaural beats, fully effective on speakers and in mono.",
  },
  hemisync: {
    term: "Hemi-Sync / multi-layer composition",
    short: "Simultaneous layering of several harmonic binaural, isochronic and noise layers.",
    detail:
      "Inspired by the Monroe principle and the open-source sequencer SBaGen: several consonant carrier frequencies + frequency ramps + gentle pink/brown noise blend organically with music.",
  },
  carrier_freq: {
    term: "Carrier frequency",
    short: "Audible fundamental of the sine tone (optimum 100–320 Hz for binaural perception).",
    detail:
      "Can be coupled harmonically to the detected key and concert pitch of the track so that no dissonance arises.",
  },
  beat_freq: {
    term: "Beat / pulse frequency (beat Hz)",
    short: "Frequency difference or pulse rate in Hz (delta 0.5–4 · theta 4–8 · alpha 8–12 · beta 12–30 · gamma 40 Hz).",
    detail: "Start and end frequency allow gentle ramps across the whole track duration.",
  },
  duty_cycle: {
    term: "Duty cycle",
    short: "Share of the “on” phase within an isochronic pulse (e.g. 50 % = half on, half off).",
    detail: "Shorter values (30–40 %) feel sharper/more percussive; 50 % is balanced; > 60 % softer.",
  },
  pink_brown_noise: {
    term: "Pink / brown noise",
    short: "Warm, nature-like noise colours (−3 dB or −6 dB per octave).",
    detail: "Sounds like soft rain or surf and embeds binaural/isochronic tones pleasantly.",
  },
  frequency_playground: {
    term: "Frequency playground",
    short:
      "Experimental real-time synthesiser for waveforms, subharmonics, overtones, LFOs, isochronic AM and resonance sweeps.",
    detail:
      "Strictly separates the audible carrier frequency (e.g. 216/432 Hz) from the modulation frequency (e.g. 8 Hz amplitude pulse).",
  },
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
