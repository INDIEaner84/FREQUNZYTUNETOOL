/**
 * MUSCAL Audio, Library & Mix Intelligence – 100 % deterministisch & regelbasiert (keine KI, keine Cloud).
 *
 * Enthält:
 *  - 7 Mix-Persönlichkeiten (Verhaltensprofile, keine starren Genres)
 *  - 4 Dramaturgie-Spannungsbögen (Warm-up → Groove → Peak → Abbau)
 *  - Erklärbare musikalische Übergangsklassifizierung (Harmonic, Beat, Phrase, Energy, Texture, Contrast)
 *  - Regelbasierter Sprachsuch-Parser über echte Messwerte (BPM, Energie, Zentroid, Camelot, Tags, Dauer, Verlauf)
 *  - Feel-Based Control Übersetzer (Wärmer, Räumlicher, Druckvoller, Hypnotischer, Dunkler, Heller …)
 *  - Duplikat-Erkennung & leichtgewichtiges ID3v2-/Dateinamen-Metadaten-Parsing
 *  - Transparentes lokales Mix-Präferenzprofil (statistische Auswertung manueller Nutzer-Übergänge)
 */
import type { Analysis } from "./analysis";
import { camelotDistance, type PlaylistTrack, type TransitionType } from "./djmix";
import type { MusicAnalysis } from "./music";
import type { MasterFxParams } from "./scenes";

/* ---------------- Standard-Tags & Metadaten ---------------- */

export const QUICK_TAGS = ["Warm-up", "Peak-Time", "Afterhour", "Entspannung", "Kopfhörer", "Hypnotic", "Vocal", "Instrumental"] as const;

export interface ParsedMeta {
  title: string;
  artist: string;
  album: string;
  genre: string;
  year: string;
  /** Eingebettetes Cover (ID3v2 APIC, data:-URL) – optional, max. ~2 MB */
  coverDataUrl?: string;
}

