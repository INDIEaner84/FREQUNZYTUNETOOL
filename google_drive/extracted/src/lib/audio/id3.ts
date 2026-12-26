/**
 * ID3v2-Tags lesen – inklusive eingebetteter Cover-Bilder (`APIC`, v2.2: `PIC`).
 *
 * Warum eigener Parser? Der Browser dekodiert Audio, aber keine Tags. Für Titel,
 * Interpret und Genre reichte bisher ein Blick in die ersten 128 kB. Cover-Bilder
 * sind oft größer als das, deshalb wird hier zuerst die Tag-Größe aus dem Header
 * gelesen und dann genau dieser Bereich geladen.
 *
 * Unterstützt: ID3v2.2 (PIC), ID3v2.3/2.4 (APIC), Textframes TIT2/TPE1/TALB/TCON/TYER/TDRC.
 * Nicht unterstützt (bewusst, dokumentiert): ID3v1 (kein Cover), unsynchronisierte
 * Tags, komprimierte/verschlüsselte Frames.
 */

export interface Id3Cover {
  mime: string;
  bytes: Uint8Array;
  /** Bildtyp nach ID3-Spezifikation (3 = Front-Cover). */
  pictureType: number;
}

export interface Id3Tags {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: string;
  cover?: Id3Cover;
  /** ID3-Version (2, 3 oder 4) – für Diagnose/Anzeige. */
  version?: number;
  /** Größe des kompletten Tags in Byte (0 = kein ID3-Tag gefunden). */
  tagSize: number;
}

const EMPTY: Id3Tags = { tagSize: 0 };

/** Synchsafe-Integer (7 Bit pro Byte) – so speichert ID3v2 Größen. */
function synchsafe(b: Uint8Array, off: number): number {
  return ((b[off] & 0x7f) << 21) | ((b[off + 1] & 0x7f) << 14) | ((b[off + 2] & 0x7f) << 7) | (b[off + 3] & 0x7f);
}

function bigEndian32(b: Uint8Array, off: number): number {
  return ((b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]) >>> 0;
}

function decodeTextBody(body: Uint8Array): string {
  if (body.length < 2) return "";
  const enc = body[0];
  const payload = body.subarray(1);
  const strip = (s: string) => s.replace(/\0/g, "").trim();
  if (enc === 3) return strip(new TextDecoder("utf-8", { fatal: false }).decode(payload));
  if (enc === 1 || enc === 2) {
    try {
      return strip(new TextDecoder(enc === 2 ? "utf-16be" : "utf-16", { fatal: false }).decode(payload));
    } catch {
      /* Fallback unten */
    }
  }
  let s = "";
  for (let i = 0; i < payload.length; i++) if (payload[i] !== 0) s += String.fromCharCode(payload[i]);
  return s.trim();
}

/** Sucht in einem nullterminierten String ab `start` das Ende (1 oder 2 Byte je nach Kodierung). */
function findStringEnd(b: Uint8Array, start: number, wide: boolean): number {
  let i = start;
  while (i < b.length) {
    if (wide) {
      if (b[i] === 0 && b[i + 1] === 0) return i + 2;
      i += 2;
    } else {
      if (b[i] === 0) return i + 1;
      i++;
    }
  }
  return b.length;
}

function decodeMime(raw: string): string {
  const m = raw.trim().toLowerCase();
  if (!m) return "image/jpeg";
  if (m === "jpg" || m === "jpeg") return "image/jpeg";
  if (m === "png") return "image/png";
  if (m.startsWith("image/")) return m;
  // Manche Tags schreiben "JPG"/"PNG" ohne Präfix oder Müll – aus dem Inhalt erkennen
  return m;
}

