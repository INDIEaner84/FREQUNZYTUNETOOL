/**
 * Isochrone Töne, Binaurale Beats & Hemi-Sync Mehrschicht-Synthese.
 * Konzeptionell inspiriert von SBaGen, Gnaural und der mehrschichtigen
 * Hemi-Sync-Methodik – 100 % eigenständige, deterministische TypeScript-DSP.
 *
 * Hinweis zur Transparenz: Dies sind akustische/psychoakustische
 * Signalgeneratoren (keine medizinische Therapie, keine KI).
 */
import { dbToLin, makeLcg } from "./dsp";

export type LayerKind = "binaural" | "isochronic" | "pink" | "brown";
export type IsoShape = "smooth" | "trapezoid" | "sine";

export interface BrainwaveLayer {
  id: string;
  label: string;
  kind: LayerKind;
  on: boolean;
  carrierHz: number;
  beatStartHz: number;
  beatEndHz: number;
  isoShape: IsoShape;
  dutyCycle: number; // 0.2 .. 0.8 (nur isochron)
  gainDb: number;    // relativ zur Ebene (-36 .. 0 dB)
}

export interface BrainwavePreset {
  id: string;
  name: string;
  band: string;
  summary: string;
  headphonesRequired: boolean;
  layers: BrainwaveLayer[];
}

export const BRAINWAVE_PRESETS: BrainwavePreset[] = [
  {
    id: "iso_alpha",
    name: "Isochron Alpha (10 Hz)",
    band: "Alpha · 8–12 Hz",
    summary: "Klare, rhythmische Amplitudenpulse – funktioniert über Lautsprecher & Kopfhörer.",
    headphonesRequired: false,
    layers: [
      { id: "l1", label: "Isochron Alpha", kind: "isochronic", on: true, carrierHz: 216, beatStartHz: 10, beatEndHz: 10, isoShape: "smooth", dutyCycle: 0.5, gainDb: -6 },
    ],
  },
  {
    id: "iso_theta",
    name: "Isochron Theta (6 Hz)",
    band: "Theta · 4–8 Hz",
    summary: "Trapezförmige, gut wahrnehmbare 6-Hz-Pulse im 432-Hz-Bezug (A3 = 216 Hz).",
    headphonesRequired: false,
    layers: [
      { id: "l1", label: "Isochron Theta", kind: "isochronic", on: true, carrierHz: 216, beatStartHz: 6, beatEndHz: 6, isoShape: "trapezoid", dutyCycle: 0.45, gainDb: -6 },
    ],
  },
  {
    id: "bin_schumann",
    name: "Binaural Schumann (7,83 Hz)",
    band: "Alpha/Theta-Grenze · 7,83 Hz",
    summary: "Klassischer binauraler Beat (Kopfhörer erforderlich) auf Basis A2/A3.",
    headphonesRequired: true,
    layers: [
      { id: "l1", label: "Binaural 7,83 Hz", kind: "binaural", on: true, carrierHz: 144, beatStartHz: 7.83, beatEndHz: 7.83, isoShape: "smooth", dutyCycle: 0.5, gainDb: -6 },
    ],
  },
  {
    id: "bin_delta",
    name: "Binaural Delta-Rampe (4 → 2 Hz)",
    band: "Delta · 0,5–4 Hz",
    summary: "Langsame Frequenzrampe von 4 Hz auf 2 Hz über die Trackdauer + warmes Braunes Rauschen.",
    headphonesRequired: true,
    layers: [
      { id: "l1", label: "Binaural Delta", kind: "binaural", on: true, carrierHz: 108, beatStartHz: 4.0, beatEndHz: 2.0, isoShape: "smooth", dutyCycle: 0.5, gainDb: -6 },
      { id: "l2", label: "Braunes Rauschen", kind: "brown", on: true, carrierHz: 0, beatStartHz: 0, beatEndHz: 0, isoShape: "smooth", dutyCycle: 0.5, gainDb: -22 },
    ],
  },
  {
    id: "iso_gamma",
    name: "Isochron Gamma (40 Hz)",
    band: "Gamma · 40 Hz",
    summary: "Schnelle 40-Hz-Modulation auf hohem, sauberem Träger (324 Hz = E4 @ 432 Hz).",
    headphonesRequired: false,
    layers: [
      { id: "l1", label: "Isochron 40 Hz", kind: "isochronic", on: true, carrierHz: 324, beatStartHz: 40, beatEndHz: 40, isoShape: "smooth", dutyCycle: 0.5, gainDb: -8 },
    ],
  },
  {
    id: "hemisync_multi",
    name: "Hemi-Sync Mehrschicht (Focus-Prinzip)",
    band: "Multi-Layer · Alpha → Theta",
    summary: "2 harmonisch gekoppelte Binaural-Träger + dezenter Isochron-Layer + sanftes Rosa Rauschen.",
    headphonesRequired: true,
    layers: [
      { id: "h1", label: "Binaural Grundton (A2)", kind: "binaural", on: true, carrierHz: 108, beatStartHz: 10.0, beatEndHz: 4.5, isoShape: "smooth", dutyCycle: 0.5, gainDb: -8 },
      { id: "h2", label: "Binaural Quinte (E3)", kind: "binaural", on: true, carrierHz: 161.82, beatStartHz: 10.0, beatEndHz: 4.5, isoShape: "smooth", dutyCycle: 0.5, gainDb: -12 },
      { id: "h3", label: "Isochron Oktave (A3)", kind: "isochronic", on: true, carrierHz: 216, beatStartHz: 10.0, beatEndHz: 4.5, isoShape: "smooth", dutyCycle: 0.5, gainDb: -14 },
      { id: "h4", label: "Rosa Rauschen Teppich", kind: "pink", on: true, carrierHz: 0, beatStartHz: 0, beatEndHz: 0, isoShape: "smooth", dutyCycle: 0.5, gainDb: -24 },
    ],
  },
];

