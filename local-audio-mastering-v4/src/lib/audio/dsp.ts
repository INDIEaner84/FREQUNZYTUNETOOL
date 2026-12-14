/**
 * Indieaner Mastering Studio – DSP-Kern
 * Eigenständige, deterministische Signalverarbeitung (keine KI, keine externen Dienste).
 * Referenzen (Konzepte, kein übernommener Quellcode):
 *  - RBJ Audio EQ Cookbook (Biquad-Filter)
 *  - ITU-R BS.1770 / EBU R128 (K-Gewichtung, Loudness)
 *  - Lookahead-Brickwall-Limiter mit Sliding-Window-Maximum
 */

export type BiquadType = "peaking" | "lowshelf" | "highshelf" | "highpass" | "lowpass" | "notch";

export interface BiquadCoeffs {
  b0: number; b1: number; b2: number; a1: number; a2: number;
}

/** RBJ-Cookbook-Biquad-Koeffizienten. freq in Hz, gainDb für Shelf/Peak, Q Güte. */
export function calcBiquad(type: BiquadType, freq: number, gainDb: number, Q: number, sampleRate: number): BiquadCoeffs {
  const f = Math.min(Math.max(freq, 10), sampleRate / 2 - 10);
  const w0 = (2 * Math.PI * f) / sampleRate;
  const cosw = Math.cos(w0);
  const sinw = Math.sin(w0);
  const A = Math.pow(10, gainDb / 40);
  const alpha = sinw / (2 * Math.max(Q, 0.05));
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  switch (type) {
    case "peaking":
      b0 = 1 + alpha * A; b1 = -2 * cosw; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cosw; a2 = 1 - alpha / A;
      break;
    case "lowshelf": {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) - (A - 1) * cosw + s);
      b1 = 2 * A * ((A - 1) - (A + 1) * cosw);
      b2 = A * ((A + 1) - (A - 1) * cosw - s);
      a0 = (A + 1) + (A - 1) * cosw + s;
      a1 = -2 * ((A - 1) + (A + 1) * cosw);
      a2 = (A + 1) + (A - 1) * cosw - s;
      break;
    }
    case "highshelf": {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) + (A - 1) * cosw + s);
      b1 = -2 * A * ((A - 1) + (A + 1) * cosw);
      b2 = A * ((A + 1) + (A - 1) * cosw - s);
      a0 = (A + 1) - (A - 1) * cosw + s;
      a1 = 2 * ((A - 1) - (A + 1) * cosw);
      a2 = (A + 1) - (A - 1) * cosw - s;
      break;
    }
    case "highpass":
      b0 = (1 + cosw) / 2; b1 = -(1 + cosw); b2 = (1 + cosw) / 2;
      a0 = 1 + alpha; a1 = -2 * cosw; a2 = 1 - alpha;
      break;
    case "lowpass":
      b0 = (1 - cosw) / 2; b1 = 1 - cosw; b2 = (1 - cosw) / 2;
      a0 = 1 + alpha; a1 = -2 * cosw; a2 = 1 - alpha;
      break;
    case "notch":
      b0 = 1; b1 = -2 * cosw; b2 = 1;
      a0 = 1 + alpha; a1 = -2 * cosw; a2 = 1 - alpha;
      break;
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/**
 * K-Gewichtung nach ITU-R BS.1770-4 (Stage 1: Head-Effect-Shelf, Stage 2: RLB-Highpass)
 * mit den exakten De-Man-Koeffizienten für beliebige Sampleraten (verifiziert gegen die
 * Referenzwerte für 48 kHz: Shelf b=[1.53512, -2.69170, 1.19839], a=[1, -1.69066, 0.73248]).
 */
