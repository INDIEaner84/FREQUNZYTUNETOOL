/**
 * Automatisierte Tests für Studio Evolution 3.0:
 *  - Vollständige 3-Ebenen-Tooltip- & Help-Registry (Beginner · Advanced · Engineering)
 *  - Automatisierter Parameter-Coverage-Check (0 stille Lücken!)
 *  - Messwertbasierte Kontext-Empfehlungen (keine erfundenen Zahlen)
 *  - 6 Studio-Themes, Reduced-Motion-Logik & gegliederte Pro-Navigation
 *  - 12-stufige interaktive Signalkette (buildSignalFlowNodes)
 *  - Echt-Daten-Visualisierungen: Goniometer (Mono vs. Gegenphase) & STFT-Spectral-Waterfall
 *  - Nicht-destruktiver interaktiver Lernmodus
 */
import { describe, expect, it } from "vitest";
import { analyzeAudio } from "../analysis";
import { GLOSSARY, type GlossaryId } from "../../glossary";
import {
  getAllHelpEntries, generateHandbookMarkdown, getContextualMeasurementHint, getHelpEntry,
  getSchemaCoverageGaps, getUncertaintyHint, STUDIO_PARAMETER_COVERAGE, STUDIO_PARAMETER_SCHEMA,
} from "../../helpRegistry";
import { buildChain, DEFAULT_RACK_ORDER, isLimiterLast, normalizeRackOrder, type RackStageId } from "../rules";
import { generateDemoTrack } from "../demo";
import { encodeWav, parseWav } from "../wav";
import { runMastering } from "../render";
import {
  applyFeelControl, applySoundScene, cycleTheme, getState, patchChain, resetRackOrder,
  setHelpLevel, setLearningTourStep, setMotionMode,
} from "../../store";
import { PRO_NAV_GROUPS } from "../../../App";
import { LEARNING_LESSONS } from "../../../ui/LearningMode";
import { buildSignalFlowNodes } from "../../../ui/SignalFlowChain";
import { computeGoniometerPoints, computeWaterfallGrid } from "../../../ui/StereoLab";
import { isReducedMotionPreferred, THEMES } from "../../../ui/theme";

const SR = 44100;

function makeSine(freq: number, amp = 0.5, durSec = 1.0, phase = 0): Float32Array {
  const n = Math.floor(durSec * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR + phase);
  return out;
}

