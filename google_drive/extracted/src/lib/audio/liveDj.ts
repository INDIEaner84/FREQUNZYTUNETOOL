/**
 * Live-Musik-Player & Dual-Deck Auto-DJ Engine (Web Audio API, 100 % lokal, keine KI).
 * Spielt die komplette Musikbibliothek/Playlist direkt live als nahtloses DJ-Mixset ab:
 *  - Deck A & Deck B mit 3-Band-EQ (+ Kill), DJ-Color-Filter (LP/HP), Beat-Loops & Hot-Cues
 *  - Echtzeit-Übergänge (Equal-Power, Bass-Swap, Filter-Sweep, Beatmatch, Echo-Out, Vinyl-Brake, Hard Cut, Noise-Riser)
 *  - Live-432-Hz-Wiedergabe (exakte individuelle playbackRate pro Track anhand gemessenem A4)
 *  - Live Mono-Check, Stereo-VU-Meter (AnalyserNode) & Media Session API
 */
import { computeWavePeaks } from "./analysis";
import type { PlaylistTrack, TransitionType } from "./djmix";
import { dbToLin } from "./dsp";
import { masterBus } from "./masterBus";
import { getAudioContext } from "./render";

export type DeckId = "A" | "B";
export type RepeatMode = "off" | "all" | "one";

/** Berechnet sicheren Beat-Sync-Faktor (±16 % geklemmt), unabhängig testbar. */
export function computeBeatSyncFactor(selfBpm: number, targetBpm: number): number {
  if (!Number.isFinite(selfBpm) || !Number.isFinite(targetBpm) || selfBpm < 30 || targetBpm < 30) return 1.0;
  let ratio = targetBpm / selfBpm;
  // Halbes/doppeltes Tempo sinnvoll einfangen (z. B. 70 ↔ 140 BPM)
  if (ratio > 1.65) ratio *= 0.5;
  else if (ratio < 0.62) ratio *= 2.0;
  return Math.min(1.16, Math.max(0.84, ratio));
}

/**
 * Drossel für Store-Meldungen: höchstens alle `minMs` ein Update.
 * Reine Rechenlogik (kein Timer) – dadurch ohne AudioContext testbar.
 * Zustandswechsel rufen weiterhin `notify()` direkt auf; nur Fortschritts-Ticks
 * laufen über diese Drossel.
 */
export class EmitThrottle {
  private last = 0;
  constructor(readonly minMs = 250) {}

  /** true = jetzt senden (und Zeitstempel setzen), false = noch zu früh. */
  take(now: number): boolean {
    if (now - this.last >= this.minMs) { this.last = now; return true; }
    return false;
  }

  /** Restzeit bis zum nächsten erlaubten Senden. */
  waitMs(now: number): number { return Math.max(0, this.minMs - (now - this.last)); }

  /** Zeitstempel setzen, wenn direkt gesendet wurde. */
  mark(now: number): void { this.last = now; }
}

export interface DeckEqState {
  lowDb: number;
  midDb: number;
  highDb: number;
  lowKill: boolean;
  midKill: boolean;
  highKill: boolean;
  /** Bipolar DJ Color Filter: −1 (Lowpass) .. 0 (Aus) .. +1 (Highpass) */
  filter: number;
  echoSend: number;       // 0 .. 0.75 manueller Deck-Echo-Anteil
  loopBeats: 0 | 4 | 8 | 16;
  beatSync: boolean;      // Tempo an Gegendeck synchronisiert
  /** Kanal-Trim in dB (Phase 3D: Gain pro Deck, nicht nur EQ). */
  gainDb: number;
  /** Kanal-Fader 0…1,5 (1 = Einheit). */
  channelGain: number;
}

export interface DeckSnapshot {
  trackId: string | null;
  trackIndex: number;
  name: string;
  bpm: number;
  effectiveBpm: number;
  camelot: string;
  detectedA4Hz: number;
  duration: number;
  position: number;
  playing: boolean;
  eq: DeckEqState;
  cues: { label: string; timeSec: number }[];
  /** Manuell gesetzte Cues des Nutzers („Eigene“) – eigene Liste neben Auto-Cues. */
  customCues: { label: string; timeSec: number }[];
  peaks: { min: Float32Array; max: Float32Array } | null;
  loopStart: number;
  loopEnd: number;
  /** Kopfhörer-Vorabhören dieses Decks (Cue-Weg). */
  cueOn: boolean;
}

export interface LiveDjSnapshot {
  activeDeck: DeckId;
  playing: boolean;
  transitioning: boolean;
  transitionType: TransitionType | null;
  transitionProgress: number; // 0..1
  crossfader: number;         // 0 = Deck A, 1 = Deck B
  autoDj: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;             // 0..1
  mono: boolean;
  liveTuneEnabled: boolean;
  liveTargetA4Hz: number;
  normalizeLufs: boolean;
  targetLufs: number;
  deckA: DeckSnapshot;
  deckB: DeckSnapshot;
}

interface InternalDeck {
  id: DeckId;
  track: PlaylistTrack | null;
  trackIndex: number;
  buffer: AudioBuffer | null;
  src: AudioBufferSourceNode | null;
  lowNode: BiquadFilterNode | null;
  midNode: BiquadFilterNode | null;
  highNode: BiquadFilterNode | null;
  filterNode: BiquadFilterNode | null;
  normGain: GainNode | null;
  faderGain: GainNode | null;
  echoSend: GainNode | null;
  cueSend: GainNode | null;
  cueOn: boolean;
  playing: boolean;
  startedAtCtx: number;
  offsetSec: number;
  rate: number;
  eq: DeckEqState;
  customCues: { label: string; timeSec: number }[];
  /** P3: freier Loop-Bereich (Start/Ende) statt fester Beat-Loops. */
  freeLoop: boolean;
}

function defaultEq(): DeckEqState {
  return {
    lowDb: 0, midDb: 0, highDb: 0,
    lowKill: false, midKill: false, highKill: false,
    filter: 0, echoSend: 0, loopBeats: 0, beatSync: false,
    gainDb: 0, channelGain: 1,
  };
}

function makeDeck(id: DeckId): InternalDeck {
  return {
    id, track: null, trackIndex: -1, buffer: null, src: null,
    lowNode: null, midNode: null, highNode: null, filterNode: null,
    normGain: null, faderGain: null, echoSend: null, cueSend: null, cueOn: false,
    playing: false, startedAtCtx: 0, offsetSec: 0, rate: 1, eq: defaultEq(),
    customCues: [], freeLoop: false,
  };
}

export class LiveDjPlayer {
  private ctx: AudioContext | null = null;
  private preBus: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  /** Sammelbus für die Kopfhörer-Vorabhörung (pre-fader, unabhängig vom Crossfader). */
  private cueBus: GainNode | null = null;

