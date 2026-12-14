/**
 * Mastering-Plattform-Profile (konfigurierbare Praxis-Richtwerte, keine starren Normen),
 * Playback-Normalisierungs-Prognose und deterministische Stille-Erkennung (Auto-Trim).
 */
import type { ProfileId } from "./rules";

export type PlatformId =
  | "spotify"
  | "soundcloud"
  | "soundcloud_dj"
  | "apple"
  | "youtube"
  | "amazon"
  | "tidal"
  | "deezer"
  | "club"
  | "cd"
  | "podcast"
  | "vinyl"
  | "custom";

export interface PlatformPreset {
  id: PlatformId;
  name: string;
  short: string;
  version: string;
  updatedAt: string;
  sourceLabel: string;
  workflowKind: "song" | "dj_mix" | "speech" | "any";
  targetLufs: number;
  ceilingDb: number;
  /** Zusätzliche True-Peak-Empfehlung bei lauten Mastern (> −14 LUFS) */
  loudMasterCeilingDb: number | null;
  sampleRate: "original" | 44100 | 48000 | 96000;
  bitDepth: 16 | 24 | 32;
  normalizes: boolean;
  /** Referenz-Lautheit der Plattform-Wiedergabe (falls normalisiert) */
  playbackRefLufs: number | null;
  recommendedProfile: Exclude<ProfileId, "custom">;
  summary: string;
}

