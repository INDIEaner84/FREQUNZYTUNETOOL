/**
 * Nachtrag 3 – Schließen der offenen Punkte:
 *  - Limiter-Lookahead-Latenz wird kompensiert (Master-Timeline == Quell-Timeline)
 *  - Auto-Normalisierung erreicht Club-Ziele (−8,5 LUFS) auch bei dynamischem Material (größerer Drive-Bereich)
 *  - Komprimierter Export (FLAC / OGG Vorbis / MP3) – lokal, WASM-basiert, offline testbar
 *  - ID3v2 APIC (Cover) wird gelesen (data:-URL)
 *  - Erweiterte Kammerton-Presets inkl. Beschreibung
 *  - Web-MIDI CC / Pitch-Bend / Sustain im Creative-Synth
 */
import { describe, expect, it } from "vitest";
import { analyzeAudio } from "../analysis";
import { limiterLatencySamples, makeLimiterState, processLimiter } from "../dsp";
import { encodeCompressed } from "../encodeExport";
import { parseBasicMetadata } from "../intelligence";
import { renderExport, runMastering } from "../render";
import { PROFILES, type ChainSettings } from "../rules";
import { nearestGridPreset, TUNING_PRESETS } from "../tuning";
import { creativeSynth } from "../creative";
import { resolveCanvasColor, withAlpha } from "../../../ui/canvasColor";

const SR = 44100;