/** Liest ID3v2.3/2.4-Textframes + eingebettetes Cover (APIC, falls MP3) oder splittet „Interpret - Titel“. */
export function parseBasicMetadata(buf: ArrayBuffer | null, filename: string): ParsedMeta {
  const cleanName = filename.replace(/\.[^.]+$/, "").replace(/_/g, " ").trim();
  const dashIdx = cleanName.indexOf(" - ");
  const meta: ParsedMeta = {
    title: dashIdx > 0 ? cleanName.slice(dashIdx + 3).trim() : cleanName,
    artist: dashIdx > 0 ? cleanName.slice(0, dashIdx).trim() : "Lokal",
    album: "",
    genre: "",
    year: "",
  };
  if (!buf || buf.byteLength < 16) return meta;
  try {
    // Head-Größe: bis 1 MB, damit auch größere Cover-Bilder im Tag erreichbar sind
    const bytes = new Uint8Array(buf, 0, Math.min(buf.byteLength, 1048576));
    if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return meta; // "ID3"
    const ver = bytes[3];
    if (ver < 3 || ver > 4) return meta;
    const tagSize = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
    const limit = Math.min(bytes.length, 10 + tagSize);
    let pos = 10;
    const decodeText = (slice: Uint8Array): string => {
      if (slice.length <= 1) return "";
      const enc = slice[0];
      const payload = slice.subarray(1);
      if (enc === 3) return new TextDecoder("utf-8", { fatal: false }).decode(payload).replace(/\0/g, "").trim();
      if (enc === 1 || enc === 2) {
        try { return new TextDecoder(enc === 2 ? "utf-16be" : "utf-16", { fatal: false }).decode(payload).replace(/\0/g, "").trim(); }
        catch { /* Fallback ISO */ }
      }
      let s = "";
      for (let i = 0; i < payload.length; i++) if (payload[i] !== 0) s += String.fromCharCode(payload[i]);
      return s.trim();
    };
    const MAX_COVER_BYTES = 2_000_000;
    const bytesToBase64 = (data: Uint8Array): string => {
      let out = "";
      const CH = 0x8000;
      for (let i = 0; i < data.length; i += CH) out += String.fromCharCode(...data.subarray(i, Math.min(data.length, i + CH)));
      return btoa(out);
    };
    // APIC: [encoding 1B][MIME null-terminated Latin1][picture type 1B][description null-term. (enc)][image data]
    const parseApic = (data: Uint8Array): string | undefined => {
      if (data.length < 6) return undefined;
      const enc = data[0];
      let p = 1;
      const mimeStart = p;
      while (p < data.length && data[p] !== 0) p++;
      const mime = String.fromCharCode(...data.subarray(mimeStart, p)).toLowerCase();
      if (p + 2 >= data.length) return undefined;
      p++;            // Null-Terminator MIME
      p++;            // picture type
      // Beschreibung: bei UTF-16 zwei Null-Bytes, sonst eines
      if (enc === 1 || enc === 2) {
        while (p + 1 < data.length && !(data[p] === 0 && data[p + 1] === 0)) p += 2;
        p += 2;
      } else {
        while (p < data.length && data[p] !== 0) p++;
        p++;
      }
      if (p >= data.length) return undefined;
      const img = data.subarray(p);
      if (img.length < 32 || img.length > MAX_COVER_BYTES) return undefined;
      // Bildformat ausschließlich über Magic-Bytes bestimmen (kein Vertrauen in Tag-Angaben)
      let safeMime = "";
      if (img[0] === 0xff && img[1] === 0xd8) safeMime = "image/jpeg";
      else if (img[0] === 0x89 && img[1] === 0x50 && img[2] === 0x4e && img[3] === 0x47) safeMime = "image/png";
      else if (img[0] === 0x47 && img[1] === 0x49 && img[2] === 0x46) safeMime = "image/gif";
      else if (img[0] === 0x52 && img[1] === 0x49 && img[2] === 0x46 && img[3] === 0x46 && img[8] === 0x57 && img[9] === 0x45) safeMime = "image/webp";
      else return undefined;
      void mime;
      try { return `data:${safeMime === "image/jpg" ? "image/jpeg" : safeMime};base64,${bytesToBase64(img)}`; }
      catch { return undefined; }
    };

    while (pos + 10 <= limit) {
      const id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const size = ver === 4
        ? ((bytes[pos + 4] & 0x7f) << 21) | ((bytes[pos + 5] & 0x7f) << 14) | ((bytes[pos + 6] & 0x7f) << 7) | (bytes[pos + 7] & 0x7f)
        : (bytes[pos + 4] << 24) | (bytes[pos + 5] << 16) | (bytes[pos + 6] << 8) | bytes[pos + 7];
      if (size <= 0 || pos + 10 + size > limit) break;
      const data = bytes.subarray(pos + 10, pos + 10 + size);
      if (id === "TIT2") { const v = decodeText(data); if (v) meta.title = v; }
      else if (id === "TPE1") { const v = decodeText(data); if (v) meta.artist = v; }
      else if (id === "TALB") { const v = decodeText(data); if (v) meta.album = v; }
      else if (id === "TCON") { const v = decodeText(data); if (v) meta.genre = v; }
      else if (id === "TYER" || id === "TDRC") { const v = decodeText(data); if (v) meta.year = v.slice(0, 4); }
      else if (id === "APIC") {
        // Front-Cover (picture type 3) bevorzugen, sonst das erste gültige Bild behalten
        let q = 1;
        while (q < data.length && data[q] !== 0) q++;
        const picType = data[q + 1] ?? -1;
        const cover = parseApic(data);
        if (cover && (picType === 3 || !meta.coverDataUrl)) meta.coverDataUrl = cover;
      }
      pos += 10 + size;
    }
  } catch {
    /* Defekter Header → sauberer Dateinamen-Fallback */
  }
  return meta;
}

/** Berechnet messbare Energie (0..1), Helligkeit (0..1), Vocal-Indikator (0..1) & Mood-Label. */
export function deriveTrackProfile(a: Analysis, m: MusicAnalysis | null): {
  energy: number;
  brightness: number;
  vocalScore: number;
  mood: string;
  autoTags: string[];
} {
  const lufsNorm = Math.min(1, Math.max(0, (a.integratedLufs + 28) / 20));
  const onsetNorm = m ? Math.min(1, Math.max(0, m.onsetRate / 5.5)) : 0.4;
  const densityNorm = Math.min(1, Math.max(0, (16 - a.crestDb) / 11));
  const energy = Math.round((lufsNorm * 0.42 + onsetNorm * 0.36 + densityNorm * 0.22) * 100) / 100;

  const brightness = Math.round(Math.min(1, Math.max(0, (a.spectralCentroid - 450) / 3000)) * 100) / 100;

  // Einfacher spektraler Indikator für Mitten-/Präsenzanteil (keine KI-Stimmerkennung!)
  const midBand = a.bands.find((b) => b.id === "mid")?.db ?? -60;
  const hiMidBand = a.bands.find((b) => b.id === "highmid")?.db ?? -60;
  const subBand = a.bands.find((b) => b.id === "sub")?.db ?? -60;
  const vocalRaw = ((midBand + hiMidBand) * 0.5 - subBand + 14) / 24;
  const vocalScore = Math.round(Math.min(1, Math.max(0, vocalRaw)) * 100) / 100;

  const isMinor = m?.keyMode === "Moll";
  let mood = "Ausgeglichen";
  if (energy < 0.34) mood = isMinor ? "Atmosphärisch / Tief" : "Ruhig / Warm";
  else if (energy < 0.64) mood = brightness < 0.4 ? "Hypnotisch / Warm" : isMinor ? "Melodisch / Fokussiert" : "Groovig / Offen";
  else mood = brightness < 0.42 ? "Treibend / Dunkel" : isMinor ? "Intensiv / Energetisch" : "Euphorisch / Kraftvoll";

  const autoTags: string[] = [];
  if (energy < 0.38) autoTags.push("Entspannung");
  else if (energy < 0.62) autoTags.push("Warm-up");
  else autoTags.push("Peak-Time");
  if (brightness < 0.38 && isMinor) autoTags.push("Hypnotic");
  if (vocalScore < 0.42) autoTags.push("Instrumental");

  return { energy, brightness, vocalScore, mood, autoTags };
}

