/**
 * Grossauftrag Phase 6: acht verbindende End-to-End-Abläufe.
 *
 * Diese Tests laufen über die echte Store-/DSP-API. Der Audio-Graph wird dabei
 * von einer Web-Audio-Attrappe gebildet (`support/fakeAudio.ts`): sie beweist,
 * dass die Kette gebaut, verschaltet und gesteuert wird – sie ersetzt aber
 * keine Hardware-Messung. Pegel-/Klangaussagen kommen aus den Float32-Daten
 * (analyzeAudio), nicht aus der Attrappe.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { installFakeAudio } from "./support/fakeAudio";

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
let assetA = "";

let assetB = "";

const waitFor = async (predicate: () => boolean, timeoutMs = 60000): Promise<void> => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timeout beim Warten auf Zustand");
    await new Promise((r) => setTimeout(r, 20));
  }
};

beforeAll(async () => {
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("navigator", { userAgent: "vitest", hardwareConcurrency: 4 });
  installFakeAudio();
  store = await import("../store");
  store.loadDemoTrack();
  await waitFor(() => store.getState().track?.analysis != null);
  store.addCurrentTrackToPlaylist();
  store.addCurrentTrackToPlaylist();
  assetA = store.getState().playlist[0].id;
  assetB = store.getState().playlist[1].id;
}, 180000);

describe("Workflow 1: Bibliothek → Analyse → Deck A → Cue → Wiedergabe", () => {
  it("lädt den Bibliothekstitel auf Deck A, setzt Cues und startet die Wiedergabe", async () => {
    store.djLoadToDeck("A", 0, false);
    const deck = store.getState().dj.deckA;
    expect(deck.trackId).toBe(assetA);
    expect(deck.bpm).toBeGreaterThan(40);
    // Beatgrid kommt aus der echten Analyse (Cache) – inklusive Konfidenz.
    const grid = store.getState().deckGrids.A;
    expect(grid).not.toBeNull();
    expect(grid!.bpm).toBeGreaterThan(40);
    expect(grid!.confidence).toBeGreaterThanOrEqual(0);
    expect(grid!.confidence).toBeLessThanOrEqual(1);
    /* Ehrlichkeit: ohne Musik-Analyse stammt das Grid nur aus der BPM-Schätzung
     * und MUSS als unsicher gelten (Konfidenz unter der Schwelle). */
    const { gridStatus, GRID_MIN_CONFIDENCE } = await import("../audio/cueGrid");
    expect(gridStatus(grid)).toBe("unsicher");
    expect(grid!.confidence).toBeLessThan(GRID_MIN_CONFIDENCE);

    store.djSetDeckCue("A", 1);
    store.djSetDeckCue("A", 2);
    const cues = store.getState().deckCues.A;
    expect(cues.filter((c) => c.kind === "hot").map((c) => c.slot)).toEqual([1, 2]);
    expect(cues.every((c) => c.timeSec >= 0)).toBe(true);
    // Cue ist pro Track gespeichert, nicht nur im Speicher.
    expect(storage.getItem(`muscal.cues.v1:${assetA}`)).toContain("hot");

    store.djJumpToCue("A", cues[0].id);
    store.djToggleDeckPlay("A");
    expect(store.getState().dj.deckA.playing).toBe(true);
    store.djToggleDeckPlay("A");
    expect(store.getState().dj.deckA.playing).toBe(false);
  });
});

describe("Workflow 2: Deck A + B → Beatgrid → Sync → Übergang", () => {
  it("synchronisiert Tempo und führt einen Übergang aus", () => {
    store.djLoadToDeck("A", 0, false);
    store.djLoadToDeck("B", 1, false);
    expect(store.getState().dj.deckB.trackId).toBe(assetB);

    store.djToggleBeatSync("A");
    const a = store.getState().dj.deckA;
    expect(a.eq.beatSync).toBe(true);
    expect(a.effectiveBpm).toBeGreaterThan(0);

    store.djSetCrossfader(0.5);
    expect(store.getState().dj.crossfader).toBeCloseTo(0.5, 3);
    store.djTriggerTransitionNow();
    const snap = store.getState().dj;
    // Entweder läuft der Übergang oder der Crossfader steht bereits am Zieldeck.
    expect(snap.transitioning || snap.crossfader === 0 || snap.crossfader === 1 || snap.activeDeck === "B").toBe(true);
  });
});

