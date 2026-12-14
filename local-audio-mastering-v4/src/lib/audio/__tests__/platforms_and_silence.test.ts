/**
 * Tests für Plattform-Mastering-Profile (Spotify, SoundCloud, Apple Music …),
 * Playback-Normalisierungs-Prognose und deterministisches Auto-Silence-Trim.
 */
import { describe, expect, it } from "vitest";
import {
  detectSilenceBounds, estimatePlatformPlayback, getPlatformPreset,
  PLATFORM_PRESETS, trimSilenceChannels,
} from "../platforms";

const SR = 44100;

describe("Plattform-Mastering-Profile & Playback-Prognose", () => {
  it("enthält Spotify, SoundCloud, Apple Music, YouTube, Tidal, Club, CD, Podcast, Vinyl & Custom", () => {
    const ids = PLATFORM_PRESETS.map((p) => p.id);
    for (const req of ["spotify", "soundcloud", "apple", "youtube", "tidal", "club", "cd", "podcast", "vinyl", "custom"]) {
      expect(ids).toContain(req);
    }
  });

  it("Spotify (−14 LUFS) erkennt zu lautes Master (−9 LUFS) → −5 dB Absenkungs-Prognose", () => {
    const sp = getPlatformPreset("spotify");
    const res = estimatePlatformPlayback(-9.0, -1.1, sp);
    expect(res.playbackGainDb).toBeCloseTo(-5.0, 2);
    expect(res.truePeakOk).toBe(true);
  });

  it("SoundCloud normalisiert nicht → 0 dB Eingriff und warnt bei True Peak > −1,0 dBTP", () => {
    const sc = getPlatformPreset("soundcloud");
    const ok = estimatePlatformPlayback(-10.0, -1.0, sc);
    expect(ok.playbackGainDb).toBe(0);
    expect(ok.truePeakOk).toBe(true);

    const hot = estimatePlatformPlayback(-9.0, -0.2, sc);
    expect(hot.truePeakOk).toBe(false);
  });

  it("YouTube senkt lautere Tracks ab, hebt leisere Tracks aber nicht an", () => {
    const yt = getPlatformPreset("youtube");
    expect(estimatePlatformPlayback(-18.0, -1.5, yt).playbackGainDb).toBe(0);
    expect(estimatePlatformPlayback(-10.0, -1.2, yt).playbackGainDb).toBeCloseTo(-4.0, 2);
  });
});

describe("Auto-Silence-Trim (−50 dBFS)", () => {
  it("erkennt 1,5 s Stille am Intro und 2,0 s am Outro und trimmt exakt mit Mikro-Fade", () => {
    const intro = Math.round(1.5 * SR);
    const body = Math.round(2.0 * SR);
    const outro = Math.round(2.0 * SR);
    const total = intro + body + outro;
    const L = new Float32Array(total);
    const R = new Float32Array(total);
    for (let i = 0; i < body; i++) {
      const s = 0.4 * Math.sin(2 * Math.PI * 440 * (i / SR));
      L[intro + i] = s;
      R[intro + i] = s;
    }
    const bounds = detectSilenceBounds([L, R], SR, -50, 40);
    expect(Math.abs(bounds.trimmedStartSec - 1.46)).toBeLessThan(0.06);
    expect(Math.abs(bounds.trimmedEndSec - 1.96)).toBeLessThan(0.06);

    const trimmed = trimSilenceChannels([L, R], bounds, SR);
    expect(trimmed[0].length).toBeGreaterThan(body);
    expect(trimmed[0].length).toBeLessThan(body + Math.round(0.15 * SR));
    // Anfang und Ende knackfrei bei ≈ 0
    expect(Math.abs(trimmed[0][0])).toBeLessThan(1e-4);
    expect(Math.abs(trimmed[0][trimmed[0].length - 1])).toBeLessThan(1e-4);
  });

  it("lässt ein reines Stille-Signal ohne Absturz unverändert", () => {
    const z = new Float32Array(SR);
    const b = detectSilenceBounds([z], SR);
    expect(b.startSample).toBe(0);
    expect(b.endSample).toBe(SR);
    const t = trimSilenceChannels([z], b, SR);
    expect(t[0].length).toBe(SR);
  });
});
