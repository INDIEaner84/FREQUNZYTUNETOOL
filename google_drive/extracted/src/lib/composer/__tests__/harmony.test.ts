import { describe, it, expect } from "vitest";
import {
  CHORD_TEMPLATES, NOTE_NAMES, harmonicFit, recognizeChord, suggestNextChords,
  type ChordRecognition,
} from "../harmony";

const rec = (notes: number[]): ChordRecognition | null => recognizeChord(notes);

describe("recognizeChord (Interval-Set-Matching, KI-frei)", () => {
  it("C-Dur-Dreiklang (C-E-G) → C", () => {
    const c = rec([60, 64, 67]);
    expect(c).not.toBeNull();
    expect(c!.label).toBe("C");
    expect(c!.quality).toBe("Dur");
    expect(c!.rootPc).toBe(0);
    expect(c!.inversion).toBe(0);
  });

  it("A-Moll (A-C-E) → Am", () => {
    const c = rec([57, 60, 64]);
    expect(c!.label).toBe("Am");
    expect(c!.quality).toBe("Moll");
  });

  it("Cmaj7 (C-E-G-B) wird erkannt, nicht als C-Dur missverstanden", () => {
    const c = rec([60, 64, 67, 71]);
    expect(c!.quality).toBe("maj7");
    expect(c!.label).toBe("Cmaj7");
  });

  it("G7 (G-B-D-F) → G7", () => {
    const c = rec([55, 59, 62, 65]);
    expect(c!.label).toBe("G7");
    expect(c!.quality).toBe("7");
  });

  it("Umkehrung: E-G-C → C/E (Bassnote bestimmt die Bezeichnung)", () => {
    const c = rec([64, 67, 72]);
    expect(c!.label).toBe("C/E");
    expect(c!.inversion).toBeGreaterThan(0);
    expect(c!.rootPc).toBe(0);
  });

  it("C6 (C-E-G-A) ≠ Cmaj7 – kleinster passender Satz gewinnt", () => {
    const c6 = rec([60, 64, 67, 69]);
    expect(c6!.quality).toBe("6");
    const c7 = rec([60, 64, 67, 71]);
    expect(c7!.quality).toBe("maj7");
  });

  it("weniger als 3 Noten → null", () => {
    expect(rec([60, 64])).toBeNull();
    expect(rec([])).toBeNull();
  });

  it("sus4 (C-F-G) wird nicht als Dur verwechselt", () => {
    const c = rec([60, 65, 67]);
    expect(c!.quality).toBe("sus4");
  });
});

describe("suggestNextChords (Kontext: Verlauf + Stimmführung + Funktion)", () => {
  const cC = rec([60, 64, 67])!;

  it("liefert in C-Dur sinnvolle Nachfolger (V und IV enthalten, C oben)", () => {
    const s = suggestNextChords(cC, [], 0, "Dur");
    expect(s.length).toBeGreaterThan(0);
    const labels = s.map((x) => x.label);
    expect(labels).toContain("G"); // Dominante
    expect(labels).toContain("F"); // Subdominante
    expect(s[0].label).toBe("C"); // Wiederholung/Fortsetzung hat höchsten Kontext-Score
    // alle Kandidaten bleiben sichtbar (nie ausschließen)
    expect(s.length).toBeGreaterThanOrEqual(7);
  });

  it("Stimmführung: Kandidat mit gemeinsamen Tönen schlägt ohne", () => {
    const s = suggestNextChords(cC, [], 0, "Dur");
    const am = s.find((x) => x.label === "Am"); // C-E geteilt
    const dm = s.find((x) => x.label === "Dm"); // nur D neu... (D-F-A: kein Ton von C-E-G)
    if (am && dm) expect(am.score).toBeGreaterThan(dm.score);
  });

  it("Verlauf: I–…–V–I wird erkannt (Zyklus-Bonus auf I nach V)", () => {
    const cG = rec([55, 59, 62])!;
    const s = suggestNextChords(cG, [cC, cG], 0, "Dur"); // Verlauf C–G, jetzt nach G
    const backToC = s.find((x) => x.label === "C");
    expect(backToC).toBeDefined();
    expect(backToC!.reason).toBe("Verlauf");
  });

  it("ungewöhnliche Folgen sind nie ausgeschlossen (Tritonus ist im Pool)", () => {
    const s = suggestNextChords(cC, [], 0, "Dur");
    const fsharp7 = s.find((x) => x.label === "F♯7");
    expect(fsharp7).toBeDefined(); // sichtbar, nur tiefer sortiert
  });

  it("ohne Tonart und ohne aktuellen Akkord → []", () => {
    expect(suggestNextChords(null, [])).toEqual([]);
  });

  it("ohne Tonart aber mit aktuellem Akkord → diatonische Nachbarn", () => {
    const s = suggestNextChords(cC, []);
    expect(s.length).toBeGreaterThan(0);
    expect(s.map((x) => x.label)).toContain("G");
  });

  it("jeder Vorschlag hat hörbare Noten (mind. 3)", () => {
    for (const s of suggestNextChords(cC, [], 0, "Dur")) {
      expect(s.midis.length).toBeGreaterThanOrEqual(3);
      expect(Math.min(...s.midis)).toBeGreaterThanOrEqual(60);
    }
  });
});

describe("Templates/Notennamen", () => {
  it("NOTENAMES- und Template-Konsistenz", () => {
    expect(NOTE_NAMES[0]).toBe("C");
    expect(CHORD_TEMPLATES.every((t) => t.intervals[0] === 0)).toBe(true);
  });
});

describe("harmonicFit (D1 · Passung Melodie ↔ gespielte Akkorde)", () => {
  const cC = rec([60, 64, 67])!;
  const cAm = rec([57, 60, 64])!;
  const ev = (note: number, at = 0) => ({ note, vel: 100, at });

  it("Melodie aus Akkordtönen → hohe Passung", () => {
    expect(harmonicFit([ev(60), ev(64), ev(67)], [cC])).toBe(1);
  });
  it("Mischung aus passenden und fremden Tönen", () => {
    // C(✓) D(✗) E(✓) F(✗) → 0.5
    expect(harmonicFit([ev(60), ev(62), ev(64), ev(65)], [cC])).toBe(0.5);
  });
  it("fremde Melodie → 0; leere Eingaben → 0", () => {
    expect(harmonicFit([ev(61), ev(63)], [cC])).toBe(0);
    expect(harmonicFit([], [cC])).toBe(0);
    expect(harmonicFit([ev(60)], [])).toBe(0);
  });
  it("Akkord-Menge ist die Vereinigung aller Verlauf-Akkorde", () => {
    // A(✓ aus Am) C(✓ aus beiden) E(✓) G(✓ aus C) → 1
    expect(harmonicFit([ev(57), ev(60), ev(64), ev(67)], [cC, cAm])).toBe(1);
  });
});
