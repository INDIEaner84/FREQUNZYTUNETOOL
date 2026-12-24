import { afterEach, describe, expect, it, vi } from "vitest";
import { acquireWakeLock, releaseWakeLock, wakeLockSupported } from "../wakeLock";

describe("P2.6 WakeLock-Haltung", () => {
  afterEach(() => {
    releaseWakeLock();
    vi.unstubAllGlobals();
  });

  it("ohne navigator.wakeLock → false (ehrlich, kein Schein-Erfolg)", async () => {
    vi.stubGlobal("navigator", {});
    expect(wakeLockSupported()).toBe(false);
    expect(await acquireWakeLock()).toBe(false);
  });

  it("mit API: acquire meldet true und ist idempotent", async () => {
    const release = vi.fn().mockResolvedValue(undefined);
    const request = vi.fn().mockResolvedValue({ release });
    vi.stubGlobal("navigator", { wakeLock: { request } });
    expect(wakeLockSupported()).toBe(true);
    expect(await acquireWakeLock()).toBe(true);
    expect(await acquireWakeLock()).toBe(true); // kein zweiter Request
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("release ruft die Sentinel-Freigabe auf", async () => {
    const release = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { wakeLock: { request: vi.fn().mockResolvedValue({ release }) } });
    await acquireWakeLock();
    releaseWakeLock();
    expect(release).toHaveBeenCalled();
  });

  it("verweigerte Anfrage → false", async () => {
    vi.stubGlobal("navigator", { wakeLock: { request: vi.fn().mockRejectedValue(new Error("denied")) } });
    expect(await acquireWakeLock()).toBe(false);
  });
});
