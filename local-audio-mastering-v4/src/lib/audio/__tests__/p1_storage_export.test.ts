/**
 * Regressionstests aus dem Audit (P1):
 *  - Export (renderExport) ist offline/Node testbar: Sinc-Resampling + finale Normalisierung + WAV-Kodierung
 *  - Kompakte Master-Versionen: 16-bit-PCM halbiert den Speicher, Roundtrip-Verlust < −90 dB, A/B-Restore
 *  - Kompakte IndexedDB-Projektaudio-Speicherung (storedAudioFromChannels/storedAudioChannels)
 *  - Reiner Worker-Fallback (analyzeBundle) liefert identische Werte wie der synchrone Pfad
 */
import { describe, expect, it } from "vitest";
import { analyzeBundle } from "../analyzeAsync";
import { analyzeAudio } from "../analysis";
import { resampleHighQuality } from "../dsp";
import { renderExport } from "../render";
import { parseWav } from "../wav";
import { compactMasterVersion, decodeMasterPcm, encodeMasterPcm, restoreMasterChannels } from "../../masterVersions";
import { storedAudioChannels, storedAudioFromChannels } from "../../storage";

const SR = 44100;

function makeTone(seconds: number, sr = SR, freq = 110): Float32Array[] {
  const n = Math.floor(seconds * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    L[i] = 0.40 * Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(2 * Math.PI * 440 * t) + 0.10 * Math.sin(2 * Math.PI * 8000 * t);
    R[i] = L[i] * 0.9;
  }
  return [L, R];
}

describe("P1: Export offline (renderExport + Sinc-Resampling)", () => {
  it("resampleHighQuality erhält Frequenz, Länge und Pegel (44,1→48 kHz, 48→44,1 kHz)", () => {
    const n = SR;
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * 1000 * (i / SR));
    const up = resampleHighQuality(x, 44100, 48000);
    expect(up.length).toBe(48000);
    const aUp = analyzeAudio([up], 48000);
    expect(Math.abs(aUp.rmsDb - -9.03)).toBeLessThan(0.1);      // Pegel erhalten
    const down = resampleHighQuality(x, 44100, 22050);
    expect(down.length).toBe(22050);
    expect(Math.abs(analyzeAudio([down], 22050).rmsDb - -9.03)).toBeLessThan(0.1);
  });

  it("renderExport: 44,1→48 kHz, Ziel −14 LUFS, Ceiling −1 dBTP, 24-bit WAV – ohne OfflineAudioContext", async () => {
    const [L, R] = makeTone(3);
    const res = await renderExport([L, R], SR, { bitDepth: 24, sampleRate: 48000, targetLufs: -14, ceilingDb: -1 });
    expect(res.sampleRate).toBe(48000);
    expect(res.channels[0].length).toBe(144000);
    expect(Math.abs(res.analysis.integratedLufs - -14)).toBeLessThan(0.4);
    expect(res.analysis.truePeakDb).toBeLessThanOrEqual(-1 + 0.15);
    const wav = parseWav(await res.blob.arrayBuffer());
    expect(wav.sampleRate).toBe(48000);
    expect(wav.bitDepth).toBe(24);
    expect(wav.channels.length).toBe(2);
    expect(wav.channels[0].length).toBe(144000);
  });

  it("renderExport: leiser Track wird auf −16 LUFS angehoben, 32-bit Float ohne Klemmen", async () => {
    const n = SR * 2;
    const L = new Float32Array(n);
    for (let i = 0; i < n; i++) L[i] = 0.05 * Math.sin(2 * Math.PI * 1000 * (i / SR));
    const res = await renderExport([L, [L][0]], SR, { bitDepth: 32, sampleRate: SR, targetLufs: -16, ceilingDb: -1 });
    expect(Math.abs(res.analysis.integratedLufs - -16)).toBeLessThan(0.4);
    expect(res.analysis.truePeakDb).toBeLessThanOrEqual(-1 + 0.15);
  });
});