  private bufferCache = new WeakMap<PlaylistTrack, AudioBuffer>();
  private peaksCache = new WeakMap<PlaylistTrack, { min: Float32Array; max: Float32Array }>();
  private playlist: PlaylistTrack[] = [];
  private deckA = makeDeck("A");
  private deckB = makeDeck("B");

  private activeDeck: DeckId = "A";
  private crossfader = 0; // 0 = A, 1 = B
  private autoDj = true;
  private shuffle = false;
  private repeat: RepeatMode = "all";
  private volume = 0.9;
  private mono = false;
  private liveTuneEnabled = false;
  private liveTargetA4Hz = 432.0;
  private normalizeLufs = true;
  private targetLufs = -14.0;

  private transitioning = false;
  private transitionType: TransitionType | null = null;
  private transitionStartCtx = 0;
  private transitionDurSec = 6;
  private transitionFrom: DeckId = "A";
  private transitionTo: DeckId = "B";
  private riserNode: AudioBufferSourceNode | null = null;

  private tickHandle: ReturnType<typeof setInterval> | null = null;
  /** Drosselung der Store-Meldungen: höchstens 4 Hz, sofort bei Zustandswechseln. */
  private throttle = new EmitThrottle(250);
  private trailingEmit: ReturnType<typeof setTimeout> | null = null;
  private onChange: (() => void) | null = null;
  private onWillPlay: (() => void) | null = null;

  setCallbacks(onChange: () => void, onWillPlay?: () => void): void {
    this.onChange = onChange;
    this.onWillPlay = onWillPlay ?? null;
  }

  setPlaylist(tracks: PlaylistTrack[]): void {
    this.playlist = tracks;
    // Track-Indizes synchron halten
    for (const d of [this.deckA, this.deckB]) {
      if (d.track) {
        const idx = tracks.findIndex((t) => t.id === d.track!.id);
        d.trackIndex = idx;
        if (idx >= 0) d.track = tracks[idx];
      }
    }
    if (tracks.length === 0) this.stopAll();
    this.notify();
  }

  private ensureGraph(): AudioContext {
    const ctx = getAudioContext();
    if (this.ctx === ctx && this.preBus) return ctx;
    this.ctx = ctx;

    // Direkte Anbindung an den EINEN gemeinsamen Unified Master Bus (kein doppelter Audio-Graph!)
    const busInput = masterBus.ensure(ctx);
    const preMaster = ctx.createGain();
    preMaster.connect(busInput);

    // Deck-Echo-Return (für Echo-Out-Übergänge & manuellen Deck-Echo-Regler)
    const delay = ctx.createDelay(2.0);
    delay.delayTime.value = 0.375;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 450;
    const fb = ctx.createGain();
    fb.gain.value = 0.54;
    delay.connect(hp);
    hp.connect(fb);
    fb.connect(delay);
    hp.connect(preMaster);

    this.preBus = preMaster;
    this.echoDelay = delay;
    // Cue-Bus: hängt NICHT am Master, sondern wird nur an den Cue-Ausgang geroutet.
    const cueBus = ctx.createGain();
    cueBus.gain.value = 1;
    this.cueBus = cueBus;

    this.wireDeck(this.deckA, ctx, preMaster, delay);
    this.wireDeck(this.deckB, ctx, preMaster, delay);
    this.applyCrossfaderGains();
    this.installMediaSession();
    return ctx;
  }

  private getPeaks(track: PlaylistTrack | null): { min: Float32Array; max: Float32Array } | null {
    if (!track) return null;
    const cached = this.peaksCache.get(track);
    if (cached) return cached;
    const p = computeWavePeaks(track.channels, 500);
    this.peaksCache.set(track, p);
    return p;
  }

  private wireDeck(d: InternalDeck, ctx: AudioContext, preMaster: AudioNode, echoDelay: AudioNode): void {
    const low = ctx.createBiquadFilter(); low.type = "lowshelf"; low.frequency.value = 220;
    const mid = ctx.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1000; mid.Q.value = 0.9;
    const high = ctx.createBiquadFilter(); high.type = "highshelf"; high.frequency.value = 4000;
    const flt = ctx.createBiquadFilter(); flt.type = "allpass"; flt.frequency.value = 1000;
    const norm = ctx.createGain(); norm.gain.value = 1;
    const fader = ctx.createGain(); fader.gain.value = d.id === "A" ? 1 : 0;
    const echoSend = ctx.createGain(); echoSend.gain.value = 0;
    const cueSend = ctx.createGain(); cueSend.gain.value = 0;

    low.connect(mid);
    mid.connect(high);
    high.connect(flt);
    flt.connect(norm);
    norm.connect(fader);
    norm.connect(echoSend);
    // Cue greift VOR dem Fader ab: Vorhören funktioniert auch bei geschlossenem Fader.
    norm.connect(cueSend);
    cueSend.connect(this.cueBus!);
    fader.connect(preMaster);
    echoSend.connect(echoDelay);

    d.lowNode = low; d.midNode = mid; d.highNode = high;
    d.filterNode = flt; d.normGain = norm; d.faderGain = fader; d.echoSend = echoSend; d.cueSend = cueSend;
    this.applyDeckEq(d);
  }

  /** Cue-Bus für den Kopfhörer-Ausgang (null, solange kein Audio-Graph läuft). */
  getCueBus(): AudioNode | null { return this.cueBus; }

  /**
   * Stellt sicher, dass der Audio-Graph (und damit der Cue-Bus) existiert.
   * Wird beim Einrichten des Cue-Ausgangs gebraucht, weil der Graph sonst erst
   * beim ersten Abspielen gebaut wird.
   */
  ensureCueBus(): AudioNode | null {
    if (!this.cueBus) this.ensureGraph();
    return this.cueBus;
  }

  /** Kopfhörer-Vorabhören eines Decks ein-/ausschalten (unabhängig vom Crossfader). */
  setDeckCue(deck: DeckId, on: boolean): void {
    const d = this.getDeck(deck);
    d.cueOn = on;
    d.cueSend?.gain.setTargetAtTime(on ? 1 : 0, this.ctx?.currentTime ?? 0, 0.02);
    this.notify();
  }

  isDeckCue(deck: DeckId): boolean { return this.getDeck(deck).cueOn; }

  private getDeck(id: DeckId): InternalDeck { return id === "A" ? this.deckA : this.deckB; }
  private otherDeck(id: DeckId): DeckId { return id === "A" ? "B" : "A"; }

