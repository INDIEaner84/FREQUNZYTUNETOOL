/**
 * Englische Kategorie-Standardtexte für die Hilfe-Ebenen. Sie greifen für alle
 * Glossareinträge, die keine eigene Engineering-Spezifikation haben.
 */
import type { HelpMetaEn } from "./contentTypes";

export const HELP_CATEGORY_EN: Record<string, { engPrefix: string; meta: HelpMetaEn }> = {
  "Pegel & Loudness": {
    engPrefix:
      "Deterministic level/energy measurement in 32-bit IEEE-754 float per ITU-R BS.1770-4 / EBU R128.",
    meta: {
      unit: "dB / LUFS",
      range: "−120 to 0 dBFS",
      impact: "Affects gain staging, headroom and perceived loudness.",
      useCase: "Level control on import, during mastering and in the A/B comparison.",
      risks: "Misjudging it leads to clipping or a quiet export.",
      relations: "Linked to input/output gain, limiter and QA.",
    },
  },
  "Frequenz & EQ": {
    engPrefix:
      "Spectral or IIR biquad signal processing (4096-point Hann FFT or RBJ transposed direct form II).",
    meta: {
      unit: "Hz / dB",
      range: "20 Hz to 20 kHz",
      impact: "Determines timbre, presence and tonal balance.",
      useCase: "Spectral analysis and targeted frequency correction.",
      risks: "Excessive boosts create resonances and cost headroom.",
      relations: "Interacts with the spectrum analyser and the bus compressor.",
    },
  },
  Dynamik: {
    engPrefix:
      "Non-linear envelope signal processing at sample level without lookahead artefacts or NaN states.",
    meta: {
      unit: "dB / ms",
      range: "Dynamic range 0–24 dB",
      impact: "Shapes transients, density and peak limiting.",
      useCase: "Control of micro and macro dynamics in mastering and live operation.",
      risks: "Over-processing causes pumping or flat transients.",
      relations: "Combines compressor, transient stage, limiter and party-safe.",
    },
  },
  "Stereo & Phase": {
    engPrefix: "Two-channel phase, correlation and mid/side vector analysis L/R ↔ M/S.",
    meta: {
      unit: "dB / correlation r",
      range: "r ∈ [−1, +1] · width 0–150 %",
      impact: "Controls spaciousness, phantom centre and mono compatibility.",
      useCase: "Checking and finely dosing the stereo image.",
      risks: "A negative phase relationship causes cancellation in mono.",
      relations: "Monitored by the goniometer, mono check and rule WIDTH-01.",
    },
  },
  "Musik-Intelligenz": {
    engPrefix:
      "Purely algorithmic feature extraction (STFT @ 22.05 kHz, spectral flux, ACF, HPCP chroma, cosine SSM) – no AI.",
    meta: {
      unit: "BPM / confidence %",
      range: "55–200 BPM · 0–100 %",
      impact: "Provides musical context for structure, harmony and mastering rules.",
      useCase: "Tempo, key, chord and section overview.",
      risks: "Algorithmic estimate – mind the confidence on atonal or rubato material.",
      relations: "Feeds rules DYN-02/DYN-03 and Camelot DJ mixing.",
    },
  },
  "Tuning & 432 Hz": {
    engPrefix:
      "16384-point FFT with parabolic log-peak interpolation; resampling via 64-tap Blackman-Harris sinc or stereo WSOLA.",
    meta: {
      unit: "Hz / cents (ct)",
      range: "380.00–480.00 Hz (±150 ct)",
      impact: "Changes exactly the concert-pitch reference A4 with full phase purity.",
      useCase: "Retuning between 440 Hz, 432 Hz, 443.99 Hz (528 Hz C) or custom.",
      risks: "Vari-speed slightly changes duration (−1.82 % at 432 Hz); tempo lock keeps BPM exact.",
      relations: "Separate from sample rate; re-measured in QA-TUNE.",
    },
  },
  "Binaural & Isochron": {
    engPrefix:
      "Phase-continuous dual-oscillator synthesis or raised-cosine/trapezoidal amplitude modulation in 32-bit float.",
    meta: {
      unit: "Hz / dB",
      range: "Carrier 60–600 Hz · beat 0.5–45 Hz",
      impact: "Creates psychoacoustic beating or rhythmic amplitude pulses.",
      useCase: "Focus, relaxation or sound-experiment layers (solo or inside a track).",
      risks: "Binaural beats lower L/R correlation and require headphones; isochronic is 100 % mono-stable.",
      relations: "Can be coupled harmonically to the MICA key and A4 concert pitch.",
    },
  },
  "DJ-Mix & Übergänge": {
    engPrefix:
      "Deterministic Web Audio dual-deck and offline crossfade DSP (equal-power cos/sin, 220 Hz LR split, biquad sweeps).",
    meta: {
      unit: "Seconds / BPM / Camelot",
      range: "Transition 1–24 s · 1A–12B",
      impact: "Shapes seamless live and offline transitions between tracks.",
      useCase: "Auto-DJ, assist-DJ, party mixer and complete mixset WAV export.",
      risks: "Large BPM/key jumps require echo-out, filter sweep or vinyl brake instead of beatmatching.",
      relations: "Uses MICA BPM, Camelot distance, silence trim and party-safe.",
    },
  },
  "Export & Technik": {
    engPrefix:
      "Deterministic local-first pipeline (PCM/IEEE float WAV codec, TPDF dither ±1 LSB, IndexedDB and service worker).",
    meta: {
      unit: "Hz / bit",
      range: "44.1–96 kHz · 16/24-bit PCM and 32-bit float",
      impact: "Secures lossless output quality, transparency and offline availability.",
      useCase: "Platform-appropriate master export, project management and accessible operation.",
      risks: "Enable dither only for PCM reduction (16/24-bit) – it is controlled automatically.",
      relations: "Final step of the chain after passing post-render QA.",
    },
  },
};
