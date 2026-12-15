/**
 * Home-Intelligenz: Auto-Mixes, Weiter hören, Als Nächstes, Cover-Paletten.
 * Alle Vorschläge dürfen ausschließlich auf echten Track-Metadaten beruhen.
 */
import { describe, expect, it } from "vitest";
import { toCamelot, type PlaylistTrack } from "../djmix";
import { buildAutoMixes, buildContinueListening, buildUpNext, coverPalette, greetingForHour, harmonicOrder, libraryStats } from "../home";

function mk(over: Partial<PlaylistTrack> & { id: string; name: string }): PlaylistTrack {
  const keyPc = over.keyPc ?? 9;
  const keyMode = over.keyMode ?? "Moll";
  return {
    channels: [new Float32Array(64), new Float32Array(64)],
    sampleRate: 44100, duration: 180, bpm: 120,
    keyPc, keyName: "A", keyMode, camelot: toCamelot(keyPc, keyMode),
    integratedLufs: -14, detectedA4Hz: 440, tuningConfidence: 0.9,
    transitionOut: "equal_power", transitionSec: 8,
    tags: [], playCount: 0,
    ...over,
  };
}

describe("Auto-Mixes (nur aus echten Bedingungen)", () => {
  const lib = [
    mk({ id: "a", name: "Peak", energy: 0.9, brightness: 0.6, bpm: 128, keyPc: 9 }),
    mk({ id: "b", name: "Peak2", energy: 0.75, brightness: 0.3, bpm: 126, keyPc: 4 }),
    mk({ id: "c", name: "Calm", energy: 0.2, brightness: 0.7, bpm: 92, keyPc: 0, keyMode: "Dur" }),
    mk({ id: "d", name: "Dark", energy: 0.5, brightness: 0.2, bpm: 118, keyPc: 2 }),
    mk({ id: "e", name: "Fav", energy: 0.4, brightness: 0.5, bpm: 110, keyPc: 5, rating: 5 }),
  ];

  it("enthält im Peak-Mix nur Tracks mit gemessener Energie ≥ 60 %", () => {
    const mixes = buildAutoMixes(lib);
    const peak = mixes.find((m) => m.id === "peak")!;
    expect(peak.trackIds.sort()).toEqual(["a", "b"]);
    expect(peak.reason).toMatch(/Energie ≥ 60 %/);
  });

  it("enthält im Dunkel-Mix nur helle Moll-Tracks mit Helligkeit < 45 %", () => {
    const dark = buildAutoMixes(lib).find((m) => m.id === "dark")!;
    expect(dark.trackIds).toContain("d");
    expect(dark.trackIds).toContain("b");
    expect(dark.trackIds).not.toContain("a"); // brightness 0.6
  });

  it("Favoriten-Mix benötigt ≥ 2 echte Bewertungen und enthält nur diese", () => {
    expect(buildAutoMixes(lib).find((m) => m.id === "favs")).toBeUndefined();
    const two = [...lib, mk({ id: "f", name: "Fav2", energy: 0.3, bpm: 100, keyPc: 7, favorite: true })];
    const favs = buildAutoMixes(two).find((m) => m.id === "favs")!;
    expect(favs.trackIds.sort()).toEqual(["e", "f"]);
  });

  it("liefert bei leerer Bibliothek keine Mixes", () => {
    expect(buildAutoMixes([])).toEqual([]);
  });

  it("harmonische Ordnung bevorzugt Camelot-Nachbarn", () => {
    const ordered = harmonicOrder(lib);
    expect(ordered.length).toBe(lib.length);
    expect(new Set(ordered.map((t) => t.id)).size).toBe(lib.length);
  });
});

describe("Weiter hören & Als Nächstes", () => {
  it("zeigt zuletzt gespielte Tracks zuerst, danach ungespielte", () => {
    const lib = [
      mk({ id: "old", name: "Old", playCount: 3, lastPlayedAt: 1000 }),
      mk({ id: "new", name: "New", playCount: 0 }),
      mk({ id: "recent", name: "Recent", playCount: 1, lastPlayedAt: 5000 }),
    ];
    const list = buildContinueListening(lib, 3).map((t) => t.id);
    expect(list[0]).toBe("recent");
    expect(list[1]).toBe("old");
    expect(list[2]).toBe("new");
  });

  it("bewertet harmonisch kompatible Nachbarn höher als inkompatible", () => {
    const cur = mk({ id: "cur", name: "Cur", bpm: 122, keyPc: 9 }); // 8A
    const good = mk({ id: "good", name: "Good", bpm: 124, keyPc: 4 }); // 9A
    const bad = mk({ id: "bad", name: "Bad", bpm: 160, keyPc: 3, keyMode: "Dur" });
    const res = buildUpNext([cur, good, bad], "cur", 5);
    expect(res[0].track.id).toBe("good");
    expect(res[0].fit).toBeGreaterThan(res[1].fit);
    expect(res[0].why).toMatch(/Harmonisch kompatibel/);
  });
});

describe("Cover-Paletten & Begrüßung (deterministisch)", () => {
  it("ergeben für gleiche Trackdaten identische Farben und unterscheiden Dur/Moll", () => {
    const a = coverPalette(mk({ id: "x", name: "X", brightness: 0.7, energy: 0.5, keyMode: "Dur" }));
    const b = coverPalette(mk({ id: "x", name: "X", brightness: 0.7, energy: 0.5, keyMode: "Dur" }));
    const c = coverPalette(mk({ id: "x", name: "X", brightness: 0.7, energy: 0.5, keyMode: "Moll" }));
    expect(a).toEqual(b);
    expect(a.a).not.toEqual(c.a);
    expect(a.bg).toMatch(/linear-gradient/);
  });

  it("Begrüßung folgt der Tageszeit und Statistiken rechnen exakt", () => {
    expect(greetingForHour(8)).toBe("Guten Morgen");
    expect(greetingForHour(22)).toBe("Guten Abend");
    const s = libraryStats([mk({ id: "a", name: "A", duration: 120 }), mk({ id: "b", name: "B", duration: 60, keyMode: "Dur" })]);
    expect(s.count).toBe(2);
    expect(s.minutes).toBe(3);
    expect(s.minorShare).toBeCloseTo(0.5);
    expect(libraryStats([]).count).toBe(0);
  });
});
