#!/usr/bin/env node
/**
 * Mutationstest für die reparierte Mastering-Logik (Audit 2026-12-24).
 *
 * Warum ein eigenes Werkzeug statt Stryker?
 *  - keine zusätzliche Dev-Abhängigkeit (kein Netzinstall, kein CI-Gewicht),
 *  - der Mutationsumfang ist bewusst klein und fachlich begründet: jede Mutation
 *    entspricht genau einer der reparierten Regeln aus Bereich A/B/C,
 *  - das Ergebnis ist reproduzierbar: „getötet" heißt, ein echter Test schlägt fehl.
 *
 * Ablauf je Mutation:
 *   1. Quelldatei lesen, Zielstelle exakt einmal finden (sonst Abbruch),
 *   2. mutierte Fassung schreiben,
 *   3. die zugeordneten Testdateien laufen lassen,
 *   4. Original in jedem Fall wiederherstellen (auch bei Fehler/Abbruch),
 *   5. „getötet" = Tests rot, „überlebt" = Tests weiter grün (Testlücke!).
 *
 * Aufruf:
 *   node tools/mutation-check.mjs            # alle Mutationen, Report schreiben
 *   node tools/mutation-check.mjs --list     # nur auflisten
 *   node tools/mutation-check.mjs --only=GAIN-01,NEUTRAL
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const T = {
  gainStaging: "src/lib/audio/__tests__/gain_staging.test.ts",
  dsp: "src/lib/audio/__tests__/mastering_repair.test.ts",
  asset: "src/lib/__tests__/libraryAsset.test.ts",
  flow: "src/lib/__tests__/mastering.e2e.test.ts",
  settings: "src/lib/__tests__/settingsPersistence.test.ts",
  profiles: "src/lib/audio/__tests__/muscal_intelligence.test.ts",
  /* Aus dem zusammengeführten Vergleichsstand übernommene Module */
  songLib: "src/lib/__tests__/songLibrary.test.ts",
  opfs: "src/lib/__tests__/opfsAudio.test.ts",
  beatgrid: "src/lib/__tests__/beatgrid.test.ts",
};

/**
 * Jede Mutation beschreibt eine Verhaltensregel, die der Audit eingeführt hat.
 * Wird sie entfernt oder verfälscht, MUSS mindestens ein Test rot werden.
 */