const PC_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/**
 * Berechnet harmonisch zur erkannten Tonart & dem Kammerton passende Trägerfrequenzen
 * im psychoakustisch günstigen Bereich (95–340 Hz), damit die Beats nicht dissonant klingen.
 */
export function suggestHarmonicCarriers(keyPc: number, a4Hz = 432): {
  rootHz: number; fifthHz: number; octaveHz: number; rootLabel: string; fifthLabel: string; octaveLabel: string;
} {
  // Grundton in Oktave 2 oder 3 suchen, sodass er im Bereich [95, 195] Hz liegt
  let midi = 36 + ((keyPc % 12) + 12) % 12; // C2..B2
  let rootHz = a4Hz * Math.pow(2, (midi - 69) / 12);
  while (rootHz < 95) { midi += 12; rootHz *= 2; }
  while (rootHz > 195) { midi -= 12; rootHz /= 2; }
  const fifthMidi = midi + 7;
  const octMidi = midi + 12;
  const fifthHz = a4Hz * Math.pow(2, (fifthMidi - 69) / 12);
  const octaveHz = rootHz * 2;
  const labelOf = (m: number) => `${PC_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
  return {
    rootHz: Math.round(rootHz * 100) / 100,
    fifthHz: Math.round(fifthHz * 100) / 100,
    octaveHz: Math.round(octaveHz * 100) / 100,
    rootLabel: labelOf(midi),
    fifthLabel: labelOf(fifthMidi),
    octaveLabel: labelOf(octMidi),
  };
}

/** Isochrone Modulations-Hüllkurve für Phase u ∈ [0, 1). */
function isoEnvelope(u: number, shape: IsoShape, duty: number): number {
  const d = Math.min(0.85, Math.max(0.15, duty));
  if (shape === "sine") {
    return 0.5 - 0.5 * Math.cos(2 * Math.PI * u);
  }
  if (shape === "smooth") {
    if (u >= d) return 0;
    const x = u / d; // [0..1]
    return 0.5 - 0.5 * Math.cos(2 * Math.PI * x);
  }
  // trapezoid: steile Flanken mit 12 % Anti-Klick-Rampe
  if (u >= d) return 0;
  const edge = Math.min(0.12 * d, 0.06);
  if (u < edge) return 0.5 - 0.5 * Math.cos((Math.PI * u) / edge);
  if (u > d - edge) return 0.5 - 0.5 * Math.cos((Math.PI * (d - u)) / edge);
  return 1;
}

/**
 * Erzeugt ein deterministisches Stereo-Signal [L, R] aus allen aktiven Layern.
 * Phasenkontinuierliche Integration ermöglicht klickfreie Frequenzrampen.
 */
export function synthesizeBrainwave(
  layers: BrainwaveLayer[],
  durationSec: number,
  sampleRate: number,
  fadeSec = 2.0
): [Float32Array, Float32Array] {
  const n = Math.max(1, Math.round(durationSec * sampleRate));
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const twoPi = 2 * Math.PI;
  const invSr = 1 / sampleRate;
  const active = layers.filter((l) => l.on);
  if (active.length === 0) return [L, R];

  const rng = makeLcg(4320783);

  for (const layer of active) {
    const g = dbToLin(layer.gainDb);
    if (layer.kind === "binaural") {
      let phL = 0, phR = 0;
      const fc = Math.max(40, Math.min(1500, layer.carrierHz));
      const b0 = Math.max(0.1, Math.min(80, layer.beatStartHz));
      const b1 = Math.max(0.1, Math.min(80, layer.beatEndHz));
      for (let i = 0; i < n; i++) {
        const frac = n > 1 ? i / (n - 1) : 0;
        const fb = b0 + (b1 - b0) * frac;
        const fL = Math.max(20, fc - fb * 0.5);
        const fR = Math.max(20, fc + fb * 0.5);
        phL += twoPi * fL * invSr;
        phR += twoPi * fR * invSr;
        if (phL > twoPi) phL -= twoPi;
        if (phR > twoPi) phR -= twoPi;
        L[i] += Math.sin(phL) * g;
        R[i] += Math.sin(phR) * g;
      }
    } else if (layer.kind === "isochronic") {
      let phC = 0, phMod = 0;
      const fc = Math.max(50, Math.min(2000, layer.carrierHz));
      const b0 = Math.max(0.2, Math.min(80, layer.beatStartHz));
      const b1 = Math.max(0.2, Math.min(80, layer.beatEndHz));
      for (let i = 0; i < n; i++) {
        const frac = n > 1 ? i / (n - 1) : 0;
        const fb = b0 + (b1 - b0) * frac;
        phC += twoPi * fc * invSr;
        if (phC > twoPi) phC -= twoPi;
        phMod += fb * invSr;
        if (phMod >= 1) phMod -= Math.floor(phMod);
        const env = isoEnvelope(phMod, layer.isoShape, layer.dutyCycle);
        const s = Math.sin(phC) * env * g;
        L[i] += s;
        R[i] += s;
      }
    } else if (layer.kind === "pink") {
      // Paul-Kellet-7-Pol-Filter (−3 dB/Oktave), dekorreliert L/R für sanfte Räumlichkeit
      for (let ch = 0; ch < 2; ch++) {
        const dst = ch === 0 ? L : R;
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < n; i++) {
          const w = rng() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
          dst[i] += pink * g;
        }
      }
    } else if (layer.kind === "brown") {
      // Integriertes weißes Rauschen (−6 dB/Oktave) mit Leaky-Integrator gegen Drift
      for (let ch = 0; ch < 2; ch++) {
        const dst = ch === 0 ? L : R;
        let last = 0;
        for (let i = 0; i < n; i++) {
          const w = rng() * 2 - 1;
          last = (last + 0.02 * w) / 1.02;
          dst[i] += last * 3.2 * g;
        }
      }
    }
  }

  // Sanftes Ein- und Ausblenden (Raised-Cosine)
  const fadeSamples = Math.min(Math.floor(n / 2), Math.round(Math.max(0.02, fadeSec) * sampleRate));
  for (let i = 0; i < fadeSamples; i++) {
    const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeSamples);
    L[i] *= w; R[i] *= w;
    L[n - 1 - i] *= w; R[n - 1 - i] *= w;
  }

  // Schutz gegen Pegelspitzen > 0,95
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > 0.95) {
    const s = 0.95 / peak;
    for (let i = 0; i < n; i++) { L[i] *= s; R[i] *= s; }
  }

  return [L, R];
}

/**
 * Mischt Brainwave-Layer kontrolliert in eine Verarbeitungskopie des Tracks ein.
 * mixLevelDb z. B. −18 dB (subtil unter der Musik). Mono-Tracks werden bei Bedarf
 * auf Stereo hochgeführt, damit Binaurale Beats überhaupt funktionieren.
 */
export function mixBrainwaveIntoTrack(
  trackChannels: Float32Array[],
  sampleRate: number,
  layers: BrainwaveLayer[],
  mixLevelDb: number,
  fadeSec = 3.0
): Float32Array[] {
  const n = trackChannels[0].length;
  const needsStereo = layers.some((l) => l.on && (l.kind === "binaural" || l.kind === "pink" || l.kind === "brown"));
  const outL = new Float32Array(trackChannels[0]);
  const outR = trackChannels.length >= 2
    ? new Float32Array(trackChannels[1])
    : needsStereo
      ? new Float32Array(trackChannels[0])
      : null;

  const [bL, bR] = synthesizeBrainwave(layers, n / sampleRate, sampleRate, fadeSec);
  const g = dbToLin(mixLevelDb);
  const len = Math.min(n, bL.length);

  for (let i = 0; i < len; i++) {
    outL[i] += bL[i] * g;
    if (outR) outR[i] += bR[i] * g;
  }

  // Sanfter Headroom-Schutz, damit kein hartes Clipping entsteht
  let peak = 0;
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, Math.abs(outL[i]), outR ? Math.abs(outR[i]) : 0);
  }
  if (peak > 0.985) {
    const scale = 0.985 / peak;
    for (let i = 0; i < n; i++) {
      outL[i] *= scale;
      if (outR) outR[i] *= scale;
    }
  }

  return outR ? [outL, outR] : [outL];
}