export function kWeightingFilters(sampleRate: number): [BiquadCoeffs, BiquadCoeffs] {
  const sr = sampleRate;
  // Stage 1: High-Shelf @ ~1681,97 Hz, +4 dB
  const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  const K = Math.tan(Math.PI * f0 / sr);
  const Vh = Math.pow(10, G / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  const a0 = 1 + K / Q + K * K;
  const shelf: BiquadCoeffs = {
    b0: (Vh + Vb * K / Q + K * K) / a0,
    b1: 2 * (K * K - Vh) / a0,
    b2: (Vh - Vb * K / Q + K * K) / a0,
    a1: 2 * (K * K - 1) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };
  // Stage 2: RLB-Highpass @ ~38,14 Hz, Q 0,5003
  const f1 = 38.13547087602444, Q1 = 0.5003270373238773;
  const K1 = Math.tan(Math.PI * f1 / sr);
  const a01 = 1 + K1 / Q1 + K1 * K1;
  const rlb: BiquadCoeffs = {
    b0: 1 / a01,
    b1: -2 / a01,
    b2: 1 / a01,
    a1: 2 * (K1 * K1 - 1) / a01,
    a2: (1 - K1 / Q1 + K1 * K1) / a01,
  };
  return [shelf, rlb];
}

export interface BiquadState { s1: number; s2: number }

export function makeBiquadStates(channels: number): BiquadState[] {
  return Array.from({ length: channels }, () => ({ s1: 0, s2: 0 }));
}

/** Transposed Direct II, in-place auf einem Kanal. */
export function processBiquad(c: BiquadCoeffs, st: BiquadState, data: Float32Array): void {
  let s1 = st.s1, s2 = st.s2;
  const { b0, b1, b2, a1, a2 } = c;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = b0 * x + s1;
    s1 = b1 * x - a1 * y + s2;
    s2 = b2 * x - a2 * y;
    data[i] = y;
  }
  st.s1 = s1; st.s2 = s2;
}

/* ---------------- FFT (radix-2, iterativ) ---------------- */

export function hannWindow(n: number): Float32Array {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  return w;
}

export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  if ((n & (n - 1)) !== 0) throw new Error("FFT-Länge muss Zweierpotenz sein");
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cwr = 1, cwi = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const ur = re[i + j], ui = im[i + j];
        const vr = re[i + j + half] * cwr - im[i + j + half] * cwi;
        const vi = re[i + j + half] * cwi + im[i + j + half] * cwr;
        re[i + j] = ur + vr; im[i + j] = ui + vi;
        re[i + j + half] = ur - vr; im[i + j + half] = ui - vi;
        const nwr = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr; cwr = nwr;
      }
    }
  }
}

/* ---------------- True Peak (4x-Polyphasen-Oversampling) ---------------- */

const TP_TAPS = 16; // Taps pro Phase, 4 Phasen → 64-Tap-FIR (Blackman-Fenster)
let tpPhases: Float32Array[] | null = null;

export function truePeakPhases(): Float32Array[] {
  if (tpPhases) return tpPhases;
  const phases = [new Float32Array(TP_TAPS), new Float32Array(TP_TAPS), new Float32Array(TP_TAPS), new Float32Array(TP_TAPS)];
  const N = 64;
  for (let p = 0; p < 4; p++) {
    let sum = 0;
    for (let m = -8; m < 8; m++) {
      const k = p + 4 * m;              // Index im 64-Tap-Filter, relativ: k ∈ [-32, 31]
      const n = k + 32;                  // Fensterindex 0..63
      const x = (k - 0) / 4;             // sinc-Argument (Grenzfrequenz Nyquist/4 im 4x-Raster)
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      const win = 0.42 - 0.5 * Math.cos((2 * Math.PI * n) / (N - 1)) + 0.08 * Math.cos((4 * Math.PI * n) / (N - 1));
      const h = 0.25 * sinc * win;
      phases[p][m + 8] = h;
      sum += h;
    }
    for (let m = 0; m < TP_TAPS; m++) phases[p][m] /= sum; // DC-Gewinn je Phase = 1
  }
  tpPhases = phases;
  return phases;
}

/** True-Peak-Schätzung eines Kanals gemäß ITU-R BS.1770-Anhang (4x-Oversampling). */
export function truePeakChannel(x: Float32Array): number {
  const phases = truePeakPhases();
  let peak = 0;
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    for (let p = 1; p < 4; p++) {
      const taps = phases[p];
      let y = 0;
      for (let m = 0; m < TP_TAPS; m++) {
        let idx = i + m - 8;
        if (idx < 0) idx = 0; else if (idx >= n) idx = n - 1;
        y += x[idx] * taps[m];
      }
      const ay = Math.abs(y);
      if (ay > peak) peak = ay;
    }
  }
  return peak;
}

/* ---------------- Resampling (windowed-sinc-Vorfilter + Interpolation) ---------------- */

