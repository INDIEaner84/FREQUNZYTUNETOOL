/**
 * MUSCAL Feature-Gates — EINE Quelle für Browser-/Hardware-Fähigkeiten.
 * Fehlende Features degradieren das jeweilige UI-Element (V-7/V-8);
 * die Anwendung darf dadurch nie unbrauchbar werden (K-3/K-5).
 */
export interface AppFeatures {
  midi: boolean;
  webHid: boolean;
  worklet: boolean;
  mediaSession: boolean;
  wakeLock: boolean;
  storagePersist: boolean;
  storageEstimate: boolean;
  installPrompt: boolean;
  setSinkId: boolean;
  opfs: boolean;
}

export function detectFeatures(): AppFeatures {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  const win = typeof window !== "undefined" ? window : undefined;
  return {
    midi: !!nav && "requestMIDIAccess" in nav,
    webHid: !!nav && "hid" in nav,
    worklet: typeof AudioWorkletNode !== "undefined",
    mediaSession: !!nav && "mediaSession" in nav,
    wakeLock: !!nav && "wakeLock" in nav,
    storagePersist: !!nav && !!nav.storage && "persist" in nav.storage,
    storageEstimate: !!nav && !!nav.storage && "estimate" in nav.storage,
    installPrompt: !!win && "onbeforeinstallprompt" in win,
    setSinkId: typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype,
    opfs: !!nav && !!nav.storage && "getDirectory" in nav.storage,
  };
}
