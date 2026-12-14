/**
 * Audio Intelligence – deterministische Messanalyse (keine KI).
 * Loudness nach ITU-R BS.1770-4 / EBU R128 (400-ms-Blöcke, 75 % Überlapp,
 * absolutes -70-LUFS-Gate, relatives -10-LU-Gate). LRA nach EBU Tech 3342
 * (Perzentile 10/95 der gegateten Short-Term-Werte).
 */
import { calcBiquad, fft, hannWindow, kWeightingFilters, linToDb, makeBiquadStates, processBiquad, truePeakChannel } from "./dsp";

export interface BandEnergy { id: string; label: string; f0: number; f1: number; db: number }

export const BAND_DEFS = [
  { id: "sub", label: "Subbass", f0: 20, f1: 60 },
  { id: "bass", label: "Bass", f0: 60, f1: 250 },
  { id: "lowmid", label: "Low-Mids", f0: 250, f1: 500 },
  { id: "mid", label: "Mitten", f0: 500, f1: 2000 },
  { id: "highmid", label: "High-Mids", f0: 2000, f1: 6000 },
  { id: "treble", label: "Höhen", f0: 6000, f1: 12000 },
  { id: "air", label: "Air", f0: 12000, f1: 20000 },
] as const;

export interface Analysis {
  sampleRate: number;
  channelCount: number;
  samples: number;
  duration: number;
  samplePeak: number; samplePeakDb: number;
  truePeak: number; truePeakDb: number;
  rms: number; rmsDb: number;
  crestDb: number;
  integratedLufs: number;
  shortTermMaxLufs: number;
  momentaryMaxLufs: number;
  lra: number;
  dcOffset: number[];
  clippingSamples: number;
  hardClipSamples: number;
  bands: BandEnergy[];
  spectralCentroid: number;
  spectralFlatnessDb: number;
  balanceDb: number;        // RMS L − RMS R (positiv = links lauter)
  corrMean: number;
  corrMin: number;
  msRatioDb: number;        // Side/Mid-Energieverhältnis
  widthEstimate: number;    // 0 = mono, 1 ≈ normale Breite
  loudnessMomentary: Float32Array;  // je 100 ms
  momentaryStep: number;
  loudnessShort: Float32Array;      // 3-s-Fenster
  shortStep: number;
  energyCurve: Float32Array;        // RMS in dB je ~46 ms
  energyStep: number;
  corrCurve: Float32Array;
  corrStep: number;
  spectrumDb: Float32Array;
  spectrumBins: number;
  spectrumNyquist: number;
  pumpingScore: number;     // 0..1 Heuristik
  silent: boolean;
  nanFree: boolean;
}

const BLOCK_S = 0.1; // 100 ms → 4 Blöcke = 400 ms (Momentary), 30 Blöcke = 3 s (Short-Term)

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
  return sorted[idx];
}