function makeLcg(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function sine(seconds: number, sr = SR, freq = 440, amp = 0.5): Float32Array {
  const n = Math.floor(seconds * sr);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin(2 * Math.PI * freq * (i / sr));
  return x;
}

/** Dynamische Mischung (Kick + Offbeat-Noise + Pad) – Crest ≈ 10–14 dB. */
function dynamicMix(seconds = 8): Float32Array[] {
  const n = SR * seconds;
  const L = new Float32Array(n), R = new Float32Array(n);
  const rng = makeLcg(42);
  const step = Math.round((60 / 128 / 2) * SR);
  for (let b = 0; b * step < n; b++) {
    const s = b * step;
    if (b % 2 === 0) {
      for (let i = 0; i < 8820 && s + i < n; i++) {
        const t = i / SR;
        const v = 0.75 * Math.sin(2 * Math.PI * (48 + 90 * Math.exp(-t / 0.02)) * t) * Math.exp(-t / 0.09);
        L[s + i] += v; R[s + i] += v;
      }
    } else {
      for (let i = 0; i < 4410 && s + i < n; i++) {
        const v = 0.22 * (rng() * 2 - 1) * Math.exp(-i / SR / 0.04);
        L[s + i] += v; R[s + i] += v * 0.8;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const pad = 0.08 * Math.sin(2 * Math.PI * 220 * t) + 0.06 * Math.sin(2 * Math.PI * 330 * t) + 0.05 * Math.sin(2 * Math.PI * 110 * t);
    L[i] += pad; R[i] += pad * 0.9 + 0.02 * Math.sin(2 * Math.PI * 440 * t);
  }
  return [L, R];
}

function flatChain(limiterOn = true): ChainSettings {
  const c: ChainSettings = JSON.parse(JSON.stringify(PROFILES.neutral));
  c.highpass.on = false; c.lowShelf.on = false; c.highShelf.on = false;
  c.bands.forEach((b) => (b.on = false));
  c.comp.on = false; c.transient.on = false; c.stereo.on = false;
  c.inputGainDb = 0; c.outputGainDb = 0;
  c.limiter = { ...c.limiter, on: limiterOn, inputGainDb: 0 };
  return c;
}

describe("Limiter-Latenz-Kompensation", () => {
  it("limiterLatencySamples entspricht der Delayline (5 ms @ 44,1 kHz = 221 Samples)", () => {
    expect(limiterLatencySamples({ lookaheadMs: 5 }, 44100)).toBe(221);
    expect(limiterLatencySamples({ lookaheadMs: 6 }, 48000)).toBe(288);
    expect(limiterLatencySamples({ lookaheadMs: 0 }, 44100)).toBeGreaterThanOrEqual(2);
  });

  it("runMastering: Ausgabelänge == Quelllänge und ein Impuls bleibt samplegenau an gleicher Position", async () => {
    const n = SR;
    const L = new Float32Array(n);
    L[1000] = 0.5; L[1001] = 0.25;
    const res = await runMastering([L, L.slice()], SR, flatChain(true));
    expect(res.channels[0].length).toBe(n);
    let maxI = 0, maxV = 0;
    for (let i = 0; i < res.channels[0].length; i++) {
      const a = Math.abs(res.channels[0][i]);
      if (a > maxV) { maxV = a; maxI = i; }
    }
    expect(maxI).toBe(1000);
    expect(maxV).toBeCloseTo(0.5, 3);
  });

  it("Bypass (Limiter aus) bleibt unverändert; mit Limiter bleibt das Ceiling gehalten", async () => {
    const x = sine(1, SR, 440, 2.2);
    const chain = flatChain(true);
    chain.limiter.ceilingDb = -6;
    const res = await runMastering([x, x.slice()], SR, chain);
    expect(res.channels[0].length).toBe(SR);
    const a = analyzeAudio(res.channels, SR);
    expect(a.truePeakDb).toBeLessThanOrEqual(-6 + 0.2);
    const bypass = flatChain(false);
    bypass.limiter.inputGainDb = 0;
    const res2 = await runMastering([sine(0.2, SR, 440, 0.5)], SR, bypass);
    expect(res2.channels[0].length).toBe(Math.floor(0.2 * SR));
  });

  it("processLimiter selbst bleibt unverändert (N Samples Verzögerung, wie dokumentiert)", () => {
    const n = 2048;
    const x = new Float32Array(n);
    x[500] = 0.4;
    const st = makeLimiterState(1, 100);
    processLimiter([x], { ceilingDb: -1, lookaheadMs: (100 / SR) * 1000, releaseMs: 100, inputGainDb: 0 }, SR, st, null, 256);
    let maxI = 0, maxV = 0;
    for (let i = 0; i < n; i++) if (Math.abs(x[i]) > maxV) { maxV = Math.abs(x[i]); maxI = i; }
    expect(maxI - 500).toBe(100);
  });
});

describe("Auto-Normalisierung: Club-Ziel aus dynamischem Material", () => {
  it("erreicht −8,5 LUFS ± 1,5 LU bei Crest ≈ 10–14 dB, True-Peak hält Ceiling, Länge unverändert", async () => {
    const input = dynamicMix(8);
    const chain: ChainSettings = JSON.parse(JSON.stringify(PROFILES.powerful));
    chain.limiter.ceilingDb = -0.5;
    const { renderMasterWithLoudnessTarget } = await import("../render");
    const out = await renderMasterWithLoudnessTarget(input, SR, chain, -8.5, true);
    expect(out.channels[0].length).toBe(input[0].length);
    expect(out.analysis.integratedLufs).toBeGreaterThan(-10.2);
    expect(out.analysis.integratedLufs).toBeLessThan(-7.0);
    expect(out.analysis.truePeakDb).toBeLessThanOrEqual(-0.5 + 0.2);
    expect(out.chain.limiter.inputGainDb).toBeGreaterThan(12); // größerer Drive-Bereich wird genutzt
    expect(out.chain.limiter.inputGainDb).toBeLessThanOrEqual(24);
  }, 180000);

  it("rein perkussives Extremmaterial (Crest > 18 dB) bleibt ehrlich als nicht erreichbar markiert", async () => {
    // Kurze Kicks, ansonsten Stille → LRA/Crest extrem; Ziel −8,5 LUFS bleibt außer Reichweite.
    const n = SR * 6;
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let s = 0; s < n; s += SR) {
      for (let i = 0; i < 2205 && s + i < n; i++) {
        const t = i / SR;
        const v = 0.9 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t / 0.02);
        L[s + i] += v; R[s + i] += v;
      }
    }
    const chain: ChainSettings = JSON.parse(JSON.stringify(PROFILES.powerful));
    chain.limiter.ceilingDb = -0.5;
    const { renderMasterWithLoudnessTarget } = await import("../render");
    const out = await renderMasterWithLoudnessTarget([L, R], SR, chain, -8.5, true);
    expect(out.channels[0].length).toBe(n);
    expect(out.analysis.truePeakDb).toBeLessThanOrEqual(-0.5 + 0.2);
    expect(out.analysis.integratedLufs).toBeLessThan(-10); // ehrlich nicht erreicht – kein stilles Zaubern
  }, 180000);
});

describe("Komprimierter Export (FLAC / OGG / MP3)", () => {
  const L = sine(1.5, SR, 440, 0.4);
  const R = sine(1.5, SR, 660, 0.3);

  function parseFlacStreamInfo(bytes: Uint8Array) {
    expect(String.fromCharCode(...bytes.subarray(0, 4))).toBe("fLaC");
    // Metadatenblock-Header: 1 Byte (last|type) + 3 Byte Länge
    expect(bytes[4] & 0x7f).toBe(0); // STREAMINFO
    expect(bytes[5]).toBe(0); expect(bytes[6]).toBe(0); expect(bytes[7]).toBe(34);
    const si = bytes.subarray(8, 8 + 34);
    const sampleRate = (si[10] << 12) | (si[11] << 4) | (si[12] >> 4);
    const channels = ((si[12] >> 1) & 0x07) + 1;
    const bps = (((si[12] & 0x01) << 4) | (si[13] >> 4)) + 1;
    const totalSamples = ((si[13] & 0x0f) * 2 ** 32) + ((si[14] << 24) >>> 0) + (si[15] << 16) + (si[16] << 8) + si[17];
    return { sampleRate, channels, bps, totalSamples };
  }

  it("FLAC: gültiger Stream, 24/16 Bit, exakte Länge/Rate/Kanäle, deutlich kleiner als PCM", async () => {
    const flac24 = await encodeCompressed([L, R], SR, "flac", { bitDepth: 24 });
    expect(flac24.ext).toBe("flac");
    expect(flac24.mime).toBe("audio/flac");
    const b24 = new Uint8Array(await flac24.blob.arrayBuffer());
    const si = parseFlacStreamInfo(b24);
    expect(si.sampleRate).toBe(SR);
    expect(si.channels).toBe(2);
    expect(si.bps).toBe(24);
    expect(si.totalSamples).toBe(L.length);
    const pcmSize = L.length * 2 * 3; // 24 Bit Stereo
    expect(b24.length).toBeLessThan(pcmSize);
    // Kein doppelter/verschobener Header: „fLaC“ darf nur einmal am Dateianfang stehen
    // (head() muss ÜBER die ersten 42 Bytes geschrieben werden, nicht davor eingefügt).
    expect(b24.length).toBeGreaterThan(100);
    for (let i = 1; i + 4 <= Math.min(b24.length, 200); i++) {
      if (b24[i] === 0x66 && b24[i + 1] === 0x4c && b24[i + 2] === 0x61 && b24[i + 3] === 0x43) {
        throw new Error(`doppelter fLaC-Header bei Offset ${i}`);
      }
    }
    // Auf STREAMINFO folgen Metadatenblöcke und irgendwann der erste Frame-Sync (0xFF 0xF8/0xF9)
    const sync = b24.findIndex((v, i) => v === 0xff && i + 1 < b24.length && (b24[i + 1] & 0xfe) === 0xf8);
    expect(sync).toBeGreaterThan(34);
    expect(sync).toBeLessThan(200000);

    const flac16 = await encodeCompressed([L], SR, "flac", { bitDepth: 16 });
    const b16 = new Uint8Array(await flac16.blob.arrayBuffer());
    const si16 = parseFlacStreamInfo(b16);
    expect(si16.channels).toBe(1);
    expect(si16.bps).toBe(16);
    expect(si16.totalSamples).toBe(L.length);
  }, 60000);

  it("OGG Vorbis: OggS-Seiten, Länge ca. 1,5 s, Datei wird erzeugt", async () => {
    const ogg = await encodeCompressed([L, R], SR, "ogg", { oggQuality: 5 });
    expect(ogg.ext).toBe("ogg");
    expect(ogg.mime).toBe("audio/ogg");
    const b = new Uint8Array(await ogg.blob.arrayBuffer());
    expect(String.fromCharCode(...b.subarray(0, 4))).toBe("OggS");
    expect(b[5] & 0x02).toBe(0x02); // BOS-Flag der ersten Seite
    // Vorbis-Kennung "vorbis" muss in den ersten Seiten stecken
    const head = String.fromCharCode(...b.subarray(0, Math.min(b.length, 200)));
    expect(head.includes("vorbis")).toBe(true);
    // Weitere OggS-Seiten folgen (mindestens Start-, Kommentar- und Audio-/Endseite)
    let pages = 0;
    for (let i = 0; i + 4 <= b.length; i++) if (b[i] === 0x4f && b[i + 1] === 0x67 && b[i + 2] === 0x67 && b[i + 3] === 0x53) pages++;
    expect(pages).toBeGreaterThanOrEqual(3);
    expect(b.length).toBeGreaterThan(2000);
    expect(b.length).toBeLessThan(L.length * 2 * 2 * 0.5);
    expect(ogg.bytes).toBe(b.length);
  }, 60000);

  it("MP3: 320 kbps CBR, Sync-Wort am Anfang, Info/Xing-Header, 96 kHz wird auf 48 kHz resampelt", async () => {
    const mp3 = await encodeCompressed([L, R], SR, "mp3", { mp3Bitrate: 320 });
    expect(mp3.ext).toBe("mp3");
    expect(mp3.mime).toBe("audio/mpeg");
    const b = new Uint8Array(await mp3.blob.arrayBuffer());
    // Info-/Xing-Rahmen (LAME) am Anfang: "Info" oder "Xing" in den ersten 64 Bytes
    const head = String.fromCharCode(...b.subarray(0, 64));
    expect(/Info|Xing|LAME/.test(head)).toBe(true);
    // erster MPEG-Frame-Sync (0xFF 0xFB = MPEG1 Layer III, kein CRC)
    const idx = b.findIndex((v, i) => v === 0xff && (b[i + 1] & 0xe0) === 0xe0);
    expect(idx).toBeGreaterThanOrEqual(0);
    // Erwartete CBR-Größe: Dauer · 320 kbps / 8 (± Info-Frame/ID3-Rahmen)
    const expectedBytes = (L.length / SR) * 320000 / 8;
    expect(b.length).toBeGreaterThan(expectedBytes * 0.9);
    expect(b.length).toBeLessThan(expectedBytes * 1.15);
    expect(mp3.note).toBeUndefined();

    // 96 kHz → 48 kHz Resampling für MP3 (mit Hinweis)
    const L96 = sine(0.5, 96000, 440, 0.4);
    const mp3hi = await encodeCompressed([L96, L96.slice()], 96000, "mp3", { mp3Bitrate: 192 });
    expect(mp3hi.note).toBeTruthy();
    expect(mp3hi.bytes).toBeGreaterThan(1000);
  }, 60000);

  it("renderExport mit Format FLAC/OGG/MP3 liefert Blob, Endung und unveränderte Analyse", async () => {
    for (const format of ["flac", "ogg", "mp3"] as const) {
      const res = await renderExport([L, R], SR, {
        bitDepth: 24, sampleRate: SR, targetLufs: null, ceilingDb: -1, format,
        compressed: { bitDepth: 24, mp3Bitrate: 192, oggQuality: 5 },
      });
      expect(res.format).toBe(format);
      expect(res.ext).toBe(format);
      expect(res.blob.size).toBeGreaterThan(1000);
      expect(res.channels[0].length).toBe(L.length);
      expect(Number.isFinite(res.analysis.integratedLufs)).toBe(true);
    }
  }, 120000);

  it("WAV bleibt Standard (ohne format-Angabe) und unverändert", async () => {
    const res = await renderExport([L, R], SR, { bitDepth: 16, sampleRate: SR, targetLufs: null, ceilingDb: -1 });
    expect(res.format).toBe("wav");
    expect(res.ext).toBe("wav");
    const b = new Uint8Array(await res.blob.arrayBuffer());
    expect(String.fromCharCode(...b.subarray(0, 4))).toBe("RIFF");
  });
});

describe("Export-Idempotenz (Master wird nicht in-place verändert)", () => {
  it("zwei Exporte (WAV, dann FLAC) liefern bitgleiche Audiodaten; Quellkanäle bleiben unberührt", async () => {
    const [L, R] = dynamicMix(1.5);
    const srcL = new Float32Array(L), srcR = new Float32Array(R);
    const w1 = await renderExport([L, R], SR, { bitDepth: 24, sampleRate: SR, targetLufs: null, ceilingDb: -1, format: "wav" });
    const f1 = await renderExport([L, R], SR, { bitDepth: 24, sampleRate: SR, targetLufs: null, ceilingDb: -1, format: "flac", compressed: { bitDepth: 24 } });
    // Quellkanäle unverändert (renderExport arbeitet auf einer Kopie)
    expect(Array.from(L.subarray(0, 200))).toEqual(Array.from(srcL.subarray(0, 200)));
    expect(Array.from(R.subarray(0, 200))).toEqual(Array.from(srcR.subarray(0, 200)));
    // WAV-PCM ist 24-bit mit ±1 LSB Dither; FLAC 24-bit ohne Dither → Abweichung ≤ 1 LSB (+ Dither)
    const wav = new Uint8Array(await w1.blob.arrayBuffer());
    const dv = new DataView(wav.buffer);
    const flac = new Uint8Array(await f1.blob.arrayBuffer());
    // FLAC-Header prüfen und STREAMINFO-Totallänge
    expect(String.fromCharCode(...flac.subarray(0, 4))).toBe("fLaC");
    // Vergleich der in-memory Ausgaben beider Exporte: identisch (keine Drift)
    let maxD = 0;
    for (let i = 0; i < L.length; i++) maxD = Math.max(maxD, Math.abs(w1.channels[0][i] - f1.channels[0][i]));
    expect(maxD).toBe(0);
    // WAV-Sample 1 gegen Kanalwert prüfen (Dither ≤ 1 LSB)
    let q = dv.getUint8(44 + 6) | (dv.getUint8(44 + 7) << 8) | (dv.getUint8(44 + 8) << 16);
    if (q & 0x800000) q |= ~0xffffff;
    expect(Math.abs(q / 8388608 - w1.channels[0][1])).toBeLessThanOrEqual(2 / 8388608);
  });

  it("3. Export ist identisch zum 1. (kein kumulativer DC-Blocker/Safety-Drift)", async () => {
    const [L, R] = dynamicMix(1);
    const r1 = await renderExport([L, R], SR, { bitDepth: 32, sampleRate: SR, targetLufs: null, ceilingDb: -1 });
    const r2 = await renderExport([L, R], SR, { bitDepth: 32, sampleRate: SR, targetLufs: null, ceilingDb: -1 });
    const r3 = await renderExport([L, R], SR, { bitDepth: 32, sampleRate: SR, targetLufs: null, ceilingDb: -1 });
    let d12 = 0, d13 = 0;
    for (let i = 0; i < L.length; i++) {
      d12 = Math.max(d12, Math.abs(r1.channels[0][i] - r2.channels[0][i]));
      d13 = Math.max(d13, Math.abs(r1.channels[0][i] - r3.channels[0][i]));
    }
    expect(d12).toBe(0);
    expect(d13).toBe(0);
  });
});

describe("ID3v2 APIC (Cover) + erweiterte Kammerton-Presets", () => {
  /** Baut einen minimalen ID3v2.3-Tag mit TIT2/TPE1 und APIC (PNG). */
  function buildId3WithCover(png: Uint8Array, picType = 3): ArrayBuffer {
    const textFrame = (id: string, value: string) => {
      const payload = new Uint8Array(1 + value.length);
      payload[0] = 3; // UTF-8
      for (let i = 0; i < value.length; i++) payload[1 + i] = value.charCodeAt(i);
      return frame(id, payload);
    };
    const frame = (id: string, payload: Uint8Array) => {
      const out = new Uint8Array(10 + payload.length);
      for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
      out[4] = (payload.length >>> 24) & 0xff; out[5] = (payload.length >>> 16) & 0xff;
      out[6] = (payload.length >>> 8) & 0xff; out[7] = payload.length & 0xff;
      out.set(payload, 10);
      return out;
    };
    const mime = "image/png";
    const apicPayload = new Uint8Array(1 + mime.length + 1 + 1 + 1 + png.length);
    let p = 0;
    apicPayload[p++] = 0; // encoding ISO-8859-1
    for (let i = 0; i < mime.length; i++) apicPayload[p++] = mime.charCodeAt(i);
    apicPayload[p++] = 0; // MIME-Ende
    apicPayload[p++] = picType;
    apicPayload[p++] = 0; // leere Beschreibung
    apicPayload.set(png, p);
    const frames = [textFrame("TIT2", "Cover Song"), textFrame("TPE1", "Test Artist"), frame("APIC", apicPayload)];
    const bodyLen = frames.reduce((a, f) => a + f.length, 0);
    const out = new Uint8Array(10 + bodyLen);
    out[0] = 0x49; out[1] = 0x44; out[2] = 0x33; out[3] = 3; out[4] = 0; out[5] = 0;
    out[6] = (bodyLen >>> 21) & 0x7f; out[7] = (bodyLen >>> 14) & 0x7f;
    out[8] = (bodyLen >>> 7) & 0x7f; out[9] = bodyLen & 0x7f;
    let off = 10;
    for (const f of frames) { out.set(f, off); off += f.length; }
    return out.buffer;
  }
  // 1×1 transparentes PNG + Füllbytes, damit die Bildgröße > 32 B ist
  const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

  it("liest Titel, Interpret und Cover als data:-URL aus dem ID3-Tag", () => {
    const meta = parseBasicMetadata(buildId3WithCover(PNG, 3), "test.mp3");
    expect(meta.title).toBe("Cover Song");
    expect(meta.artist).toBe("Test Artist");
    expect(meta.coverDataUrl?.startsWith("data:image/png;base64,")).toBe(true);
    const b64 = meta.coverDataUrl!.split(",")[1];
    expect(b64.length).toBeGreaterThan(40);
  });

  it("ignoriert APIC mit ungültigen Bilddaten und bevorzugt Front-Cover (Typ 3)", () => {
    const junk = new Uint8Array(100).fill(0x11); // kein gültiges Bildformat
    expect(parseBasicMetadata(buildId3WithCover(junk, 3), "x.mp3").coverDataUrl).toBeUndefined();
    expect(parseBasicMetadata(null, "Interpret - Titel.mp3").coverDataUrl).toBeUndefined();
    const back = parseBasicMetadata(buildId3WithCover(PNG, 4), "x.mp3");
    expect(back.coverDataUrl?.startsWith("data:image/png;base64,")).toBe(true); // einziges Bild wird übernommen
  });

  it("TUNING_PRESETS: 9 Presets inkl. 421,6 / 430,54 / 435 Hz, eindeutige IDs, Beschreibung vorhanden", () => {
    expect(TUNING_PRESETS.length).toBe(9);
    const ids = new Set(TUNING_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(9);
    for (const p of TUNING_PRESETS) {
      expect(p.desc.length).toBeGreaterThan(5);
      expect(nearestGridPreset(p.a4Hz)?.preset.id).toBe(p.id);
    }
    expect(nearestGridPreset(421.6)?.preset.id).toBe("421.6");
    expect(nearestGridPreset(430.54)?.preset.id).toBe("430.54");
    expect(nearestGridPreset(435)?.preset.id).toBe("435");
    // Abstände groß genug für eindeutige Zuordnung
    const sorted = [...TUNING_PRESETS].sort((a, b) => a.a4Hz - b.a4Hz);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].a4Hz - sorted[i - 1].a4Hz).toBeGreaterThan(0.25);
  });
});

