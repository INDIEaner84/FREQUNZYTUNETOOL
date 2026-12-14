/**
 * ScenePresetEngine – Dokumentierte Klang-Szenen für Party Mode & Pro Extension.
 * Keine KI, keine willkürlichen Zufallswerte: Jede Szene definiert exakt
 * dokumentierte Master-FX-, Raum-, Sättigungs- und Tuning-Parameter sowie
 * eine transparente Beschreibung, Bypass-Unterstützung und Neutral-Rücksetzung.
 */
import type { ProfileId } from "./rules";

export type SceneId = "neutral" | "deep_atmosphere" | "club_energy" | "frequency_lab" | "warm_analog";

export interface MasterFxParams {
  bassDb: number;         // Low-Shelf @ 140 Hz (-12 .. +12 dB)
  midDb: number;          // Bell @ 1000 Hz (-12 .. +12 dB)
  highDb: number;         // High-Shelf @ 7500 Hz (-12 .. +12 dB)
  /** Bipolar Master Filter: -1 (LP 260 Hz) .. 0 (Neutral) .. +1 (HP 5000 Hz) */
  filter: number;
  warmth: number;         // Harmonische Sättigung (0 .. 1)
  reverbMix: number;      // Raum-Send (0 .. 0.65)
  echoMix: number;        // Stereo-Echo-Send (0 .. 0.55)
  stereoWidth: number;    // 0.6 .. 1.35 (konservativ begrenzt)
}

export interface SoundScene {
  id: SceneId;
  name: string;
  tagline: string;
  accent: "amber" | "teal" | "blue" | "grn";
  description: string;
  fx: MasterFxParams;
  /** Optional vorgeschlagene Kammerton-Referenz (null = unverändert) */
  suggestedTuningHz: number | null;
  /** Passendes Pro-Mastering-Profil für konsistente Übernahme */
  proProfile: Exclude<ProfileId, "custom">;
  proIntensity: number;
  documentedSummary: string[];
}

export const NEUTRAL_FX: MasterFxParams = {
  bassDb: 0,
  midDb: 0,
  highDb: 0,
  filter: 0,
  warmth: 0,
  reverbMix: 0,
  echoMix: 0,
  stereoWidth: 1.0,
};

export const SOUND_SCENES: SoundScene[] = [
  {
    id: "deep_atmosphere",
    name: "Deep Atmosphere",
    tagline: "Räumlich · Weich · Atmosphärisch",
    accent: "blue",
    description: "Erzeugt eine sanfte, offene Raumtiefe mit seidig abgerundeten Höhen und dezenter Bass-Fülle.",
    fx: {
      bassDb: 1.5,
      midDb: -1.0,
      highDb: -1.5,
      filter: -0.08,
      warmth: 0.12,
      reverbMix: 0.28,
      echoMix: 0.14,
      stereoWidth: 1.15,
    },
    suggestedTuningHz: null,
    proProfile: "warm",
    proIntensity: 60,
    documentedSummary: [
      "Low-Shelf +1,5 dB @ 140 Hz (weiches Fundament)",
      "Mitten −1,0 dB / Höhen −1,5 dB (entspannte Präsenz)",
      "Algorithmischer Stereo-Hall 28 % + dezentes Echo 14 %",
      "Sanfte Stereo-Weite 115 %",
    ],
  },
  {
    id: "club_energy",
    name: "Club Energy",
    tagline: "Druckvoll · Rhythmisch · Präsent",
    accent: "amber",
    description: "Betont Kick-Punch und Transienten-Klarheit für druckvolle Party- und Club-Wiedergabe.",
    fx: {
      bassDb: 3.5,
      midDb: -0.5,
      highDb: 2.2,
      filter: 0,
      warmth: 0.18,
      reverbMix: 0.05,
      echoMix: 0,
      stereoWidth: 1.06,
    },
    suggestedTuningHz: null,
    proProfile: "powerful",
    proIntensity: 85,
    documentedSummary: [
      "Low-Shelf +3,5 dB @ 140 Hz (druckvoller Club-Bass)",
      "High-Shelf +2,2 dB @ 7,5 kHz (klare Hi-Hats & Präsenz)",
      "Subtile harmonische Verdichtung (18 %) bei trockenem Raum",
      "Party-Safe Brickwall-Limiter verhindert Übersteuerung",
    ],
  },
  {
    id: "frequency_lab",
    name: "Frequency Lab",
    tagline: "432 Hz · Transparent · Präzise",
    accent: "teal",
    description: "Aktiviert die 432-Hz-Kammerton-Stimmung bei linearer, unverfärbter Klangübertragung für Frequenz- & Resonanzexperimente.",
    fx: {
      bassDb: 0,
      midDb: 0.5,
      highDb: 0.8,
      filter: 0,
      warmth: 0,
      reverbMix: 0.08,
      echoMix: 0,
      stereoWidth: 1.0,
    },
    suggestedTuningHz: 432.0,
    proProfile: "neutral",
    proIntensity: 50,
    documentedSummary: [
      "Kammerton-Stimmung aktiv auf A4 = 432,00 Hz (−31,77 ct)",
      "Nahezu neutraler Frequenzgang (+0,5 dB Mitten / +0,8 dB Air)",
      "Keine künstliche Sättigung – ideal für saubere Obertöne & LFOs",
      "Kombinierbar mit Frequency Playground & Isochron/Binaural",
    ],
  },
  {
    id: "warm_analog",
    name: "Warm Analog",
    tagline: "Wärme · Sättigung · Harmonische Färbung",
    accent: "grn",
    description: "Emuliert die weiche harmonische Sättigung analoger Band- und Röhrenstufen mit warmer Tiefmitten-Fülle.",
    fx: {
      bassDb: 2.2,
      midDb: 0.8,
      highDb: -1.2,
      filter: -0.05,
      warmth: 0.42,
      reverbMix: 0.12,
      echoMix: 0.06,
      stereoWidth: 1.02,
    },
    suggestedTuningHz: null,
    proProfile: "warm",
    proIntensity: 80,
    documentedSummary: [
      "Soft-Clip tanh-Sättigungskennlinie (42 % analoge Oberton-Wärme)",
      "Low-Shelf +2,2 dB / Mitten +0,8 dB (körperreicher Klang)",
      "Sanfte Höhen-Dämpfung −1,2 dB gegen digitale Schärfe",
      "Dezenter Raumanteil (12 %) für organischen Zusammenhalt",
    ],
  },
];

export function getScenePreset(id: SceneId): SoundScene | null {
  return SOUND_SCENES.find((s) => s.id === id) ?? null;
}

export function clampMasterFx(p: MasterFxParams): MasterFxParams {
  const c = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : 0));
  return {
    bassDb: c(p.bassDb, -12, 12),
    midDb: c(p.midDb, -12, 12),
    highDb: c(p.highDb, -12, 12),
    filter: c(p.filter, -1, 1),
    warmth: c(p.warmth, 0, 1),
    reverbMix: c(p.reverbMix, 0, 0.65),
    echoMix: c(p.echoMix, 0, 0.55),
    stereoWidth: c(p.stereoWidth, 0.5, 1.4),
  };
}