const MUTATIONS = [
  {
    id: "NORM-OFF",
    area: "B",
    file: "src/lib/audio/gainStaging.ts",
    description: "Normalisierung verstärkt auch ohne Freigabe",
    find: "  if (!req.enabled) return 0;",
    replace: "  if (false) return 0;",
    tests: [T.gainStaging],
  },
  {
    id: "NORM-CEILING",
    area: "B",
    file: "src/lib/audio/gainStaging.ts",
    description: "Normalisierung ignoriert die True-Peak-Reserve",
    find: "  const gain = Math.min(Math.max(lufsGain, -max), Math.min(max, tpHeadroom));",
    replace: "  const gain = Math.min(Math.max(lufsGain, -max), max);",
    tests: [T.gainStaging],
  },
  {
    id: "NORM-SILENCE",
    area: "B",
    file: "src/lib/audio/gainStaging.ts",
    description: "Stille/kein Messwert wird hochgezogen",
    find: "  if (req.integratedLufs <= -70) return 0; // Stille/kein Messwert – nicht \"hochziehen\"",
    replace: "  if (req.integratedLufs <= -700) return 0;",
    tests: [T.gainStaging],
  },
  {
    id: "EXPORT-NORM",
    area: "B",
    file: "src/lib/audio/gainStaging.ts",
    description: "Export normalisiert immer, auch ohne Schalter",
    find: "  return requested ? settings.targetLufs : null;",
    replace: "  return settings.targetLufs;",
    tests: [T.gainStaging],
  },
  {
    id: "CLIP-HARD",
    area: "B",
    file: "src/lib/audio/gainStaging.ts",
    description: "harte Clips werden nicht als kritisch erkannt",
    find: "  if (a2.hardClipSamples > 0) {",
    replace: "  if (a2.hardClipSamples > 1e9) {",
    tests: [T.gainStaging, T.dsp],
  },
  {
    id: "NEUTRAL-COMP",
    area: "B",
    file: "src/lib/audio/gainStaging.ts",
    description: "isSignalNeutral ignoriert den Kompressor",
    find: "  if (chain.comp.on && (chain.comp.ratio > 1.01 || chain.comp.makeupDb > tolDb)) return false;",
    replace: "  if (false) return false;",
    tests: [T.gainStaging],
  },
  {
    id: "SANITIZE-CLAMP",
    area: "C",
    file: "src/lib/audio/gainStaging.ts",
    description: "gespeicherte Pegel werden nicht begrenzt",
    find: "    return Math.min(hi, Math.max(lo, v));",
    replace: "    return v;",
    tests: [T.gainStaging],
  },
  {
    id: "GAIN01-GATE",
    area: "B",
    file: "src/lib/audio/rules.ts",
    description: "Regel-Engine hebt den Pegel ohne Freigabe an",
    find: "      if (ctx.autoGain !== true) return; // keine ungewollte automatische Verstärkung",
    replace: "      if (false) return;",
    tests: [T.gainStaging],
  },
  {
    id: "PROFILE-COMP",
    area: "B",
    file: "src/lib/audio/rules.ts",
    description: "Profilschalter werden ignoriert, Kompressor immer an",
    find: "  c.comp.on = p.comp.on;",
    replace: "  c.comp.on = true;",
    tests: [T.gainStaging, T.profiles],
  },
  {
    id: "PROFILE-LIMITER",
    area: "B",
    file: "src/lib/audio/rules.ts",
    description: "Limiter ist immer an, auch im Neutral-Profil",
    find: "  c.limiter.on = p.limiter.on;",
    replace: "  c.limiter.on = true;",
    tests: [T.gainStaging, T.profiles],
  },
  {
    id: "ASSET-ID",
    area: "A",
    file: "src/lib/libraryAsset.ts",
    description: "Übergabe verliert die Asset-ID",
    find: "    assetId: asset.id,",
    replace: '    assetId: "unbekannt",',
    tests: [T.asset, T.flow],
  },
  {
    id: "ASSET-COPY",
    area: "A",
    file: "src/lib/libraryAsset.ts",
    description: "Bibliotheks-Audio wird per Referenz statt Kopie verarbeitet",
    find: "  return channels.map((c) => new Float32Array(c));",
    replace: "  return channels;",
    tests: [T.asset, T.flow],
  },
  {
    id: "ASSET-CACHE",
    area: "A",
    file: "src/lib/libraryAsset.ts",
    description: "Analyse-Cache wird verschwiegen (Re-Import nötig)",
    find: "    reusedAnalysis: cached !== null,",
    replace: "    reusedAnalysis: false,",
    tests: [T.asset],
  },
  {
    id: "ASSET-INVALID",
    area: "A",
    file: "src/lib/libraryAsset.ts",
    description: "Titel ohne Audiodaten werden durchgelassen",
    find: "  if (!isValidLibraryAsset(asset)) {",
    replace: "  if (false) {",
    tests: [T.asset],
  },
  {
    id: "DSP-LIMITER-GATE",
    area: "B",
    file: "src/lib/audio/render.ts",
    description: "Limiter arbeitet auch im Bypass",
    find: "        if (settings.limiter.on) processLimiter(",
    replace: "        if (true) processLimiter(",
    tests: [T.dsp],
  },
  {
    id: "DSP-COMP-GATE",
    area: "B",
    file: "src/lib/audio/render.ts",
    description: "Kompressor arbeitet auch im Bypass",
    find: "        if (settings.comp.on) processCompressor(",
    replace: "        if (true) processCompressor(",
    tests: [T.dsp],
  },
  {
    id: "STORAGE-NORM",
    area: "C",
    file: "src/lib/storage.ts",
    description: "Neustart schaltet die Normalisierung wieder ein",
    find: "      merged.autoNormalize = merged.autoNormalize === true;",
    replace: "      merged.autoNormalize = true;",
    tests: [T.settings],
  },
  {
    id: "STORAGE-CHAIN",
    area: "C",
    file: "src/lib/storage.ts",
    description: "gespeicherte Kette wird nicht wiederhergestellt",
    find: "      if (merged.masterChain) merged.masterChain = sanitizeChain(merged.masterChain);",
    replace: "      delete merged.masterChain;",
    tests: [T.settings, T.flow],
  },
  {
    id: "GRID-CONF",
    area: "C",
    file: "src/lib/audio/cueGrid.ts",
    description: "unsicheres Beatgrid gilt als verlässlich (Unsicherheit wird verschwiegen)",
    find: "  return grid.confidence >= GRID_MIN_CONFIDENCE;",
    replace: "  return true;",
    tests: ["src/lib/audio/__tests__/cue_grid.test.ts"],
  },
  {
    id: "GRID-FALLBACK",
    area: "C",
    file: "src/lib/store.ts",
    description: "BPM-Schätzung ohne Musikanalyse wird als sicheres Grid ausgegeben",
    find: "    return { bpm: track.bpm, firstBeatSec: Math.max(0, track.audibleStartSec ?? 0), confidence: 0.2 };",
    replace: "    return { bpm: track.bpm, firstBeatSec: Math.max(0, track.audibleStartSec ?? 0), confidence: 1 };",
    tests: ["src/lib/__tests__/workflows.e2e.test.ts", "src/lib/audio/__tests__/cue_grid.test.ts"],
  },
  {
    id: "STEM-MUTE",
    area: "D",
    file: "src/lib/store.ts",
    description: "Stem-Mute wirkt nicht auf den gemischten Pegel",
    find: "    if (mix.mute[id]) continue;",
    replace: "    if (false) continue;",
    tests: ["src/lib/__tests__/workflows.e2e.test.ts"],
  },
  {
    id: "STEM-DOUBLE",
    area: "D",
    file: "src/lib/store.ts",
    description: "Bänder und Mitte/Seite werden gleichzeitig summiert (doppelte Energie)",
    find: "  const ids = STEM_MIX_IDS[mix.mode];",
    replace: "  const ids = STEM_MIX_IDS.bands.concat(STEM_MIX_IDS.ms);",
    tests: ["src/lib/__tests__/workflows.e2e.test.ts"],
  },
  {
    id: "DECK-SILENT",
    area: "D",
    file: "src/lib/store.ts",
    description: "Deck lädt stillschweigend nichts bei ungültiger Position",
    find: "    toast(`Deck ${id}: kein Track an Position ${index + 1}.`, \"warn\");",
    replace: "    void id; void index;",
    tests: ["src/lib/__tests__/workflows.e2e.test.ts"],
  },
  {
    id: "DITHER-RANDOM",
    area: "E",
    file: "src/lib/audio/wav.ts",
    description: "Export dithert mit Math.random (nicht reproduzierbar)",
    find: "  rng: () => number = ditherRngFor([DITHER_SEED, sampleRate, bitDepth, channels.length]),",
    replace: "  rng: () => number = Math.random,",
    tests: ["src/lib/__tests__/exportReproducibility.test.ts"],
  },
  {
    id: "DITHER-FIXED-SEED",
    area: "E",
    file: "src/lib/audio/render.ts",
    description: "Dither-Seed ignoriert die Exportparameter",
    find: "    blob = encodeWav(work, sr, opts.bitDepth, dither, ditherRngFor(seedParts));",
    replace: "    blob = encodeWav(work, sr, opts.bitDepth, dither, ditherRngFor([\"fixed\"]));",
    tests: ["src/lib/__tests__/exportReproducibility.test.ts"],
  },
  {
    id: "CONTEXT-GATE",
    area: "E",
    file: "src/lib/audio/render.ts",
    description: "Context wird auch während Aufnahme angehalten",
    find: "      if (suspendGate?.()) return;",
    replace: "      if (false) return;",
    tests: ["src/lib/audio/__tests__/audioLifecycle.test.ts"],
  },
  {
    id: "DEVICE-LOST",
    area: "E",
    file: "src/lib/audio/outputs.ts",
    description: "verschwundenes Cue-Gerät bleibt als gültig stehen",
    find: '    this.deviceId = "";',
    replace: "    void 0;",
    tests: ["src/lib/audio/__tests__/cue_devices.test.ts"],
  },
  {
    id: "THROTTLE-OFF",
    area: "E",
    file: "src/lib/audio/liveDj.ts",
    description: "Store-Drossel lässt jedes Update durch",
    find: "    if (now - this.last >= this.minMs) { this.last = now; return true; }",
    replace: "    if (true) { this.last = now; return true; }",
    tests: ["src/lib/audio/__tests__/emit_throttle.test.ts"],
  },
  {
    id: "PROJECT-AUDIO-DROP",
    area: "F",
    file: "src/lib/store.ts",
    description: "Projekt speichert Audiodaten nur noch als leeren Puffer",
    find: "      const audio: StoredAudio = { id, sampleRate: t.sampleRate, channels: t.channels };",
    replace: "      const audio: StoredAudio = { id, sampleRate: t.sampleRate, channels: [new Float32Array(0)] };",
    tests: ["src/lib/__tests__/persistence.e2e.test.ts"],
  },
  {
    id: "PROJECT-OPEN-NOAUDIO",
    area: "F",
    file: "src/lib/store.ts",
    description: "Projekt öffnen ignoriert gespeicherte Audiodaten",
    find: "    const audio = proj.hasAudio ? await idb.getAudio(id) : undefined;",
    replace: "    const audio = proj.hasAudio ? await idb.getAudio(\"fehlt\") : undefined;",
    tests: ["src/lib/__tests__/persistence.e2e.test.ts"],
  },
  {
    id: "PRESET-IMPORT-DROP",
    area: "F",
    file: "src/lib/store.ts",
    description: "Preset-Import übernimmt die Datei nicht in den Zustand",
    find: "    savePresets(merged);\n    set({ presets: merged });",
    replace: "    savePresets(merged);\n    set({ presets: state.presets });",
    tests: ["src/lib/__tests__/persistence.e2e.test.ts"],
  },
  {
    id: "SESSION-POS-RESET",
    area: "F",
    file: "src/lib/store.ts",
    description: "Party-Session startet immer bei Position 0",
    find: "    liveDj.restoreSessionState(ses.activeDeck, ses.activeTrackIndex, ses.positionSec, ses.crossfader, true);",
    replace: "    liveDj.restoreSessionState(ses.activeDeck, ses.activeTrackIndex, 0, ses.crossfader, true);",
    tests: ["src/lib/__tests__/persistence.e2e.test.ts"],
  },
  {
    id: "PRESET-LOAD-UNCHECKED",
    area: "F",
    file: "src/lib/storage.ts",
    description: "Presets werden ungeprüft aus dem Speicher übernommen",
    find: "    if (raw) return sanitizePresetEntries(JSON.parse(raw) as unknown);",
    replace: "    if (raw) return JSON.parse(raw) as PresetEntry[];",
    tests: ["src/lib/__tests__/storageRobustness.test.ts"],
  },
  {
    id: "PRESET-PARSE-LOOSE",
    area: "F",
    file: "src/lib/storage.ts",
    description: "Preset-Kette ohne Strukturprüfung akzeptiert",
    find: "    if (!c.comp || !c.limiter || !Array.isArray(c.bands)) return null;",
    replace: "    if (false) return null;",
    tests: ["src/lib/__tests__/storageRobustness.test.ts"],
  },
  {
    id: "SETTINGS-NOCLAMP",
    area: "F",
    file: "src/lib/storage.ts",
    description: "Gespeicherte Limiter-Decke wird nicht begrenzt",
    find: "      merged.ceilingDb = clampNum(merged.ceilingDb, -6, 0, DEFAULT_SETTINGS.ceilingDb);",
    replace: "      merged.ceilingDb = merged.ceilingDb as number;",
    tests: ["src/lib/__tests__/storageRobustness.test.ts"],
  },
  {
    id: "CLEARALL-JAMS",
    area: "F",
    file: "src/lib/storage.ts",
    description: "„Alle lokalen Daten löschen“ lässt Jams stehen",
    find: "    /* „Alle lokalen Daten\" heißt wirklich alle Stores – jams fehlte vorher. */\n    await tx(\"jams\", \"readwrite\", (s) => void s.clear());\n",
    replace: "",
    tests: ["src/lib/__tests__/storageRobustness.test.ts"],
  },
  {
    id: "MIXPREFS-UNCHECKED",
    area: "F",
    file: "src/lib/audio/intelligence.ts",
    description: "Mix-Präferenzen ohne Zahlenprüfung (NaN-Kaskade)",
    find: "    const totalEdits = typeof parsed.totalEdits === \"number\" && Number.isFinite(parsed.totalEdits) && parsed.totalEdits >= 0\n      ? Math.floor(parsed.totalEdits)\n      : 0;",
    replace: "    const totalEdits = parsed.totalEdits as number;",
    tests: ["src/lib/__tests__/storageRobustness.test.ts"],
  },
  {
    id: "PROJECT-PROFILE-UNCHECKED",
    area: "F",
    file: "src/lib/store.ts",
    description: "Unbekanntes Profil aus einem Projekt wird übernommen",
    find: "    const profile = (isProfileId(proj.profile) ? proj.profile : \"neutral\") as ProfileId;",
    replace: "    const profile = proj.profile as ProfileId;",
    tests: ["src/lib/__tests__/storageRobustness.test.ts"],
  },
  {
    id: "TUNING-RANGE",
    area: "F",
    file: "src/lib/store.ts",
    description: "Stimmfrequenz ohne Bereichsprüfung (still geklemmt)",
    find: "  if (!validHz(sourceA4Hz) || !validHz(targetA4Hz)) {",
    replace: "  if (false) {",
    tests: ["src/lib/__tests__/workflows.e2e.test.ts"],
  },
  {
    id: "SPACE-BUTTON-STEAL",
    area: "F",
    file: "src/App.tsx",
    description: "Globale Leertaste kapert fokussierte Knöpfe",
    find: "      if ((e.key === \" \" || e.key === \"Spacebar\")",
    replace: "      if (false && (e.key === \" \" || e.key === \"Spacebar\")",
    tests: ["src/lib/__tests__/uiWiring.test.ts"],
  },
  {
    id: "TERM-SWALLOWS-CHILD",
    area: "F",
    file: "src/ui/tooltip.tsx",
    description: "Glossar-Hülle fängt Leertaste verschachtelter Knöpfe ab",
    find: "          if (e.target !== e.currentTarget) return;",
    replace: "          if (false) return;",
    tests: ["src/lib/__tests__/uiWiring.test.ts"],
  },
  {
    id: "E2E-STALE",
    area: "D",
    file: "src/lib/store.ts",
    description: "Ergebnis landet nach Trackwechsel am falschen Titel",
    find: "    if (!stillSameSource()) {",
    replace: "    if (false) {",
    tests: [T.flow],
  },
  {
    id: "SONGID-COLLIDE",
    area: "H",
    file: "src/lib/songLibrary.ts",
    description: "Song-ID hängt nicht mehr von der Quelldatei ab (Kollisionen)",
    find: "  return `song_${h.toString(36)}`;",
    replace: "  return \"song_fixed\";",
    tests: [T.songLib],
  },
  {
    id: "OPFS-ALWAYS-SUPPORTED",
    area: "H",
    file: "src/lib/opfsAudio.ts",
    description: "OPFS wird immer als verfügbar gemeldet (No-Op-Pfad stirbt)",
    find: "      typeof navigator !== \"undefined\" &&\n      !!navigator.storage &&\n      typeof navigator.storage.getDirectory === \"function\"",
    replace: "      true",
    tests: [T.opfs],
  },
  {
    id: "BEATGRID-IGNORE-TEMPOMAP",
    area: "H",
    file: "src/lib/audio/beatgrid.ts",
    description: "Snap ignoriert die Tempo-Map des Songs (nutzt nur Fallback-BPM)",
    find: "  if (!song?.tempoMap || song.tempoMap.length === 0) return snapToBeat(sec, fallbackBpm);",
    replace: "  if (true) return snapToBeat(sec, fallbackBpm);",
    tests: [T.beatgrid],
  },
];