  private buildBuffer(track: PlaylistTrack, ctx: AudioContext): AudioBuffer {
    const cached = this.bufferCache.get(track);
    if (cached) return cached;
    const chCount = Math.max(1, track.channels.length);
    const buf = ctx.createBuffer(chCount, track.channels[0].length, track.sampleRate);
    for (let ch = 0; ch < chCount; ch++) {
      buf.copyToChannel(track.channels[ch] as Float32Array<ArrayBuffer>, ch);
    }
    this.bufferCache.set(track, buf);
    return buf;
  }

  private calcTrackRate(track: PlaylistTrack): number {
    if (!this.liveTuneEnabled) return 1.0;
    const srcA4 = track.tuningConfidence >= 0.2 ? track.detectedA4Hz : 440;
    return Math.min(1.5, Math.max(0.65, this.liveTargetA4Hz / srcA4));
  }

  private calcNormGain(track: PlaylistTrack): number {
    if (!this.normalizeLufs || !Number.isFinite(track.integratedLufs) || track.integratedLufs <= -55) return 1;
    const diffDb = Math.max(-12, Math.min(9, this.targetLufs - track.integratedLufs));
    return dbToLin(diffDb);
  }

  private deckPosition(d: InternalDeck): number {
    if (!d.track) return 0;
    if (!d.playing || !this.ctx) return Math.min(d.track.duration, Math.max(0, d.offsetSec));
    const elapsed = (this.ctx.currentTime - d.startedAtCtx) * d.rate;
    let pos = d.offsetSec + elapsed;
    if ((d.eq.loopBeats > 0 || d.freeLoop) && d.src && d.src.loop && d.src.loopEnd > d.src.loopStart) {
      const len = d.src.loopEnd - d.src.loopStart;
      if (pos >= d.src.loopStart) pos = d.src.loopStart + ((pos - d.src.loopStart) % len);
    }
    return Math.min(d.track.duration, Math.max(0, pos));
  }

  private stopDeckSource(d: InternalDeck): void {
    if (d.src) {
      try { d.src.onended = null; d.src.stop(); } catch { /* bereits gestoppt */ }
      try { d.src.disconnect(); } catch { /* ignore */ }
      d.src = null;
    }
    d.playing = false;
  }