describe("Workflow 3: Abschnitt → Loop → Effekt → Vorhören", () => {
  it("setzt Loop-In/Out, wirkt im Deck-Zustand und schaltet das Vorhören", async () => {
    store.djLoadToDeck("A", 0, false);
    store.djSeekDeck("A", 5);
    store.djLoopIn("A");
    const open = store.getState().deckLoops.A;
    expect(open).not.toBeNull();
    store.djSeekDeck("A", 9);
    store.djLoopOut("A");
    const loop = store.getState().deckLoops.A;
    if (loop && loop.beats > 0) expect(loop.endSec).toBeGreaterThan(loop.startSec);
    // Auto-Loop: entweder quantisiert oder ehrlicher Fallback über die BPM-Schätzung.
    store.djLoopBeats("A", 8);
    const auto = store.getState().deckLoops.A;
    const fallback = store.getState().dj.deckA.eq.loopBeats;
    expect(auto !== null || fallback === 8).toBe(true);

    store.djSetDeckEq("A", { filter: 0.4, echoSend: 0.3, lowKill: true });
    const eq = store.getState().dj.deckA.eq;
    expect(eq.filter).toBeCloseTo(0.4, 3);
    expect(eq.echoSend).toBeCloseTo(0.3, 3);
    expect(eq.lowKill).toBe(true);

    /* Vorhören braucht einen Cue-Ausgang: erst Gerät verbinden, dann prüfen,
     * dass der Schalter den echten Deck-Zustand ändert. */
    await store.setCueOutput("test-sink");
    const before = store.getState().dj.deckA.cueOn;
    store.toggleDeckCue("A");
    if (store.getState().cueEnabled) {
      // Mit Cue-Ausgang schaltet der Knopf den echten Deck-Zustand um.
      expect(store.getState().dj.deckA.cueOn).toBe(!before);
      store.toggleDeckCue("A");
      expect(store.getState().dj.deckA.cueOn).toBe(before);
    } else {
      // Ohne Ausgang bleibt der Zustand unverändert – aber nicht stumm.
      expect(store.getState().dj.deckA.cueOn).toBe(before);
      expect(store.getState().toasts.some((t) => t.kind === "warn")).toBe(true);
    }
  });
});

describe("Workflow 4: Stem-Separation → einzelne Stems bearbeiten → Mix", () => {
  it("trennt in Bänder/Center-Side, erlaubt Mute/Gain pro Stem und mischt zurück", async () => {
    const { splitStems, stemRms } = await import("../audio/stems");
    const { addInto, scale } = await import("../audio/stems");
    const src = store.getState().playlist[0].channels;
    const sr = store.getState().playlist[0].sampleRate;

    const started = Date.now();
    const stems = splitStems(src, sr);
    const elapsed = Date.now() - started;
    expect(Object.keys(stems).sort()).toEqual(["bass", "center", "high", "mid", "side"]);
    // Laufzeit für 42 s Material bleibt im Rahmen (ehrliche CPU-Angabe, kein Benchmark).
    expect(elapsed).toBeLessThan(15000);

    /* Zwei getrennte Zerlegungen: Frequenzbänder (bass/mid/high) und
     * Center/Side. Sie dürfen NICHT gemeinsam summiert werden – das wäre
     * doppelte Energie. Die Rekonstruktion läuft daher über die Bänder. */
    const { analyzeAudio } = await import("../audio/analysis");
    const render = (gains: Record<string, number>) => {
      const out = [new Float32Array(src[0].length), new Float32Array(src[0].length)];
      for (const id of ["bass", "mid", "high"] as const) {
        if (!gains[id]) continue;
        for (let ch = 0; ch < out.length; ch++) addInto(out[ch], scale(stems[id][ch] ?? stems[id][0], gains[id]));
      }
      return out;
    };
    const original = analyzeAudio(src, sr);
    const reconstructed = render({ bass: 1, mid: 1, high: 1 });
    // Bänder überlappen an den Flanken minimal → Toleranz statt Bitgleichheit.
    expect(Math.abs(analyzeAudio(reconstructed, sr).integratedLufs - original.integratedLufs)).toBeLessThan(1.5);

    // Mute Bass → messbar leiser, aber weiterhin gültiges Signal.
    const noBass = render({ mid: 1, high: 1 });
    const mixed = analyzeAudio(noBass, sr);
    expect(mixed.integratedLufs).toBeLessThan(original.integratedLufs);
    expect(mixed.nanFree).toBe(true);

    // Solo ein Stem: nur dieser Anteil bleibt übrig.
    const solo = [new Float32Array(src[0].length), new Float32Array(src[0].length)];
    for (let ch = 0; ch < solo.length; ch++) addInto(solo[ch], scale(stems.bass[ch] ?? stems.bass[0], 1));
    expect(stemRms(solo)).toBeCloseTo(stemRms(stems.bass), 3);
    expect(stemRms(stems.center)).toBeGreaterThan(-120);
  }, 120000);
});