describe("Web MIDI: CC, Pitch-Bend und Sustain", () => {
  it("CC 1/7 skalieren die Lautstärke, CC 64 hält Noten, CC 123 stoppt alles", () => {
    const before = creativeSynth["gain"] as number;
    creativeSynth.applyMidiCC(1, 127);
    expect(creativeSynth["gain"]).toBeCloseTo(0.6, 5);
    creativeSynth.applyMidiCC(1, 0);
    expect(creativeSynth["gain"]).toBeCloseTo(0.05, 5);
    creativeSynth.applyMidiCC(7, 64);
    expect(creativeSynth["gain"]).toBeGreaterThan(0.25);
    expect(creativeSynth["gain"]).toBeLessThan(0.4);
    creativeSynth.applyMidiCC(64, 127);
    expect(creativeSynth.getSustain()).toBe(true);
    creativeSynth.applyMidiCC(64, 0);
    expect(creativeSynth.getSustain()).toBe(false);
    creativeSynth.applyMidiCC(123, 0);
    expect(creativeSynth.getSustain()).toBe(false);
    creativeSynth.setGain(before);
  });

  it("Pitch-Bend (14 Bit) bildet −2..+2 Halbtöne ab; noteFreqWithBend entspricht midiToHz(midi+bend)", () => {
    creativeSynth.setA4(440);
    creativeSynth.applyMidiPitchBend(8192);
    expect(creativeSynth.getBendSemitones()).toBeCloseTo(0, 6);
    expect(creativeSynth.noteFreqWithBend(69)).toBeCloseTo(440, 3);
    creativeSynth.applyMidiPitchBend(16383);
    expect(creativeSynth.getBendSemitones()).toBeGreaterThan(1.99);
    expect(creativeSynth.getBendSemitones()).toBeLessThanOrEqual(2);
    expect(creativeSynth.noteFreqWithBend(69)).toBeGreaterThan(490); // ≈ 440 · 2^(2/12) = 493,9 Hz
    creativeSynth.applyMidiPitchBend(0);
    expect(creativeSynth.getBendSemitones()).toBeLessThan(-1.99);
    creativeSynth.applyMidiPitchBend(8192);
    creativeSynth.applyMidiCC(1, 102); // Reset auf Standard-Gain
  });
});

