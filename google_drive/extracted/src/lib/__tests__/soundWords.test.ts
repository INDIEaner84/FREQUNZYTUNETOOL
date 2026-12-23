import { describe, expect, it } from "vitest";
import { brightnessWord, describeSound, textureWord } from "../audio/soundWords";

describe("P8.4 Sound-Erklärung (Messwert → Begriffe)", () => {
  it("brightnessWord: von sehr dunkel bis brillant", () => {
    expect(brightnessWord(180)).toBe("sehr dunkel");
    expect(brightnessWord(500)).toBe("dunkel");
    expect(brightnessWord(1000)).toBe("warm");
    expect(brightnessWord(2200)).toBe("ausgewogen");
    expect(brightnessWord(4000)).toBe("hell");
    expect(brightnessWord(7000)).toBe("sehr hell / brillant");
    expect(brightnessWord(Number.NaN)).toBe("unspezifisch");
  });

  it("textureWord: Rauheit aus Flatness", () => {
    expect(textureWord(-25)).toBe("sehr rau/rauschend");
    expect(textureWord(-15)).toBe("etwas rau");
    expect(textureWord(-10)).toBe("ausgewogen");
    expect(textureWord(-5)).toBe("glatt/verwaschen");
    expect(textureWord(undefined)).toBeNull();
  });

  it("describeSound: verständlicher Satz mit Messwert", () => {
    const d = describeSound(900, -14);
    expect(d).toContain("warm");
    expect(d).toContain("900 Hz");
    expect(d).toContain("etwas rau");
  });
});
