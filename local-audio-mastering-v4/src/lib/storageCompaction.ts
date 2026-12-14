/**
 * Speicher-Kompaktierung: Master-Versionen & Playlist halten Audio nicht mehr als
 * volle Float32-Kopien im RAM, sondern als komprimierte 16-bit-PCM-Blöcke.
 * Reine Funktionen (Int16Array ⇒ keine Endianness-Probleme, kein Worker, keine DOM-Abhängigkeit)
 * – so auch im Node-Test prüfbar. Die Konvertierung ist deterministisch und bitgenau umkehrbar
 * bis auf die Bitterweite (16 Bit ≈ 96 dB SNR, identisch zu CD-PCM).
 */

export const PCM_BITS = 16;
export const PCM_SCALE = 32768; // 2^15

/** Kodiert Float32-Kanäle (−1..1) als interleaved Int16-PCM. */
export function encodePcm16(channels: Float32Array[]): { pcm: Int16Array; channelCount: number; length: number } {
  const channelCount = channels.length;
  const length = channels[0]?.length ?? 0;
  const pcm = new Int16Array(length * channelCount);
  for (let c = 0; c < channelCount; c++) {
    const x = channels[c];
    for (let i = 0; i < length; i++) {
      const v = Math.max(-1, Math.min(1, x[i]));
      // symmetrisches Runden: +1.0 → 32767, -1.0 → -32768
      pcm[i * channelCount + c] = v < 0 ? Math.round(v * PCM_SCALE) : Math.round(v * (PCM_SCALE - 1));
    }
  }
  return { pcm, channelCount, length };
}

/** Dekodiert interleaved Int16-PCM zurück in Float32-Kanäle. */
export function decodePcm16(pcm: Int16Array, channelCount: number, length: number): Float32Array[] {
  const out: Float32Array[] = [];
  for (let c = 0; c < channelCount; c++) out.push(new Float32Array(length));
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < channelCount; c++) out[c][i] = pcm[i * channelCount + c] / PCM_SCALE;
  }
  return out;
}

/** Größenvergleich: Float32 braucht 4 B/Sample, Int16 nur 2 B/Sample → 50 % RAM/Storage. */
export function pcmCompressionRatio(): number {
  return 2; // Float32:Int16
}