/* ---------------- 7 Mix-Persönlichkeiten ---------------- */

export type MixPersonalityId =
  | "hypnotic_journey"
  | "melodic_flow"
  | "hard_techno_drive"
  | "progressive_build"
  | "emotional_cinematic"
  | "experimental_glitch"
  | "ambient_exploration";

export interface MixPersonality {
  id: MixPersonalityId;
  name: string;
  tagline: string;
  defaultSec: number;
  defaultArc: DramaturgyArcId;
  harmonicWeight: number;   // Gewichtung Camelot-Nähe
  bpmWeight: number;        // Gewichtung BPM-Nähe
  preferredPool: TransitionType[];
  description: string;
}

export const MIX_PERSONALITIES: MixPersonality[] = [
  {
    id: "hypnotic_journey",
    name: "Hypnotic Journey",
    tagline: "Lange, fließende Übergänge · streng harmonisch",
    defaultSec: 12,
    defaultArc: "journey",
    harmonicWeight: 20,
    bpmWeight: 1.0,
    preferredPool: ["bass_swap", "filter_sweep", "equal_power", "beatmatch_ramp"],
    description: "Minimiert harte Brüche, hält den Groove stabil und wechselt Bässe weich auf den Mittelpunkt.",
  },
  {
    id: "melodic_flow",
    name: "Melodic Flow",
    tagline: "Harmonische Brücken · weiche Ausklänge",
    defaultSec: 10,
    defaultArc: "journey",
    harmonicWeight: 24,
    bpmWeight: 0.7,
    preferredPool: ["equal_power", "bass_swap", "echo_out", "filter_sweep"],
    description: "Priorisiert direkte Camelot-Nachbarn (0–1 Schritt), damit sich Harmonien organisch verweben.",
  },
  {
    id: "hard_techno_drive",
    name: "Hard Techno Drive",
    tagline: "Straff · rhythmisch · hoher Vorwärtsdruck",
    defaultSec: 6,
    defaultArc: "rising",
    harmonicWeight: 10,
    bpmWeight: 1.3,
    preferredPool: ["beatmatch_ramp", "bass_swap", "noise_riser", "hard_cut"],
    description: "Fokussiert auf Tempo-Stabilität, direkte Bass-Swaps, Spannungs-Riser und präzise Drops.",
  },
  {
    id: "progressive_build",
    name: "Progressive Build",
    tagline: "Kontinuierlicher Aufbau bis zum Finale",
    defaultSec: 10,
    defaultArc: "rising",
    harmonicWeight: 16,
    bpmWeight: 0.9,
    preferredPool: ["beatmatch_ramp", "filter_sweep", "noise_riser", "bass_swap"],
    description: "Führt das Set geordnet von ruhigem Warm-up Schritt für Schritt zur maximalen Energie.",
  },
  {
    id: "emotional_cinematic",
    name: "Emotional Cinematic",
    tagline: "Dramaturgisch · weite Echos & Sweeps",
    defaultSec: 9,
    defaultArc: "journey",
    harmonicWeight: 18,
    bpmWeight: 0.45,
    preferredPool: ["echo_out", "filter_sweep", "equal_power"],
    description: "Lässt Themen ausatmen und verbindet auch unterschiedliche Tempi elegant über Echo-Outs.",
  },
  {
    id: "experimental_glitch",
    name: "Experimental Glitch",
    tagline: "Bewusste Kontraste · Brakes & Cuts",
    defaultSec: 5,
    defaultArc: "steady",
    harmonicWeight: 6,
    bpmWeight: 0.3,
    preferredPool: ["vinyl_brake", "hard_cut", "echo_out", "filter_sweep"],
    description: "Setzt gezielt starke Stil- und Energie-Kontraste mit Plattenspieler-Stopps und Cuts.",
  },
  {
    id: "ambient_exploration",
    name: "Ambient Exploration",
    tagline: "Sehr lange Textur-Überblendungen",
    defaultSec: 14,
    defaultArc: "cooldown",
    harmonicWeight: 22,
    bpmWeight: 0.25,
    preferredPool: ["equal_power", "filter_sweep", "echo_out"],
    description: "Sanfte 14-Sekunden-Überblendungen ohne abrupte Dynamik- oder Basssprünge.",
  },
];