  private startDeck(d: InternalDeck, trackIndex: number, startSec = 0, autoplay = true): void {
    if (trackIndex < 0 || trackIndex >= this.playlist.length) return;
    const ctx = this.ensureGraph();
    if (ctx.state === "suspended") void ctx.resume();

    if (autoplay) this.onWillPlay?.();
    const track = this.playlist[trackIndex];
    this.stopDeckSource(d);
    if (d.track !== track) d.customCues = []; // eigene Cues nur bei echtem Track-Wechsel zurücksetzen
    d.track = track;
    d.trackIndex = trackIndex;
    d.buffer = this.buildBuffer(track, ctx);
    d.rate = this.calcTrackRate(track);
    this.updateMediaPosition(); // P2.6: Track-Wechsel/Start → MediaSession-Position
    d.offsetSec = Math.max(0, Math.min(track.duration - 0.05, startSec));
    d.eq.loopBeats = 0;
    d.freeLoop = false;

    // EQ/Filter zurücksetzen für sauberen Start
    if (d.lowNode && d.midNode && d.highNode && d.filterNode && d.normGain && d.echoSend) {
      const now = ctx.currentTime;
      d.lowNode.gain.cancelScheduledValues(now);
      d.midNode.gain.cancelScheduledValues(now);
      d.highNode.gain.cancelScheduledValues(now);
      d.filterNode.frequency.cancelScheduledValues(now);
      d.echoSend.gain.cancelScheduledValues(now);
      d.echoSend.gain.setValueAtTime(0, now);
      d.normGain.gain.setValueAtTime(this.calcNormGain(track), now);
      this.applyDeckEq(d);
    }

    if (!autoplay) {
      // UX: „Track laden“ = nur laden (Waveform/Position da), KEIN Abspielen.
      d.src = null;
      d.playing = false;
      d.startedAtCtx = ctx.currentTime;
      this.updateMediaPosition(); // P2.6: Position-State auch im Pause-Zustand
      this.updateMediaSession(track);
      this.notify();
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = d.buffer;
    src.playbackRate.setValueAtTime(d.rate, ctx.currentTime);
    src.connect(d.lowNode!);
    src.start(0, d.offsetSec);
    src.onended = () => {
      if (d.src === src) {
        d.playing = false;
        d.src = null;
        if (!this.transitioning && d.id === this.activeDeck) {
          this.handleTrackFinished();
        }
        this.notify();
      }
    };
    d.src = src;
    d.startedAtCtx = ctx.currentTime;
    d.playing = true;
    this.ensureTicker();
    this.updateMediaSession(track);
    this.notify();
  }

  /** UX: Track ins DECK laden, ohne abzuspielen (Deck bestimmt das Ziel). */
  loadDeck(id: DeckId, trackIndex: number): void {
    this.startDeck(this.getDeck(id), trackIndex, 0, false);
  }

  /** Deck leeren (Track entfernen – „Entfernen“ im Deck-Menü). */
  clearDeck(id: DeckId): void {
    const d = this.getDeck(id);
    this.stopDeckSource(d);
    d.track = null;
    d.trackIndex = -1;
    d.buffer = null;
    d.offsetSec = 0;
    d.playing = false;
    d.eq.loopBeats = 0;
    d.freeLoop = false;
    this.updateMediaPosition();
    this.notify();
  }

  private handleTrackFinished(): void {
    const cur = this.getDeck(this.activeDeck);
    if (this.repeat === "one" && cur.trackIndex >= 0) {
      this.playTrack(cur.trackIndex);
      return;
    }
    const nextIdx = this.pickNextIndex();
    if (nextIdx >= 0) {
      this.playTrack(nextIdx);
    } else {
      this.notify();
    }
  }

  private pickNextIndex(): number {
    if (this.playlist.length === 0) return -1;
    const curIdx = this.getDeck(this.activeDeck).trackIndex;
    if (this.shuffle && this.playlist.length > 1) {
      let cand = Math.floor(Math.random() * this.playlist.length);
      if (cand === curIdx) cand = (cand + 1) % this.playlist.length;
      return cand;
    }
    const next = curIdx + 1;
    if (next < this.playlist.length) return next;
    return this.repeat === "all" ? 0 : -1;
  }

  /* ---------------- Öffentliche Steuerung ---------------- */

  playTrack(trackIndex: number, startSec?: number): void {
    if (trackIndex < 0 || trackIndex >= this.playlist.length) return;
    this.cancelTransition();
    const other = this.getDeck(this.otherDeck(this.activeDeck));
    this.stopDeckSource(other);
    const active = this.getDeck(this.activeDeck);
    this.crossfader = this.activeDeck === "A" ? 0 : 1;
    this.applyCrossfaderGains();
    const track = this.playlist[trackIndex];
    const start = startSec !== undefined ? startSec : (track.audibleStartSec ?? 0);
    this.startDeck(active, trackIndex, start);
  }

  togglePlay(): void {
    const active = this.getDeck(this.activeDeck);
    if (active.playing) {
      // Pause beide Decks
      for (const d of [this.deckA, this.deckB]) {
        if (d.playing) {
          d.offsetSec = this.deckPosition(d);
          this.stopDeckSource(d);
        }
      }
      this.cancelTransition();
      this.notify();
    } else if (active.track && active.trackIndex >= 0) {
      this.startDeck(active, active.trackIndex, active.offsetSec);
    } else if (this.playlist.length > 0) {
      this.playTrack(0);
    }
  }

  stopAll(): void {
    this.cancelTransition();
    this.stopDeckSource(this.deckA);
    this.stopDeckSource(this.deckB);
    this.deckA.offsetSec = 0;
    this.deckB.offsetSec = 0;
    this.stopTicker();
    this.notify();
  }

  seekActive(sec: number): void {
    const d = this.getDeck(this.activeDeck);
    if (!d.track || d.trackIndex < 0) return;
    const clamped = Math.max(0, Math.min(d.track.duration - 0.05, sec));
    if (d.playing) this.startDeck(d, d.trackIndex, clamped);
    else { d.offsetSec = clamped; this.notify(); }
  }

  next(): void {
    const nextIdx = this.pickNextIndex();
    if (nextIdx < 0) return;
    const active = this.getDeck(this.activeDeck);
    if (this.autoDj && active.playing) {
      this.triggerTransitionTo(nextIdx);
    } else {
      this.playTrack(nextIdx);
    }
  }

  prev(): void {
    const active = this.getDeck(this.activeDeck);
    if (this.deckPosition(active) > 3) {
      this.seekActive(active.track?.audibleStartSec ?? 0);
      return;
    }
    if (this.playlist.length === 0) return;
    const prevIdx = active.trackIndex > 0 ? active.trackIndex - 1 : (this.repeat === "all" ? this.playlist.length - 1 : 0);
    this.playTrack(prevIdx);
  }

  triggerTransitionNow(): void {
    if (this.transitioning) return;
    const nextIdx = this.pickNextIndex();
    if (nextIdx >= 0) this.triggerTransitionTo(nextIdx);
  }

  /** Führt einen echten Live-Web-Audio-Übergang von activeDeck zum anderen Deck aus! */
  private triggerTransitionTo(
    nextIndex: number,
    override?: { durSec?: number; type?: TransitionType },
  ): void {
    if (nextIndex < 0 || nextIndex >= this.playlist.length) return;
    const ctx = this.ensureGraph();
    const fromId = this.activeDeck;
    const toId = this.otherDeck(fromId);
    const fromDeck = this.getDeck(fromId);
    const toDeck = this.getDeck(toId);
    const outTrack = fromDeck.track;
    const inTrack = this.playlist[nextIndex];
    if (!outTrack) { this.playTrack(nextIndex); return; }

    const type: TransitionType = override?.type ?? outTrack.transitionOut ?? "equal_power";
    const remaining = Math.max(1.2, (outTrack.audibleEndSec ?? outTrack.duration) - this.deckPosition(fromDeck));
    const dur = override?.durSec != null
      ? Math.max(0.5, override.durSec)
      : type === "hard_cut"
        ? 0.25
        : Math.max(1.5, Math.min(outTrack.transitionSec || 6, remaining, inTrack.duration * 0.45));

    this.transitioning = true;
    this.transitionType = type;
    this.transitionFrom = fromId;
    this.transitionTo = toId;
    this.transitionStartCtx = ctx.currentTime;
    this.transitionDurSec = dur;

    // Eingehendes Deck starten (ab hörbarem Beginn, ohne tote Intro-Stille!)
    this.startDeck(toDeck, nextIndex, inTrack.audibleStartSec ?? 0);

    const now = ctx.currentTime;
    const fOut = fromDeck.faderGain!.gain;
    const fIn = toDeck.faderGain!.gain;
    fOut.cancelScheduledValues(now);
    fIn.cancelScheduledValues(now);

    // Equal-Power-Kurven (32 Stützstellen)
    const steps = 32;
    const curveOut = new Float32Array(steps);
    const curveIn = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const u = i / (steps - 1);
      curveOut[i] = Math.cos(u * Math.PI * 0.5);
      curveIn[i] = Math.sin(u * Math.PI * 0.5);
    }

    if (type === "hard_cut") {
      fOut.setValueAtTime(1, now);
      fOut.linearRampToValueAtTime(0, now + 0.04);
      fIn.setValueAtTime(0, now);
      fIn.linearRampToValueAtTime(1, now + 0.04);
    } else if (type === "bass_swap" || type === "beatmatch_ramp") {
      fOut.setValueCurveAtTime(curveOut, now, dur);
      fIn.setValueCurveAtTime(curveIn, now, dur);
      // 3-Band Bass-Swap: Track B startet ohne Bass (−24 dB), tauscht genau in der Mitte!
      const midT = now + dur * 0.46;
      const swapT = now + dur * 0.56;
      toDeck.lowNode!.gain.cancelScheduledValues(now);
      toDeck.lowNode!.gain.setValueAtTime(-24, now);
      toDeck.lowNode!.gain.setValueAtTime(-24, midT);
      toDeck.lowNode!.gain.linearRampToValueAtTime(toDeck.eq.lowDb, swapT);

      fromDeck.lowNode!.gain.cancelScheduledValues(now);
      fromDeck.lowNode!.gain.setValueAtTime(fromDeck.eq.lowDb, now);
      fromDeck.lowNode!.gain.setValueAtTime(fromDeck.eq.lowDb, midT);
      fromDeck.lowNode!.gain.linearRampToValueAtTime(-24, swapT);

      // Beatmatch Tempo-Rampe: Ausgangs-Deck zieht sanft Richtung Ziel-BPM (±12 % begrenzt)
      if (type === "beatmatch_ramp" && fromDeck.src && outTrack.bpm > 30 && inTrack.bpm > 30) {
        const ratio = Math.min(1.12, Math.max(0.88, inTrack.bpm / outTrack.bpm));
        fromDeck.src.playbackRate.cancelScheduledValues(now);
        fromDeck.src.playbackRate.setValueAtTime(fromDeck.rate, now);
        fromDeck.src.playbackRate.linearRampToValueAtTime(fromDeck.rate * ratio, now + dur * 0.85);
      }
    } else if (type === "filter_sweep") {
      fOut.setValueCurveAtTime(curveOut, now, dur);
      fIn.setValueCurveAtTime(curveIn, now, dur);
      fromDeck.filterNode!.type = "lowpass";
      fromDeck.filterNode!.Q.setValueAtTime(1.8, now);
      fromDeck.filterNode!.frequency.setValueAtTime(18000, now);
      fromDeck.filterNode!.frequency.exponentialRampToValueAtTime(260, now + dur);

      toDeck.filterNode!.type = "highpass";
      toDeck.filterNode!.Q.setValueAtTime(1.8, now);
      toDeck.filterNode!.frequency.setValueAtTime(2600, now);
      toDeck.filterNode!.frequency.exponentialRampToValueAtTime(25, now + dur);
    } else if (type === "echo_out") {
      const beatSec = outTrack.bpm > 30 ? 60 / outTrack.bpm : 0.5;
      if (this.echoDelay) this.echoDelay.delayTime.setValueAtTime(Math.min(1.5, beatSec * 0.75), now);
      fromDeck.echoSend!.gain.setValueAtTime(0, now);
      fromDeck.echoSend!.gain.linearRampToValueAtTime(0.75, now + dur * 0.25);
      fromDeck.echoSend!.gain.linearRampToValueAtTime(0, now + dur * 0.8);
      fOut.setValueAtTime(1, now);
      fOut.linearRampToValueAtTime(0, now + dur * 0.5);
      fIn.setValueAtTime(0, now);
      fIn.setValueAtTime(0, now + dur * 0.25);
      fIn.linearRampToValueAtTime(1, now + dur * 0.85);
    } else if (type === "vinyl_brake") {
      const brakeDur = dur * 0.62;
      if (fromDeck.src) {
        fromDeck.src.playbackRate.cancelScheduledValues(now);
        fromDeck.src.playbackRate.setValueAtTime(fromDeck.rate, now);
        fromDeck.src.playbackRate.exponentialRampToValueAtTime(0.03, now + brakeDur);
      }
      fOut.setValueAtTime(1, now);
      fOut.setValueAtTime(1, now + brakeDur * 0.75);
      fOut.linearRampToValueAtTime(0, now + brakeDur);
      fIn.setValueAtTime(0, now);
      fIn.setValueAtTime(0, now + Math.max(0, brakeDur - 0.06));
      fIn.linearRampToValueAtTime(1, now + brakeDur + 0.08);
    } else if (type === "noise_riser") {
      fOut.setValueCurveAtTime(curveOut, now, dur);
      fIn.setValueCurveAtTime(curveIn, now, dur);
      this.triggerLiveNoiseRiser(ctx, dur);
    } else {
      // equal_power
      fOut.setValueCurveAtTime(curveOut, now, dur);
      fIn.setValueCurveAtTime(curveIn, now, dur);
    }

    this.notify();
  }