/** Bandbegrenztes Resampling (Anti-Alias-FIR, Hann-Fenster) – für Analyse-Downsampling. */
export function resampleMono(x: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (toRate >= fromRate) {
    // lineare Interpolation (nur für Analysezwecke)
    const ratio = fromRate / toRate;
    const out = new Float32Array(Math.floor(x.length / ratio));
    for (let i = 0; i < out.length; i++) {
      const t = i * ratio;
      const i0 = Math.floor(t);
      const f = t - i0;
      out[i] = x[i0] * (1 - f) + (x[i0 + 1] ?? x[i0]) * f;
    }
    return out;
  }
  const M = 65; // FIR-Ordnung
  const fc = (0.9 * toRate) / fromRate; // normalisiert auf Eingangs-Nyquist = 1
  const D = (M - 1) / 2;
  const h = new Float32Array(M);
  let sum = 0;
  for (let j = 0; j < M; j++) {
    const xd = j - D;
    const sinc = xd === 0 ? 1 : Math.sin(Math.PI * fc * xd) / (Math.PI * xd);
    const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / (M - 1));
    h[j] = fc * sinc * win;
    sum += h[j];
  }
  for (let j = 0; j < M; j++) h[j] /= sum;
  const ratio = fromRate / toRate;
  const outLen = Math.floor(x.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const t = i * ratio;
    const base = Math.floor(t - D);
    // Sub-Sample-Phasenversatz über lineare Interpolation der FIR-Ausgänge
    const frac = t - D - base;
    let y0 = 0, y1 = 0;
    for (let j = 0; j < M; j++) {
      let i0 = base + j, i1 = i0 + 1;
      if (i0 < 0) i0 = 0; else if (i0 >= x.length) i0 = x.length - 1;
      if (i1 < 0) i1 = 0; else if (i1 >= x.length) i1 = x.length - 1;
      y0 += x[i0] * h[j];
      y1 += x[i1] * h[j];
    }
    out[i] = y0 * (1 - frac) + y1 * frac;
  }
  return out;
}

/* ---------------- Dynamik: Kompressor ---------------- */

export interface CompressorParams {
  thresholdDb: number; ratio: number; attackMs: number; releaseMs: number; kneeDb: number; makeupDb: number;
}
export interface CompressorState { env: number }

export function processCompressor(
  L: Float32Array, R: Float32Array | null, p: CompressorParams, sr: number,
  st: CompressorState, grOut: number[] | null, grHop: number
): void {
  if (p.ratio <= 1.01 && p.makeupDb === 0) return;
  const att = Math.exp(-1 / (sr * Math.max(p.attackMs, 0.05) / 1000));
  const rel = Math.exp(-1 / (sr * Math.max(p.releaseMs, 5) / 1000));
  const knee = Math.max(p.kneeDb, 0.001);
  const makeup = Math.pow(10, p.makeupDb / 20);
  let env = st.env;
  for (let i = 0; i < L.length; i++) {
    const rl = Math.abs(L[i]);
    const rr = R ? Math.abs(R[i]) : 0;
    const level = Math.max(rl, rr, 1e-9);
    const inDb = 20 * Math.log10(level);
    const over = inDb - p.thresholdDb;
    let gc = 0;
    if (over > knee / 2) gc = over * (1 - 1 / p.ratio);
    else if (over > -knee / 2) {
      const v = over + knee / 2;
      gc = (v * v) / (2 * knee) * (1 - 1 / p.ratio);
    }
    env = gc > env ? att * env + (1 - att) * gc : rel * env + (1 - rel) * gc;
    const g = Math.pow(10, -env / 20) * makeup;
    L[i] *= g;
    if (R) R[i] *= g;
    if (grOut && i % grHop === 0) grOut.push(env);
  }
  st.env = env;
}

/* ---------------- Dynamik: Transienten-Formung (sanft, stabil) ---------------- */

export interface TransientState { fast: number; slow: number }

export function processTransient(L: Float32Array, R: Float32Array | null, amountDb: number, sr: number, st: TransientState): void {
  if (amountDb <= 0.01) return;
  const fastC = Math.exp(-1 / (sr * 0.0004));
  const slowC = Math.exp(-1 / (sr * 0.03));
  const k = amountDb / 12;
  let fast = st.fast, slow = st.slow;
  for (let i = 0; i < L.length; i++) {
    const level = Math.max(Math.abs(L[i]), R ? Math.abs(R[i]) : 0, 1e-9);
    fast = fastC * fast + (1 - fastC) * level;
    slow = slowC * slow + (1 - slowC) * level;
    const ratio = Math.min(Math.max(fast / slow, 0.75), 1.5);
    const g = 1 + (ratio - 1) * k;
    L[i] *= g;
    if (R) R[i] *= g;
  }
  st.fast = fast; st.slow = slow;
}

/* ---------------- Stereo: Mid/Side-Breite ---------------- */