export function analyzeAudio(channels: Float32Array[], sampleRate: number): Analysis {
  const chCount = channels.length;
  const n = channels[0].length;
  const duration = n / sampleRate;
  let nanFree = true;

  /* --- Grundpegel, DC, Clipping, RMS --- */
  let samplePeak = 0, rmsSum = 0, clips = 0, hardClips = 0;
  const dc: number[] = [];
  const chRms: number[] = [];
  for (let ch = 0; ch < chCount; ch++) {
    const x = channels[ch];
    let peak = 0, sum = 0, sq = 0;
    for (let i = 0; i < n; i++) {
      const v = x[i];
      if (!Number.isFinite(v)) { nanFree = false; continue; }
      const a = Math.abs(v);
      if (a > peak) peak = a;
      if (a >= 0.999969) clips++;
      if (a >= 1.0) hardClips++;
      sum += v;
      sq += v * v;
    }
    if (peak > samplePeak) samplePeak = peak;
    rmsSum += sq / Math.max(n, 1);
    dc.push(n ? sum / n : 0);
    chRms.push(Math.sqrt(sq / Math.max(n, 1)));
    if (!truePeakChannelIsValid(x)) nanFree = false;
  }
  const rms = Math.sqrt(rmsSum / chCount);

  /* --- True Peak (4x-Oversampling) --- */
  let truePeak = 0;
  for (let ch = 0; ch < chCount; ch++) truePeak = Math.max(truePeak, truePeakChannel(channels[ch]));

  /* --- K-gewichtete Loudness-Blöcke (100 ms) --- */
  const [f1, f2] = kWeightingFilters(sampleRate);
  const blockLen = Math.max(1, Math.floor(sampleRate * BLOCK_S));
  const nBlocks = Math.max(1, Math.floor(n / blockLen));
  const blockL = new Float64Array(nBlocks); // Summe der quadrierten K-Signale aller Kanäle
  for (let ch = 0; ch < chCount; ch++) {
    const st1 = makeBiquadStates(1)[0], st2 = makeBiquadStates(1)[0];
    const x = channels[ch];
    let s1a = 0, s2a = 0, s1b = 0, s2b = 0;
    let b = 0, acc = 0;
    for (let i = 0; i < n; i++) {
      // Stage 1: Shelf
      let xv = x[i];
      let y = f1.b0 * xv + s1a; s1a = f1.b1 * xv - f1.a1 * y + s2a; s2a = f1.b2 * xv - f1.a2 * y;
      // Stage 2: RLB
      xv = y;
      y = f2.b0 * xv + s1b; s1b = f2.b1 * xv - f2.a1 * y + s2b; s2b = f2.b2 * xv - f2.a2 * y;
      acc += y * y;
      if ((i + 1) % blockLen === 0 && b < nBlocks) { blockL[b] += acc; acc = 0; b++; }
    }
    void st1; void st2;
  }
  const blockLufs = new Float32Array(nBlocks);
  for (let b = 0; b < nBlocks; b++) {
    // ITU-R BS.1770-4: mittlere Kanal-Leistungen werden SUMMIERT (nicht gemittelt).
    // Stereo-Links+Rechts ergibt so +3,01 LU gegenüber demselben Pegel in Mono.
    const ms = blockL[b] / blockLen;
    blockLufs[b] = ms > 0 ? -0.691 + 10 * Math.log10(ms) : -200;
  }

  /* --- Gating: integriert (4 Blöcke, Schritt 1) --- */
  const momentary = new Float32Array(Math.max(1, nBlocks - 3)).fill(-200);
  for (let i = 0; i < nBlocks - 3; i++) {
    let ms = 0;
    for (let k = 0; k < 4; k++) ms += Math.pow(10, (blockLufs[i + k] + 0.691) / 10);
    momentary[i] = ms > 0 ? -0.691 + 10 * Math.log10(ms / 4) : -200;
  }
  const absGated: number[] = [];
  for (let i = 0; i < momentary.length; i++) if (momentary[i] > -70) absGated.push(momentary[i]);
  const gammaA = absGated.length ? absGated.reduce((a, v) => a + Math.pow(10, (v + 0.691) / 10), 0) / absGated.length : 0;
  const gammaALu = gammaA > 0 ? -0.691 + 10 * Math.log10(gammaA) : -200;
  const relGated: number[] = [];
  for (const v of absGated) if (v > gammaALu - 10) relGated.push(v);
  const integrated = relGated.length
    ? -0.691 + 10 * Math.log10(relGated.reduce((a, v) => a + Math.pow(10, (v + 0.691) / 10), 0) / relGated.length)
    : -200;

  /* --- Short-Term (3 s, Schritt 0,8 s) und LRA nach EBU Tech 3342 --- */
  const stStepBlocks = 8;
  const stValues: number[] = [];
  for (let i = 0; i + 30 <= nBlocks; i += stStepBlocks) {
    let ms = 0;
    for (let k = 0; k < 30; k++) ms += Math.pow(10, (blockLufs[i + k] + 0.691) / 10);
    const v = ms > 0 ? -0.691 + 10 * Math.log10(ms / 30) : -200;
    stValues.push(v);
  }
  const shortTerm = Float32Array.from(stValues);
  let lra = 0, shortTermMax = -200, momentaryMax = -200;
  for (const v of stValues) if (v > shortTermMax) shortTermMax = v;
  for (let i = 0; i < momentary.length; i++) if (momentary[i] > momentaryMax) momentaryMax = momentary[i];
  const stGated = stValues.filter((v) => v > shortTermMax - 20 && v > -70).sort((a, b) => a - b);
  if (stGated.length >= 4) lra = percentile(stGated, 0.95) - percentile(stGated, 0.1);

  /* --- Spektrum, Bänder, Zentroid, Flatness --- */
  const nfft = 4096;
  const win = hannWindow(nfft);
  const maxFrames = 800;
  const totalFrames = Math.max(1, Math.floor((n - nfft) / (nfft / 2)));
  const stride = Math.max(1, Math.ceil(totalFrames / maxFrames));
  const acc = new Float64Array(nfft / 2 + 1);
  let frames = 0;
  const re = new Float32Array(nfft), im = new Float32Array(nfft);
  for (let f = 0; f < totalFrames; f += stride) {
    const off = f * (nfft / 2);
    if (off + nfft > n) break;
    re.fill(0); im.fill(0);
    for (let ch = 0; ch < chCount; ch++) {
      const x = channels[ch];
      for (let i = 0; i < nfft; i++) re[i] += (x[off + i] * win[i]) / chCount;
    }
    fft(re, im);
    for (let b = 0; b <= nfft / 2; b++) acc[b] += Math.sqrt(re[b] * re[b] + im[b] * im[b]);
    frames++;
  }
  const spectrumDb = new Float32Array(nfft / 2 + 1);
  let num = 0, den = 0, geoLog = 0, flat = 0;
  for (let b = 0; b <= nfft / 2; b++) {
    const m = frames ? acc[b] / frames : 0;
    spectrumDb[b] = m > 1e-10 ? 20 * Math.log10(m) : -200;
    const freq = (b * sampleRate) / nfft;
    if (freq >= 30 && freq <= Math.min(18000, sampleRate / 2 - 100) && m > 0) {
      num += freq * m; den += m;
      geoLog += Math.log(m);
      flat += m;
    }
  }
  const centroid = den > 0 ? num / den : 0;
  const binsUsed = den > 0 ? Math.round((Math.min(18000, sampleRate / 2 - 100) - 30) / (sampleRate / nfft)) : 0;
  const flatnessDb = flat > 0 && binsUsed > 0
    ? 10 * (geoLog / binsUsed - Math.log(flat / binsUsed))
    : -100;

  const bands: BandEnergy[] = BAND_DEFS.map((d) => {
    const b0 = Math.floor((d.f0 * nfft) / sampleRate);
    const b1 = Math.min(nfft / 2, Math.ceil((d.f1 * nfft) / sampleRate));
    let e = 0;
    for (let b = b0; b < b1; b++) e += (frames ? acc[b] / frames : 0) ** 2;
    return { id: d.id, label: d.label, f0: d.f0, f1: d.f1, db: e > 0 ? 10 * Math.log10(e) : -200 };
  });

  /* --- Energiekurve (~46 ms) + Pumping-Heuristik --- */
  const eHop = 2048;
  const eLen = Math.max(1, Math.floor(n / eHop));
  const energyCurve = new Float32Array(eLen);
  for (let i = 0; i < eLen; i++) {
    let sq = 0;
    for (let ch = 0; ch < chCount; ch++) {
      const x = channels[ch];
      for (let j = i * eHop; j < Math.min(n, (i + 1) * eHop); j++) sq += x[j] * x[j];
    }
    const r = Math.sqrt(sq / (eHop * chCount));
    energyCurve[i] = r > 1e-8 ? linToDb(r) : -160;
  }

  /* --- Stereo: Balance, Korrelation, M/S --- */
  const balanceDb = chCount >= 2 && chRms[1] > 1e-9 ? linToDb(chRms[0] / chRms[1]) : 0;
  const corrHop = Math.max(4096, eHop);
  const cLen = Math.max(1, Math.floor(n / corrHop));
  const corrCurve = new Float32Array(cLen);
  let corrSum = 0, corrW = 0, corrMin = 1;
  for (let i = 0; i < cLen; i++) {
    if (chCount < 2) { corrCurve[i] = 1; continue; }
    const L = channels[0], R = channels[1];
    let ml = 0, mr = 0;
    const s = i * corrHop, e = Math.min(n, s + corrHop);
    for (let j = s; j < e; j++) { ml += L[j]; mr += R[j]; }
    ml /= (e - s); mr /= (e - s);
    let cxy = 0, cxx = 0, cyy = 0, en = 0;
    for (let j = s; j < e; j++) {
      const dl = L[j] - ml, dr = R[j] - mr;
      cxy += dl * dr; cxx += dl * dl; cyy += dr * dr;
      en += dl * dl + dr * dr;
    }
    const r = cxx > 1e-12 && cyy > 1e-12 ? cxy / Math.sqrt(cxx * cyy) : 1;
    corrCurve[i] = r;
    if (en > 1e-8) { corrSum += r * en; corrW += en; if (r < corrMin) corrMin = r; }
  }
  const corrMean = corrW > 0 ? corrSum / corrW : 1;
  let msRatioDb = -200, widthEstimate = 0;
  if (chCount >= 2) {
    let mE = 0, sE = 0;
    const L = channels[0], R = channels[1];
    const stepS = Math.max(1, Math.floor(n / 200000));
    let cnt = 0;
    for (let j = 0; j < n; j += stepS) {
      const m = (L[j] + R[j]) / 2, s = (L[j] - R[j]) / 2;
      mE += m * m; sE += s * s; cnt++;
    }
    msRatioDb = sE > 1e-16 && mE > 1e-16 ? 10 * Math.log10(sE / mE) : (sE > 0 ? 30 : -200);
    widthEstimate = mE > 1e-16 ? Math.sqrt(sE / mE) : 0;
  }

  /* --- Pumping-Heuristik (modulationsbasiert, als Hypothese gekennzeichnet) --- */
  const envDb = energyCurve;
  let mean = 0; for (let i = 0; i < envDb.length; i++) mean += envDb[i]; mean /= envDb.length;
  let dev = 0; for (let i = 0; i < envDb.length; i++) dev += (envDb[i] - mean) ** 2;
  const modDepth = Math.sqrt(dev / envDb.length);
  const lagMin = Math.max(2, Math.round(0.3 / (eHop / sampleRate)));
  const lagMax = Math.min(envDb.length - 2, Math.round(2.5 / (eHop / sampleRate)));
  let bestAuto = 0;
  for (let lag = lagMin; lag <= lagMax; lag += Math.max(1, Math.round(lag / 8))) {
    let numA = 0, denA = 0;
    for (let i = 0; i + lag < envDb.length; i++) {
      numA += (envDb[i] - mean) * (envDb[i + lag] - mean);
      denA += (envDb[i] - mean) ** 2;
    }
    const ac = denA > 0 ? numA / denA : 0;
    if (ac > bestAuto) bestAuto = ac;
  }
  const pumpingScore = Math.min(1, Math.max(0, (modDepth - 2.5) / 5) * Math.max(0, bestAuto));

  const silent = integrated < -60 && samplePeak < 0.002;

  return {
    sampleRate, channelCount: chCount, samples: n, duration,
    samplePeak, samplePeakDb: linToDb(samplePeak),
    truePeak, truePeakDb: linToDb(truePeak),
    rms, rmsDb: linToDb(rms),
    crestDb: rms > 1e-9 ? linToDb(samplePeak / rms) : 0,
    integratedLufs: integrated, shortTermMaxLufs: shortTermMax, momentaryMaxLufs: momentaryMax, lra,
    dcOffset: dc, clippingSamples: clips, hardClipSamples: hardClips,
    bands, spectralCentroid: centroid, spectralFlatnessDb: flatnessDb,
    balanceDb, corrMean, corrMin, msRatioDb, widthEstimate,
    loudnessMomentary: momentary, momentaryStep: BLOCK_S,
    loudnessShort: shortTerm, shortStep: BLOCK_S * stStepBlocks,
    energyCurve, energyStep: eHop / sampleRate,
    corrCurve, corrStep: corrHop / sampleRate,
    spectrumDb, spectrumBins: nfft / 2 + 1, spectrumNyquist: sampleRate / 2,
    pumpingScore, silent, nanFree,
  };
}

function truePeakChannelIsValid(x: Float32Array): boolean {
  for (let i = 0; i < Math.min(x.length, 4096); i++) if (!Number.isFinite(x[i])) return false;
  return true;
}

/** Min/Max-Peaks für die Wellenformdarstellung (spaltenweise). */
export function computeWavePeaks(channels: Float32Array[], cols: number): { min: Float32Array; max: Float32Array } {
  const n = channels[0].length;
  const min = new Float32Array(cols).fill(0);
  const max = new Float32Array(cols).fill(0);
  const per = Math.max(1, Math.floor(n / cols));
  for (let c = 0; c < cols; c++) {
    const s = c * per, e = Math.min(n, s + per);
    let lo = 0, hi = 0;
    for (let ch = 0; ch < channels.length; ch++) {
      const x = channels[ch];
      for (let i = s; i < e; i++) {
        const v = x[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    min[c] = lo; max[c] = hi;
  }
  return { min, max };
}

export { calcBiquad, processBiquad };
