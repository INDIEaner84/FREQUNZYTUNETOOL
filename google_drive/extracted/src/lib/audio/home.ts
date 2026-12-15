/**
 * Home-Intelligenz für die Musik-Startseite – deterministisch, ohne KI.
 * Alle Vorschläge entstehen ausschließlich aus echten, lokal gemessenen
 * Track-Metadaten (Energie, Helligkeit, BPM, Tonart, Tags, Wiedergabehistorie).
 */
import { camelotDistance, type PlaylistTrack } from "./djmix";

export interface AutoMix {
  id: string;
  title: string;
  subtitle: string;
  reason: string;          // nachvollziehbare Begründung (echte Messwerte)
  trackIds: string[];
  accent: "amber" | "teal" | "blue" | "grn" | "rose";
}

export interface CoverPalette {
  bg: string;
  a: string;
  b: string;
  ink: string;
}

/** Ableitung einer Cover-Farbpalette aus echten Audio-Eigenschaften (Helligkeit, Energie, Dur/Moll). */
export function coverPalette(t: Pick<PlaylistTrack, "brightness" | "energy" | "keyMode">): CoverPalette {
  const bright = t.brightness ?? 0.5;
  const energy = t.energy ?? 0.5;
  const minor = t.keyMode === "Moll";

  // Grundfarbe nach Helligkeit: dunkel = Blaugrün/Violett, hell = Honig/Orange
  const hueA = minor
    ? Math.round(188 + bright * 62 - energy * 18)     // Teal → Violett
    : Math.round(28 + (1 - bright) * 34 + energy * 8); // Honig → Koralle
  const hueB = (hueA + (minor ? 74 : 48)) % 360;
  const satA = Math.round(44 + energy * 22);
  const lightA = Math.round(30 + bright * 16);
  return {
    bg: `linear-gradient(135deg, hsl(${hueA} ${satA}% ${Math.max(14, lightA - 18)}%), hsl(${hueB} ${satA - 6}% ${Math.max(10, lightA - 28)}%))`,
    a: `hsl(${hueA} ${satA}% ${lightA + 18}%)`,
    b: `hsl(${hueB} ${satA}% ${lightA + 26}%)`,
    ink: "#f4efe6",
  };
}

const byEnergy = (a: PlaylistTrack, b: PlaylistTrack) => (a.energy ?? 0.5) - (b.energy ?? 0.5);

/** Sortiert eine Trackliste so, dass harmonisch und tempo-mäßig passende Nachbarn entstehen (Greedy). */
export function harmonicOrder(tracks: PlaylistTrack[]): PlaylistTrack[] {
  if (tracks.length <= 2) return [...tracks];
  const remaining = [...tracks];
  remaining.sort(byEnergy);
  const ordered: PlaylistTrack[] = [remaining.shift()!];
  while (remaining.length > 0) {
    const prev = ordered[ordered.length - 1];
    let bestIdx = 0, bestCost = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const c = remaining[i];
      const cost = camelotDistance(prev.camelot, c.camelot) * 14 + Math.abs(prev.bpm - c.bpm) * 0.8;
      if (cost < bestCost) { bestCost = cost; bestIdx = i; }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered;
}

function mixFrom(pick: PlaylistTrack[]): PlaylistTrack[] {
  return harmonicOrder(pick);
}

/**
 * Erzeugt personalisierte Auto-Mixes. Jeder Mix enthält nur Tracks, die die
 * benannte Bedingung tatsächlich erfüllen, und nennt die Messwerte als Begründung.
 */
export function buildAutoMixes(tracks: PlaylistTrack[]): AutoMix[] {
  if (tracks.length === 0) return [];
  const mixes: AutoMix[] = [];

  const energetic = tracks.filter((t) => (t.energy ?? 0.5) >= 0.6);
  if (energetic.length >= 2) {
    mixes.push({
      id: "peak",
      title: "Peak-Time Energie",
      subtitle: `${energetic.length} Tracks · messbar hohe Energie`,
      reason: `Auswahl: Tracks mit gemessener Energie ≥ 60 % (BPM ${Math.round(Math.min(...energetic.map((t) => t.bpm)))}–${Math.round(Math.max(...energetic.map((t) => t.bpm)))}), harmonisch nach Camelot geordnet.`,
      trackIds: mixFrom(energetic).map((t) => t.id),
      accent: "amber",
    });
  }

  const calm = tracks.filter((t) => (t.energy ?? 0.5) < 0.45);
  if (calm.length >= 2) {
    mixes.push({
      id: "calm",
      title: "Ruhiger Einstieg",
      subtitle: `${calm.length} Tracks · sanfter Beginn`,
      reason: `Auswahl: Tracks mit gemessener Energie < 45 %, aufsteigend nach Energie sortiert (Warm-up für einen Set).`,
      trackIds: mixFrom(calm).map((t) => t.id),
      accent: "teal",
    });
  }

  const dark = tracks.filter((t) => (t.brightness ?? 0.5) < 0.45 && t.keyMode === "Moll");
  if (dark.length >= 2) {
    mixes.push({
      id: "dark",
      title: "Dunkel & Hypnotisch",
      subtitle: `${dark.length} Tracks · Moll, tiefe Klangfarbe`,
      reason: `Auswahl: Moll-Tonarten mit spektraler Helligkeit < 45 % (Zentroid-basiert) – für atmosphärische Sets.`,
      trackIds: mixFrom(dark).map((t) => t.id),
      accent: "blue",
    });
  }

  const bright = tracks.filter((t) => (t.brightness ?? 0.5) >= 0.55);
  if (bright.length >= 2) {
    mixes.push({
      id: "bright",
      title: "Hell & Offen",
      subtitle: `${bright.length} Tracks · brillante Höhen`,
      reason: `Auswahl: spektrale Helligkeit ≥ 55 % – ideale Gegengewicht zu dunklen Passagen.`,
      trackIds: mixFrom(bright).map((t) => t.id),
      accent: "grn",
    });
  }

  const favorites = tracks.filter((t) => t.favorite || (t.rating ?? 0) >= 4);
  if (favorites.length >= 2) {
    mixes.push({
      id: "favs",
      title: "Deine Favoriten",
      subtitle: `${favorites.length} Tracks · von dir bewertet`,
      reason: "Auswahl: Tracks mit ★ ≥ 4 oder Favoriten-Markierung.",
      trackIds: mixFrom(favorites).map((t) => t.id),
      accent: "rose",
    });
  }

  const minors = tracks.filter((t) => t.keyMode === "Moll");
  if (minors.length >= 3 && minors.length < tracks.length) {
    mixes.push({
      id: "minor",
      title: "Moll-Reise",
      subtitle: `${minors.length} Tracks · harmonisch verwandt`,
      reason: `Auswahl: alle Moll-Tracks (${[...new Set(minors.map((t) => t.keyName))].join(", ")}), per Camelot-Distanz verbunden.`,
      trackIds: mixFrom(minors).map((t) => t.id),
      accent: "blue",
    });
  }

  return mixes.slice(0, 6);
}

/** „Weiter hören“: zuletzt gespielte Tracks zuerst, danach ungespielte Empfehlungen. */
export function buildContinueListening(tracks: PlaylistTrack[], limit = 8): PlaylistTrack[] {
  const played = tracks
    .filter((t) => (t.playCount ?? 0) > 0)
    .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0));
  const fresh = tracks
    .filter((t) => (t.playCount ?? 0) === 0)
    .sort((a, b) => (b.energy ?? 0.5) - (a.energy ?? 0.5));
  return [...played, ...fresh].slice(0, limit);
}