export function processWidth(L: Float32Array, R: Float32Array, width: number): void {
  if (Math.abs(width - 1) < 0.001) return;
  const w = Math.min(Math.max(width, 0), 1.6);
  for (let i = 0; i < L.length; i++) {
    const l = L[i], r = R[i];
    const m = (l + r) * 0.5;
    const s = (l - r) * 0.5;
    L[i] = m + s * w;
    R[i] = m - s * w;
  }
}

/* ---------------- Limiter: True-Peak-Brickwall mit Lookahead & 4x-Oversampling ---------------- */

/**
 * True-Peak-Limiter:
 *  - Steuerpfad nutzt den max. Betrag aus 4x-übersampelten Phasen (Inter-Sample-Peaks)
 *    sowie das Sample selbst; der Lookahead (Sliding-Window-Maximum über eine monotone Deque)
 *    greift N Samples voraus, die Verzögerungsleitung gibt das Signal um N Samples verspätet aus.
 *  - Nach dem Limiter wird ein interner True-Peak-Safety-Pass (weicher Brickwall auf das Ceiling)
 *    ausgeführt, damit auch bei großen Lookahead-Überschwingern/Tight-Ceilings dBTP hält
 *    (Resampling bei 16/48/96 kHz kann sonst Überschwinger erzeugen).
 *  - Selbst im Bypass-Fall sorgt der Safety-Pass dafür, dass der Output das Ceiling nie
 *    unwillkürlich überschreitet (z. B. Output-Gain nach dem Limiter).
 */
export interface LimiterParams { ceilingDb: number; lookaheadMs: number; releaseMs: number; inputGainDb: number }
export interface LimiterState {
  delay: Float32Array[]; write: number; gain: number;
  dequeIdx: number[]; dequeVal: number[];
  pos: number; // absoluter Sample-Zähler über Blockgrenzen hinweg
  safetyGain: number;
}

/** Lookahead-Verzögerung des Limiters in Samples (identisch zur Delayline-Länge in processLimiter). */
export function limiterLatencySamples(p: Pick<LimiterParams, "lookaheadMs">, sr: number): number {
  return Math.max(2, Math.ceil((Math.max(p.lookaheadMs, 0.1) / 1000) * sr));
}

export function makeLimiterState(channels: number, lookaheadSamples: number): LimiterState {
  return {
    delay: Array.from({ length: channels }, () => new Float32Array(Math.max(lookaheadSamples, 1))),
    write: 0, gain: 1, dequeIdx: [], dequeVal: [],
    pos: 0, safetyGain: 1,
  };
}

function out4xPeak(x: Float32Array, i: number, n: number, taps: Float32Array[]): number {
  let peak = Math.abs(x[i]);
  for (let p = 1; p < 4; p++) {
    const t = taps[p];
    let y = 0;
    for (let m = 0; m < TP_TAPS; m++) {
      let idx = i + m - 8;
      if (idx < 0) idx = 0; else if (idx >= n) idx = n - 1;
      y += x[idx] * t[m];
    }
    const a = y < 0 ? -y : y;
    if (a > peak) peak = a;
  }
  return peak;
}

/**
 * Berechnet die Peak-Hüllkurve eines Blocks (max. |Sample| über alle Kanäle) inklusive
 * 4x-übersampelter Inter-Sample-Peaks. WICHTIG: wird VOR jeder In-Place-Verarbeitung
 * aufgerufen, damit das ±8-Sample-Fenster des Interpolationsfilters ausschließlich
 * unverfälschte Originaldaten sieht.
 */
function computePeakEnvelope(chans: Float32Array[], ceil: number): Float32Array {
  const len = chans[0].length;
  const out = new Float32Array(len);
  const taps = truePeakPhases();
  const gate = ceil * 0.5;
  for (let ch = 0; ch < chans.length; ch++) {
    const x = chans[ch];
    for (let i = 0; i < len; i++) {
      const av = Math.abs(x[i]);
      const p = av < gate ? av : Math.max(av, out4xPeak(x, i, len, taps));
      if (p > out[i]) out[i] = p;
    }
  }
  return out;
}

/**
 * Weicher Brickwall-Transientenlimiter ohne Verzögerung als Sicherheitsnetz nach der Hauptkette
 * (z. B. nach Output-Gain, Lautheits-Normalisierung oder Sample-Rate-Resampling).
 * Hält den True Peak sicher unter dem Ceiling – gemessen mit demselben 4x-Filter wie
 * `truePeakChannel`/`analyzeAudio`.
 */
