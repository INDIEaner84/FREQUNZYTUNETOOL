/**
 * Deterministischer Demo-Track-Synthesizer.
 * Erzeugt einen ~40 s langen Song (100 BPM, A-Moll) mit Intro/Verse/Chorus/Outro,
 * damit Analyse-, Mastering- und Struktur-Erkennung sofort ohne eigene Datei
 * getestet werden können. Reine Mathematik – keine Samples, keine KI.
 */
import { makeLcg } from "./dsp";

export type DemoVariant = "am100" | "em122" | "dm92";

export interface DemoResult { channels: Float32Array[]; sampleRate: number; name: string; description: string }

export function generateDemoTrack(sampleRate = 44100, variant: DemoVariant = "am100"): DemoResult {
  const sr = sampleRate;
  const cfg = variant === "em122"
    ? { bpm: 122, transpose: 7, a4: 442, seed: 4242, name: "Indieaner_Demo_EMoll_122BPM_442Hz.wav", desc: "122 BPM, E-Moll (9A), A4 = 442 Hz" }
    : variant === "dm92"
      ? { bpm: 92, transpose: -7, a4: 440, seed: 7771, name: "Indieaner_Demo_DMoll_92BPM_440Hz.wav", desc: "92 BPM, D-Moll (7A), A4 = 440 Hz" }
      : { bpm: 100, transpose: 0, a4: 440, seed: 1337, name: "Indieaner_Demo_AMoll_100BPM.wav", desc: "100 BPM, A-Moll (8A), A4 = 440 Hz" };
  const NOTE = (n: number) => cfg.a4 * Math.pow(2, (n + cfg.transpose - 69) / 12);
  const bpm = cfg.bpm;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = { intro: 3, verse: 6, chorus: 6, outro: 2 };
  const totalBars = bars.intro + bars.verse + bars.chorus + bars.outro;
  const duration = totalBars * bar + 1.2;
  const n = Math.ceil(duration * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const rng = makeLcg(cfg.seed);

  // A-Moll: Am (A C E) / F (F A C) / C (C E G) / G (G B D)
  const verseProg = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]];
  const chorusProg = [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const bassRoots = (prog: number[][]) => prog.map((chord) => chord[0] - 24);

  const addPluck = (t0: number, freq: number, amp: number, pan: number, detuneCents: number) => {
    const s = Math.floor(t0 * sr);
    const len = Math.floor(0.9 * sr);
    const tau = 0.35;
    for (let i = 0; i < len && s + i < n; i++) {
      const t = i / sr;
      const env = Math.exp(-t / tau) * Math.min(1, t / 0.004);
      let v = 0;
      for (let h = 1; h <= 5; h++) v += Math.sin(2 * Math.PI * freq * h * t) / h;
      v *= env * amp * 0.28;
      const f = Math.pow(2, detuneCents / 1200);
      const l = v * Math.cos((pan * Math.PI) / 4), r = v * Math.sin((pan * Math.PI) / 4);
      L[s + i] += l * (0.6 + 0.4 * f);
      R[s + i] += r * (0.6 + 0.4 / f);
    }
  };
  const addPad = (t0: number, freq: number, amp: number) => {
    const s = Math.floor(t0 * sr);
    const len = Math.floor(2.6 * sr);
    for (let i = 0; i < len && s + i < n; i++) {
      const t = i / sr;
      const att = Math.min(1, t / 0.5);
      const rel = Math.min(1, (len / sr - t) / 0.6);
      const env = att * rel * amp * 0.05;
      const vib = 1 + 0.0015 * Math.sin(2 * Math.PI * 0.35 * t);
      const v1 = Math.sin(2 * Math.PI * freq * vib * t) + 0.5 * Math.sin(2 * Math.PI * freq * 2.003 * t);
      const v2 = Math.sin(2 * Math.PI * freq * 1.002 * vib * t + 0.7);
      L[s + i] += v1 * env;
      R[s + i] += v2 * env;
    }
  };
  const addBass = (t0: number, midi: number, dur: number) => {
    const freq = NOTE(midi);
    const s = Math.floor(t0 * sr);
    const len = Math.floor(dur * sr);
    for (let i = 0; i < len && s + i < n; i++) {
      const t = i / sr;
      const env = Math.min(1, t / 0.008) * Math.min(1, (dur - t) / 0.08);
      const v = (Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * freq * 2 * t)) * env * 0.16;
      L[s + i] += v; R[s + i] += v;
    }
  };
  const addKick = (t0: number) => {
    const s = Math.floor(t0 * sr);
    const len = Math.floor(0.22 * sr);
    for (let i = 0; i < len && s + i < n; i++) {
      const t = i / sr;
      const f = 52 + 60 * Math.exp(-t / 0.03);
      const env = Math.exp(-t / 0.09) * 0.5;
      const v = Math.sin(2 * Math.PI * f * t) * env + (rng() - 0.5) * 0.08 * Math.exp(-t / 0.004);
      L[s + i] += v; R[s + i] += v;
    }
  };
  const addSnare = (t0: number) => {
    const s = Math.floor(t0 * sr);
    const len = Math.floor(0.18 * sr);
    for (let i = 0; i < len && s + i < n; i++) {
      const t = i / sr;
      const env = Math.exp(-t / 0.05) * 0.22;
      const v = (rng() * 2 - 1) * env + Math.sin(2 * Math.PI * 190 * t) * env * 0.5;
      L[s + i] += v * 0.8; R[s + i] += v;
    }
  };
  const addHat = (t0: number, open: boolean, pan: number) => {
    const s = Math.floor(t0 * sr);
    const len = Math.floor((open ? 0.12 : 0.045) * sr);
    for (let i = 0; i < len && s + i < n; i++) {
      const t = i / sr;
      const v = (rng() * 2 - 1) * Math.exp(-t / (open ? 0.04 : 0.012)) * 0.075;
      L[s + i] += v * Math.cos((pan * Math.PI) / 4);
      R[s + i] += v * Math.sin((pan * Math.PI) / 4);
    }
  };

  let barIdx = 0;
  const playSection = (prog: number[][], kind: "intro" | "verse" | "chorus" | "outro") => {
    prog.forEach((chord, i) => {
      const t0 = (barIdx + i) * bar;
      for (const midi of chord) {
        addPluck(t0, NOTE(midi + 12), kind === "chorus" ? 1.0 : 0.7, -0.6, -3);
        addPluck(t0 + 0.012, NOTE(midi + 12), kind === "chorus" ? 1.0 : 0.7, 2.6, +3);
      }
      if (kind === "intro" || kind === "outro") for (const midi of chord) addPad(t0, NOTE(midi), 1.0);
      if (kind === "verse" || kind === "chorus") {
        addBass(t0, bassRoots([chord])[0], bar * 0.95);
        for (let b = 0; b < 4; b++) {
          if (kind === "chorus") addKick(t0 + b * beat);
          else if (b === 0 || b === 2) addKick(t0 + b * beat);
          if (b === 1 || b === 3) addSnare(t0 + b * beat);
          const div = kind === "chorus" ? 4 : 2;
          for (let h = 0; h < div; h++) addHat(t0 + b * beat + (h * beat) / div, h === div - 1 && b === 3, b % 2 === 0 ? 1.2 : 2.8);
        }
      }
    });
    barIdx += prog.length;
  };
  playSection(verseProg.slice(0, bars.intro).map((c) => c), "intro");
  playSection(verseProg, "verse");
  playSection(chorusProg, "chorus");
  playSection(verseProg.slice(0, bars.outro), "outro");

  // Peak auf −6 dBFS normalisieren (bewusst Headroom fürs Mastering lassen)
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.5 / Math.max(peak, 1e-6);
  for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  return {
    channels: [L, R], sampleRate: sr,
    name: cfg.name,
    description: `Synthetischer Test-Track: ${cfg.desc}, Abschnitte Intro/Verse/Chorus/Outro`,
  };
}
