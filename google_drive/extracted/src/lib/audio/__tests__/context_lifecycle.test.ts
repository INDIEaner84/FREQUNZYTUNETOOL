// @vitest-environment jsdom
/**
 * AudioContext-Lebenszyklus: Der Browser hält die Ausgabe an (Autoplay,
 * Hintergrund-Tab, Standby). Diese Tests prüfen, dass das *sichtbar* wird,
 * dass während Aufnahme/Export nicht angehalten wird und dass die
 * Wiederaufnahme ehrlich meldet, ob sie geklappt hat.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAudioContext } from "../../__tests__/support/fakeAudio";

/** Frisches Modul pro Test: `sharedCtx` ist ein Modul-Singleton. */
async function freshRender() {
  vi.resetModules();
  return await import("../render");
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

describe("AudioContext-Lebenszyklus", () => {
  beforeEach(() => {
    vi.stubGlobal("AudioContext", FakeAudioContext);
    setHidden(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setHidden(false);
  });

  it("meldet den Zustandswechsel des Contexts an Listener", async () => {
    const { getAudioContext, onAudioContextStatus } = await freshRender();
    const ctx = getAudioContext() as unknown as FakeAudioContext;
    const seen: string[] = [];
    const off = onAudioContextStatus((s) => seen.push(s.state));

    expect(typeof ctx.onstatechange).toBe("function");
    ctx.state = "suspended";
    ctx.onstatechange?.();
    ctx.state = "running";
    ctx.onstatechange?.();
    off();

    expect(seen).toEqual(["suspended", "running"]);
  });

  it("hält den Context im Hintergrund-Tab an – aber nicht während einer Aufnahme", async () => {
    const { getAudioContext, setAudioSuspendGate } = await freshRender();
    const ctx = getAudioContext() as unknown as FakeAudioContext;

    // Gate geschlossen: Aufnahme/Export läuft → nicht anhalten.
    setAudioSuspendGate(() => true);
    setHidden(true);
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(ctx.state).toBe("running");

    // Gate offen: anhalten.
    setAudioSuspendGate(() => false);
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(ctx.state).toBe("suspended");
  });

  it("nimmt beim Zurückkehren in den Tab wieder auf und meldet running", async () => {
    const { getAudioContext, onAudioContextStatus } = await freshRender();
    const ctx = getAudioContext() as unknown as FakeAudioContext;
    const states: string[] = [];
    onAudioContextStatus((s) => states.push(s.state));

    setHidden(true);
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();

    setHidden(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    await flush();

    expect(ctx.state).toBe("running");
    expect(states).toContain("suspended");
    expect(states[states.length - 1]).toBe("running");
  });

  it("meldet ehrlich false, wenn der Browser die Wiederaufnahme verweigert", async () => {
    const { getAudioContext, resumeAudioContext } = await freshRender();
    const ctx = getAudioContext() as unknown as FakeAudioContext;
    ctx.state = "suspended";
    ctx.resume = async () => { throw new Error("NotAllowedError"); };

    await expect(resumeAudioContext()).resolves.toBe(false);
    expect(ctx.state).toBe("suspended");
  });

  it("liefert beim Aufnehmen den zuletzt gemeldeten Status", async () => {
    const { getAudioContext, getAudioContextStatus } = await freshRender();
    const ctx = getAudioContext() as unknown as FakeAudioContext;
    ctx.state = "interrupted";
    ctx.onstatechange?.();
    const st = getAudioContextStatus();
    expect(st.state).toBe("interrupted");
    expect(st.sampleRate).toBe(ctx.sampleRate);
    expect(st.at).toBeGreaterThan(0);
  });

  it("registriert den Listener nur einmal (kein doppeltes suspend)", async () => {
    const { getAudioContext, setAudioSuspendGate } = await freshRender();
    const ctx = getAudioContext() as unknown as FakeAudioContext;
    const spy = vi.spyOn(ctx, "suspend");
    setAudioSuspendGate(() => false);

    setHidden(true);
    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
