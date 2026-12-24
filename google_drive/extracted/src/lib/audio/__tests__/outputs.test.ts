/**
 * Tests für die Ausgabe-/Cue-Helfer. Geprüft wird die Fähigkeits-Erkennung und die
 * Gerätelogik – ohne echte Audio-Hardware (die gibt es in der Testumgebung nicht).
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { cueAvailabilityReason, cueCandidates, supportsCueOutput, supportsSinkSelection } from "../outputs";

const realAC = (globalThis as { AudioContext?: unknown }).AudioContext;

afterEach(() => {
  vi.unstubAllGlobals();
  (globalThis as { AudioContext?: unknown }).AudioContext = realAC;
});

function stubAudioContext(withSink: boolean, withStream = true) {
  class FakeAC { /* Attrappe – nur die Prototyp-Fähigkeiten zählen */ }
  const proto: Record<string, unknown> = {};
  if (withStream) proto.createMediaStreamDestination = () => ({});
  if (withSink) proto.setSinkId = () => Promise.resolve();
  Object.assign(FakeAC.prototype, proto);
  vi.stubGlobal("AudioContext", FakeAC);
  // MediaStream existiert in der Node-Testumgebung nicht → für den Test nachstellen.
  vi.stubGlobal("MediaStream", class FakeMediaStream {});
}

describe("Ausgabegeräte & Cue-Weg", () => {
  it("meldet fehlende Unterstützung, wenn es keinen AudioContext gibt", () => {
    delete (globalThis as { AudioContext?: unknown }).AudioContext;
    expect(supportsSinkSelection()).toBe(false);
    expect(supportsCueOutput()).toBe(false);
    expect(cueAvailabilityReason()).toBe("Web Audio nicht verfügbar");
  });

  it("erkennt einen Browser mit setSinkId + MediaStream-Brücke als cue-fähig", () => {
    stubAudioContext(true, true);
    expect(supportsSinkSelection()).toBe(true);
    expect(supportsCueOutput()).toBe(true);
    expect(cueAvailabilityReason()).toBeNull();
  });

  it("begründet ehrlich, wenn setSinkId fehlt (z. B. Safari)", () => {
    stubAudioContext(false, true);
    expect(supportsSinkSelection()).toBe(false);
    expect(supportsCueOutput()).toBe(false);
    expect(cueAvailabilityReason()).toContain("setSinkId");
  });

  it("begründet, wenn die MediaStream-Brücke fehlt", () => {
    stubAudioContext(true, false);
    expect(supportsCueOutput()).toBe(false);
    expect(cueAvailabilityReason()).toContain("MediaStream");
  });

  it("bietet den Hauptausgang nicht als Cue-Gerät an", () => {
    const devices = [
      { deviceId: "main", label: "Lautsprecher" },
      { deviceId: "phones", label: "Kopfhörer" },
    ];
    expect(cueCandidates(devices, "main").map((d) => d.deviceId)).toEqual(["phones"]);
    expect(cueCandidates(devices, "").length).toBe(2);
  });
});