export const PLATFORM_PROFILE_VERSION = "2026.1";

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    id: "spotify",
    name: "Spotify / Streaming",
    short: "Spotify",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "Spotify for Artists Loudness Guide",
    workflowKind: "song",
    targetLufs: -14.0,
    ceilingDb: -1.0,
    loudMasterCeilingDb: -2.0,
    sampleRate: 44100,
    bitDepth: 24,
    normalizes: true,
    playbackRefLufs: -14.0,
    recommendedProfile: "neutral",
    summary: "Referenz ≈ −14 LUFS / ≤ −1,0 dBTP (bei lauteren Mastern > −14 LUFS wird ≤ −2,0 dBTP gegen Codec-Verzerrung empfohlen).",
  },
  {
    id: "soundcloud",
    name: "SoundCloud (Einzelsong)",
    short: "SoundCloud",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "SoundCloud Mastering & Upload Guidelines",
    workflowKind: "song",
    targetLufs: -10.0,
    ceilingDb: -1.0,
    loudMasterCeilingDb: -2.0,
    sampleRate: 44100,
    bitDepth: 24,
    normalizes: false,
    playbackRefLufs: null,
    recommendedProfile: "powerful",
    summary: "Web-Richtwert: −14 LUFS ausgewogen oder druckvoll bis −10 LUFS (bei lauten Mastern ≤ −2,0 dBTP gegen Transcoding-Peaks; für DJ-Mixes separates Profil wählen).",
  },
  {
    id: "soundcloud_dj",
    name: "DJ-Mix Export (SoundCloud / Mixcloud)",
    short: "DJ-Mix",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "DJ-Mix-Mastering-Praxisprofil",
    workflowKind: "dj_mix",
    targetLufs: -14.0,
    ceilingDb: -1.5,
    loudMasterCeilingDb: -2.0,
    sampleRate: 44100,
    bitDepth: 24,
    normalizes: false,
    playbackRefLufs: null,
    recommendedProfile: "neutral",
    summary: "Separates Profil für komplette DJ-Mixsets: bewahrt Übergangs-Dynamik und Makro-Spannungsbogen statt aggressiv plattzulimitieren.",
  },
  {
    id: "apple",
    name: "Apple Music (Sound Check)",
    short: "Apple Music",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "Apple Digital Masters Referenz",
    workflowKind: "song",
    targetLufs: -16.0,
    ceilingDb: -1.0,
    loudMasterCeilingDb: -1.0,
    sampleRate: 48000,
    bitDepth: 24,
    normalizes: true,
    playbackRefLufs: -16.0,
    recommendedProfile: "neutral",
    summary: "Dynamikschonendes Profil (−16 LUFS, 48 kHz / 24-bit, −1,0 dBTP Praxiswert).",
  },
  {
    id: "youtube",
    name: "YouTube / Video",
    short: "YouTube",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "YouTube Audio Normalization Referenz",
    workflowKind: "any",
    targetLufs: -14.0,
    ceilingDb: -1.0,
    loudMasterCeilingDb: -1.5,
    sampleRate: 48000,
    bitDepth: 24,
    normalizes: true,
    playbackRefLufs: -14.0,
    recommendedProfile: "warm",
    summary: "YouTube regelt Material über −14 LUFS ab, hebt leiseres aber nicht an (48 kHz Video-Standard).",
  },
  {
    id: "amazon",
    name: "Amazon Music HD",
    short: "Amazon",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "Amazon Music Loudness Referenz",
    workflowKind: "song",
    targetLufs: -14.0,
    ceilingDb: -2.0,
    loudMasterCeilingDb: -2.0,
    sampleRate: 48000,
    bitDepth: 24,
    normalizes: true,
    playbackRefLufs: -14.0,
    recommendedProfile: "neutral",
    summary: "Referenz ≈ −14 LUFS mit großzügigem True-Peak-Headroom (−2,0 dBTP).",
  },
  {
    id: "tidal",
    name: "Tidal / Hi-Res Lossless",
    short: "Tidal Hi-Res",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "Tidal Album-Normalization Referenz",
    workflowKind: "song",
    targetLufs: -14.0,
    ceilingDb: -1.0,
    loudMasterCeilingDb: -1.5,
    sampleRate: 96000,
    bitDepth: 24,
    normalizes: true,
    playbackRefLufs: -14.0,
    recommendedProfile: "neutral",
    summary: "Hochauflösende 96 kHz / 24-bit Ausgabe für verlustfreies Streaming mit voller Dynamik.",
  },
  {
    id: "deezer",
    name: "Deezer HiFi",
    short: "Deezer",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "Deezer Track-Normalization Referenz",
    workflowKind: "song",
    targetLufs: -15.0,
    ceilingDb: -1.0,
    loudMasterCeilingDb: -1.5,
    sampleRate: 44100,
    bitDepth: 24,
    normalizes: true,
    playbackRefLufs: -15.0,
    recommendedProfile: "neutral",
    summary: "Referenz ≈ −15 LUFS Integrated bei ≤ −1,0 dBTP (konfigurierbarer Richtwert).",
  },
  {
    id: "club",
    name: "Club / DJ / Beatport",
    short: "Club / DJ",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "Club-PA Praxisprofil",
    workflowKind: "song",
    targetLufs: -8.5,
    ceilingDb: -0.5,
    loudMasterCeilingDb: -0.5,
    sampleRate: 44100,
    bitDepth: 24,
    normalizes: false,
    playbackRefLufs: null,
    recommendedProfile: "powerful",
    summary: "Hohe Durchsetzungskraft für Club-PA & Einzeltrack-DJ-Playback (straffes Limiting, −0,5 dBTP).",
  },
  {
    id: "cd",
    name: "CD-Master (Red Book)",
    short: "CD",
    version: "1.0",
    updatedAt: "IEC 60908",
    sourceLabel: "Red Book CD-DA Standard",
    workflowKind: "song",
    targetLufs: -10.0,
    ceilingDb: -0.3,
    loudMasterCeilingDb: -0.3,
    sampleRate: 44100,
    bitDepth: 16,
    normalizes: false,
    playbackRefLufs: null,
    recommendedProfile: "warm",
    summary: "Klassisches CD-Format: exakt 44,1 kHz / 16-bit PCM mit TPDF-Dither.",
  },
  {
    id: "podcast",
    name: "Podcast / Sprache",
    short: "Podcast",
    version: "2026.1",
    updatedAt: "AES TD1008",
    sourceLabel: "AES / Podcast-Loudness-Empfehlung",
    workflowKind: "speech",
    targetLufs: -16.0,
    ceilingDb: -1.5,
    loudMasterCeilingDb: -1.5,
    sampleRate: 44100,
    bitDepth: 16,
    normalizes: true,
    playbackRefLufs: -16.0,
    recommendedProfile: "neutral",
    summary: "Gleichmäßige Sprachverständlichkeit (−16 LUFS Stereo, −1,5 dBTP Codec-Reserve).",
  },
  {
    id: "vinyl",
    name: "Vinyl-Vormaster",
    short: "Vinyl",
    version: "2026.1",
    updatedAt: "2026-03",
    sourceLabel: "Schneidstudio-Praxisprofil",
    workflowKind: "song",
    targetLufs: -13.0,
    ceilingDb: -1.5,
    loudMasterCeilingDb: -1.5,
    sampleRate: 48000,
    bitDepth: 24,
    normalizes: false,
    playbackRefLufs: null,
    recommendedProfile: "warm",
    summary: "Dynamikerhaltendes Vormaster mit hohem Headroom für den Plattenschnitt.",
  },
  {
    id: "custom",
    name: "Eigene Zielwerte (Custom)",
    short: "Custom",
    version: "user",
    updatedAt: "lokal",
    sourceLabel: "Benutzerdefiniert",
    workflowKind: "any",
    targetLufs: -14.0,
    ceilingDb: -1.0,
    loudMasterCeilingDb: null,
    sampleRate: "original",
    bitDepth: 24,
    normalizes: false,
    playbackRefLufs: null,
    recommendedProfile: "neutral",
    summary: "Frei konfigurierbare Zielwerte – vollständig getrennt vom Mastering-Algorithmus.",
  },
];

export function getPlatformPreset(id: PlatformId): PlatformPreset {
  return PLATFORM_PRESETS.find((p) => p.id === id) ?? PLATFORM_PRESETS[0];
}

export interface PlatformCheckResult {
  platformName: string;
  playbackGainDb: number; // negativ = Plattform dreht leiser, 0 = unverändert
  truePeakOk: boolean;
  message: string;
}

/**
 * Schätzt deterministisch, wie die gewählte Plattform das gemessene Master abspielen würde.
 */
