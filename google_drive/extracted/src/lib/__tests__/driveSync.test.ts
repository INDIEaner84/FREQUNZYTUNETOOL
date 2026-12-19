/**
 * Drive-Sync: rein deterministische Pure Functions prüfen.
 * (Netz-Teile – connect/upload/list – brauchen GIS/Popup und bleiben
 * manuell; hier wird der garantierte lokale Pfad abgesichert.)
 */
import { describe, expect, it } from "vitest";
import { buildUploadBody, duplicateSearchQuery, parseJamJson, safeName } from "../driveSync";
import type { StoredJam } from "../storage";

const jam: StoredJam = {
  id: "jam-1",
  name: "Mein / Test:Jam",
  savedAt: 1765768800000,
  rootPc: 9,
  scale: "minor",
  bpm: 90,
  octave: 3,
  prog: [0, 5, 3, 4],
  activeChord: null,
  cells: { "0:57": true, "4:60": true },
};

describe("safeName", () => {
  it("ersetzt dateisystem-ungültige Zeichen", () => {
    expect(safeName('a/b\\c:d*e?f"g<h>i|j')).toBe("a_b_c_d_e_f_g_h_i_j");
  });

  it("liefert 'Jam' bei leerem Namen", () => {
    expect(safeName("")).toBe("Jam");
    expect(safeName("   ")).toBe("   ");
  });

  it("kürzt auf max. 80 Zeichen", () => {
    expect(safeName("x".repeat(200))).toHaveLength(80);
  });

  it("lässt gültige Namen unangetastet", () => {
    expect(safeName("Demo · A-Moll Groove")).toBe("Demo · A-Moll Groove");
  });
});

describe("buildUploadBody", () => {
  it("baut einen gültigen multipart/related-Body", () => {
    const { fileName, body, contentType } = buildUploadBody(jam, "FOLDER123");
    expect(fileName).toBe("Mein _ Test_Jam.jam.json");
    expect(contentType).toBe("multipart/related; boundary=INDIEANER_BOUNDARY_7Q");
    // Grenzmarkierungen: Anfang, Meta-Teil, Payload-Teil, Ende
    expect(body.startsWith("--INDIEANER_BOUNDARY_7Q\r\n")).toBe(true);
    expect(body.endsWith("--INDIEANER_BOUNDARY_7Q--\r\n")).toBe(true);
    expect(body).toContain('"parents":["FOLDER123"]');
    expect(body).toContain('"schema":"indieaner.jam/v1"');
    expect(body).toContain('"bpm":90');
  });

  it("Meta-Teil und Payload-Teil sind parsebares JSON", () => {
    const { body } = buildUploadBody(jam, "F1", "B");
    // Aufteilung: [--B+Header] \r\n\r\n [meta \r\n --B+Header] \r\n\r\n [payload \r\n --B--]
    const parts = body.split("\r\n\r\n");
    expect(parts.length).toBe(3);
    const meta = JSON.parse(parts[1].split("\r\n")[0]);
    expect(meta.name).toBe("Mein _ Test_Jam.jam.json");
    expect(meta.parents).toEqual(["F1"]);
    const payload = JSON.parse(parts[2].split("\r\n")[0]);
    expect(payload.schema).toBe("indieaner.jam/v1");
    expect(payload.jam.id).toBe("jam-1");
    expect(payload.jam.cells).toEqual({ "0:57": true, "4:60": true });
  });

  it("respektiert eine eigene Boundary", () => {
    const { body, contentType } = buildUploadBody(jam, "F", "XYZ");
    expect(contentType).toContain("boundary=XYZ");
    expect(body.startsWith("--XYZ\r\n")).toBe(true);
    expect(body.endsWith("--XYZ--\r\n")).toBe(true);
  });
});

describe("duplicateSearchQuery (Doppelerkennung)", () => {
  it("baut eine gültige Drive-Suchquery für Ordner + Dateiname", () => {
    const q = duplicateSearchQuery("FOLDER1", "Mein Jam.jam.json");
    expect(q).toBe("'FOLDER1' in parents and name = 'Mein Jam.jam.json' and trashed = false");
  });

  it("maskiert einfache Anführungszeichen im Dateinamen", () => {
    const q = duplicateSearchQuery("F", "it's a jam.jam.json");
    expect(q).toContain("name = 'it\\'s a jam.jam.json'");
    // Query bleibt strukturell gültig: endet mit trashed = false
    expect(q.endsWith("and trashed = false")).toBe(true);
  });

  it("maskiert Backslashes im Dateinamen", () => {
    const q = duplicateSearchQuery("F", "a\\b.jam.json");
    expect(q).toContain("name = 'a\\\\b.jam.json'");
  });

  it("sucht immer nur nicht gelöschte Dateien", () => {
    expect(duplicateSearchQuery("F", "x.json")).toContain("trashed = false");
  });
});

describe("parseJamJson", () => {
  it("entpackt das {schema, jam}-Wrapper-Format", () => {
    const text = JSON.stringify({ schema: "indieaner.jam/v1", jam });
    expect(parseJamJson(text)).toEqual(jam);
  });

  it("akzeptiert auch ein nacktes Jam-Objekt (Fallback)", () => {
    expect(parseJamJson(JSON.stringify(jam))).toEqual(jam);
  });

  it("verwirft kaputtes JSON mit Fehler", () => {
    expect(() => parseJamJson("{kein json")).toThrow();
  });

  it("Roundtrip: buildUploadBody → parseJamJson liefert identisches Jam", () => {
    const { body } = buildUploadBody(jam, "F");
    const payloadPart = body.split("\r\n\r\n")[2].split("\r\n")[0];
    expect(parseJamJson(payloadPart)).toEqual(jam);
  });
});
