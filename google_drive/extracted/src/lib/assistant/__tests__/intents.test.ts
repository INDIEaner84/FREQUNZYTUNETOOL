import { describe, expect, it } from "vitest";
import { INTENTS, matchIntent } from "../intents";

describe("Assistant Intent-Registry (P8.1, KI-frei)", () => {
  it("erkennt die dokumentierten Intent-Beispiele", () => {
    expect(matchIntent("Analysiere diesen Song")?.intent.id).toBe("song.analysis");
    expect(matchIntent("Zeige mir die Bridge")?.intent.id).toBe("song.bridge");
    expect(matchIntent("Hilf mir, diese Passage nachzuspielen")?.intent.id).toBe("song.practice");
    expect(matchIntent("Erkläre diese Akkordfolge")?.intent.id).toBe("song.chords");
    expect(matchIntent("Erstelle eine Basslinie")?.intent.id).toBe("song.bassline");
    expect(matchIntent("Welche Tonart passt zum nächsten Song?")?.intent.id).toBe("song.nextKey");
    expect(matchIntent("Finde einen geeigneten Übergang")?.intent.id).toBe("song.transition");
    expect(matchIntent("Erkläre diesen Synthesizer-Sound")?.intent.id).toBe("sound.explain");
    expect(matchIntent("Erstelle eine Übung aus dieser Passage")?.intent.id).toBe("learning.exercise");
  });

  it("kein Treffer = keine Aktion (leer/irrelevant)", () => {
    expect(matchIntent("")).toBeNull();
    expect(matchIntent("   ")).toBeNull();
    expect(matchIntent("hallo welt, wie geht es dir?")).toBeNull();
  });

  it("Schreib-Aktionen sind als Freigabe-Pflicht markiert", () => {
    expect(INTENTS.find((i) => i.id === "song.bassline")?.writesData).toBe(true);
    expect(INTENTS.find((i) => i.id === "learning.exercise")?.writesData).toBe(true);
    expect(INTENTS.find((i) => i.id === "song.analysis")?.writesData).toBe(false);
    for (const i of INTENTS) expect(typeof i.writesData).toBe("boolean");
  });
});
