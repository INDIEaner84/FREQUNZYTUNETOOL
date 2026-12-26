/**
 * Tests für den optionalen MP3-Export (`src/lib/audio/mp3.ts`).
 *
 * Der LAME-Encoder liegt bewusst NICHT im Repo (LGPL). Die Tests prüfen
 * deshalb zweierlei:
 *  1. die lizenzfreie Logik (Samplerate-Zuordnung, Int16-Konvertierung,
 *     klare Fehlermeldungen bei fehlendem Encoder),
 *  2. falls der Encoder lokal vorliegt (`node tools/fetch-lame.mjs`), einen
 *     echten Encode-Lauf inkl. MPEG-Frame-Sync und Bitraten-Plausibilität.
 */
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MP3_DEFAULT_BITRATE,
  detectMp3Encoder,
  encodeMp3Async,
  estimateBitrateKbps,
  resolveMp3SampleRate,
  toInt16,
} from "../mp3";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const VENDOR_PRESENT = existsSync(join(ROOT, "public", "vendor", "lame.min.js"));

const sine = (f: number, sec: number, sr: number, amp = 0.7) => {
  const n = Math.round(sec * sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * f * i) / sr);
  return out;
};

describe("MP3-Export (optional, LGPL-Opt-in)", () => {
  it("ordnet Sampleraten den MPEG-Standards zu", () => {
    expect(resolveMp3SampleRate(44100)).toBe(44100);
    expect(resolveMp3SampleRate(48000)).toBe(48000);
    expect(resolveMp3SampleRate(96000)).toBe(48000); // Hi-Res → 48 kHz
    expect(resolveMp3SampleRate(88200)).toBe(48000);
    expect(resolveMp3SampleRate(37800)).toBe(44100);
    expect(resolveMp3SampleRate(22050)).toBe(22050);
  });

  it("konvertiert Float auf Int16 inklusive Clipping", () => {
    const src = Float32Array.from([0, 1, -1, 0.5, -0.5, 2, -2, 1 / 32767]);
    const out = toInt16(src);
    expect(out[0]).toBe(0);
    expect(out[1]).toBe(32767);
    expect(out[2]).toBe(-32767);
    expect(out[3]).toBe(16384);
    expect(out[4]).toBe(-16383); // Math.round rundet −0,5 auf
    expect(out[5]).toBe(32767); // Clipping oben
    expect(out[6]).toBe(-32767); // Clipping unten (Rundung auf 32767 skaliert)
    expect(out.length).toBe(src.length);
  });

  it("berechnet die Bitrate aus Dateigröße und Dauer", () => {
    // 320 kbit/s × 2 s = 80 kB
    expect(estimateBitrateKbps(80000, 2)).toBe(320);
    expect(estimateBitrateKbps(0, 0)).toBe(0);
  });

  it("lehnt mehr als zwei Kanäle mit klarer Meldung ab", async () => {
    const c = sine(440, 0.01, 44100);
    await expect(encodeMp3Async([c, c, c], 44100)).rejects.toThrow(/Mono|Stereo/);
  });

  it("meldet fehlenden Encoder verständlich (LGPL-Datei nicht installiert)", async () => {
    // Bewusst gegen eine nicht existierende Datei prüfen: der Hinweis auf das
    // Opt-in-Skript muss in *jedem* Fehlerfall kommen, unabhängig davon, ob der
    // Encoder lokal installiert ist.
    const availability = await detectMp3Encoder("file:///definitely/not/here/lame.min.js");
    expect(availability.available).toBe(false);
    if (!availability.available) expect(availability.reason).toMatch(/fetch-lame/);
    if (VENDOR_PRESENT) return; // lokal installiert → der Aufruf gelingt, Fehlerpfad nicht prüfbar
    await expect(encodeMp3Async([sine(440, 0.01, 44100)], 44100)).rejects.toThrow(
      /Cannot find|not found|find module|ERR_MODULE|fetch-lame/i,
    );
  });

  it("erzeugt bei installiertem Encoder ein gültiges MPEG-Layer-III-File", async () => {
    if (!VENDOR_PRESENT) return;

    const sr = 44100;
    const seconds = 1;
    const stereo = [sine(440, seconds, sr), sine(660, seconds, sr, 0.4)];
    const bytes = await encodeMp3Async(stereo, sr, {}, () => {});
    expect(bytes.length).toBeGreaterThan(0);

    // MPEG-Frame-Sync (11 Einsen) am Dateianfang
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1] & 0xe0).toBe(0xe0);

    // 320 kbit/s ± Encoder-Padding
    const kbps = estimateBitrateKbps(bytes.length, seconds);
    expect(kbps).toBeGreaterThan(MP3_DEFAULT_BITRATE * 0.85);
    expect(kbps).toBeLessThan(MP3_DEFAULT_BITRATE * 1.25);
  });

  it("verweigert nicht unterstützte Sampleraten statt still zu verstümmeln", async () => {
    if (!VENDOR_PRESENT) return;
    await expect(encodeMp3Async([sine(440, 0.01, 96000)], 96000)).rejects.toThrow(/96 Hz|Hz nicht|resampeln/i);
  });
});