describe("Workflow 5: DJ-Mix → Mastering → Export", () => {
  it("mastert ein selbst erzeugtes Mix-Signal und exportiert pegelneutral", async () => {
    const { runMastering, renderExport } = await import("../audio/render");
    const { analyzeAudio } = await import("../audio/analysis");
    const { TRANSPARENT_CHAIN, cloneChain } = await import("../audio/gainStaging");

    const sr = 44100;
    const n = sr * 3;
    const mix = [new Float32Array(n), new Float32Array(n)];
    for (let i = 0; i < n; i++) {
      const v = 0.4 * Math.sin((2 * Math.PI * 220 * i) / sr);
      mix[0][i] = v; mix[1][i] = v;
    }
    const chain = cloneChain(TRANSPARENT_CHAIN);
    const rendered = await runMastering(mix, sr, chain);
    const analysis = analyzeAudio(rendered.channels, sr);
    expect(analysis.nanFree).toBe(true);
    expect(analysis.hardClipSamples).toBe(0);

    const exp = await renderExport(rendered.channels, sr, {
      format: "wav", bitDepth: 24, sampleRate: sr, targetLufs: null, ceilingDb: -1,
    });
    expect(exp.blob.size).toBeGreaterThan(44);
    expect(exp.channels[0].length).toBe(n);
    // Export ohne Normalisierung verändert den Pegel nicht.
    const peakIn = rendered.channels[0].reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const peakOut = exp.channels[0].reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peakOut).toBeCloseTo(peakIn, 5);

    /* Stem-Mixer: echte DSP-Wirkung, nicht nur ein Schalter.
     * Dafür wird der Demotitel über den echten Store-Weg gemastert. */
    store.loadDemoTrack();
    await waitFor(() => store.getState().track?.analysis != null, 20000);
    store.startMastering();
    await waitFor(() => store.getState().master != null, 60000);
    const masterLufs = store.getState().master!.analysis.integratedLufs;

    store.setStemMixMode("bands");
    store.resetStemMix();
    const full = store.renderStemMix();
    expect(full).not.toBeNull();
    expect(Math.abs(full!.analysis.integratedLufs - masterLufs)).toBeLessThan(1.5);

    store.toggleStemMute("bass");
    const withoutBass = store.renderStemMix();
    expect(withoutBass).not.toBeNull();
    expect(withoutBass!.analysis.integratedLufs).toBeLessThan(full!.analysis.integratedLufs);
    store.toggleStemMute("bass");

    store.setStemMixGain("high", -24);
    const dullHigh = store.renderStemMix();
    expect(dullHigh!.analysis.integratedLufs).toBeLessThan(full!.analysis.integratedLufs);
    store.setStemMixGain("high", 0);

    // Mitte/Seite ist eine zweite Zerlegung: Solo liefert ein anderes Signal,
    // nicht die Summe der Bänder.
    store.setStemMixMode("ms");
    store.toggleStemMute("side");
    const centerOnly = store.renderStemMix();
    expect(centerOnly).not.toBeNull();
    expect(centerOnly!.analysis.integratedLufs).toBeLessThan(full!.analysis.integratedLufs);
    store.toggleStemMute("side");

    // Alles stumm → ehrlich kein Ergebnis statt Stille als Master.
    store.setStemMixMode("bands");
    (["bass", "mid", "high"] as const).forEach((id) => store.toggleStemMute(id));
    expect(store.renderStemMix()).toBeNull();
    (["bass", "mid", "high"] as const).forEach((id) => store.toggleStemMute(id));

    // Übernahme erzeugt eine neue Version, das Original bleibt erhalten.
    const versionsBefore = store.getState().masterVersions.length;
    store.applyStemMixAsVersion();
    expect(store.getState().masterVersions.length).toBe(versionsBefore + 1);
    expect(store.getState().masterVersions[0].label).toMatch(/Stem-Mix/);
  }, 120000);
});