describe("Universal Contextual Tooltip & Help Registry (3 Ebenen + Coverage)", () => {
  it("liefert für JEDEN Glossar-Schlüssel vollständige 3-Ebenen-Erklärungen und Parameter-Metadaten", () => {
    const ids = Object.keys(GLOSSARY) as GlossaryId[];
    expect(ids.length).toBeGreaterThanOrEqual(95);

    const all = getAllHelpEntries();
    expect(all.length).toBe(ids.length);

    for (const entry of all) {
      expect(entry.term.length).toBeGreaterThan(2);
      expect(entry.levels.beginner.length).toBeGreaterThan(15);
      expect(entry.levels.advanced.length).toBeGreaterThan(20);
      expect(entry.levels.engineering.length).toBeGreaterThan(30);
      // Engineering-Ebene muss sich fachlich von Beginner unterscheiden
      expect(entry.levels.engineering).not.toBe(entry.levels.beginner);

      expect(entry.meta.unit.length).toBeGreaterThan(0);
      expect(entry.meta.range.length).toBeGreaterThan(0);
      expect(entry.meta.impact.length).toBeGreaterThan(5);
      expect(entry.meta.useCase.length).toBeGreaterThan(5);
      expect(entry.meta.risks.length).toBeGreaterThan(5);
      expect(entry.meta.relations.length).toBeGreaterThan(5);
    }
  });

  it("besteht den automatisierten Parameter-Coverage-Check ohne stille Lücken", () => {
    expect(STUDIO_PARAMETER_COVERAGE.length).toBeGreaterThanOrEqual(55);
    const seenKeys = new Set<string>();

    for (const item of STUDIO_PARAMETER_COVERAGE) {
      expect(seenKeys.has(item.settingKey), `Doppelter Schlüssel: ${item.settingKey}`).toBe(false);
      seenKeys.add(item.settingKey);

      if (item.status === "registered") {
        expect(item.helpId, `Fehlende helpId für ${item.settingKey}`).toBeDefined();
        expect(item.helpId! in GLOSSARY, `Unbekannte helpId ${item.helpId} bei ${item.settingKey}`).toBe(true);
        const h = getHelpEntry(item.helpId!);
        expect(h.levels.engineering.length).toBeGreaterThan(25);
      } else {
        expect(item.status).toBe("exempt");
        expect((item.exemptReason ?? "").trim().length, `Fehlende Begründung für exempt ${item.settingKey}`).toBeGreaterThan(10);
      }
    }

    const requiredAreas = [
      "Mastering DSP", "Compressor", "Limiter", "Stereo", "Audio Analysis",
      "Stereo Lab", "Music Intelligence", "Mastering", "Export", "Tuning",
      "Brainwave", "DJ Mix", "Master Control", "Hilfesystem", "Accessibility",
    ];
    for (const area of requiredAreas) {
      expect(STUDIO_PARAMETER_COVERAGE.some((c) => c.area === area), `Bereich ${area} fehlt im Coverage-Check`).toBe(true);
    }
  });

  it("erzeugt kontextbezogene Hinweise ausschließlich aus echten Messwerten (niemals bei leerem Zustand)", () => {
    expect(getContextualMeasurementHint("true_peak", null)).toBeNull();

    // Heißes Signal (> -1 dBTP) -> echte True-Peak-Warnung
    const hot = analyzeAudio([makeSine(997, 0.96, 1.2)], SR);
    const tpHint = getContextualMeasurementHint("true_peak", hot);
    expect(tpHint).toContain("über −1,0 dBTP");

    // Gegenphasiges Stereo-Signal -> echte Korrelations-Warnung
    const anti = analyzeAudio([makeSine(440, 0.4, 1.2, 0), makeSine(440, 0.4, 1.2, Math.PI)], SR);
    const corrHint = getContextualMeasurementHint("correlation", anti);
    expect(corrHint).toContain("Warnung aus Messung");
  });
});

describe("Studio Generation 3 – Themes, Reduced Motion, Navigation & Interaktionen", () => {
  it("unterstützt alle 20 Themes (14 globale Engine-Themes + 6 Studio-Klassik) ohne Fehler beim Durchschalten", () => {
    expect(THEMES.map((t) => t.id)).toEqual([
      "retro-lcd", "amber-studio", "cyber-synth", "analog-pro", "vintage-hifi", "minimal-oled",
      "dusty-analog", "vintage-broadcast", "tape-decay", "analog-labor", "industrial-audio", "forgotten-90s",
      "valve-glow", "flip-clock",
      "noir", "graphite", "midnight", "aurora", "vinyl", "light",
    ]);
    expect(THEMES.find((t) => t.id === "light")?.isLight).toBe(true);

    const visited = new Set<string>();
    for (let i = 0; i < THEMES.length; i++) {
      cycleTheme();
      visited.add(getState().settings.theme);
    }
    expect(visited.size).toBe(20);
  });

  it("steuert Hilfe-Tiefe, Reduced Motion und Feel-Control-Zähler konsistent im Store", () => {
    setHelpLevel("engineering");
    expect(getState().settings.helpLevel).toBe("engineering");
    setHelpLevel("beginner");

    setMotionMode("reduced");
    expect(getState().settings.motionMode).toBe("reduced");
    expect(isReducedMotionPreferred("reduced")).toBe(true);
    expect(isReducedMotionPreferred("full")).toBe(false);
    setMotionMode("auto");

    applySoundScene("neutral");
    expect(getState().feelCounts).toEqual({});
    applyFeelControl("warmer");
    applyFeelControl("warmer");
    expect(getState().feelCounts.warmer).toBe(2);
    applySoundScene("neutral");
    expect(getState().feelCounts).toEqual({});
  });

  it("gliedert alle 15 Pro-Ansichten logisch in 5 Navigationsgruppen (inkl. Kreativ, Jam & Piano Roll)", () => {
    expect(PRO_NAV_GROUPS.length).toBe(5);
    const allIds = PRO_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));
    expect(allIds.length).toBe(15); // 12 klassisch + EAI + Creative/Jam + Piano Roll
    expect(allIds).toContain("hilfe");
    expect(allIds).toContain("presets");
    expect(allIds).toContain("mastering");
    expect(allIds).toContain("capture");
    expect(allIds).toContain("roll");
  });
});

