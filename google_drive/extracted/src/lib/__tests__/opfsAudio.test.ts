/**
 * P7.2: OPFS-Spiegel – ehrliche No-Ops ohne Browser-OPFS + echter Roundtrip mit Fake-OPFS.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearOpfsAudio,
  deleteAudioFromOpfs,
  listOpfsAudio,
  loadAudioFromOpfs,
  opfsAudioKey,
  opfsSupported,
  saveAudioToOpfs,
} from "../opfsAudio";

/** Minimaler Fake-OPFS-Baum (in-memory Map). */
function makeFakeOpfs() {
  const files = new Map<string, Blob>();
  const dir = {
    kind: "directory" as const,
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      if (!files.has(name)) {
        if (!opts?.create) throw new Error("not found");
        files.set(name, new Blob());
      }
      return {
        kind: "file" as const,
        name,
        async getFile() { return files.get(name)!; },
        async createWritable() {
          const self = files;
          return {
            async write(chunk: Blob | Uint8Array) {
              let blob: Blob;
              if (chunk instanceof Blob) {
                blob = chunk;
              } else {
                const copy = new Uint8Array(chunk.length);
                copy.set(chunk);
                blob = new Blob([copy.buffer]);
              }
              self.set(name, blob);
            },
            async close() { /* fertig */ },
          };
        },
      };
    },
    async removeEntry(name: string) {
      if (!files.has(name)) throw new Error("not found");
      files.delete(name);
    },
    async *values() {
      for (const name of files.keys()) {
        yield { kind: "file" as const, name };
      }
    },
  };
  return {
    files,
    storage: {
      async getDirectory() {
        return {
          async getDirectoryHandle(_name: string, _opts?: { create?: boolean }) { return dir; },
        };
      },
    },
  };
}

const fake = makeFakeOpfs();

beforeEach(() => {
  fake.files.clear();
  vi.stubGlobal("navigator", {
    ...globalThis.navigator,
    storage: fake.storage,
  } as unknown as Navigator);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("OPFS – Feature-Gate", () => {
  it("erkennt OPFS, wenn storage.getDirectory existiert", () => {
    expect(opfsSupported()).toBe(true);
  });

  it("meldet ehrlich 'nicht verfügbar' ohne OPFS (Firefox/Safari)", () => {
    vi.stubGlobal("navigator", { ...globalThis.navigator, storage: undefined } as unknown as Navigator);
    expect(opfsSupported()).toBe(false);
  });
});

describe("OPFS – Dateiname", () => {
  it("sanitisiert die Projekt-ID und hängt .wav an", () => {
    expect(opfsAudioKey("p_123")).toBe("p_123.wav");
    expect(opfsAudioKey("a/b c")).toBe("a_b_c.wav");
  });
});

describe("OPFS – Roundtrip", () => {
  it("schreibt und liest eine WAV-Datei zurück", async () => {
    const chans = [new Float32Array([0, 0.5, -0.5, 1])];
    expect(await saveAudioToOpfs("p_1", 48000, chans)).toBe(true);
    expect(fake.files.has("p_1.wav")).toBe(true);

    const back = await loadAudioFromOpfs("p_1");
    expect(back).not.toBeNull();
    expect(back!.sampleRate).toBe(48000);
    expect(back!.channels.length).toBe(1);
    expect(back!.channels[0].length).toBe(4);
  });

  it("listet gespiegelte Dateien ohne Endung", async () => {
    await saveAudioToOpfs("p_a", 44100, [new Float32Array(8)]);
    await saveAudioToOpfs("p_b", 44100, [new Float32Array(8)]);
    const ids = await listOpfsAudio();
    expect(ids.sort()).toEqual(["p_a", "p_b"]);
  });

  it("löscht eine Datei und den ganzen Spiegel", async () => {
    await saveAudioToOpfs("p_a", 44100, [new Float32Array(8)]);
    expect(await deleteAudioFromOpfs("p_a")).toBe(true);
    expect(await listOpfsAudio()).toEqual([]);

    await saveAudioToOpfs("p_b", 44100, [new Float32Array(8)]);
    expect(await clearOpfsAudio()).toBe(true);
    expect(fake.files.size).toBe(0);
  });

  it("liefert null für unbekannte IDs (kein Fehler)", async () => {
    expect(await loadAudioFromOpfs("nope")).toBeNull();
  });
});

describe("OPFS – ohne Browser-Unterstützung", () => {
  it("alle Funktionen sind ehrliche No-Ops", async () => {
    vi.stubGlobal("navigator", { ...globalThis.navigator, storage: undefined } as unknown as Navigator);
    expect(opfsSupported()).toBe(false);
    expect(await saveAudioToOpfs("p_1", 48000, [new Float32Array(4)])).toBe(false);
    expect(await loadAudioFromOpfs("p_1")).toBeNull();
    expect(await deleteAudioFromOpfs("p_1")).toBe(false);
    expect(await listOpfsAudio()).toEqual([]);
    expect(await clearOpfsAudio()).toBe(false);
  });
});