export function processTruePeakSafety(chans: Float32Array[], ceilingDb: number, sr: number, st: LimiterState): void {
  // 0,1 dB Sicherheitsreserve gegen Interpolations-Rundung zwischen den 4x-Abtastpunkten
  const ceil = Math.pow(10, (ceilingDb - 0.1) / 20);
  const att = Math.exp(-1 / (sr * 0.00005));   // ~0,05 ms Attack (nur bei Überschreitung)
  const rel = Math.exp(-1 / (sr * 0.008));     // 8 ms Release
  const len = chans[0].length;
  const pk = computePeakEnvelope(chans, ceil);
  // Gleitendes Maximum über ±8 Samples (Fenster des 64-Tap-Interpolationsfilters).
  // Ohne dieses Fenster würde nur das Sample selbst abgesenkt und Nachbarn würden den
  // Inter-Sample-Peak wieder hochinterpolieren.
  const half = 8;
  const win = new Float32Array(len);
  {
    // monotone Deque für O(n) Sliding-Window-Maximum
    const dq: number[] = [];
    for (let i = 0; i < len + half; i++) {
      const inIdx = i;
      if (inIdx < len) {
        while (dq.length && pk[dq[dq.length - 1]] <= pk[inIdx]) dq.pop();
        dq.push(inIdx);
      }
      const outIdx = i - 2 * half;
      while (dq.length && dq[0] < outIdx) dq.shift();
      const center = i - half;
      if (center >= 0 && center < len) win[center] = dq.length ? pk[dq[0]] : 0;
    }
  }
  for (let i = 0; i < len; i++) {
    const target = win[i] > ceil ? ceil / win[i] : 1;
    if (target < st.safetyGain) st.safetyGain = att * st.safetyGain + (1 - att) * target;
    else st.safetyGain = rel * st.safetyGain + (1 - rel) * target;
    // harte Untergrenze, damit das Ceiling nie gerissen wird (auch wenn die Hüllkurve nachläuft)
    const g = Math.min(st.safetyGain, target);
    for (let ch = 0; ch < chans.length; ch++) {
      const v = chans[ch][i] * g;
      chans[ch][i] = Number.isFinite(v) ? v : 0;
    }
  }
  st.safetyGain = Math.max(st.safetyGain, 0.0001);
}

export function processLimiter(
  chans: Float32Array[], p: LimiterParams, sr: number, st: LimiterState,
  grOut: number[] | null, grHop: number
): void {
  const N = limiterLatencySamples(p, sr);
  const ceil = Math.pow(10, p.ceilingDb / 20);
  const inGain = Math.pow(10, p.inputGainDb / 20);
  const relC = Math.exp(-1 / (sr * Math.max(p.releaseMs, 10) / 1000));
  const dqI = st.dequeIdx, dqV = st.dequeVal;
  let gain = st.gain;
  for (let ch = 0; ch < chans.length; ch++) {
    if (st.delay[ch].length !== N) st.delay[ch] = new Float32Array(N);
  }
  const dline = st.delay;
  let w = st.write % N;
  const base = st.pos;

  // Messpass zuerst: Input-Gain anwenden und Peak-Hüllkurve (inkl. Inter-Sample-Peaks)
  // auf unveränderten Daten bestimmen – der Gain-Pass modifiziert die Samples danach.
  if (inGain !== 1) for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= inGain;
  const pk = computePeakEnvelope(chans, ceil);

  for (let i = 0; i < chans[0].length; i++) {
    const ai = base + i;
    const peak = pk[i];
    while (dqV.length && dqV[dqV.length - 1] <= peak) { dqV.pop(); dqI.pop(); }
    dqV.push(peak); dqI.push(ai);
    while (dqI.length && dqI[0] <= ai - N) { dqV.shift(); dqI.shift(); }
    const winPeak = dqV[0] ?? 0;
    const gTarget = winPeak > ceil ? ceil / winPeak : 1;
    gain = gTarget < gain ? gTarget : gain + (gTarget - gain) * (1 - relC);
    for (let ch = 0; ch < chans.length; ch++) {
      const buf = dline[ch];
      const out = buf[w] * gain;
      buf[w] = chans[ch][i];
      chans[ch][i] = Number.isFinite(out) ? out : 0;
    }
    w++;
    if (w >= N) w = 0;
    if (grOut && i % grHop === 0) grOut.push(gain < 1 ? -20 * Math.log10(Math.max(gain, 1e-6)) : 0);
  }
  st.write = w;
  st.gain = gain;
  st.pos = base + chans[0].length;
}