export function estimatePlatformPlayback(
  measuredLufs: number,
  measuredTruePeakDb: number,
  platform: PlatformPreset
): PlatformCheckResult {
  const tpOk = measuredTruePeakDb <= platform.ceilingDb + 0.15;
  const loudTpWarn =
    platform.loudMasterCeilingDb !== null &&
    platform.loudMasterCeilingDb < platform.ceilingDb &&
    measuredLufs > -13.0 &&
    measuredTruePeakDb > platform.loudMasterCeilingDb + 0.15
      ? ` Hinweis für laute Master (> −13 LUFS): ${platform.short} empfiehlt ≤ ${platform.loudMasterCeilingDb.toFixed(1)} dBTP gegen Encoder-Peaks.`
      : "";
  if (!platform.normalizes || platform.playbackRefLufs === null) {
    return {
      platformName: platform.name,
      playbackGainDb: 0,
      truePeakOk: tpOk,
      message: (tpOk
        ? `${platform.short}: keine Pflicht-Normalisierung → volle Ausspiel-Lautheit (${measuredLufs.toFixed(1)} LUFS).`
        : `${platform.short}: True Peak (${measuredTruePeakDb.toFixed(2)} dBTP) liegt über Empfehlung (${platform.ceilingDb.toFixed(1)} dBTP).`) + loudTpWarn,
    };
  }
  const diff = platform.playbackRefLufs - measuredLufs;
  // Plattformen wie YouTube drehen nur ab, Spotify/Apple regeln meist nahe Zielwert
  const gainDb = platform.id === "youtube" ? Math.min(0, diff) : diff;
  let message = "";
  if (Math.abs(gainDb) <= 0.8) {
    message = `${platform.short}: optimale Lautheit – praktisch kein Eingriff (${gainDb >= 0 ? "+" : ""}${gainDb.toFixed(1)} dB).`;
  } else if (gainDb < -0.8) {
    message = `${platform.short} regelt voraussichtlich um ${gainDb.toFixed(1)} dB herunter (Referenz ${platform.playbackRefLufs.toFixed(1)} LUFS).`;
  } else {
    message = `${platform.short}: Track ist ${gainDb.toFixed(1)} LU leiser als Ziel (${platform.playbackRefLufs.toFixed(1)} LUFS).`;
  }
  if (!tpOk) {
    message += ` Achtung: True Peak > ${platform.ceilingDb.toFixed(1)} dBTP!`;
  }
  message += loudTpWarn;
  return {
    platformName: platform.name,
    playbackGainDb: gainDb,
    truePeakOk: tpOk,
    message,
  };
}

/* ---------------- Deterministische Stille-Erkennung (Auto-Trim) ---------------- */

export interface SilenceBounds {
  startSample: number;
  endSample: number;
  startSec: number;
  endSec: number;
  trimmedStartSec: number;
  trimmedEndSec: number;
}

/**
 * Findet Beginn und Ende des hörbaren Signals über einen linearen Schwellenwert (Standard −50 dBFS),
 * damit DJ-Übergänge und Master keine toten Pausen am Anfang/Ende enthalten.
 */
export function detectSilenceBounds(
  channels: Float32Array[],
  sampleRate: number,
  thresholdDb = -50,
  padMs = 40
): SilenceBounds {
  const n = channels[0].length;
  const thr = Math.pow(10, thresholdDb / 20);
  const pad = Math.round((padMs / 1000) * sampleRate);

  let first = -1;
  for (let i = 0; i < n; i++) {
    let a = 0;
    for (let ch = 0; ch < channels.length; ch++) {
      const v = Math.abs(channels[ch][i]);
      if (v > a) a = v;
    }
    if (a >= thr) { first = i; break; }
  }
  if (first < 0) {
    return { startSample: 0, endSample: n, startSec: 0, endSec: n / sampleRate, trimmedStartSec: 0, trimmedEndSec: 0 };
  }

  let last = n - 1;
  for (let i = n - 1; i >= first; i--) {
    let a = 0;
    for (let ch = 0; ch < channels.length; ch++) {
      const v = Math.abs(channels[ch][i]);
      if (v > a) a = v;
    }
    if (a >= thr) { last = i; break; }
  }

  const startSample = Math.max(0, first - pad);
  const endSample = Math.min(n, last + pad + 1);
  return {
    startSample,
    endSample,
    startSec: startSample / sampleRate,
    endSec: endSample / sampleRate,
    trimmedStartSec: startSample / sampleRate,
    trimmedEndSec: (n - endSample) / sampleRate,
  };
}

export function trimSilenceChannels(channels: Float32Array[], bounds: SilenceBounds, sampleRate: number): Float32Array[] {
  const len = bounds.endSample - bounds.startSample;
  if (len <= Math.round(sampleRate * 0.2) || (bounds.startSample === 0 && bounds.endSample === channels[0].length)) {
    return channels.map((c) => new Float32Array(c));
  }
  const fade = Math.min(Math.round(sampleRate * 0.015), Math.floor(len / 4));
  return channels.map((c) => {
    const out = new Float32Array(c.subarray(bounds.startSample, bounds.endSample));
    for (let i = 0; i < fade; i++) {
      const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
      out[i] *= w;
      out[len - 1 - i] *= w;
    }
    return out;
  });
}
