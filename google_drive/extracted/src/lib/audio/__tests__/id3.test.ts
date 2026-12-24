/**
 * Tests für den ID3-Parser: Textframes, APIC-/PIC-Cover, Grenzfälle.
 * Die Testdateien werden hier byteweise gebaut – kein Fremdmaterial, keine
 * Abhängigkeit von echten MP3s.
 */
import { describe, expect, it } from "vitest";
import { id3TagLength, parseId3, readId3Tags, sniffImageMime } from "../id3";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]);

const enc = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

function synchsafe(n: number): number[] {
  return [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];
}

function textFrame(id: string, text: string, _version: 3 | 4, encoding = 3): number[] {
  const body = [encoding, ...(encoding === 3 ? Array.from(new TextEncoder().encode(text)) : enc(text))];
  return [...enc(id), ...synchsafe(body.length), 0, 0, ...body];
}

function apicFrame(mime: string, bytes: Uint8Array, description = "", _version: 3 | 4 = 4): number[] {
  const body = [
    0, // ISO-8859-1
    ...enc(mime), 0,
    3, // Front-Cover
    ...enc(description), 0,
    ...Array.from(bytes),
  ];
  return [...enc("APIC"), ...synchsafe(body.length), 0, 0, ...body];
}

function buildTag(frames: number[][], version: 3 | 4 = 4): ArrayBuffer {
  const body = frames.flat();
  return new Uint8Array([0x49, 0x44, 0x33, version, 0, 0, ...synchsafe(body.length), ...body]).buffer;
}

describe("ID3-Parser (Text & Cover)", () => {
  it("liest Titel, Interpret, Album, Genre und Jahr", () => {
    const buf = buildTag([
      textFrame("TIT2", "Hypnotic Drive", 4),
      textFrame("TPE1", "Indieaner", 4),
      textFrame("TALB", "Nachtlinie", 4),
      textFrame("TCON", "Techno", 4),
      textFrame("TDRC", "2026-12-24", 4),
    ]);
    const tags = parseId3(buf);
    expect(tags.version).toBe(4);
    expect(tags.title).toBe("Hypnotic Drive");
    expect(tags.artist).toBe("Indieaner");
    expect(tags.album).toBe("Nachtlinie");
    expect(tags.genre).toBe("Techno");
    expect(tags.year).toBe("2026");
    expect(tags.cover).toBeUndefined();
  });

  it("dekodiert ein PNG-Cover aus einem APIC-Frame (v2.4)", () => {
    const tags = parseId3(buildTag([textFrame("TIT2", "A", 4), apicFrame("image/png", PNG)]));
    expect(tags.cover?.mime).toBe("image/png");
    expect(tags.cover?.pictureType).toBe(3);
    expect(Array.from(tags.cover!.bytes)).toEqual(Array.from(PNG));
  });

  it("erkennt das Bildformat an den Magic Bytes, wenn das MIME-Feld falsch ist", () => {
    const tags = parseId3(buildTag([apicFrame("image/jpeg", PNG)]));
    expect(tags.cover?.mime).toBe("image/png"); // Inhalt schlägt Etikett
  });

  it("funktioniert auch mit ID3v2.3 (normaler, nicht synchsafe Frame-Size)", () => {
    const body = [0, ...enc("image/jpeg"), 0, 3, 0, ...Array.from(JPG)];
    const frame = [...enc("APIC"), 0, 0, 0, body.length, 0, 0, ...body];
    const text = [0x54, 0x49, 0x54, 0x32, 0, 0, 0, 2, 0, 0, 3, ...enc("B")]; // TIT2 v2.3 (Size = 2)
    const tags = parseId3(buildTag([text, frame], 3));
    expect(tags.version).toBe(3);
    expect(tags.title).toBe("B");
    expect(tags.cover?.mime).toBe("image/jpeg");
    expect(tags.cover?.bytes.length).toBe(JPG.length);
  });

  it("nimmt nur das erste Cover, wenn mehrere eingebettet sind", () => {
    const tags = parseId3(buildTag([apicFrame("image/png", PNG), apicFrame("image/jpeg", JPG)]));
    expect(tags.cover?.mime).toBe("image/png");
  });

  it("bricht bei defekten/fehlenden Tags sauber ab (kein Throw)", () => {
    expect(parseId3(null).tagSize).toBe(0);
    expect(parseId3(new Uint8Array([1, 2, 3]).buffer).tagSize).toBe(0);
    // "ID3" vorhanden, aber Größe passt nicht zum Puffer
    const broken = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0x7f, 0x7f, 0x54, 0x49]);
    expect(parseId3(broken).tagSize).toBeGreaterThan(0);
    expect(parseId3(broken).title).toBeUndefined();
  });

  it("berechnet die Tag-Länge aus den ersten 10 Byte", () => {
    const buf = new Uint8Array(buildTag([textFrame("TIT2", "X", 4)]));
    expect(id3TagLength(buf)).toBe(buf.length);
    expect(id3TagLength(new Uint8Array([0xff, 0xfb, 0x90, 0x00]))).toBe(0);
  });

  it("liest den Tag auch dann, wenn er größer als 128 kB ist (readId3Tags)", async () => {
    const big = new Uint8Array(200 * 1024).fill(0xab);
    const buf = buildTag([textFrame("TIT2", "Großes Cover", 4), apicFrame("image/jpeg", big)]);
    const file = new File([buf], "test.mp3");
    const tags = await readId3Tags(file);
    expect(tags.title).toBe("Großes Cover");
    expect(tags.cover?.bytes.length).toBe(big.length);
    expect(tags.cover?.mime).toBe("image/jpeg");
  });

  it("erkennt Bildformate korrekt", () => {
    expect(sniffImageMime(PNG)).toBe("image/png");
    expect(sniffImageMime(JPG)).toBe("image/jpeg");
    expect(sniffImageMime(new Uint8Array([1, 2, 3, 4]))).toBe("");
  });
});