const args = process.argv.slice(2);
const onlyArg = args.find((a) => a.startsWith("--only="));
const only = onlyArg ? new Set(onlyArg.slice("--only=".length).split(",").map((s) => s.trim())) : null;
const selected = only ? MUTATIONS.filter((m) => only.has(m.id)) : MUTATIONS;

if (args.includes("--list")) {
  for (const m of MUTATIONS) console.log(`${m.id.padEnd(18)} [${m.area}] ${m.description}`);
  process.exit(0);
}

const runTests = (files) => {
  const res = spawnSync("npx", ["vitest", "run", ...files, "--reporter=dot", "--silent"], {
    cwd: ROOT, encoding: "utf8", timeout: 600000,
  });
  return res.status === 0;
};

const results = [];
for (const m of selected) {
  const path = resolve(ROOT, m.file);
  const original = readFileSync(path, "utf8");
  const hits = original.split(m.find).length - 1;
  if (hits !== 1) {
    results.push({ ...m, status: "UNGUELTIG", detail: `Fundstelle ${hits}× statt 1×` });
    console.log(`✗ ${m.id}: Fundstelle ${hits}× statt 1× – Mutation nicht anwendbar`);
    continue;
  }
  writeFileSync(path, original.replace(m.find, m.replace));
  let survived;
  try {
    survived = runTests(m.tests);
  } finally {
    writeFileSync(path, original);
  }
  results.push({ ...m, status: survived ? "UEBERLEBT" : "GETOETET", detail: survived ? "Tests blieben grün" : "Tests wurden rot" });
  console.log(`${survived ? "✗" : "✓"} ${m.id}: ${survived ? "ÜBERLEBT (Testlücke)" : "getötet"}`);
}

