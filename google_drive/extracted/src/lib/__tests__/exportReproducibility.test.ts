/**
 * Q8: Reproduzierbare Exporte.
 *
 * Ein 24-Bit-WAV-Export enthält Dither — also Rauschen. Mit Math.random() wäre
 * dieselbe Datei bei jedem Export anders, und „reproduzierbar" nur eine
 * Behauptung. Diese Tests prüfen den Hash der fertigen Bytes.
 */
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { renderExport } from "../audio/render";
import { ditherRngFor, encodeWav, parseWav } from "../audio/wav";

const SR = 44100;

function signal(seconds = 1.2): Float32Array[] {
  const n = Math.floor(SR * seconds);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    L[i] = 0.42 * Math.sin(2 * Math.PI * 220 * t) + 0.11 * Math.sin(2 * Math.PI * 890 * t);
    R[i] = 0.38 * Math.sin(2 * Math.PI * 221 * t) + 0.09 * Math.sin(2 * Math.PI * 1330 * t);
  }
  return [L, R];
}

async function sha256(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  return createHash("sha256").update(buf).digest("hex");
}

const OPTS = {
  format: "wav" as const,
  bitDepth: 24 as const,
  sampleRate: SR,
  targetLufs: null,
  ceilingDb: -1,
};

describe("Reproduzierbarkeit von Exporten (Q8)", () => {
  it("zwei identische 24-Bit-Exporte sind bitgleich (gleicher SHA-256)", async () => {
    const src = signal();
    const a = await renderExport(src, SR, OPTS);
    const b = await renderExport(src, SR, OPTS);
    expect(a.blob.size).toBe(b.blob.size);
    expect(await sha256(a.blob)).toBe(await sha256(b.blob));
  }, 60000);

  it("bleibt auch nach Wartezeit gleich (kein zeitabhängiger Seed)", async () => {
    const src = signal(0.5);
    const first = await sha256((await renderExport(src, SR, OPTS)).blob);
    await new Promise((r) => setTimeout(r, 120));
    const second = await sha256((await renderExport(src, SR, OPTS)).blob);
    expect(second).toBe(first);
  }, 60000);

  it("unterscheidet sich, wenn sich die Bittiefe ändert", async () => {
    const src = signal(0.4);
    const a = await renderExport(src, SR, { ...OPTS, bitDepth: 16 });
    const b = await renderExport(src, SR, { ...OPTS, bitDepth: 24 });
    expect(await sha256(a.blob)).not.toBe(await sha256(b.blob));
  }, 60000);

  it("unterscheidet sich, wenn sich das Ziel-Ceiling ändert (anderer Dither-Seed)", async () => {
    const src = signal(0.4);
    const a = await renderExport(src, SR, { ...OPTS, ceilingDb: -1 });
    const b = await renderExport(src, SR, { ...OPTS, ceilingDb: -2 });
    expect(await sha256(a.blob)).not.toBe(await sha256(b.blob));
  }, 60000);

  it("encodeWav ist ohne expliziten RNG deterministisch (kein Math.random)", async () => {
    const [L, R] = signal(0.25);
    const a = encodeWav([L, R], SR, 16, true);
    const b = encodeWav([L, R], SR, 16, true);
    expect(await sha256(a)).toBe(await sha256(b));
  });

  it("ditherRngFor liefert für gleiche Parameter gleiche Folgen, sonst andere", () => {
    const a = ditherRngFor(["x", 24, 44100]);
    const b = ditherRngFor(["x", 24, 44100]);
    const c = ditherRngFor(["y", 24, 44100]);
    const seqA = Array.from({ length: 8 }, () => a());
    const seqB = Array.from({ length: 8 }, () => b());
    const seqC = Array.from({ length: 8 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const v of seqA) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThan(1);
  });

  /* ---- D2: Seed-Sensitivität (fachlicher Seed statt Zeit) ---- */
  it("D2: gleicher Input, unterschiedlicher Seed → unterschiedlicher Hash", async () => {
    const src = signal(0.5);
    const a = await renderExport(src, SR, { ...OPTS, ditherSeed: "asset-a:v1" });
    const b = await renderExport(src, SR, { ...OPTS, ditherSeed: "asset-b:v1" });
    const a2 = await renderExport(src, SR, { ...OPTS, ditherSeed: "asset-a:v1" });
    expect(await sha256(a.blob)).not.toBe(await sha256(b.blob));
    // Derselbe fachliche Seed ist wiederholbar.
    expect(await sha256(a2.blob)).toBe(await sha256(a.blob));
  }, 60000);

  /* ---- D3: Rauschboden-Invariante (kein Stille- oder Rauschwand-Fehler) ---- */
  it("D3: Dither liegt im Bereich ±1 LSB (TPDF), verändert den Pegel nicht", async () => {
    const [L, R] = signal(0.5);
    const dryBlob = encodeWav([L, R], SR, 24, false);
    const wetBlob = encodeWav([L, R], SR, 24, true);
    const dry = parseWav(await dryBlob.arrayBuffer());
    const wet = parseWav(await wetBlob.arrayBuffer());

    const lsb = 1 / 8388608; // 24 Bit
    let maxDiff = 0;
    let sumSq = 0;
    let peak = 0;
    for (let ch = 0; ch < 2; ch++) {
      for (let i = 0; i < dry.channels[ch].length; i++) {
        const d = wet.channels[ch][i] - dry.channels[ch][i];
        maxDiff = Math.max(maxDiff, Math.abs(d));
        sumSq += d * d;
        peak = Math.max(peak, Math.abs(wet.channels[ch][i]));
      }
    }
    const n = dry.channels[0].length * 2;
    const rms = Math.sqrt(sumSq / n);
    // TPDF aus zwei gleichverteilten Werten: std ≈ √(2/3)·LSB → großzügige Toleranz.
    expect(maxDiff).toBeLessThanOrEqual(2 * lsb);
    expect(rms).toBeGreaterThan(0.3 * lsb);
    expect(rms).toBeLessThan(1.6 * lsb);
    expect(peak).toBeLessThanOrEqual(1);
  });

  /* ---- D4: kein Math.random im Offline-Exportpfad ---- */
  it("D4: Math.random wird beim Export 0-mal aufgerufen", async () => {
    const spy = vi.spyOn(Math, "random");
    try {
      const src = signal(0.3);
      await renderExport(src, SR, { ...OPTS, ditherSeed: "spy-check" });
      encodeWav(src, SR, 24, true);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  }, 60000);

  it("Dither verändert nur die letzten Bits, nicht den Pegel", async () => {
    const [L, R] = signal(0.3);
    const dry = encodeWav([L, R], SR, 24, false);
    const wet = encodeWav([L, R], SR, 24, true);
    expect(wet.size).toBe(dry.size);
    expect(await sha256(wet)).not.toBe(await sha256(dry));
  });
});
