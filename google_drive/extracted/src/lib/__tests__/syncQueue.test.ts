import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearQueue, enqueueUpload, flushQueue, loadQueue, queueSize } from "../syncQueue";
import type { StoredJam } from "../storage";

const jam = (id: string): StoredJam => ({ id, name: `Jam ${id}` } as StoredJam);

describe("P7.1 Sync-Warteschlange (Retry/Backoff)", () => {
  beforeEach(() => {
    try { localStorage.clear(); } catch { /* jsdom ohne localStorage */ }
    clearQueue();
  });

  it("enqueue: dedupliziert nach jamId und bleibt stabil", () => {
    enqueueUpload("j1", "Mein Jam", 1000);
    enqueueUpload("j1", "Mein Jam (neu)", 2000);
    const q = loadQueue();
    expect(q).toHaveLength(1);
    expect(q[0]!.name).toBe("Mein Jam (neu)");
    expect(queueSize()).toBe(1);
  });

  it("flush: Erfolg entfernt den Eintrag", async () => {
    enqueueUpload("j1", "A", 0);
    const upload = vi.fn().mockResolvedValue("created");
    const r = await flushQueue([jam("j1")], 10, upload);
    expect(r.uploaded).toBe(1);
    expect(r.remaining).toBe(0);
    expect(queueSize()).toBe(0);
  });

  it("flush: Fehler → Backoff steigt, Eintrag bleibt", async () => {
    enqueueUpload("j1", "A", 0);
    const upload = vi.fn().mockRejectedValue(new Error("offline"));
    const r1 = await flushQueue([jam("j1")], 10, upload);
    expect(r1.failed).toBe(1);
    expect(r1.remaining).toBe(1);
    const e = loadQueue()[0]!;
    expect(e.attempts).toBe(1);
    expect(e.nextAtMs).toBeGreaterThan(10); // Backoff in der Zukunft
    // sofortiger Retry blockiert (nextAt in Zukunft)
    const r2 = await flushQueue([jam("j1")], 10, upload);
    expect(r2.uploaded + r2.failed).toBe(0);
    expect(r2.remaining).toBe(1);
  });

  it("flush: fehlender Jam verfällt (kein Dauer-Raten)", async () => {
    enqueueUpload("j-gone", "Weg", 0);
    const upload = vi.fn();
    const r = await flushQueue([], 10, upload);
    expect(upload).not.toHaveBeenCalled();
    expect(r.remaining).toBe(0);
  });
});