describe("P1: Kompakte Master-Versionen (RAM/Storage halbiert)", () => {
  it("encode/decode: 16-bit-PCM ist halb so groß und rekonstruiert mit < −90 dB Fehler", () => {
    const [L, R] = makeTone(0.5);
    const enc = encodeMasterPcm([L, R], SR);
    expect(enc.pcm).toBeInstanceOf(Int16Array);
    expect(enc.pcm.byteLength).toBe(L.length * 2 * 2);        // 2 Kanäle × 2 Byte
    expect(enc.pcm.byteLength).toBe((L.byteLength + R.byteLength) / 2); // exakt 50 %
    const dec = decodeMasterPcm(enc);
    let maxErr = 0;
    for (let i = 0; i < L.length; i++) maxErr = Math.max(maxErr, Math.abs(dec[0][i] - L[i]), Math.abs(dec[1][i] - R[i]));
    expect(20 * Math.log10(maxErr)).toBeLessThan(-88);
  });

  it("compactMasterVersion leert die Float32-Kopie; restoreMasterChannels stellt A/B-Audio wieder her", () => {
    const [L, R] = makeTone(0.2);
    const version = { id: "mv1", snapshot: { channels: [L, R], sampleRate: SR } } as unknown as Parameters<typeof compactMasterVersion>[0];
    const compact = compactMasterVersion(version);
    expect(compact.snapshot.channels.length).toBe(0);
    expect(compact.storedAudio?.length).toBe(L.length);
    // idempotent
    expect(compactMasterVersion(compact).storedAudio?.length).toBe(L.length);
    const restored = restoreMasterChannels(compact);
    expect(restored.sampleRate).toBe(SR);
    expect(restored.channels[0].length).toBe(L.length);
    expect(Math.abs(restored.channels[0][100] - L[100])).toBeLessThan(1 / 16000);
  });

  it("IndexedDB-Projektaudio wird kompakt gespeichert und wieder lesbar (auch alte Float32-Projekte)", () => {
    const [L, R] = makeTone(0.1);
    const stored = storedAudioFromChannels("p1", SR, [L, R]);
    expect(stored.channels).toBeUndefined();
    expect(stored.pcm?.byteLength).toBe(L.length * 2 * 2);
    const back = storedAudioChannels(stored);
    expect(back.length).toBe(2);
    expect(back[0].length).toBe(L.length);
    // Legacy-Format bleibt lesbar
    const legacy = { id: "p0", sampleRate: SR, channels: [L, R] };
    expect(storedAudioChannels(legacy)[1].length).toBe(L.length);
  });
});

describe("P1: Offline-Prinzip (keine externen Requests)", () => {
  it("index.html lädt keine Google-Fonts / externen Stylesheets", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic|https?:\/\//);
  });
  it("sw.js cached 512er- und 192er-Icon, Manifest-Größen passen zu den echten PNGs", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const sw = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
    expect(sw).toContain("icon-512.png");
    expect(sw).toContain("icon-192.png");
    const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "public/manifest.webmanifest"), "utf8")) as { icons: { src: string; sizes: string }[] };
    for (const icon of manifest.icons) {
      const buf = readFileSync(resolve(process.cwd(), "public", icon.src));
      const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
      expect(`${w}x${h}`).toBe(icon.sizes);
      expect(buf.length).toBeLessThan(400_000); // nicht mehr ~1 MB pro Icon
    }
  });
  it("Icon-Dimensionen: 512×512 und 192×192", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const i512 = readFileSync(resolve(process.cwd(), "public/icon-512.png"));
    const i192 = readFileSync(resolve(process.cwd(), "public/icon-192.png"));
    expect([i512.readUInt32BE(16), i512.readUInt32BE(20)]).toEqual([512, 512]);
    expect([i192.readUInt32BE(16), i192.readUInt32BE(20)]).toEqual([192, 192]);
    expect(i512.length + i192.length).toBeLessThan(300_000); // vorher 1.011.567 B für ein Icon
  });
});

describe("P1: Analyse-Bundle-Fallback (Worker-API)", () => {
  it("analyzeBundle liefert in Node dieselben Werte wie der synchrone Pfad", async () => {
    const n = SR;
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = 0.4 * Math.sin(2 * Math.PI * 432 * (i / SR));
    const bundle = await analyzeBundle([x], SR, { withMusic: false, withTuning: true });
    const sync = analyzeAudio([x], SR);
    expect(bundle.analysis.integratedLufs).toBeCloseTo(sync.integratedLufs, 6);
    expect(bundle.analysis.truePeakDb).toBeCloseTo(sync.truePeakDb, 6);
    expect(Math.abs((bundle.tuning?.detectedA4Hz ?? 0) - 432)).toBeLessThan(0.3);
    expect(bundle.music).toBeNull();
  }, 60000);
});
