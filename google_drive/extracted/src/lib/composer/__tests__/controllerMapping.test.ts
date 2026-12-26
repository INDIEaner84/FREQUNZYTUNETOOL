/**
 * §13.4 Generisches Controller-Mapping – reine Logik-Tests.
 * Defaults, Auflösung (Kanal/Wert), immutables Setzen, Doppelbelegung.
 */
import { describe, it, expect } from "vitest";
import {
  MIN_TRIGGER_VALUE, TRANSPORT_ACTIONS, bindingFor, defaultMapping,
  resolveControlChange, setBinding,
} from "../controllerMapping";
import type { ControllerMapping } from "../controllerMapping";

describe("defaultMapping", () => {
  it("deckt ALLE Transport-Aktionen mit eindeutigen CCs ab (Vorschlag, kein Hersteller)", () => {
    const m = defaultMapping(1);
    expect(m.bindings).toHaveLength(TRANSPORT_ACTIONS.length);
    for (const a of TRANSPORT_ACTIONS) {
      const b = bindingFor(m, a);
      expect(b, `Aktion ${a} fehlt`).toBeDefined();
      expect(b!.cc).toBeGreaterThanOrEqual(0);
      expect(b!.cc).toBeLessThanOrEqual(127);
    }
    const ccs = m.bindings.map((b) => b.cc);
    expect(new Set(ccs).size).toBe(ccs.length); // keine Doppelbelegung
    expect(m.updatedAt).toBe(1);
  });
});

describe("resolveControlChange", () => {
  const m: ControllerMapping = {
    id: "t",
    name: "Test",
    bindings: [
      { action: "keep", cc: 40 },               // alle Kanäle
      { action: "stopAll", cc: 43, channel: 2 }, // nur Kanal 2
    ],
    updatedAt: 0,
  };

  it("löst bei Wert ≥ 64 auf und ignoriert Loslassen (< 64)", () => {
    expect(resolveControlChange(m, 0, 40, 100)).toBe("keep");
    expect(resolveControlChange(m, 9, 40, MIN_TRIGGER_VALUE)).toBe("keep");
    expect(resolveControlChange(m, 0, 40, 63)).toBeNull();
    expect(resolveControlChange(m, 0, 40, 0)).toBeNull();
  });

  it("kanalgebundenes Binding feuert nur auf seinem Kanal", () => {
    expect(resolveControlChange(m, 2, 43, 127)).toBe("stopAll");
    expect(resolveControlChange(m, 3, 43, 127)).toBeNull();
    expect(resolveControlChange(m, 2, 43, 10)).toBeNull();
  });

  it("unbekannte CC → null (erfindet nie eine Aktion)", () => {
    expect(resolveControlChange(m, 0, 99, 127)).toBeNull();
    expect(resolveControlChange(m, 0, 44, 127)).toBeNull();
  });
});

describe("setBinding", () => {
  it("ist immutable und aktualisiert nur die eine Aktion", () => {
    const a = defaultMapping(1);
    const b = setBinding(a, "keep", 7, undefined, 2);
    expect(bindingFor(a, "keep")!.cc).toBe(40); // Original unverändert
    expect(bindingFor(b, "keep")!.cc).toBe(7);
    expect(b.updatedAt).toBe(2);
    expect(b.id).toBe(a.id);
  });

  it("cc = null löst das Binding (Aktion bleibt, ohne CC)", () => {
    const b = setBinding(defaultMapping(1), "metronome", null);
    const bf = bindingFor(b, "metronome");
    expect(bf).toBeDefined(); // Aktion weiterhin vorhanden
    expect(bf!.cc).toBeUndefined();
    expect(resolveControlChange(b, 0, 42, 127)).toBeNull();
  });

  it("Doppelbelegung: zweites Binding mit gleichem CC verliert seinen CC", () => {
    const b = setBinding(defaultMapping(1), "retroKeep", 40); // keep hatte 40
    expect(bindingFor(b, "retroKeep")!.cc).toBe(40);
    expect(bindingFor(b, "keep")!.cc).toBeUndefined();
    expect(resolveControlChange(b, 0, 40, 127)).toBe("retroKeep");
  });

  it("clampt CC auf 0–127", () => {
    const hi = setBinding(defaultMapping(1), "keep", 300);
    const lo = setBinding(defaultMapping(1), "keep", -5);
    expect(bindingFor(hi, "keep")!.cc).toBe(127);
    expect(bindingFor(lo, "keep")!.cc).toBe(0);
  });
});
