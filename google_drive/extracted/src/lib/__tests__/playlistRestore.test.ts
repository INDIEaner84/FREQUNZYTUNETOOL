/**
 * Playlist-Persistenz: Reihenfolge und Inhalt der Party-Playlist müssen einen
 * Neustart überleben (Auto-Restore der zuletzt gespeicherten Party-Session).
 *
 * `fake-indexeddb` liefert echte IndexedDB-Semantik in Node – geprüft wird die
 * Verdrahtung (Store ↔ idb ↔ Auto-Restore), nicht die Browser-Implementierung.
 */
import "fake-indexeddb/auto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeAudio } from "./support/fakeAudio";
import { idb } from "../storage";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key(i: number) { return Array.from(this.map.keys())[i] ?? null; }
  get length() { return this.map.size; }
}

const storage = new MemoryStorage();
type StoreModule = typeof import("../store");
let store: StoreModule;

const waitFor = async (predicate: () => boolean, timeoutMs = 60000): Promise<void> => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timeout beim Warten auf Zustand");
    await new Promise((r) => setTimeout(r, 20));
  }
};

/** Leert die Playlist über den oeffentlichen Weg (kein Test-Hook im Store). */
const clearPlaylist = (): void => {
  for (const t of [...store.getState().playlist]) store.removePlaylistTrack(t.id);
};

beforeAll(async () => {
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("navigator", { userAgent: "vitest", hardwareConcurrency: 4 });
  installFakeAudio();
  store = await import("../store");
});

beforeEach(async () => {
  // Sauberer Ausgangspunkt: keine Party-Sessions im IndexedDB, leere Playlist.
  await idb.clearAll();
  clearPlaylist();
});

describe("Playlist-Persistenz über Neustarts (Auto-Restore)", () => {
  it("stellt die zuletzt gespeicherte Session inkl. Reihenfolge wieder her", async () => {
    await store.addDemoSetToPlaylist();
    await waitFor(() => store.getState().playlist.length === 3);
    const original = store.getState().playlist.map((t) => t.name);

    // Reihenfolge bewusst ändern – genau sie muss später wiederhergestellt werden.
    store.movePlaylistTrack(2, -1);
    const reordered = store.getState().playlist.map((t) => t.name);
    expect(reordered).not.toEqual(original);
    expect(reordered[1]).toBe(original[2]);

    await store.saveCurrentPartySession("Restore-Test");
    await waitFor(() => store.getState().partySessions.length > 0);

    // "Neustart": Playlist leeren, dann Auto-Restore.
    clearPlaylist();
    expect(store.getState().playlist.length).toBe(0);

    const restored = await store.restoreLastPartySession();
    expect(restored).toBe(true);
    expect(store.getState().playlist.length).toBe(3);
    expect(store.getState().playlist.map((t) => t.name)).toEqual(reordered);
    // Auch die Audio-Daten sind wieder da (nicht nur Metadaten).
    expect(store.getState().playlist[0].channels[0].length).toBeGreaterThan(0);
  }, 120000);

  it("meldet die Wiederherstellung fuer den User sichtbar (uebersetzbarer Hinweis)", async () => {
    await store.addDemoSetToPlaylist();
    await waitFor(() => store.getState().playlist.length === 3);
    await store.saveCurrentPartySession("Hinweis-Test");
    await waitFor(() => store.getState().partySessions.length === 1);

    const toastsBefore = store.getState().toasts.length;
    await store.restoreLastPartySession();
    const toasts = store.getState().toasts.slice(toastsBefore);
    expect(toasts.some((t) => t.msg.includes("automatisch wiederhergestellt"))).toBe(true);
  }, 120000);

  it("meldet ehrlich 'nichts wiederherzustellen', wenn keine Session existiert", async () => {
    expect(await store.restoreLastPartySession()).toBe(false);
    expect(store.getState().playlist.length).toBe(0);
  }, 30000);

  it("wählt bei mehreren Sessions die neueste", async () => {
    await store.addDemoSetToPlaylist();
    await waitFor(() => store.getState().playlist.length === 3);
    await store.saveCurrentPartySession("Ältere Session");

    // Zweite, neuere Session mit anderer Reihenfolge.
    store.movePlaylistTrack(0, 1);
    const newestOrder = store.getState().playlist.map((t) => t.name);
    await new Promise((r) => setTimeout(r, 5));
    await store.saveCurrentPartySession("Neuere Session");
    await waitFor(() => store.getState().partySessions.length >= 2);

    clearPlaylist();
    expect(await store.restoreLastPartySession()).toBe(true);
    expect(store.getState().playlist.map((t) => t.name)).toEqual(newestOrder);
  }, 120000);

  it("überlebt das Löschen der Session nicht (kein Wiederherstellen nach dem Löschen)", async () => {
    await store.addDemoSetToPlaylist();
    await waitFor(() => store.getState().playlist.length === 3);
    await store.saveCurrentPartySession("Wegwerf-Session");
    await waitFor(() => store.getState().partySessions.length === 1);
    const ses = store.getState().partySessions[0];

    await store.deletePartySession(ses.id);
    await waitFor(() => store.getState().partySessions.length === 0);

    clearPlaylist();
    expect(await store.restoreLastPartySession()).toBe(false);
    expect(store.getState().playlist.length).toBe(0);
  }, 120000);
});