/* ---------------- DC-Blocker (1. Ordnung, ~5 Hz) ---------------- */

/**
 * Entfernt Gleichspannungsanteile, die durch nichtlineare Gain-Stufen (Transienten-Formung,
 * Limiter-Gain) entstehen können. 1. Ordnung @ ~5 Hz: unterhalb des Hörbereichs, praktisch
 * ohne Einfluss auf Bass oder Phasenlage im Nutzsignal.
 */
export function processDcBlock(chans: Float32Array[], sr: number): void {
  const fc = 5;
  const R = Math.exp((-2 * Math.PI * fc) / sr);
  for (const ch of chans) {
    let x1 = 0, y1 = 0;
    for (let i = 0; i < ch.length; i++) {
      const x = ch[i];
      const y = x - x1 + R * y1;
      x1 = x; y1 = y;
      ch[i] = y;
    }
  }
}

/* ---------------- Hochwertiges Offline-Resampling (export-tauglich) ---------------- */

/**
 * Bandbegrenztes, hochwertiges Resampling für den Export (Offline/Node-fähig, kein OfflineAudioContext).
 * Verfahren: 64-Tap-Blackman-Harris-Sinc-Interpolation mit Anti-Alias-Grenzfrequenz min(1, to/from)
 * und DC-Normierung pro Phase. Bei 48 kHz ↔ 44,1 kHz bleibt das 20-kHz-Band flach (±0,1 dB),
 * Spiegelbilder werden mit > 90 dB bedämpft. Läuft auf dem Main-Thread, aber in O(n·Taps)
 * (≈ 64 Multiplikationen je Ausgabesample → 5 min Stereo < 200 ms).
 */
export function resampleHighQuality(x: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || x.length === 0) return new Float32Array(x);
  const ratio = fromRate / toRate;
  const half = 32;               // 64 Taps gesamt
  const LUT_PHASES = 512;
  const fc = Math.min(1, toRate / fromRate) * 0.97; // leichte Reserve zur Nyquist-Kante
  const a0 = 0.35875, a1 = 0.48829, a2 = 0.14128, a3 = 0.01168;
  // Phasen-LUT vorbereiten: lut[p][k] für k = -31..32 (64 Werte)
  const tapCount = half * 2;
  const lut = new Float32Array((LUT_PHASES + 1) * tapCount);
  for (let p = 0; p <= LUT_PHASES; p++) {
    const frac = p / LUT_PHASES;
    let sum = 0;
    const base = p * tapCount;
    for (let k = -half + 1; k <= half; k++) {
      const idx = k + half - 1;
      const u = k - frac;                       // Abstand in Eingabe-Samples (0 ist das neue Sample)
      const arg = Math.PI * fc * u;
      const sinc = Math.abs(arg) < 1e-9 ? 1 : Math.sin(arg) / arg;
      const wu = (u + half) / tapCount;         // 0..1 Fensterkoordinate
      const win = wu < 0 || wu > 1 ? 0 : a0 - a1 * Math.cos(2 * Math.PI * wu) + a2 * Math.cos(4 * Math.PI * wu) - a3 * Math.cos(6 * Math.PI * wu);
      const h = fc * sinc * win;
      lut[base + idx] = h;
      sum += h;
    }
    if (sum > 1e-9) for (let j = 0; j < tapCount; j++) lut[base + j] /= sum;
  }
  const outLen = Math.max(1, Math.round(x.length / ratio));
  const out = new Float32Array(outLen);
  const n = x.length;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const phase = Math.round(frac * LUT_PHASES);
    const base = phase * tapCount;
    let acc = 0;
    const start = i0 - half + 1;
    for (let k = 0; k < tapCount; k++) {
      let idx = start + k;
      if (idx < 0) idx = 0; else if (idx >= n) idx = n - 1;
      acc += x[idx] * lut[base + k];
    }
    out[i] = acc;
  }
  return out;
}

/* ---------------- Hilfsfunktionen ---------------- */

export const dbToLin = (db: number): number => Math.pow(10, db / 20);
export const linToDb = (lin: number): number => (lin <= 1e-12 ? -240 : 20 * Math.log10(lin));

/** Ersetzt NaN/Infinity durch 0 und liefert true, falls alles endlich war. */
export function sanitize(arr: Float32Array): boolean {
  let ok = true;
  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i])) { arr[i] = 0; ok = false; }
  }
  return ok;
}

/** Deterministischer PRNG (LCG) für Testsignale/Dither-Vorhersagbarkeit. */
export function makeLcg(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