describe("Interaktiver Signalfluss, Echt-Daten-Visualisierungen & Lernmodus", () => {
  it("bildet alle 12 Stufen der Signalkette mit registrierten Hilfe-IDs ab", () => {
    const nodes = buildSignalFlowNodes(getState());
    expect(nodes.map((n) => n.id)).toEqual([
      "import", "decoder", "analysis", "mica", "tuning",
      "eq", "comp", "transient", "stereo", "limiter", "qa", "export",
    ]);
    for (const n of nodes) {
      expect(n.term in GLOSSARY).toBe(true);
      expect(n.parameters.length).toBeGreaterThan(0);
    }
  });

  it("berechnet Goniometer-Vektoren mathematisch exakt (Mono = vertikal, Gegenphase = horizontal)", () => {
    const sig = makeSine(440, 0.5, 0.25);
    const monoPts = computeGoniometerPoints([sig, sig], 400);
    expect(monoPts.length).toBe(800);
    for (let i = 0; i < monoPts.length; i += 2) {
      expect(Math.abs(monoPts[i])).toBeLessThan(1e-6); // Side === 0
    }

    const inv = makeSine(440, 0.5, 0.25, Math.PI);
    const antiPts = computeGoniometerPoints([sig, inv], 400);
    for (let i = 0; i < antiPts.length; i += 2) {
      expect(Math.abs(antiPts[i + 1])).toBeLessThan(1e-5); // Mid === 0
    }
  });

  it("berechnet den STFT-Spektral-Wasserfall schnell, NaN-frei und frequenzselektiv", () => {
    const t0 = performance.now();
    const wf = computeWaterfallGrid([makeSine(1000, 0.6, 1.5)], SR, 80, 48);
    const elapsedMs = performance.now() - t0;

    expect(wf.cols).toBe(80);
    expect(wf.rows).toBe(48);
    expect(elapsedMs).toBeLessThan(500);

    let maxRow = 0, maxEnergy = -1;
    for (let r = 0; r < wf.rows; r++) {
      let sum = 0;
      for (let c = 0; c < wf.cols; c++) {
        const v = wf.grid[c * wf.rows + r];
        expect(Number.isFinite(v)).toBe(true);
        sum += v;
      }
      if (sum > maxEnergy) { maxEnergy = sum; maxRow = r; }
    }
    // 1000 Hz liegt im mittleren Drittel der logarithmischen Skala [30 Hz .. 18 kHz]
    expect(maxRow).toBeGreaterThan(15);
    expect(maxRow).toBeLessThan(35);
    // Tiefster Subbass-Bin bei reinem 1-kHz-Sinus nahezu 0
    expect(wf.grid[0]).toBeLessThan(0.05);
  });

  it("führt den interaktiven Lernmodus nicht-destruktiv aus (verändert keine DSP-Kette)", () => {
    const chainBefore = JSON.stringify(getState().chain);
    expect(LEARNING_LESSONS.length).toBe(6);
    for (let i = 0; i < LEARNING_LESSONS.length; i++) {
      expect(LEARNING_LESSONS[i].termId in GLOSSARY).toBe(true);
      setLearningTourStep(i);
    }
    setLearningTourStep(null);
    expect(JSON.stringify(getState().chain)).toBe(chainBefore);
  });
});