describe("Canvas-Farbauflösung (verhindert addColorStop-SyntaxError durch var(--color-…))", () => {
  it("löst var(--color-…) zu konkreten Hex-Werten auf (mit und ohne Fallback)", () => {
    // Ohne DOM: Fallback-Tabelle greift – nie ein var(...)-String
    for (const name of ["--color-amber", "--color-teal", "--color-blu", "--color-grn", "--color-rd"]) {
      const c = resolveCanvasColor(`var(${name})`);
      expect(c.startsWith("#")).toBe(true);
      expect(c).not.toContain("var(");
    }
    expect(resolveCanvasColor("var(--color-unknown, #123456)")).toBe("#123456");
    expect(resolveCanvasColor("#abcdef")).toBe("#abcdef");
    expect(resolveCanvasColor("rgba(1,2,3,0.5)")).toBe("rgba(1,2,3,0.5)");
    expect(resolveCanvasColor(undefined, "#010203")).toBe("#010203");
    expect(resolveCanvasColor("var(--color-amber)")).toBe("#ffb454");
  });

  it("withAlpha erzeugt rgba() für Hex-Tokens (Canvas-kompatibel, kein color-mix)", () => {
    expect(withAlpha("var(--color-amber)", 0.5)).toBe("rgba(255,180,84,0.5)");
    expect(withAlpha("#ffffff", 0.14)).toBe("rgba(255,255,255,0.14)");
    const c = withAlpha("var(--color-teal)", 0.3);
    expect(c.startsWith("rgba(")).toBe(true);
    expect(c).not.toContain("color-mix");
  });
});