export function getMixPersonality(id: MixPersonalityId): MixPersonality {
  return MIX_PERSONALITIES.find((p) => p.id === id) ?? MIX_PERSONALITIES[0];
}

/* ---------------- 4 Dramaturgie-Bögen ---------------- */

export type DramaturgyArcId = "journey" | "rising" | "cooldown" | "steady";

export interface DramaturgyArc {
  id: DramaturgyArcId;
  name: string;
  stages: string[];
  targetEnergyAt: (u: number) => number; // u ∈ [0, 1]
}

export const DRAMATURGY_ARCS: DramaturgyArc[] = [
  {
    id: "journey",
    name: "Night Journey (Warm-up → Peak → Abbau)",
    stages: ["Warm-up", "Groove", "Peak", "Release"],
    targetEnergyAt: (u) => 0.25 + 0.68 * Math.sin(Math.pow(u, 0.85) * Math.PI * 0.88),
  },
  {
    id: "rising",
    name: "Steigende Energie (Build-up)",
    stages: ["Intro", "Aufbau", "Drive", "Finale"],
    targetEnergyAt: (u) => 0.2 + 0.75 * u,
  },
  {
    id: "cooldown",
    name: "Afterhour / Abbau (Cool-down)",
    stages: ["Peak", "Groove", "Soft", "Ausklang"],
    targetEnergyAt: (u) => 0.85 - 0.65 * u,
  },
  {
    id: "steady",
    name: "Konstanter Fluss (ohne Brüche)",
    stages: ["Flow 1", "Flow 2", "Flow 3", "Flow 4"],
    targetEnergyAt: () => 0.55,
  },
];