  /**
   * P6: zeitgesteuerte Live-XF-Rampe auf Knopfdruck – rampenweise
   * Crossfade-Übergang über `durSec` mit beliebigem Typ, OHNE Auto-DJ
   * (gleicher Kurven-/Automationsteil wie der Auto-DJ-Trigger).
   */
  startLiveTransition(nextIndex: number, durSec?: number, type?: TransitionType): void {
    this.triggerTransitionTo(nextIndex, { durSec, type });
  }

  /** P6: XF-Rampe auf Knopfdruck auf den NÄCHSTEN Track (gleiche Wahl wie triggerTransitionNow). */
  startLiveTransitionNow(durSec?: number, type?: TransitionType): void {
    if (this.transitioning) return;
    const nextIdx = this.pickNextIndex();
    if (nextIdx >= 0) this.triggerTransitionTo(nextIdx, { durSec, type });
  }

  private triggerLiveNoiseRiser(ctx: AudioContext, dur: number): void {
    try {
      const n = Math.max(1, Math.round(dur * ctx.sampleRate));
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.04;
        b1 = 0.985 * b1 + w * 0.09;
        b2 = 0.95 * b2 + w * 0.14;
        data[i] = (b0 + b1 + b2 + w * 0.15) * 0.35;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.Q.value = 2.0;
      bp.frequency.setValueAtTime(300, ctx.currentTime);
      bp.frequency.exponentialRampToValueAtTime(6000, ctx.currentTime + dur * 0.75);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.22, ctx.currentTime + dur * 0.62);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      src.connect(bp); bp.connect(g); g.connect(this.preBus!);
      src.start();
      this.riserNode = src;
    } catch { /* optional */ }
  }

  private cancelTransition(): void {
    if (!this.transitioning) return;
    this.transitioning = false;
    this.transitionType = null;
    if (this.riserNode) {
      try { this.riserNode.stop(); } catch { /* ignore */ }
      this.riserNode = null;
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const d of [this.deckA, this.deckB]) {
        d.faderGain?.gain.cancelScheduledValues(now);
        d.echoSend?.gain.cancelScheduledValues(now);
        d.echoSend?.gain.setValueAtTime(0, now);
        this.applyDeckEq(d);
      }
    }
  }

  private finishTransition(): void {
    const outDeck = this.getDeck(this.transitionFrom);
    const inDeck = this.getDeck(this.transitionTo);
    this.stopDeckSource(outDeck);
    this.transitioning = false;
    this.transitionType = null;
    this.activeDeck = inDeck.id;
    this.crossfader = inDeck.id === "A" ? 0 : 1;
    // Filter & EQ wieder sauber auf Nutzer-Stellung bringen
    this.applyDeckEq(outDeck);
    this.applyDeckEq(inDeck);
    this.applyCrossfaderGains();
    if (inDeck.track) this.updateMediaSession(inDeck.track);
    this.notify();
  }

  setCrossfader(val: number): void {
    this.crossfader = Math.min(1, Math.max(0, val));
    if (this.transitioning) this.cancelTransition();
    this.applyCrossfaderGains();
    if (this.crossfader < 0.25 && this.deckA.playing) this.activeDeck = "A";
    else if (this.crossfader > 0.75 && this.deckB.playing) this.activeDeck = "B";
    this.notify();
  }

  private applyCrossfaderGains(): void {
    if (!this.ctx || !this.deckA.faderGain || !this.deckB.faderGain) return;
    const now = this.ctx.currentTime;
    const trim = (eq: DeckEqState) => Math.pow(10, eq.gainDb / 20) * Math.min(1.5, Math.max(0, eq.channelGain));
    const gA = Math.cos(this.crossfader * Math.PI * 0.5) * trim(this.deckA.eq);
    const gB = Math.sin(this.crossfader * Math.PI * 0.5) * trim(this.deckB.eq);
    this.deckA.faderGain.gain.setTargetAtTime(gA, now, 0.015);
    this.deckB.faderGain.gain.setTargetAtTime(gB, now, 0.015);
  }

  setAutoDj(on: boolean): void { this.autoDj = on; this.notify(); }
  setShuffle(on: boolean): void { this.shuffle = on; this.notify(); }
  setRepeat(mode: RepeatMode): void { this.repeat = mode; this.notify(); }

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    masterBus.setVolume(this.volume);
    this.notify();
  }

  setMono(on: boolean): void {
    this.mono = on;
    masterBus.setMono(on);
    this.notify();
  }

  /** Lädt gezielt einen Track in Deck A oder Deck B (für echtes Dual-Deck-DJing). */
  loadTrackToDeck(id: DeckId, trackIndex: number, autoplay = true, startSec?: number): void {
    if (trackIndex < 0 || trackIndex >= this.playlist.length) return;
    const d = this.getDeck(id);
    const track = this.playlist[trackIndex];
    const start = startSec !== undefined ? startSec : (track.audibleStartSec ?? 0);
    if (autoplay) {
      this.startDeck(d, trackIndex, start);
      masterBus.setEchoBpm(track.bpm);
    } else {
      this.stopDeckSource(d);
      if (d.track !== track) d.customCues = []; // Track-Wechsel → eigene Cues zurücksetzen
      d.track = track;
      d.trackIndex = trackIndex;
      d.offsetSec = start;
      d.rate = this.calcTrackRate(track);
      this.notify();
    }
  }

  /** Deck einzeln starten/pausieren. */
  toggleDeckPlay(id: DeckId): void {
    const d = this.getDeck(id);
    if (d.playing) {
      d.offsetSec = this.deckPosition(d);
      this.stopDeckSource(d);
      this.notify();
    } else if (d.track && d.trackIndex >= 0) {
      this.startDeck(d, d.trackIndex, d.offsetSec);
    } else if (this.playlist.length > 0) {
      const fallbackIdx = id === "B" && this.playlist.length > 1 ? 1 : 0;
      this.startDeck(d, fallbackIdx, this.playlist[fallbackIdx].audibleStartSec ?? 0);
    }
    this.updateMediaPosition(); // P2.6: MediaSession-Zustand nach Play/Pause
  }

  /** Seek für ein einzelnes Deck. */
  seekDeck(id: DeckId, sec: number): void {
    const d = this.getDeck(id);
    if (!d.track || d.trackIndex < 0) return;
    const clamped = Math.max(0, Math.min(d.track.duration - 0.05, sec));
    if (d.playing) this.startDeck(d, d.trackIndex, clamped);
    else { d.offsetSec = clamped; this.notify(); }
    this.updateMediaPosition();
  }

  /** Eigener Cue am aktuellen Deck-Punkt (oder explizit sec) – wird sortiert und nummeriert. */
  addCustomCue(id: DeckId, sec?: number): void {
    const d = this.getDeck(id);
    if (!d.track) return;
    const at = Math.max(0, Math.min(d.track.duration - 0.05, sec ?? this.deckPosition(d)));
    d.customCues.push({ label: `Cue ${d.customCues.length + 1}`, timeSec: at });
    d.customCues.sort((a, b) => a.timeSec - b.timeSec);
    d.customCues.forEach((c, i) => { c.label = `Cue ${i + 1}`; });
    this.notify();
  }

  /** Eigenen Cue entfernen (Index nach Snapshot-Reihenfolge) und Nummerierung angleichen. */
  removeCustomCue(id: DeckId, idx: number): void {
    const d = this.getDeck(id);
    if (idx < 0 || idx >= d.customCues.length) return;
    d.customCues.splice(idx, 1);
    d.customCues.forEach((c, i) => { c.label = `Cue ${i + 1}`; });
    this.notify();
  }

  /** Beat-Sync: passt die Abspielgeschwindigkeit des Decks an das BPM des anderen Decks an. */
  toggleBeatSync(id: DeckId): void {
    const d = this.getDeck(id);
    const other = this.getDeck(this.otherDeck(id));
    if (!d.track) return;
    const nextSync = !d.eq.beatSync;
    d.eq = { ...d.eq, beatSync: nextSync };
    const baseRate = this.calcTrackRate(d.track);
    const syncFactor = nextSync && other.track
      ? computeBeatSyncFactor(d.track.bpm * baseRate, other.track.bpm * other.rate)
      : 1.0;
    const newRate = baseRate * syncFactor;
    if (this.ctx && d.playing && d.src) {
      const now = this.ctx.currentTime;
      d.offsetSec = this.deckPosition(d);
      d.startedAtCtx = now;
      d.rate = newRate;
      d.src.playbackRate.setTargetAtTime(newRate, now, 0.03);
    } else {
      d.rate = newRate;
    }
    this.notify();
  }

  /** Session-Wiederherstellung an exakt derselben Position & Crossfader-Stellung. */
  restoreSessionState(activeDeck: DeckId, trackIdx: number, positionSec: number, crossfader: number, autoplay: boolean): void {
    this.cancelTransition();
    this.stopDeckSource(this.deckA);
    this.stopDeckSource(this.deckB);
    this.activeDeck = activeDeck;
    this.crossfader = Math.min(1, Math.max(0, crossfader));
    if (trackIdx >= 0 && trackIdx < this.playlist.length) {
      this.loadTrackToDeck(activeDeck, trackIdx, autoplay, positionSec);
    }
    this.applyCrossfaderGains();
    this.notify();
  }

  setLiveTuning(enabled: boolean, targetA4Hz?: number): void {
    this.liveTuneEnabled = enabled;
    if (targetA4Hz !== undefined) this.liveTargetA4Hz = Math.min(480, Math.max(380, targetA4Hz));
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const d of [this.deckA, this.deckB]) {
        if (d.track && d.playing && d.src) {
          d.offsetSec = this.deckPosition(d);
          d.startedAtCtx = now;
          d.rate = this.calcTrackRate(d.track);
          d.src.playbackRate.setTargetAtTime(d.rate, now, 0.03);
        }
      }
    }
    this.notify();
  }

  setNormalize(enabled: boolean, targetLufs: number): void {
    this.normalizeLufs = enabled;
    this.targetLufs = targetLufs;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const d of [this.deckA, this.deckB]) {
        if (d.track && d.normGain) d.normGain.gain.setTargetAtTime(this.calcNormGain(d.track), now, 0.03);
      }
    }
    this.notify();
  }

  setDeckEq(id: DeckId, patch: Partial<DeckEqState>): void {
    const d = this.getDeck(id);
    d.eq = { ...d.eq, ...patch };
    this.applyDeckEq(d);
    if (patch.loopBeats !== undefined) this.applyDeckLoop(d);
    if (patch.gainDb !== undefined || patch.channelGain !== undefined) this.applyCrossfaderGains();
    this.notify();
  }

  private applyDeckEq(d: InternalDeck): void {
    if (!this.ctx || !d.lowNode || !d.midNode || !d.highNode || !d.filterNode) return;
    const now = this.ctx.currentTime;
    d.lowNode.gain.setTargetAtTime(d.eq.lowKill ? -36 : d.eq.lowDb, now, 0.015);
    d.midNode.gain.setTargetAtTime(d.eq.midKill ? -36 : d.eq.midDb, now, 0.015);
    d.highNode.gain.setTargetAtTime(d.eq.highKill ? -36 : d.eq.highDb, now, 0.015);
    if (Math.abs(d.eq.filter) < 0.03) {
      d.filterNode.type = "allpass";
    } else if (d.eq.filter < 0) {
      d.filterNode.type = "lowpass";
      d.filterNode.Q.setValueAtTime(1.8, now);
      const fc = 18000 * Math.pow(240 / 18000, -d.eq.filter);
      d.filterNode.frequency.setTargetAtTime(fc, now, 0.02);
    } else {
      d.filterNode.type = "highpass";
      d.filterNode.Q.setValueAtTime(1.8, now);
      const fc = 30 * Math.pow(5500 / 30, d.eq.filter);
      d.filterNode.frequency.setTargetAtTime(fc, now, 0.02);
    }
    if (d.echoSend && !this.transitioning) {
      d.echoSend.gain.setTargetAtTime(Math.max(0, Math.min(0.75, d.eq.echoSend)), now, 0.02);
    }
  }

  private applyDeckLoop(d: InternalDeck): void {
    if (!d.src || !d.track) return;
    if (d.eq.loopBeats === 0) {
      d.src.loop = false;
      d.freeLoop = false; // Beat-Loop „aus“ beendet auch die freie Region
      return;
    }
    d.freeLoop = false; // fester Beat-Loop ersetzt die freie Region
    const pos = this.deckPosition(d);
    const beatSec = d.track.bpm > 30 ? 60 / d.track.bpm : 0.5;
    const len = beatSec * d.eq.loopBeats;
    const end = Math.min(d.track.duration - 0.02, pos + len);
    if (end - pos > 0.25) {
      d.src.loopStart = pos;
      d.src.loopEnd = end;
      d.src.loop = true;
    }
  }

  /**
   * Manueller Loop mit eigenen In/Out-Punkten (Loop-In/Out, Phase 3C).
   * `active=false` oder `endSec=null` schaltet den Loop aus.
   */
  setDeckLoopRange(id: DeckId, startSec: number, endSec: number | null, active = true): boolean {
    const d = this.getDeck(id);
    if (!d.src || !d.track) return false;
    if (!active || endSec === null || endSec - startSec <= 0.05) {
      d.src.loop = false;
      d.eq = { ...d.eq, loopBeats: 0 };
      this.notify();
      return false;
    }
    d.src.loopStart = Math.max(0, Math.min(startSec, d.track.duration - 0.06));
    d.src.loopEnd = Math.min(d.track.duration, Math.max(startSec + 0.05, endSec));
    d.src.loop = true;
    d.eq = { ...d.eq, loopBeats: 0 };
    this.notify();
    return true;
  }

  getDeckLoopRange(id: DeckId): { startSec: number; endSec: number; active: boolean } | null {
    const d = this.getDeck(id);
    if (!d.src || !d.src.loop) return null;
    return { startSec: d.src.loopStart, endSec: d.src.loopEnd, active: true };
  }

  /** Loop-Retrigger: an den Loop-Anfang springen, Loop bleibt aktiv. */
  retriggerDeckLoop(id: DeckId): boolean {
    const d = this.getDeck(id);
    if (!d.src || !d.src.loop) return false;
    this.seekDeck(id, d.src.loopStart);
    return true;
  }

  /**
   * P3: frei definierbare Loop-Region (Audit §5) – Start/Ende in
   * Sekunden, ersetzt den festen Beat-Loop; min. 0.1 s.
   */
  setLoopRegion(id: DeckId, startSec: number, endSec: number): void {
    const d = id === "A" ? this.deckA : this.deckB;
    if (!d.src || !d.track) return;
    const lo = Math.max(0, Math.min(startSec, endSec));
    const hi = Math.min(d.track.duration, Math.max(startSec, endSec));
    if (hi - lo < 0.1) return;
    d.src.loopStart = lo;
    d.src.loopEnd = hi;
    d.src.loop = true;
    d.eq.loopBeats = 0;
    d.freeLoop = true;
    this.notify();
  }

  /** P3: freie Loop-Region aufheben. */
  clearLoopRegion(id: DeckId): void {
    const d = id === "A" ? this.deckA : this.deckB;
    if (!d.src) return;
    d.src.loop = false;
    d.freeLoop = false;
    this.notify();
  }

  /**
   * P4: Abspielrate direkt setzen (PracticePassage-Tempo-Rampe).
   * Position wird vor dem Wechsel gesichert, Rate weich angefahren.
   */
  setDeckRate(id: DeckId, rate: number): void {
    const d = id === "A" ? this.deckA : this.deckB;
    if (!d.track || !Number.isFinite(rate) || rate <= 0) return;
    const r = Math.max(0.25, Math.min(4, rate));
    if (this.ctx && d.playing && d.src) {
      const now = this.ctx.currentTime;
      d.offsetSec = this.deckPosition(d);
      d.startedAtCtx = now;
      d.rate = r;
      d.src.playbackRate.setTargetAtTime(r, now, 0.05);
    } else {
      d.rate = r;
    }
    this.notify();
  }

  /** P4: Rate auf den Track-Basiswert (Key/Tempo-Korrektur) zurücksetzen. */
  resetDeckRate(id: DeckId): void {
    const d = id === "A" ? this.deckA : this.deckB;
    if (!d.track) return;
    const base = this.calcTrackRate(d.track);
    if (this.ctx && d.playing && d.src) {
      const now = this.ctx.currentTime;
      d.offsetSec = this.deckPosition(d);
      d.startedAtCtx = now;
      d.rate = base;
      d.src.playbackRate.setTargetAtTime(base, now, 0.05);
    } else {
      d.rate = base;
    }
    this.notify();
  }

  /** P4: sanfter Aus-Fade des Decks über `durSec` (PracticePassage-Auto-Stopp). */
  fadeDeckOut(id: DeckId, durSec: number): void {
    const d = id === "A" ? this.deckA : this.deckB;
    if (!this.ctx || !d.faderGain || !d.playing) return;
    const now = this.ctx.currentTime;
    const g = d.faderGain.gain;
    const dur = Math.max(0.1, durSec);
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.linearRampToValueAtTime(0.0001, now + dur);
  }

  /** Echtzeit-Stereo-Pegel (0..1) direkt vom gemeinsamen Unified Master Bus. */
  getLevels(): { l: number; r: number; clip: boolean } {
    const f = masterBus.getVisualFrame();
    return { l: f.l, r: f.r, clip: f.clip };
  }

  /* ---------------- Ticker für Auto-DJ & Crossfader-Fortschritt ---------------- */

  private ensureTicker(): void {
    if (this.tickHandle !== null) return;
    this.tickHandle = globalThis.setInterval(() => this.tick(), 110);
  }

  private stopTicker(): void {
    if (this.tickHandle !== null) {
      globalThis.clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
    if (this.trailingEmit !== null) {
      globalThis.clearTimeout(this.trailingEmit);
      this.trailingEmit = null;
    }
  }

  private tick(): void {
    if (!this.ctx) return;
    if (this.transitioning) {
      const u = Math.min(1, (this.ctx.currentTime - this.transitionStartCtx) / Math.max(0.1, this.transitionDurSec));
      this.crossfader = this.transitionFrom === "A" ? u : 1 - u;
      if (u >= 1) {
        this.finishTransition();
        return;
      }
      this.notifyThrottled();
      return;
    }

    const active = this.getDeck(this.activeDeck);
    if (!active.playing || !active.track) return;

    // Auto-DJ: Rechtzeitig vor hörbarem Track-Ende den nahtlosen Übergang einleiten
    if (this.autoDj && this.playlist.length > 1 && active.eq.loopBeats === 0) {
      const pos = this.deckPosition(active);
      const end = active.track.audibleEndSec ?? active.track.duration;
      const lead = active.track.transitionOut === "hard_cut"
        ? 0.35
        : Math.max(1.5, Math.min(active.track.transitionSec || 6, active.track.duration * 0.4));
      if (end - pos <= lead) {
        const nextIdx = this.pickNextIndex();
        if (nextIdx >= 0 && nextIdx !== active.trackIndex) {
          this.triggerTransitionTo(nextIdx);
        }
      }
    }
  }

  private installMediaSession(): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler("play", () => { if (!this.getSnapshot().playing) this.togglePlay(); });
      navigator.mediaSession.setActionHandler("pause", () => { if (this.getSnapshot().playing) this.togglePlay(); });
      navigator.mediaSession.setActionHandler("nexttrack", () => this.next());
      navigator.mediaSession.setActionHandler("previoustrack", () => this.prev());
    } catch { /* Browser unterstützt nicht alle Handler */ }
  }

  private updateMediaSession(track: PlaylistTrack): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.name.replace(/\.[^.]+$/, ""),
        artist: `${track.bpm} BPM · ${track.camelot.code}${this.liveTuneEnabled ? ` · ${this.liveTargetA4Hz.toFixed(0)} Hz` : ""}`,
        album: "Indieaner Live-DJ Studio",
      });
    } catch { /* ignore */ }
  }

  /** Fortschritt für Media-Controls (P2.6): duration/position/playbackRate. */
  private updateMediaPosition(): void {
    const ms = typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null;
    if (!ms || typeof ms.setPositionState !== "function") return;
    try {
      const d = this.getDeck("A");
      const track = d.track ?? this.getDeck("B").track;
      if (!track || track.duration <= 0) return;
      const pos = Math.min(track.duration, Math.max(0, d.offsetSec || 0));
      ms.setPositionState({ duration: track.duration, position: pos, playbackRate: d.rate || 1 });
    } catch { /* Browser-Unterschiede ignorieren */ }
  }

  getSnapshot(): LiveDjSnapshot {
    const snap = (d: InternalDeck): DeckSnapshot => ({
      trackId: d.track?.id ?? null,
      trackIndex: d.trackIndex,
      name: d.track?.name ?? "Deck leer",
      bpm: d.track?.bpm ?? 0,
      effectiveBpm: d.track ? Math.round(d.track.bpm * d.rate * 10) / 10 : 0,
      camelot: d.track?.camelot.code ?? "–",
      detectedA4Hz: d.track?.detectedA4Hz ?? 440,
      duration: d.track?.duration ?? 0,
      position: this.deckPosition(d),
      playing: d.playing,
      eq: { ...d.eq },
      cues: d.track?.cuePoints ?? [],
      customCues: d.customCues.map((c) => ({ ...c })),
      peaks: this.getPeaks(d.track),
      loopStart: d.src?.loop ? d.src.loopStart : 0,
      loopEnd: d.src?.loop ? d.src.loopEnd : 0,
      cueOn: d.cueOn,
    });
    const prog = this.transitioning && this.ctx
      ? Math.min(1, Math.max(0, (this.ctx.currentTime - this.transitionStartCtx) / Math.max(0.1, this.transitionDurSec)))
      : 0;
    return {
      activeDeck: this.activeDeck,
      playing: this.deckA.playing || this.deckB.playing,
      transitioning: this.transitioning,
      transitionType: this.transitionType,
      transitionProgress: prog,
      crossfader: this.crossfader,
      autoDj: this.autoDj,
      shuffle: this.shuffle,
      repeat: this.repeat,
      volume: this.volume,
      mono: this.mono,
      liveTuneEnabled: this.liveTuneEnabled,
      liveTargetA4Hz: this.liveTargetA4Hz,
      normalizeLufs: this.normalizeLufs,
      targetLufs: this.targetLufs,
      deckA: snap(this.deckA),
      deckB: snap(this.deckB),
    };
  }

  /** Sofort melden (Zustandswechsel). */
  private notify(): void {
    this.throttle.mark(Date.now());
    this.emitCount++;
    this.onChange?.();
  }

  /**
   * Gedrosselt melden – für reine Fortschritts-Ticks (Übergang).
   * Die Animation im UI läuft ohnehin über rAF/`getDeckPosition()`; niemand
   * braucht 9 volle Store-Updates pro Sekunde für einen Fortschrittsbalken.
   */
  private notifyThrottled(): void {
    const now = Date.now();
    if (this.throttle.take(now)) { this.notify(); return; }
    if (this.trailingEmit !== null) return;
    // Nachlauf, damit der letzte Fortschritt nicht hängen bleibt.
    this.trailingEmit = globalThis.setTimeout(() => {
      this.trailingEmit = null;
      this.notify();
    }, this.throttle.waitMs(now));
  }

  /** Live-Position ohne Snapshot-Erzeugung (für rAF-Playheads). */
  getDeckPosition(id: DeckId): number {
    const d = this.getDeck(id);
    return this.deckPosition(d);
  }

  isDeckPlaying(id: DeckId): boolean { return this.getDeck(id).playing; }

  /** Anzahl Store-Meldungen (nur für Tests/Diagnose). */
  getEmitCount(): number { return this.emitCount; }
  private emitCount = 0;
}
