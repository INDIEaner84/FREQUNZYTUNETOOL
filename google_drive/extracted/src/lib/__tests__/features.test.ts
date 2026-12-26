import { describe, expect, it } from "vitest";
import { detectFeatures } from "../features";

describe("Feature-Gates (V-7) – eine Quelle für Browser-Fähigkeiten", () => {
  it("liefert alle Gates mit konsistenten Booleans (jsdom-Umfeld)", () => {
    const f = detectFeatures();
    expect(Object.keys(f).sort()).toEqual(
      ["installPrompt", "mediaSession", "midi", "opfs", "setSinkId", "storageEstimate", "storagePersist", "wakeLock", "webHid", "worklet"].sort(),
    );
    for (const v of Object.values(f)) expect(typeof v).toBe("boolean");
    // jsdom kennt weder MIDI noch HID noch WakeLock (ehrliche Gates ohne Behauptung)
    expect(f.midi).toBe(false);
    expect(f.webHid).toBe(false);
    expect(f.wakeLock).toBe(false);
    expect(f.opfs).toBe(false); // jsdom/Node: kein OPFS – ehrliches Gate
  });
});