/** Nächste passendste Tracks nach dem aktuellen (Camelot ≤ 2, BPM-Differenz klein). */
export function buildUpNext(tracks: PlaylistTrack[], currentId: string | null, limit = 5): { track: PlaylistTrack; fit: number; why: string }[] {
  const cur = tracks.find((t) => t.id === currentId);
  if (!cur) return tracks.slice(0, limit).map((track) => ({ track, fit: 0, why: "Start der Bibliothek" }));
  return tracks
    .filter((t) => t.id !== currentId)
    .map((t) => {
      const cd = camelotDistance(cur.camelot, t.camelot);
      const bd = Math.abs(cur.bpm - t.bpm);
      const fit = Math.max(0, Math.round(100 - cd * 16 - Math.min(40, bd * 2.5)));
      const why = cd <= 1
        ? `Harmonisch kompatibel (${cur.camelot.code} → ${t.camelot.code}), Δ ${bd.toFixed(0)} BPM`
        : bd <= 6
          ? `Tempo-nahe (Δ ${bd.toFixed(0)} BPM), Tonart ${t.camelot.code}`
          : `Neue Energie (${Math.round((t.energy ?? 0.5) * 100)} %), ${t.camelot.code}`;
      return { track: t, fit, why };
    })
    .sort((a, b) => b.fit - a.fit)
    .slice(0, limit);
}

/** Begrüßung nach Tageszeit – rein kosmetisch, ohne Nutzerdaten. */
export function greetingForHour(hour: number): string {
  if (hour < 5) return "Gute Nacht";
  if (hour < 11) return "Guten Morgen";
  if (hour < 14) return "Mahlzeit";
  if (hour < 18) return "Guten Tag";
  if (hour < 23) return "Guten Abend";
  return "Gute Nacht";
}

/** Statistiken für die Home-Seite – ausschließlich aus echten Bibliotheksdaten. */
export function libraryStats(tracks: PlaylistTrack[]): { count: number; minutes: number; avgEnergy: number; avgBpm: number; minorShare: number } {
  if (tracks.length === 0) return { count: 0, minutes: 0, avgEnergy: 0, avgBpm: 0, minorShare: 0 };
  const minutes = Math.round(tracks.reduce((s, t) => s + t.duration, 0) / 60);
  const avgEnergy = tracks.reduce((s, t) => s + (t.energy ?? 0.5), 0) / tracks.length;
  const avgBpm = tracks.reduce((s, t) => s + t.bpm, 0) / tracks.length;
  const minorShare = tracks.filter((t) => t.keyMode === "Moll").length / tracks.length;
  return { count: tracks.length, minutes, avgEnergy, avgBpm, minorShare };
}