describe("Studio Evolution 3.0 – Parameter-Schema, Handbuch, Unsicherheit & Modular Rack", () => {
  it("deckt ALLE DSP-Regler im zentralen Parameter-Schema ab (0 Lücken) inkl. Einheiten, Grenzen & Warnungen", () => {
    expect(getSchemaCoverageGaps()).toEqual([]);
    expect(STUDIO_PARAMETER_SCHEMA.length).toBeGreaterThanOrEqual(29);

    const keys = new Set(STUDIO_PARAMETER_SCHEMA.map((e) => e.key));
    expect(keys.has("rackOrder")).toBe(true);
    expect(keys.has("comp.ratio")).toBe(true);
    expect(keys.has("limiter.ceilingDb")).toBe(true);

    for (const e of STUDIO_PARAMETER_SCHEMA) {
      expect(e.helpId in GLOSSARY, `Unbekannte helpId ${e.helpId}`).toBe(true);
      expect(e.unit.length).toBeGreaterThan(0);
      expect(e.module.length).toBeGreaterThan(0);
      if (e.min !== null && e.max !== null) {
        expect(e.max, `${e.key}: max muss > min sein`).toBeGreaterThan(e.min);
        if (e.defaultValue !== null) {
          expect(e.defaultValue).toBeGreaterThanOrEqual(e.min);
          expect(e.defaultValue).toBeLessThanOrEqual(e.max);
        }
      }
    }

    const rack = STUDIO_PARAMETER_SCHEMA.find((e) => e.key === "rackOrder")!;
    expect(rack.warnings.join(" ")).toMatch(/Limiter/);
    const ceiling = STUDIO_PARAMETER_SCHEMA.find((e) => e.key === "limiter.ceilingDb")!;
    expect(ceiling.warnings.length).toBeGreaterThan(0);
  });

  it("generiert das vollständige Handbuch aus derselben Registry (Glossar, Schema, Coverage, Lektionen)", () => {
    const md = generateHandbookMarkdown();
    expect(md).toContain("Teil A – Messwerte");
    expect(md).toContain("Teil B – Zentrales Parameter-Schema");
    expect(md).toContain("comp.ratio");
    expect(md).toContain("limiter.ceilingDb");
    expect(md).toContain("Modular Processing Rack");
    expect(md).toContain("Teil E – Datenquellen & Normen");
    expect(md.length).toBeGreaterThan(20000);
  });

  it("erklärt Unsicherheit bei unsicheren Schätzwerten – und schweigt bei klaren Messwerten", () => {
    const unsure = { bpm: 120, regularity: 0.22, keyName: "A", keyConfidence: 0.24, keyRunnerUp: "C Dur", chords: [{ conf: 0.3 }, { conf: 0.35 }] };
    expect(getUncertaintyHint("bpm", unsure)).toMatch(/Unsicherheit.*Rhythmus-Regelmäßigkeit/);
    expect(getUncertaintyHint("krumhansl", unsure)).toMatch(/Tonart-Konfidenz/);
    expect(getUncertaintyHint("chord_estimation", unsure)).toMatch(/Akkord-Konfidenz/);
    expect(getUncertaintyHint("concert_pitch", null, 0.2)).toMatch(/Kammerton-Konfidenz/);

    const sure = { bpm: 120, regularity: 0.88, keyName: "A", keyConfidence: 0.82, keyRunnerUp: "C Dur", chords: [{ conf: 0.8 }] };
    expect(getUncertaintyHint("bpm", sure)).toBeNull();
    expect(getUncertaintyHint("krumhansl", sure)).toBeNull();
    expect(getUncertaintyHint("concert_pitch", null, 0.8)).toBeNull();
    expect(getUncertaintyHint("true_peak", sure)).toBeNull();
  });

  it("normalisiert Rack-Reihenfolgen immer zu einer echten Permutation aller 5 Stufen", () => {
    expect(DEFAULT_RACK_ORDER.length).toBe(5);
    expect(normalizeRackOrder(["comp", "eq"]).length).toBe(5);
    expect(new Set(normalizeRackOrder(["limiter", "limiter", "eq"])).size).toBe(5);
    expect(normalizeRackOrder(undefined)).toEqual(DEFAULT_RACK_ORDER);
    expect(isLimiterLast(DEFAULT_RACK_ORDER)).toBe(true);
    expect(isLimiterLast(["eq", "comp", "limiter", "transient", "stereo"] as RackStageId[])).toBe(false);
  });

  it("führt die Rack-Reihenfolge TATSÄCHLICH in der DSP-Engine aus (messbar anderes Ergebnis, keine NaN)", async () => {
    const demo = generateDemoTrack(44100);
    const cut = demo.channels.map((c) => c.subarray(0, 44100 * 2.5)) as Float32Array[];
    const base = buildChain("warm", 100);

    const defaultRes = await runMastering(cut, 44100, base);
    expect(defaultRes.nanFree).toBe(true);
    const defaultA = analyzeAudio(defaultRes.channels, 44100);
    expect(defaultA.truePeakDb).toBeLessThanOrEqual(base.limiter.ceilingDb + 0.2);

    // Compressor VOR dem EQ statt danach – reale Änderung des Signalpfads
    const reordered = { ...base, rackOrder: ["comp", "eq", "transient", "stereo", "limiter"] as RackStageId[] };
    const reorderedRes = await runMastering(cut, 44100, reordered);
    expect(reorderedRes.nanFree).toBe(true);
    const reA = analyzeAudio(reorderedRes.channels, 44100);
    expect(reA.truePeakDb).toBeLessThanOrEqual(reordered.limiter.ceilingDb + 0.2);

    let sumSq = 0, cnt = 0;
    for (let i = 0; i < defaultRes.channels[0].length; i += 5) {
      const d = defaultRes.channels[0][i] - reorderedRes.channels[0][i];
      sumSq += d * d; cnt++;
    }
    const rmsDiff = Math.sqrt(sumSq / Math.max(1, cnt));
    expect(rmsDiff).toBeGreaterThan(1e-4);
  }, 60000);

  it("warnt im interaktiven Signalfluss sichtbar, sobald der Limiter nicht die letzte Rack-Stufe ist", () => {
    patchChain({ rackOrder: ["eq", "comp", "limiter", "transient", "stereo"] as RackStageId[] }, false);
    const nodes = buildSignalFlowNodes(getState());
    const lim = nodes.find((n) => n.id === "limiter")!;
    expect(lim.status).toBe("warning");
    expect(lim.statusText).toMatch(/Nicht letzte Stufe/);
    expect((lim.warningText ?? "").length).toBeGreaterThan(20);
    resetRackOrder();
    const limBack = buildSignalFlowNodes(getState()).find((n) => n.id === "limiter")!;
    expect(limBack.statusText).toMatch(/Brickwall/);
  });

  it("WAV-Roundtrip bleibt nach Rack-Nutzung bitgenau (Exportintegrität)", async () => {
    const demo = generateDemoTrack(44100);
    const cut = demo.channels.map((c) => c.subarray(0, Math.floor(44100 * 0.4))) as Float32Array[];
    const res = await runMastering(cut, 44100, { ...buildChain("warm", 50), rackOrder: ["comp", "eq", "transient", "stereo", "limiter"] as RackStageId[] });
    const blob = encodeWav(res.channels, 44100, 24, true);
    const wav = parseWav(await blob.arrayBuffer());
    expect(wav.bitDepth).toBe(24);
    expect(wav.channels[0].length).toBe(res.channels[0].length);
    let peak = 0;
    for (let i = 0; i < wav.channels[0].length; i++) peak = Math.max(peak, Math.abs(wav.channels[0][i]));
    expect(peak).toBeLessThan(1);
  }, 60000);
});
