/**
 * Cue-Geräte: Kopfhörer abziehen, Docking-Station wechseln, Standby.
 * Vorher blieb „Cue aktiv" stehen, obwohl kein Gerät mehr da war. Diese Tests
 * prüfen den `devicechange`-Pfad und dass `setSinkId`-Fehler nicht verschluckt
 * werden.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAudioContext } from "../../__tests__/support/fakeAudio";
import { CueRouter, type CueDeviceEvent } from "../outputs";

class SinkFailContext extends FakeAudioContext {
  async setSinkId(_deviceId: string): Promise<void> {
    throw new Error("NotFoundError: device vanished");
  }
}

type Listener = () => void;
let devices: { deviceId: string; kind: string; label: string }[] = [];
const listeners: Record<string, Listener> = {};

function stubDevices(list: { deviceId: string; label?: string }[]) {
  devices = list.map((d) => ({ deviceId: d.deviceId, kind: "audiooutput", label: d.label ?? d.deviceId }));
}

beforeEach(() => {
  vi.stubGlobal("AudioContext", FakeAudioContext);
  stubDevices([{ deviceId: "hp1", label: "Kopfhörer" }]);
  for (const k of Object.keys(listeners)) delete listeners[k];
  vi.stubGlobal("navigator", {
    mediaDevices: {
      enumerateDevices: async () => devices,
      addEventListener: (type: string, cb: Listener) => { listeners[type] = cb; },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function routerWithContext(): { router: CueRouter; events: CueDeviceEvent[]; ctx: FakeAudioContext } {
  const router = new CueRouter();
  const events: CueDeviceEvent[] = [];
  router.onEvent = (e) => events.push(e);
  const ctx = new FakeAudioContext();
  router.attach(ctx as unknown as AudioContext, ctx.createGain() as unknown as AudioNode);
  return { router, events, ctx };
}

describe("Cue-Geräteüberwachung", () => {
  it("registriert einen devicechange-Listener beim Verbinden", () => {
    routerWithContext();
    expect(typeof listeners.devicechange).toBe("function");
  });

  it("meldet den Verlust des gewählten Geräts und fällt auf den Systemausgang zurück", async () => {
    const { router, events } = routerWithContext();
    await router.setDevice("hp1");
    expect(router.getDeviceId()).toBe("hp1");

    stubDevices([{ deviceId: "speaker", label: "Interner Lautsprecher" }]);
    await router.handleDeviceChange();

    // L3: genau eine Meldung – kein stilles Schlucken, kein Doppel-Toast.
    expect(events).toHaveLength(1);
    const lost = events[0];
    expect(lost.kind).toBe("device-lost");
    expect(lost.deviceId).toBe("hp1");
    expect(lost.deviceCount).toBe(1);
    expect(lost.message).toMatch(/System-Ausgang|deaktiviert/);
    expect(router.getDeviceId()).toBe("");
  });

  it("meldet keinen Verlust, wenn das Gerät weiterhin existiert", async () => {
    const { router, events } = routerWithContext();
    await router.setDevice("hp1");
    await router.handleDeviceChange();
    expect(events.every((e) => e.kind !== "device-lost")).toBe(true);
    expect(router.getDeviceId()).toBe("hp1");
  });

  it("verschluckt einen setSinkId-Fehler nicht", async () => {
    vi.stubGlobal("AudioContext", SinkFailContext);
    const router = new CueRouter();
    const events: CueDeviceEvent[] = [];
    router.onEvent = (e) => events.push(e);
    const ctx = new SinkFailContext();
    router.attach(ctx as unknown as AudioContext, ctx.createGain() as unknown as AudioNode);

    const enabled = await router.setEnabled(true);
    expect(enabled).toBe(true);

    await expect(router.setDevice("hp1")).resolves.toBe(false);
    const failed = events.find((e) => e.kind === "sink-failed");
    expect(failed).toBeDefined();
    expect(failed!.message).toMatch(/NotFoundError|device vanished/);
    expect(router.getLastError()).toMatch(/NotFoundError/);
  });

  it("meldet ohne gewähltes Gerät nur eine Aktualisierung", async () => {
    const { router, events } = routerWithContext();
    stubDevices([{ deviceId: "hp1" }, { deviceId: "speaker" }]);
    await router.handleDeviceChange();
    expect(events.every((e) => e.kind === "device-change")).toBe(true);
    expect(events[0].deviceCount).toBe(2);
  });
});