/** Erkennt das Bildformat an den Magic Bytes, falls das MIME-Feld unbrauchbar ist. */
export function sniffImageMime(bytes: Uint8Array): string {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (bytes.length >= 12 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return "";
}

function parseApic(body: Uint8Array): Id3Cover | null {
  if (body.length < 4) return null;
  const enc = body[0];
  const wide = enc === 1 || enc === 2;
  let pos = 1;
  // MIME-Typ: ASCII, nullterminiert (v2.3/2.4)
  const mimeEnd = findStringEnd(body, pos, false);
  let mime = "";
  for (let i = pos; i < mimeEnd - 1; i++) mime += String.fromCharCode(body[i]);
  pos = mimeEnd;
  const pictureType = body[pos] ?? 0;
  pos += 1;
  // Beschreibung: kodierungsabhängig nullterminiert
  pos = findStringEnd(body, pos, wide);
  const bytes = body.subarray(pos);
  if (bytes.length === 0) return null;
  const sniffed = sniffImageMime(bytes);
  return { mime: sniffed || decodeMime(mime), bytes: new Uint8Array(bytes), pictureType };
}

function parsePic(body: Uint8Array): Id3Cover | null {
  // ID3v2.2: 3 Byte Bildformat ("JPG"/"PNG"), 1 Byte Bildtyp, Beschreibung, Daten
  if (body.length < 6) return null;
  const enc = body[0];
  const wide = enc === 1;
  const fmt = String.fromCharCode(body[1], body[2], body[3]);
  const pictureType = body[4];
  const pos = findStringEnd(body, 5, wide);
  const bytes = body.subarray(pos);
  if (bytes.length === 0) return null;
  const sniffed = sniffImageMime(bytes);
  return { mime: sniffed || decodeMime(fmt), bytes: new Uint8Array(bytes), pictureType };
}

/**
 * Liest Text- und Cover-Frames aus einem vollständigen ID3v2-Block.
 * `buf` darf mehr als den Tag enthalten (z. B. die ganze Datei) – gelesen wird nur der Tag.
 */
export function parseId3(buf: ArrayBuffer | Uint8Array | null): Id3Tags {
  if (!buf) return EMPTY;
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 10) return EMPTY;
  if (b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return EMPTY; // "ID3"
  const version = b[3];
  if (version < 2 || version > 4) return EMPTY;
  const tagSize = synchsafe(b, 6);
  const limit = Math.min(b.length, 10 + tagSize);
  const tags: Id3Tags = { tagSize, version };

  let pos = 10;
  // Erweiterter Header (nur v2.3/2.4)
  if (version >= 3 && (b[5] & 0x40)) {
    const extSize = version === 4 ? synchsafe(b, pos) : bigEndian32(b, pos);
    pos += version === 4 ? extSize : 4 + extSize;
  }
  const idLen = version === 2 ? 3 : 4;
  const headerLen = version === 2 ? 6 : 10;

  while (pos + headerLen <= limit) {
    let id = "";
    for (let i = 0; i < idLen; i++) id += String.fromCharCode(b[pos + i]);
    if (!/^[A-Z0-9]+$/.test(id)) break;
    const size = version === 2
      ? (b[pos + 3] << 16) | (b[pos + 4] << 8) | b[pos + 5]
      : version === 4
        ? synchsafe(b, pos + 4)
        : bigEndian32(b, pos + 4);
    if (size <= 0 || pos + headerLen + size > limit) break;
    const body = b.subarray(pos + headerLen, pos + headerLen + size);

    switch (id) {
      case "TIT2": tags.title = tags.title ?? decodeTextBody(body); break;
      case "TPE1": tags.artist = tags.artist ?? decodeTextBody(body); break;
      case "TALB": tags.album = tags.album ?? decodeTextBody(body); break;
      case "TCON": tags.genre = tags.genre ?? decodeTextBody(body); break;
      case "TYER":
      case "TDRC": tags.year = tags.year ?? decodeTextBody(body).slice(0, 4); break;
      case "APIC": if (!tags.cover) { const c = parseApic(body); if (c) tags.cover = c; } break;
      case "PIC": if (!tags.cover) { const c = parsePic(body); if (c) tags.cover = c; } break;
      default: break;
    }
    pos += headerLen + size;
  }
  return tags;
}

/** Größe des ID3-Tags aus den ersten 10 Byte (für gezieltes Nachladen größerer Cover). */
export function id3TagLength(header: Uint8Array): number {
  if (header.length < 10) return 0;
  if (header[0] !== 0x49 || header[1] !== 0x44 || header[2] !== 0x33) return 0;
  return 10 + synchsafe(header, 6);
}

/**
 * Liest den kompletten ID3-Block aus einer Datei. Cover-Bilder sind oft größer als
 * die ersten 128 kB, deshalb wird hier zweistufig gelesen (Header → Tag).
 * Bricht kontrolliert ab, wenn der Tag unplausibel groß ist.
 */
export async function readId3Tags(file: Blob, maxTagBytes = 8 * 1024 * 1024): Promise<Id3Tags> {
  try {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    const total = id3TagLength(head);
    if (!total) return EMPTY;
    const size = Math.min(total, maxTagBytes, file.size);
    const buf = await file.slice(0, size).arrayBuffer();
    return parseId3(buf);
  } catch {
    return EMPTY;
  }
}
