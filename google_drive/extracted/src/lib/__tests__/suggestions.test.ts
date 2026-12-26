import { describe, expect, it } from "vitest";
import { acceptanceMessage, buildSuggestion, canAccept } from "../assistant/suggestions";

describe("P8.2 Vorschlags-Mechanik (§20 kontrolliert übernehmen)", () => {
  it("Info-Vorschlag: ein Klick genügt", () => {
    const s = buildSuggestion("Synth-Sound erklären");
    expect(s).not.toBeNull();
    expect(s!.requiresApproval).toBe(false);
    expect(canAccept(s!, false)).toBe(true);
    expect(acceptanceMessage(s!, false)).toContain("Übernommen");
  });

  it("Schreibaktion: ohne Freigabe nichts übernehmen", () => {
    const s = buildSuggestion("Erstelle eine Basslinie");
    expect(s).not.toBeNull();
    expect(s!.requiresApproval).toBe(true);
    expect(canAccept(s!, false)).toBe(false);
    expect(acceptanceMessage(s!, false)).toContain("zuerst freigeben");
    expect(canAccept(s!, true)).toBe(true);
    expect(acceptanceMessage(s!, true)).toContain("Freigegeben");
  });

  it("unbekannte Anfrage → kein Vorschlag (kein Raten)", () => {
    expect(buildSuggestion("xyz unbekannt 123")).toBeNull();
  });
});