describe("Workflow 6: Einstellungen → Preset → Neustart → wiederhergestellt", () => {
  it("speichert Preset und Einstellungen und stellt sie nach dem Neustart her", async () => {
    store.setProfile("warm", 58);
    store.patchChain({ outputGainDb: -1.5 }, true);
    store.savePreset("Workflow-Test");
    store.updateSettings({ autoGain: true, exportNormalize: true });
    const presetName = "Workflow-Test";

    vi.resetModules();
    const restarted = await import("../store");
    const s = restarted.getState();
    expect(s.presets.some((p) => p.name === presetName)).toBe(true);
    expect(s.settings.autoGain).toBe(true);
    expect(s.settings.exportNormalize).toBe(true);
    expect(s.chain.outputGainDb).toBe(-1.5);

    restarted.loadPreset(presetName);
    expect(restarted.getState().chain.outputGainDb).toBe(-1.5);
    // Aufräumen für die folgenden Tests derselben Datei.
    store = restarted;
  }, 60000);
});

describe("Workflow 7: Navigation ohne Zustandsverlust", () => {
  it("wechselt alle Workspaces und behält Track, Master und Einstellungen", async () => {
    // Nach dem simulierten Neustart ist die Playlist leer (nicht persistiert –
    // dokumentierte Lücke). Für den Navigationstest wird sie neu aufgebaut.
    if (store.getState().playlist.length === 0) {
      store.loadDemoTrack();
      await waitFor(() => store.getState().track?.analysis != null);
      store.addCurrentTrackToPlaylist();
    }
    assetA = store.getState().playlist[0].id;
    store.loadLibraryTrackIntoStudio(assetA);
    await waitFor(() => store.getState().track?.assetId === assetA);
    await waitFor(() => store.getState().analyzing === false);
    const pages = ["studio", "analyse", "musik", "tuning", "mastering", "referenz", "playlist", "presets", "projekte", "einstellungen", "hilfe"] as const;
    const before = store.getState();
    for (const page of pages) {
      store.setPage(page);
      expect(store.getState().page).toBe(page);
      expect(store.getState().track?.assetId).toBe(assetA);
      expect(store.getState().chain).toEqual(before.chain);
    }
    store.setPage("mastering");
    expect(store.getState().settings.targetLufs).toBe(before.settings.targetLufs);
  }, 120000);
});

describe("Workflow 8: Fehlerfälle", () => {
  it("meldet ungültige Titel, speichert auch bei vollem Speicher nicht falsch und blockt Doppelstart", async () => {
    // a) ungültiger Bibliothekstitel
    const toastCount = store.getState().toasts.length;
    store.loadLibraryTrackIntoStudio("fehlt_komplett");
    expect(store.getState().toasts.length).toBeGreaterThan(toastCount);

    // b) Speicher verweigert (Quota/privat) → Einstellungen bleiben nutzbar
    const original = storage.setItem.bind(storage);
    storage.setItem = () => { throw new Error("QuotaExceededError"); };
    expect(() => store.updateSettings({ targetLufs: -16 })).not.toThrow();
    expect(store.getState().settings.targetLufs).toBe(-16);
    storage.setItem = original;

    // c) Doppelstart des Masterings wird abgewiesen (Busy-Guard)
    store.setProfile("neutral", 70);
    const first = store.startMastering();
    const second = store.startMastering();
    await Promise.all([first, second]);
    await waitFor(() => store.getState().busy.active === false);
    expect(store.getState().masterVersions.length).toBeLessThanOrEqual(2);

    // d) Ungültige Deck-Position lädt nicht stillschweigend nichts.
    const deckBefore = store.getState().dj.deckB.trackId;
    const toastCountDeck = store.getState().toasts.length;
    store.djLoadToDeck("B", 999, false);
    expect(store.getState().dj.deckB.trackId).toBe(deckBefore);
    expect(store.getState().toasts.length).toBeGreaterThan(toastCountDeck);

    // e) Cue ohne Deck wird nicht still verschluckt
    store.djSetDeckCue("B", 1); // Deck B ist leer
    expect(store.getState().deckCues.B.length).toBe(0);
  }, 180000);
});

describe("Workflow 9: Stimmfrequenz-Grenzen", () => {
  it("verweigert unsinnige Ausgangs-/Zielfrequenzen statt still zu klemmen", async () => {
    // Ausgangslage: Demo-Track geladen (beforeAll). Kein Render darf starten.
    const before = store.getState().track!.name;
    const tagsBefore = store.getState().track!.processingTags.length;

    await store.applyTrackTuning(432, -440, "varispeed");
    await store.applyTrackTuning(0, 440, "varispeed");
    await store.applyTrackTuning(432, Number.NaN, "varispeed");

    expect(store.getState().busy.active).toBe(false);
    expect(store.getState().track?.name).toBe(before);
    expect(store.getState().track?.processingTags.length).toBe(tagsBefore);
    expect(store.getState().toasts.some((t) => /380–480 Hz/.test(t.msg))).toBe(true);
  }, 60000);
});