/** Optimiert die Track-Reihenfolge deterministisch entlang Dramaturgie-Bogen + Camelot + BPM. */
export function arrangeByDramaturgy(
  tracks: PlaylistTrack[],
  arcId: DramaturgyArcId,
  personalityId: MixPersonalityId
): PlaylistTrack[] {
  if (tracks.length <= 2) {
    if (tracks.length === 2 && arcId === "rising" && (tracks[0].energy ?? 0.5) > (tracks[1].energy ?? 0.5)) {
      return [tracks[1], tracks[0]];
    }
    if (tracks.length === 2 && arcId === "cooldown" && (tracks[0].energy ?? 0.5) < (tracks[1].energy ?? 0.5)) {
      return [tracks[1], tracks[0]];
    }
    return [...tracks];
  }
  const arc = DRAMATURGY_ARCS.find((a) => a.id === arcId) ?? DRAMATURGY_ARCS[0];
  const pers = getMixPersonality(personalityId);
  const remaining = [...tracks];
  const total = tracks.length;

  // Starttrack möglichst nah an Zielenergie bei u = 0 wählen
  const e0 = arc.targetEnergyAt(0);
  remaining.sort((a, b) => Math.abs((a.energy ?? 0.5) - e0) - Math.abs((b.energy ?? 0.5) - e0));
  const ordered: PlaylistTrack[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const slot = ordered.length;
    const u = slot / (total - 1);
    const targetE = arc.targetEnergyAt(u);
    const prev = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestCost = Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const eDiff = Math.abs((cand.energy ?? 0.5) - targetE);
      const cDist = camelotDistance(prev.camelot, cand.camelot);
      const bpmDiff = Math.abs(prev.bpm - cand.bpm);
      const cost = eDiff * 36 + cDist * pers.harmonicWeight + bpmDiff * pers.bpmWeight;
      if (cost < bestCost) { bestCost = cost; bestIdx = i; }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered;
}

/* ---------------- Erklärbare musikalische Übergänge ---------------- */

export type MusicalTransitionCategory =
  | "Harmonic Transition"
  | "Beat Transition"
  | "Phrase Transition"
  | "Energy Transition"
  | "Texture Transition"
  | "Contrast Transition";

export interface TransitionAnalysis {
  category: MusicalTransitionCategory;
  recommendedType: TransitionType;
  recommendedSec: number;
  confidence: number; // 0..100
  camelotDist: number;
  bpmDiff: number;
  energyDelta: number;
  reason: string;
}

export function analyzeTransitionPair(
  a: PlaylistTrack,
  b: PlaylistTrack,
  personalityId: MixPersonalityId,
  userPrefs?: UserMixPreferences
): TransitionAnalysis {
  const pers = getMixPersonality(personalityId);
  const camelotDist = camelotDistance(a.camelot, b.camelot);
  const bpmDiff = Math.round(Math.abs(a.bpm - b.bpm) * 10) / 10;
  const energyDelta = Math.round(((b.energy ?? 0.5) - (a.energy ?? 0.5)) * 100) / 100;
  const brightDiff = Math.abs((b.brightness ?? 0.5) - (a.brightness ?? 0.5));
  const hasPhrase = (a.cuePoints?.length ?? 0) >= 2;

  let category: MusicalTransitionCategory = "Phrase Transition";
  let recType: TransitionType = pers.preferredPool[0] ?? "equal_power";
  let reason = "";

  if (camelotDist <= 1 && bpmDiff <= 8) {
    category = "Harmonic Transition";
    recType = pers.preferredPool.includes("bass_swap") ? "bass_swap" : "equal_power";
    reason = `Tonarten harmonieren direkt (${a.camelot.code} → ${b.camelot.code}) bei geringem Tempo-Abstand (Δ${bpmDiff} BPM). ${
      recType === "bass_swap" ? "Track B startet ohne Bass; am Mittelpunkt wird bei 220 Hz sauber getauscht." : "Fließende Equal-Power-Überblendung ohne Tonart-Konflikt."
    }`;
  } else if (bpmDiff <= 6) {
    category = "Beat Transition";
    recType = pers.preferredPool.includes("beatmatch_ramp") ? "beatmatch_ramp" : "bass_swap";
    reason = `Sehr ähnliches Tempo (${a.bpm} → ${b.bpm} BPM, Δ${bpmDiff}). Beatmatch-Rampe hält den Puls stabil; Bässe überlappen nicht.`;
  } else if (Math.abs(energyDelta) >= 0.25) {
    category = "Energy Transition";
    recType = energyDelta > 0
      ? (pers.preferredPool.includes("noise_riser") ? "noise_riser" : "filter_sweep")
      : (pers.preferredPool.includes("echo_out") ? "echo_out" : "filter_sweep");
    reason = energyDelta > 0
      ? `Spürbarer Energie-Anstieg (+${Math.round(energyDelta * 100)} %). ${recType === "noise_riser" ? "Ein steigender Rausch-Riser baut Spannung auf." : "Der Filter-Sweep öffnet den neuen Track energisch."}`
      : `Gezielter Energie-Abbau (${Math.round(energyDelta * 100)} %). Track A schwingt über ${recType === "echo_out" ? "ein tempo-synchrones Echo" : "einen schließenden Tiefpass"} weich aus.`;
  } else if (bpmDiff > 16 || camelotDist >= 4) {
    category = "Contrast Transition";
    recType = pers.preferredPool.includes("vinyl_brake")
      ? "vinyl_brake"
      : pers.preferredPool.includes("echo_out") ? "echo_out" : "hard_cut";
    reason = `Starker Kontrast (Δ${bpmDiff} BPM, Camelot-Abstand ${camelotDist}). Bewusster Bruch über ${
      recType === "vinyl_brake" ? "Vinyl-Brake + direkten Drop von Track B" : recType === "echo_out" ? "Echo-Out ohne schrägen Beat-Konflikt" : "sauberen Phrase-Cut"
    }.`;
  } else if (brightDiff < 0.16) {
    category = "Texture Transition";
    recType = "filter_sweep";
    reason = `Ähnliche Klangfarbe (Zentroid-Abstand gering). Ein gegenläufiger LP→HP-Filter-Sweep verwebt beide Texturen nahtlos.`;
  } else {
    category = "Phrase Transition";
    recType = "equal_power";
    reason = hasPhrase
      ? `Ausgerichtet am letzten erkannten Abschnitt von Track A (${a.cuePoints![a.cuePoints!.length - 1].label}) mit konstanter Gesamtlautstärke.`
      : `Ausgewogene Equal-Power-Überblendung am hörbaren Ende von Track A.`;
  }

  // Transparentes Einfließen gelernter Nutzerpräferenzen (erst ab ≥ 3 manuellen Entscheidungen)
  let recommendedSec = pers.defaultSec;
  if (userPrefs && userPrefs.totalEdits >= 3) {
    recommendedSec = Math.round(((pers.defaultSec * 0.6 + userPrefs.avgSec * 0.4) * 2)) / 2;
    const topPref = topUserTransition(userPrefs);
    if (topPref && topPref !== recType && bpmDiff <= 12 && pers.preferredPool.includes(topPref)) {
      recType = topPref;
      reason += ` (Berücksichtigt dein gelerntes Mixprofil: bevorzugt ${topPref}, Ø ${userPrefs.avgSec.toFixed(1)} s.)`;
    }
  }

  // Sicherheits-/Konfidenzwert (0..100 %) rein aus Messabständen
  const harmScore = Math.max(0, 1 - camelotDist / 6);
  const bpmScore = Math.max(0, 1 - bpmDiff / 35);
  const energyScore = Math.max(0, 1 - Math.abs(energyDelta) / 0.8);
  const confidence = Math.round((harmScore * 0.44 + bpmScore * 0.36 + energyScore * 0.2) * 100);

  return { category, recommendedType: recType, recommendedSec, confidence, camelotDist, bpmDiff, energyDelta, reason };
}

/* ---------------- Transparentes Nutzer-Mixprofil (localStorage) ---------------- */

const LS_MIX_PREFS = "muscal.mixprefs.v1";

export interface UserMixPreferences {
  counts: Partial<Record<TransitionType, number>>;
  avgSec: number;
  totalEdits: number;
}

export function loadUserMixPrefs(): UserMixPreferences {
  try {
    const raw = localStorage.getItem(LS_MIX_PREFS);
    if (raw) return JSON.parse(raw) as UserMixPreferences;
  } catch { /* fallback */ }
  return { counts: {}, avgSec: 8, totalEdits: 0 };
}

export function recordUserMixPref(type: TransitionType, sec: number): UserMixPreferences {
  const cur = loadUserMixPrefs();
  const nextTotal = cur.totalEdits + 1;
  const next: UserMixPreferences = {
    counts: { ...cur.counts, [type]: (cur.counts[type] ?? 0) + 1 },
    avgSec: (cur.avgSec * cur.totalEdits + sec) / nextTotal,
    totalEdits: nextTotal,
  };
  try { localStorage.setItem(LS_MIX_PREFS, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function resetUserMixPrefs(): UserMixPreferences {
  const empty: UserMixPreferences = { counts: {}, avgSec: 8, totalEdits: 0 };
  try { localStorage.removeItem(LS_MIX_PREFS); } catch { /* ignore */ }
  return empty;
}

export function topUserTransition(p: UserMixPreferences): TransitionType | null {
  let best: TransitionType | null = null, bestC = 0;
  for (const [k, v] of Object.entries(p.counts) as [TransitionType, number][]) {
    if (v > bestC) { bestC = v; best = k; }
  }
  return best;
}

/* ---------------- Regelbasierter Sprachsuch-Parser für die Bibliothek ---------------- */

export interface LibraryQueryResult {
  query: string;
  matchedIds: string[];
  summary: string;
  appliedRules: string[];
  reasons: Record<string, string>;
  suggestedArc: DramaturgyArcId | null;
  suggestedPersonality: MixPersonalityId | null;
}

export function runLibraryQuery(
  rawQuery: string,
  tracks: PlaylistTrack[],
  referenceTrack: PlaylistTrack | null
): LibraryQueryResult {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return {
      query: "", matchedIds: tracks.map((t) => t.id),
      summary: "Alle Tracks angezeigt.", appliedRules: [], reasons: {},
      suggestedArc: null, suggestedPersonality: null,
    };
  }

  const appliedRules: string[] = [];
  const reasons: Record<string, string> = {};
  let scored = tracks.map((tr) => ({ tr, score: 1, notes: [] as string[] }));
  let suggestedArc: DramaturgyArcId | null = null;
  let suggestedPersonality: MixPersonalityId | null = null;
  let hasStructuredRule = false;

  // Dauerbudget (z. B. "45 min", "10 minuten", "1 min")
  const minMatch = q.match(/(\d+)\s*(min|minute|minuten)/);
  const budgetSec = minMatch ? parseInt(minMatch[1], 10) * 60 : null;
  if (budgetSec) {
    appliedRules.push(`Ziel-Dauer ≤ ${Math.round(budgetSec / 60)} min`);
    hasStructuredRule = true;
  }

  // Energie-Filter
  if (/hohe energie|peak|kraftvoll|druckvoll|hart|party|club|techno/.test(q)) {
    appliedRules.push("Energie hoch (≥ 50 %) / höheres BPM");
    hasStructuredRule = true;
    scored = scored.map((s) => {
      const e = s.tr.energy ?? 0.5;
      const bonus = e >= 0.5 ? 2 + e : e - 0.5;
      return { ...s, score: s.score + bonus, notes: [...s.notes, `Energie ${Math.round(e * 100)} %`] };
    });
    if (/techno|hart/.test(q)) suggestedPersonality = "hard_techno_drive";
  }
  if (/ruhig|entspann|sanft|langsam|einstieg|warm-?up|afterhour|ambient|chill/.test(q)) {
    appliedRules.push("Niedrige bis mittlere Energie / entspanntes Tempo");
    hasStructuredRule = true;
    scored = scored.map((s) => {
      const e = s.tr.energy ?? 0.5;
      const bonus = (1 - e) * 2.2;
      return { ...s, score: s.score + bonus, notes: [...s.notes, `Energie ${Math.round(e * 100)} % · ${s.tr.bpm} BPM`] };
    });
    if (/ambient|entspann/.test(q)) suggestedPersonality = "ambient_exploration";
  }

  // Stimmung / Klangfarbe
  if (/dunkel|düster|dark|hypnot/.test(q)) {
    appliedRules.push("Dunklere Klangfarbe (niedriger Zentroid) / Moll bevorzugt");
    hasStructuredRule = true;
    scored = scored.map((s) => {
      const dark = 1 - (s.tr.brightness ?? 0.5);
      const minorBonus = s.tr.keyMode === "Moll" ? 0.9 : 0;
      return { ...s, score: s.score + dark * 1.8 + minorBonus, notes: [...s.notes, `${s.tr.keyMode}, Helligkeit ${Math.round((s.tr.brightness ?? 0.5) * 100)} %`] };
    });
    suggestedPersonality = "hypnotic_journey";
  }
  if (/hell|brillant|offen|fröhlich|euphor|dur/.test(q)) {
    appliedRules.push("Hellere Klangfarbe / Dur bevorzugt");
    hasStructuredRule = true;
    scored = scored.map((s) => {
      const b = s.tr.brightness ?? 0.5;
      const majorBonus = s.tr.keyMode === "Dur" ? 0.9 : 0;
      return { ...s, score: s.score + b * 1.8 + majorBonus, notes: [...s.notes, `${s.tr.keyMode}, Helligkeit ${Math.round(b * 100)} %`] };
    });
  }
  if (/melod/.test(q)) {
    appliedRules.push("Melodische / harmonische Führung");
    hasStructuredRule = true;
    suggestedPersonality = "melodic_flow";
  }

  // Harmonisch passend zum aktuellen Track
  if (/harmonisch|passt zu|passend|kompatibel/.test(q) && referenceTrack) {
    appliedRules.push(`Camelot-kompatibel zu „${referenceTrack.name.slice(0, 24)}“ (${referenceTrack.camelot.code})`);
    hasStructuredRule = true;
    scored = scored
      .filter((s) => camelotDistance(referenceTrack.camelot, s.tr.camelot) <= 2 || s.tr.id === referenceTrack.id)
      .map((s) => {
        const d = camelotDistance(referenceTrack.camelot, s.tr.camelot);
        const bd = Math.abs(referenceTrack.bpm - s.tr.bpm);
        return { ...s, score: s.score + (3 - d) * 1.8 - bd * 0.03, notes: [...s.notes, `Camelot ${s.tr.camelot.code} (Abstand ${d}), Δ${bd} BPM`] };
      });
  }

  // Favoriten / Verlauf
  if (/favorit|beste|stern|gemocht/.test(q)) {
    appliedRules.push("Nur Favoriten / hohe Bewertung (≥ 4★)");
    hasStructuredRule = true;
    scored = scored.filter((s) => s.tr.favorite || (s.tr.rating ?? 0) >= 4);
  }
  if (/lange nicht|selten|vergessen|ungehört/.test(q)) {
    appliedRules.push("Selten oder am längsten nicht gespielt zuerst");
    hasStructuredRule = true;
    scored.sort((a, b) => (a.tr.playCount ?? 0) - (b.tr.playCount ?? 0) || (a.tr.lastPlayedAt ?? 0) - (b.tr.lastPlayedAt ?? 0));
    scored.forEach((s) => s.notes.push(`${s.tr.playCount ?? 0}× gespielt`));
  }

  // Dramaturgie-Sortierung
  if (/steigend|aufbau|warm-?up.*peak/.test(q)) {
    suggestedArc = "rising";
    appliedRules.push("Sortierung: steigende Energie");
    hasStructuredRule = true;
    scored.sort((a, b) => (a.tr.energy ?? 0.5) - (b.tr.energy ?? 0.5));
  } else if (/abbau|cool-?down|einschlaf/.test(q)) {
    suggestedArc = "cooldown";
    appliedRules.push("Sortierung: fallende Energie");
    hasStructuredRule = true;
    scored.sort((a, b) => (b.tr.energy ?? 0.5) - (a.tr.energy ?? 0.5));
  } else if (/ohne abrupt|sanfte wechsel|reise|journey/.test(q)) {
    suggestedArc = "journey";
    appliedRules.push("Dramaturgie: sanfte harmonische Reise");
    hasStructuredRule = true;
    const ordered = arrangeByDramaturgy(scored.map((s) => s.tr), "journey", suggestedPersonality ?? "hypnotic_journey");
    const map = new Map(scored.map((s) => [s.tr.id, s]));
    scored = ordered.map((tr) => map.get(tr.id)!);
  } else if (hasStructuredRule) {
    scored.sort((a, b) => b.score - a.score);
  } else {
    // Klassische Text-, Tag-, Genre-, Künstler-, BPM- und Camelot-Suche
    appliedRules.push(`Text-/Tag-Suche: „${rawQuery.trim()}“`);
    scored = scored.filter(({ tr }) =>
      tr.name.toLowerCase().includes(q) ||
      (tr.artist ?? "").toLowerCase().includes(q) ||
      (tr.genre ?? "").toLowerCase().includes(q) ||
      (tr.mood ?? "").toLowerCase().includes(q) ||
      tr.camelot.code.toLowerCase().includes(q) ||
      `${tr.bpm}`.includes(q) ||
      `${tr.keyName} ${tr.keyMode}`.toLowerCase().includes(q) ||
      (tr.tags ?? []).some((t) => t.toLowerCase().includes(q))
    );
  }

  // Zeitbudget anwenden (falls gewünscht)
  if (budgetSec) {
    let acc = 0;
    const capped: typeof scored = [];
    for (const item of scored) {
      if (capped.length === 0 || acc + item.tr.duration <= budgetSec) {
        capped.push(item);
        acc += item.tr.duration;
      }
    }
    scored = capped;
  }

  for (const s of scored) {
    reasons[s.tr.id] = s.notes.length > 0 ? s.notes.join(" · ") : `${s.tr.bpm} BPM · ${s.tr.camelot.code} · ${s.tr.mood ?? "analysiert"}`;
  }

  return {
    query: rawQuery.trim(),
    matchedIds: scored.map((s) => s.tr.id),
    summary: `Regelbasierte Auswertung (ohne KI): ${scored.length} von ${tracks.length} Track(s) gefunden.`,
    appliedRules,
    reasons,
    suggestedArc,
    suggestedPersonality,
  };
}

/* ---------------- Feel-Based Control ---------------- */

export interface FeelControl {
  id: string;
  label: string;
  fxDelta: Partial<MasterFxParams>;
  transitionSecDelta?: number;
  explanation: string;
}

export const FEEL_CONTROLS: FeelControl[] = [
  { id: "warmer", label: "Wärmer", fxDelta: { bassDb: 1.5, highDb: -1.0, warmth: 0.14 }, explanation: "Bass +1,5 dB, Höhen −1,0 dB, analoge Wärme +14 %" },
  { id: "wider", label: "Räumlicher", fxDelta: { reverbMix: 0.12, echoMix: 0.06, stereoWidth: 0.08 }, explanation: "Stereo-Hall +12 %, Echo +6 %, Weite +8 %" },
  { id: "punchier", label: "Druckvoller", fxDelta: { bassDb: 2.0, highDb: 1.2, warmth: 0.08 }, explanation: "Bass +2,0 dB, Präsenz/Höhen +1,2 dB, Wärme +8 %" },
  { id: "hypnotic", label: "Hypnotischer", fxDelta: { echoMix: 0.12, filter: -0.1, reverbMix: 0.08 }, transitionSecDelta: 2, explanation: "Echo +12 %, sanfter Tiefpass, Hall +8 %, Übergänge +2 s" },
  { id: "darker", label: "Dunkler", fxDelta: { highDb: -2.2, filter: -0.12 }, explanation: "Höhen −2,2 dB, Master-Tiefpass leicht geschlossen" },
  { id: "brighter", label: "Heller", fxDelta: { highDb: 2.0, midDb: 0.6, filter: 0.06 }, explanation: "Höhen +2,0 dB, Mitten +0,6 dB, offener Filter" },
  { id: "smoother", label: "Sanftere Übergänge", fxDelta: { reverbMix: 0.06 }, transitionSecDelta: 3, explanation: "Übergangsdauer +3 s, dezenter Raum +6 %" },
  { id: "tension", label: "Mehr Spannung", fxDelta: { filter: 0.14, echoMix: 0.1 }, explanation: "Hochpass-Spannung +14 %, Stereo-Echo +10 %" },
];

/* ---------------- Duplikat-Erkennung ---------------- */

export interface DuplicateGroup {
  reason: string;
  ids: string[];
}

export function findDuplicateTracks(tracks: PlaylistTrack[]): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const visited = new Set<string>();
  const norm = (s: string) => s.toLowerCase().replace(/\.[^.]+$/, "").replace(/[\s_-]+/g, "");

  for (let i = 0; i < tracks.length; i++) {
    const a = tracks[i];
    if (visited.has(a.id)) continue;
    const matches = [a.id];
    let reason = "";
    for (let j = i + 1; j < tracks.length; j++) {
      const b = tracks[j];
      if (visited.has(b.id)) continue;
      if (norm(a.name) === norm(b.name)) {
        matches.push(b.id); visited.add(b.id);
        reason = "Identischer Dateiname";
      } else if (
        Math.abs(a.duration - b.duration) <= 0.25 &&
        Math.abs(a.bpm - b.bpm) <= 1 &&
        Math.abs(a.integratedLufs - b.integratedLufs) <= 0.4
      ) {
        matches.push(b.id); visited.add(b.id);
        reason = "Identische Dauer, BPM & Lautheit";
      }
    }
    if (matches.length > 1) {
      visited.add(a.id);
      groups.push({ reason, ids: matches });
    }
  }
  return groups;
}
