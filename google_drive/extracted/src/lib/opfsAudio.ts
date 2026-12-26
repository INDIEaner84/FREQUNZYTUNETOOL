/**
 * P7.2: OPFS-Offline-Audio (Chrome-only, Origin Private File System).
 *
 * Spiegelt gespeicherte Projekt-Audiodaten als WAV-Dateien nach
 * `/muscal-audio/<id>.wav`. IndexedDB bleibt die Primärquelle – OPFS ist
 * ein zusätzlicher Offline-Spiegel (schnellerer Zugriff, vom Browser
 * verwaltete Quote). Ohne OPFS (Firefox/Safari/Node) ist jede Funktion
 * ein ehrliches No-Op (false/null) – nie ein Fehler.
 */
import { encodeWav, parseWav } from "./audio/wav";

const DIR = "muscal-audio";

/** Feature-Gate: Origin Private File System verfügbar? */
export function opfsSupported(): boolean {
  try {
    return (
      typeof navigator !== "undefined" &&
      !!navigator.storage &&
      typeof navigator.storage.getDirectory === "function"
    );
  } catch {
    return false;
  }
}

/** Dateiname für eine Projekt-ID (sanitisiert, deterministisch). */
export function opfsAudioKey(id: string): string {
  return `${id.replace(/[^a-zA-Z0-9_-]/g, "_")}.wav`;
}

async function opfsDir(): Promise<FileSystemDirectoryHandle | null> {
  if (!opfsSupported()) return null;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(DIR, { create: true });
  } catch {
    return null;
  }
}

/** Audiodaten als WAV in OPFS spiegeln. true = geschrieben, false = nicht unterstützt/Fehler. */
export async function saveAudioToOpfs(
  id: string,
  sampleRate: number,
  channels: Float32Array[],
): Promise<boolean> {
  const dir = await opfsDir();
  if (!dir) return false;
  try {
    const blob = encodeWav(channels, sampleRate, 16, true);
    const fh = await dir.getFileHandle(opfsAudioKey(id), { create: true });
    const w = await fh.createWritable();
    await w.write(blob);
    await w.close();
    return true;
  } catch {
    return false;
  }
}

/** Aus OPFS lesen (WAV → PCM). null = nicht unterstützt/nicht vorhanden/Fehler. */
export async function loadAudioFromOpfs(
  id: string,
): Promise<{ sampleRate: number; channels: Float32Array[] } | null> {
  const dir = await opfsDir();
  if (!dir) return null;
  try {
    const fh = await dir.getFileHandle(opfsAudioKey(id));
    const file = await fh.getFile();
    const buf = await file.arrayBuffer();
    const wav = parseWav(buf);
    return { sampleRate: wav.sampleRate, channels: wav.channels };
  } catch {
    return null;
  }
}

/** Einzelne Datei aus OPFS löschen. */
export async function deleteAudioFromOpfs(id: string): Promise<boolean> {
  const dir = await opfsDir();
  if (!dir) return false;
  try {
    await dir.removeEntry(opfsAudioKey(id));
    return true;
  } catch {
    return false;
  }
}

/** Alle in OPFS gespiegelten Projekt-IDs (ohne .wav-Endung). */
export async function listOpfsAudio(): Promise<string[]> {
  const dir = await opfsDir();
  if (!dir) return [];
  const ids: string[] = [];
  try {
    // @ts-expect-error – async iterator ist in TS-DOM-Lib noch nicht typisiert
    for await (const entry of dir.values()) {
      if (entry.kind === "file" && entry.name.endsWith(".wav")) {
        ids.push(entry.name.slice(0, -4));
      }
    }
  } catch {
    return [];
  }
  return ids;
}

/** Gesamten OPFS-Audio-Spiegel löschen (z. B. aus den Einstellungen). */
export async function clearOpfsAudio(): Promise<boolean> {
  const dir = await opfsDir();
  if (!dir) return false;
  try {
    // @ts-expect-error – async iterator ist in TS-DOM-Lib noch nicht typisiert
    for await (const entry of dir.values()) {
      if (entry.kind === "file") {
        try { await dir.removeEntry(entry.name); } catch { /* einzeln ignorieren */ }
      }
    }
    return true;
  } catch {
    return false;
  }
}