const killed = results.filter((r) => r.status === "GETOETET").length;
const survived = results.filter((r) => r.status === "UEBERLEBT");
const invalid = results.filter((r) => r.status === "UNGUELTIG");
const score = results.length ? Math.round((killed / results.length) * 1000) / 10 : 0;

const rows = results
  .map((r) => `| ${r.id} | ${r.area} | ${r.description} | \`${r.file}\` | ${r.status === "GETOETET" ? "✅ getötet" : r.status === "UEBERLEBT" ? "❌ überlebt" : `⚠️ ${r.detail}`} |`)
  .join("\n");

const report = `# Mutationstest-Bericht — Mastering-Reparatur

Erzeugt von \`tools/mutation-check.mjs\` (deterministisch, ohne Netzwerk/Dev-Abhängigkeiten).
Jede Mutation entfernt genau eine reparierte Regel; „getötet" heißt, dass ein echter
Unit-/Integrations-/E2E-Test rot wurde.

**Mutations-Score: ${score} % (${killed}/${results.length} getötet)**
${survived.length ? `\nÜberlebende Mutanten (Testlücken): ${survived.map((s) => s.id).join(", ")}\n` : "\nKeine überlebenden Mutanten.\n"}
| ID | Bereich | Mutierte Regel | Datei | Ergebnis |
|---|---|---|---|---|
${rows}

Reproduktion:

\`\`\`bash
cd google_drive/extracted
node tools/mutation-check.mjs --list          # Mutationen anzeigen
node tools/mutation-check.mjs                 # alle laufen lassen
node tools/mutation-check.mjs --only=GAIN01-GATE,NORM-OFF
\`\`\`

Hinweis: Der Ablauf stellt jede Quelldatei in \`finally\` wieder her. Ein Abbruch
(Ctrl-C, Timeout) kann höchstens die gerade mutierte Datei betreffen – im Zweifel
\`git diff\` prüfen und \`git checkout -- <datei>\` ausführen.
`;

writeFileSync(resolve(ROOT, "MUTATION_REPORT.md"), report);
console.log(`\nMutations-Score: ${score} % (${killed}/${results.length}) · Report: MUTATION_REPORT.md`);
if (survived.length || invalid.length) process.exitCode = 1;
