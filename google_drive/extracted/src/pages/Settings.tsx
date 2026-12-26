/** Einstellungen: dokumentierte Standardwerte, Tastatursteuerung, Lizenzen, PWA-Status. */
import { useEffect, useState } from "react";
import { creativeSynth } from "@/lib/audio/creative";
import { masterBus } from "@/lib/audio/masterBus";
import { cueBlockCode, cueCandidates, cueRouter, supportsCueOutput } from "@/lib/audio/outputs";
import { describeLatency, driftVerdict, latencyVerdict, type LatencyInfo } from "@/lib/audio/latency";
import { getAudioContext } from "@/lib/audio/render";
import { getGlossaryList, type GlossaryCategory } from "@/lib/glossary";
import { storageEstimate, storagePersist } from "@/lib/storage";
import { detectFeatures } from "@/lib/features";
import { clearOpfsAudio, listOpfsAudio, opfsSupported } from "@/lib/opfsAudio";
import { PRO_MAX_FREE_PROJECTS, PRO_PRICE_HINT, STRIPE_PAYMENT_LINK } from "@/lib/licensing";
import { setCueLevel, setCueOutput, setSplitCueEnabled, setHelpLevel, setLearningTourStep, setMotionMode, setPage, toast, updateSettings, useApp } from "@/lib/store";
import { useLicense } from "@/lib/useLicense";
import { Btn, Hint, Icon, Panel, Segmented, Toggle } from "@/ui/components";
import { Term } from "@/ui/tooltip";
import { THEMES, type HelpLevel, type MotionMode } from "@/ui/theme";
import { tr } from "@/i18n";

const OPEN_SOURCE_MATRIX: {
  name: string; license: string; area: string; integration: string; module: string;
}[] = [
  { name: "Matchering", license: "GPL-3.0", area: "Referenz-Mastering", integration: tr("Konzept eigenständig umgesetzt (Band-/Loudness-/Stereo-Matching, max. 50 % Korrektur, ohne GPL-Code)"), module: "rules.ts → buildReferenceCorrections" },
  { name: "Essentia", license: "AGPL-3.0", area: "Audio-Deskriptoren", integration: tr("Konzept eigenständig umgesetzt (Spektrum, RMS, Flatness, Zentroid, Chroma; keine AGPL-Infektion)"), module: "analysis.ts / music.ts" },
  { name: "Spotify Pedalboard", license: "GPL-3.0", area: "DSP-Effektkette", integration: tr("Effekt-Architektur eigenständig in TypeScript (Biquad-EQ, Kompressor, Brickwall-Limiter, M/S)"), module: "dsp.ts / render.ts" },
  { name: "librosa / aubio", license: "ISC / GPL-3.0", area: "Onsets, BPM, Chroma", integration: tr("Spectral Flux, interpolierte Autokorrelation + Grid-Konsistenz, HPCP/Krumhansl eigenständig"), module: "music.ts" },
  { name: "Sonic Visualiser / Music21", license: "GPL-2.0 / BSD-2", area: "Harmonik & Analyse", integration: tr("Konzeptionelle Referenz für Akkord-Templates, Novelty-SSM & visuelle Inspektion"), module: "music.ts / canvas.tsx" },
  { name: "SBaGen / SBaGen+ / Gnaural", license: "GPL-2.0", area: "Binaural, Isochron, Hemi-Sync", integration: tr("Mehrschicht-Prinzip, Frequenzrampen, Isochron-Hüllkurven & Rosa/Braun-Rauschen eigenständig"), module: "brainwave.ts" },
  { name: "Mixxx", license: "GPL-2.0+", area: "DJ-Mixing ohne KI", integration: "Equal-Power, 3-Band Bass-Swap, Filter-Sweep, Echo-Out, Vinyl-Brake, Camelot Wheel, EBU R128", module: "djmix.ts" },
  { name: "Rubber Band / SoundTouch", license: "GPL-2.0 / LGPL-2.1", area: tr("Präzisions-Pitching (432 Hz)"), integration: tr("Eigenständige 64-Tap-Blackman-Harris-Sinc Vari-Speed & WSOLA Tempo-Lock Engine im Browser"), module: "tuning.ts" },
];

const SHORTCUTS: [string, string][] = [
  ["Leertaste", "Wiedergabe / Pause (Studio oder Live-DJ)"],
  ["P", "Nahtloser Wechsel zwischen PARTY MODE und PRO EXTENSION (ohne Unterbrechung)"],
  ["B", "A/B-Umschaltung (Original ↔ Master)"],
  ["M", "Mastering starten (mit gewählter Plattform & Stimmung)"],
  ["Shift + M", "Live Mono-Check an / aus"],
  ["T", "Live DJ-Übergang zum nächsten Track sofort starten"],
  ["N", "Nächster Track in der DJ-Musikbibliothek"],
  ["1 / 2 / 3", "Mastering-Profil Neutral / Warm / Powerful"],
  ["Esc", "Alle Player stoppen"],
];

function SpeicherSektion() {
  const [info, setInfo] = useState<{ usage: number; quota: number } | null>(null);
  const [persistState, setPersistState] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    void storageEstimate().then(setInfo);
  }, []);
  const doPersist = async (): Promise<void> => {
    const r = await storagePersist();
    setPersistState(
      r === "persisted"
        ? "Speicherung dauerhaft gesichert."
        : r === "prompt"
          ? tr("Browser-Anfrage gesendet – bitte im Browser bestätigen, falls nachgefragt wird.")
          : r === "denied"
            ? tr("Dauerhafte Speicherung wurde abgelehnt (Browser-Einstellung).")
            : tr("Dieser Browser unterstützt keine dauerhafte Speicherung."),
    );
  };
  const pct = info && info.quota > 0 ? Math.min(100, Math.round((info.usage / info.quota) * 1000) / 10) : null;
  return (
    <Panel title={tr("Lokaler Speicher (IndexedDB)")} icon="folder" tone="text-teal">
      <button type="button" className="num text-[11px] text-mut hover:text-ink" onClick={() => setOpen((o) => !o)}>
        {open ? "▾" : "▸"} Speicherverbrauch {info ? `(${fmtBytes(info.usage)} von ${fmtBytes(info.quota)})` : "…"}
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {pct !== null && (
            <div className="h-2 rounded bg-bg border border-line overflow-hidden">
              <div className="h-full bg-teal" style={{ width: `${Math.max(1, pct)}%` }} />
            </div>
          )}
          <p className="text-[10.5px] text-dim leading-snug"> {tr("Alle Songs, Patterns und Lernstände liegen lokal in diesem Browser. Es werden keine Daten hochgeladen.")} </p>
          <Btn className="text-[11px]" onClick={() => void doPersist()}>{tr("Dauerhafte Speicherung anfragen")}</Btn>
          {persistState && <p className="text-[10.5px] text-teal">{persistState}</p>}
          <FeatureStatus />
        </div>
      )}
    </Panel>
  );
}

function FeatureStatus() {
  const [f, setF] = useState<ReturnType<typeof detectFeatures> | null>(null);
  useEffect(() => { setF(detectFeatures()); }, []);
  if (!f) return null;
  const rows: [string, boolean][] = [
    ["MIDI (Keyboard/Controller)", f.midi],
    ["AudioWorklet (Audio-Pfad)", f.worklet],
    ["Media-Controls (System-Tasten)", f.mediaSession],
    ["Dauerhafter Speicher", f.storagePersist],
    ["Wake Lock (Bildschirm an)", f.wakeLock],
    ["OPFS (Offline-Audio-Spiegel)", f.opfs],
    ["Ausgabegerät-Wahl (setSinkId)", f.setSinkId],
  ];
  return (
    <div className="mt-3 pt-2 border-t border-line/60">
      <p className="text-[10px] uppercase tracking-wider text-dim mb-1">{tr("Browser-Funktionen (transparent: was dieser Browser kann)")}</p>
      {rows.map(([label, ok]) => (
        <div key={label} className="flex items-center justify-between text-[10.5px] py-0.5">
          <span className="text-mut">{label}</span>
          <span className={ok ? "text-teal" : "text-dim"}>{ok ? tr("✓ verfügbar") : tr("× nicht verfügbar")}</span>
        </div>
      ))}
      {!f.midi && <p className="text-[10px] text-dim mt-1">{tr("Ohne MIDI bleiben alle anderen Funktionen uneingeschränkt nutzbar.")}</p>}
    </div>
  );
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export default function Settings() {
  const app = useApp();
  const s = app.settings;
  const license = useLicense();
  const [licenseInput, setLicenseInput] = useState("");
  const [installEvt, setInstallEvt] = useState<Event | null>(null);
  const [swState, setSwState] = useState<string>("…");
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedSink, setSelectedSink] = useState(masterBus.getSinkId());
  const sinkSupported = masterBus.supportsSinkSelection();
  const [opfsIds, setOpfsIds] = useState<string[]>([]);
  const [opfsMsg, setOpfsMsg] = useState("");
  const refreshOpfs = async () => {
    if (!opfsSupported()) { setOpfsMsg(tr("OPFS ist in diesem Browser nicht verfügbar.")); return; }
    const ids = await listOpfsAudio();
    setOpfsIds(ids);
    setOpfsMsg(`${ids.length} Datei(en) gefunden.`);
  };
  const wipeOpfs = async () => {
    if (!opfsSupported()) { setOpfsMsg(tr("OPFS ist in diesem Browser nicht verfügbar.")); return; }
    const ok = await clearOpfsAudio();
    setOpfsIds([]);
    setOpfsMsg(ok ? "OPFS-Spiegel geleert (IndexedDB-Projekte bleiben erhalten)." : "Leeren nicht möglich.");
  };
  const [glossQuery, setGlossQuery] = useState("");
  const cueSupported = supportsCueOutput();
  const cueBlock = cueBlockCode();
  const cueReady = app.cueEnabled;
  const [latency, setLatency] = useState<LatencyInfo | null>(null);
  const [drift, setDrift] = useState<number | null>(null);

  const cueDevices = cueCandidates(outputs.map((d) => ({ deviceId: d.deviceId, label: d.label })), selectedSink);

  const loadAudioOutputs = async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devs = await navigator.mediaDevices.enumerateDevices();
      setOutputs(devs.filter((d) => d.kind === "audiooutput"));
    } catch {
      setOutputs([]);
    }
  };
  const [glossCat, setGlossCat] = useState<GlossaryCategory | "Alle">("Alle");

  const glossaryList = getGlossaryList();
  const categories = ["Alle", ...Array.from(new Set(glossaryList.map((g) => g.category)))] as (GlossaryCategory | "Alle")[];
  const filteredGlossary = glossaryList.filter((g) => {
    if (glossCat !== "Alle" && g.category !== glossCat) return false;
    if (!glossQuery.trim()) return true;
    const q = glossQuery.toLowerCase();
    return g.term.toLowerCase().includes(q) || g.short.toLowerCase().includes(q) || g.detail.toLowerCase().includes(q);
  });

  /** Latenz des aktuellen Ausgabepfads auslesen (keine Schätzung, Browser-Angaben). */
  const readLatency = () => {
    try { setLatency(describeLatency(getAudioContext())); }
    catch { setLatency(null); }
  };

  useEffect(() => {
    // Nur messen, wenn schon ein Audio-Graph existiert – kein Kontext „auf Vorrat“.
    if (app.cueEnabled || app.dj?.playing) readLatency();
  }, [app.cueEnabled, app.dj?.playing]);

  useEffect(() => {
    if (!app.cueEnabled || app.splitCue) { setDrift(null); return; }
    const h = window.setInterval(() => setDrift(cueRouter.sampleDrift()), 1000);
    return () => window.clearInterval(h);
  }, [app.cueEnabled, app.splitCue]);

  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((r) => {
        setSwState(r ? tr("aktiv (App-Shell offline verfügbar)") : tr("nicht registriert"));
      }).catch(() => setSwState("nicht verfügbar"));
    } else setSwState("vom Browser nicht unterstützt");
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  return (
    <div className="grid gap-4 max-w-5xl">
      <Panel title={tr("Lizenz & Pro")} icon="star" tone="text-amber">
        <div className="p-3.5 grid gap-3 text-[11.5px]">
          {/* Status */}
          <div className="flex items-center gap-2 flex-wrap">
            {license.checking ? (
              <span className="text-mut">{tr("Prüfe Lizenz …")}</span>
            ) : license.verdict.status === "valid" ? (
              <>
                <span className="font-display font-bold text-[10px] tracking-[0.14em] uppercase text-teal px-1.5 py-0.5 border border-teal/50 rounded bg-teal/12">{tr("Pro aktiv")}</span>
                <span className="num text-[10px] text-mut">
                  {license.verdict.id}
                  {license.verdict.exp > 0 ? ` · bis ${new Date(license.verdict.exp * 1000).toLocaleDateString("de-DE")}` : " · dauerhaft"}
                </span>
                <Btn kind="ghost" onClick={() => { license.clearKey(); setLicenseInput(""); toast("Lizenz entfernt – Free-Modus."); }}> {tr("Entfernen")} </Btn>
              </>
            ) : license.verdict.status === "expired" ? (
              <span className="text-amber">Lizenz abgelaufen am {new Date(license.verdict.exp * 1000).toLocaleDateString("de-DE")}.</span>
            ) : license.verdict.status === "invalid" ? (
              <span className="text-rd">{tr("Lizenzcode ungültig – bitte prüfen.")}</span>
            ) : (
              <>
                <span className="font-display font-bold text-[10px] tracking-[0.14em] uppercase text-mut px-1.5 py-0.5 border border-line rounded">{tr("Free")}</span>
                <span className="text-mut">{tr("Alle lokalen Kernfunktionen aktiv.")}</span>
              </>
            )}
          </div>

          {/* Vergleich */}
          <div className="grid sm:grid-cols-2 gap-2">
            <div className="rounded border border-line bg-bg p-2.5 grid gap-1">
              <div className="text-[10px] uppercase tracking-wider text-dim font-semibold">{tr("Free")}</div>
              <div className="text-mut leading-relaxed">
                Jams (max. {PRO_MAX_FREE_PROJECTS}), Mikrofon-Pitch, Step-Composer, Loop-Station, JSON-Export/Import
              </div>
            </div>
            <div className="rounded border border-amber/40 bg-amber/6 p-2.5 grid gap-1">
              <div className="text-[10px] uppercase tracking-wider text-amber font-semibold">{tr("Pro")}</div>
              <div className="text-mut leading-relaxed">{tr("Unbegrenzte Projekte · WAV-Export · Google-Drive-Sync")}</div>
            </div>
          </div>

          {/* Code aktivieren */}
          {license.verdict.status !== "valid" && (
            <div className="flex flex-wrap items-center gap-2">
              <input value={licenseInput} onChange={(e) => setLicenseInput(e.target.value)} placeholder={tr("Lizenzcode (FQZY1.…)")}
                className="bg-bg border border-line2 rounded px-2 h-7 text-[11.5px] flex-1 min-w-[240px] num" />
              <Btn kind="primary" onClick={() => {
                void (async () => {
                  const v = await license.applyKey(licenseInput);
                  if (v.status === "valid") toast(tr("Pro aktiv – danke für deine Unterstützung!"));
                  else if (v.status === "expired") toast(tr("Lizenz ist abgelaufen."), "warn");
                  else toast(tr("Ungültiger Lizenzcode."), "err");
                })();
              }}> {tr("Aktivieren")} </Btn>
            </div>
          )}

          {/* Kaufen */}
          {STRIPE_PAYMENT_LINK ? (
            <a href={STRIPE_PAYMENT_LINK} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 w-fit rounded-md border border-amber bg-amber/16 text-amber text-[12.5px] font-semibold hover:bg-amber/26 transition active:scale-[0.98]">
              <Icon name="zap" size={13} /> Pro kaufen · {PRO_PRICE_HINT}
            </a>
          ) : (
            <div className="text-[10.5px] text-dim leading-relaxed"> {tr("Verkauf vorbereitet: Stripe Payment Link im Dashboard anlegen und als")} <code className="num">{tr("STRIPE_PAYMENT_LINK")}</code> in{" "}
              <code className="num">src/lib/licensing.ts</code> {tr("eintragen – dann erscheint hier der Kauf-Button.")} </div>
          )}
        </div>
      </Panel>

      <Panel title={tr("Design & Theme")} icon="gear" tone="text-amber">
        <div className="p-3.5 grid sm:grid-cols-3 gap-2.5">
          {THEMES.map((t) => {
            const active = (app.settings.theme ?? "retro-lcd") === t.id;
            return (
              <button key={t.id} type="button" onClick={() => { updateSettings({ theme: t.id }); toast(`Theme „${t.name}“ aktiviert.`); }}
                className={`text-left rounded-lg border p-3 transition-all duration-200 group hover:-translate-y-0.5 ${
                  active ? "border-amber bg-panel3 shadow-[0_6px_24px_-8px_var(--color-amber)]" : "border-line bg-panel2 hover:border-line2"
                }`}>
                {/* Miniaturvorschau: echte Theme-Tokens via data-theme-Scope
                    (LCD, Knopf, LED und Panel-Farben des jeweiligen Themes) */}
                <div data-theme={t.id} className="h-16 rounded-md border border-black/40 mb-2.5 relative overflow-hidden"
                  style={{ background: "var(--color-panel)" }}>
                  <div className="absolute left-2 top-2 right-9 h-9 rounded-sm px-1.5 py-1 overflow-hidden"
                    style={{ background: "var(--vst-lcd-bg)", boxShadow: "inset 0 0 8px rgba(0,0,0,0.85)" }}>
                    <div className="num text-[7px] leading-none truncate" style={{ color: "var(--vst-lcd-fg)" }}> {tr("124 BPM · 8A Moll")} </div>
                    <div className="h-[3px] mt-1 rounded-full" style={{ background: "var(--vst-lcd-dim)", width: "64%" }} />
                    <div className="h-[3px] mt-[3px] rounded-full" style={{ background: "var(--vst-lcd-fg)", width: "42%", opacity: 0.85 }} />
                  </div>
                  <span className="absolute right-2 top-2.5 w-4 h-4 rounded-full border border-black/50"
                    style={{ background: "radial-gradient(circle at 35% 30%, var(--hw-btn-a), var(--hw-btn-b))" }} />
                  <span className="absolute right-[11px] bottom-2.5 w-1.5 h-1.5 rounded-full"
                    style={{ background: "var(--hw-led-on)", boxShadow: "0 0 5px var(--hw-led-on)" }} />
                  <div className="absolute left-2 right-11 bottom-2.5 h-1 rounded-full"
                    style={{ background: `linear-gradient(90deg, var(--color-amber), transparent)` }} />
                  {active && (
                    <span className="absolute right-1.5 top-1.5 w-4 h-4 rounded-full bg-amber text-[#1a1206] flex items-center justify-center">
                      <Icon name="check" size={10} />
                    </span>
                  )}
                </div>
                <div className={`font-display font-bold text-[12px] tracking-wide ${active ? "text-amber" : "text-ink"}`}>{t.name}</div>
                <div className="text-[10.5px] text-mut mt-0.5">{t.tagline}</div>
              </button>
            );
          })}
        </div>
        <div className="px-3.5 pb-3.5 pt-2 border-t border-line grid sm:grid-cols-2 gap-3 items-center">
          <div className="grid gap-1">
            <span className="text-[11px] text-mut font-medium"><Term id="help_level">{tr("Globale Erklärungsebene (Tooltips & Hilfe)")}</Term></span>
            <Segmented
              small
              value={(s.helpLevel ?? "beginner") as HelpLevel}
              onChange={(lv) => setHelpLevel(lv)}
              options={[
                { id: "beginner", label: "Beginner" },
                { id: "advanced", label: "Advanced" },
                { id: "engineering", label: "Engineering" },
              ]}
            />
          </div>
          <div className="grid gap-1">
            <span className="text-[11px] text-mut font-medium"><Term id="reduced_motion">{tr("Animationen & Bewegung (Accessibility)")}</Term></span>
            <Segmented
              small
              value={(s.motionMode ?? "auto") as MotionMode}
              onChange={(m) => setMotionMode(m)}
              options={[
                { id: "auto", label: "Auto (System)" },
                { id: "full", label: "Voll" },
                { id: "reduced", label: "Reduziert" },
              ]}
            />
          </div>
        </div>
        <div className="px-3.5 pb-3 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-dim">
          <span>{tr("Themes wechseln sämtliche Farben inkl. Wellenformen, Spektren & Goniometer live ohne Neuladen.")}</span>
          <div className="flex gap-2">
            <Btn kind="ghost" onClick={() => setLearningTourStep(0)} className="h-7 text-[11px]">
              <Icon name="compass" size={12} /> {tr("Lernmodus starten")} </Btn>
            <Btn kind="blue" onClick={() => setPage("hilfe")} className="h-7 text-[11px]">
              <Icon name="help" size={12} /> {tr("Zentrales Help Center →")} </Btn>
          </div>
        </div>
      </Panel>

      <Panel title={tr("Mastering-Zielwerte (dokumentierte Standards, änderbar)")} icon="target" tone="text-amber">
        <div className="p-3.5 grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[11px] text-mut"><Term id="integrated_lufs">{tr("Ziel-Lautheit (Integrated)")}</Term></span>
            <div className="flex items-center gap-2 mt-1">
              <input type="number" step={0.5} value={s.targetLufs}
                onChange={(e) => updateSettings({ targetLufs: parseFloat(e.target.value) || -14 })}
                className="num bg-panel2 border border-line2 rounded px-2.5 h-8 w-24 text-[13px]" />
              <span className="text-[11px] text-mut"><Term id="lufs">{tr("LUFS")}</Term></span>
            </div>
            <span className="text-[10px] text-dim">{tr("Streaming-Default −14 LUFS – bewusst konfigurierbares Qualitätsprofil, keine verbindliche Plattform-Norm.")}</span>
          </label>
          <label className="block">
            <span className="text-[11px] text-mut"><Term id="ceiling">{tr("True-Peak-Ceiling")}</Term></span>
            <div className="flex items-center gap-2 mt-1">
              <input type="number" step={0.1} value={s.ceilingDb}
                onChange={(e) => updateSettings({ ceilingDb: parseFloat(e.target.value) || -1 })}
                className="num bg-panel2 border border-line2 rounded px-2.5 h-8 w-24 text-[13px]" />
              <span className="text-[11px] text-mut">{tr("dBTP")}</span>
            </div>
            <span className="text-[10px] text-dim">{tr("Empfehlung −1,0 dBTP für verlustbehaftete Konvertierung.")}</span>
          </label>
          <label className="block">
            <span className="text-[11px] text-mut">{tr("Max. EQ-Korrektur (Regel-Engine & Referenz)")}</span>
            <div className="flex items-center gap-2 mt-1">
              <input type="number" step={0.5} value={s.maxEqDb}
                onChange={(e) => updateSettings({ maxEqDb: parseFloat(e.target.value) || 3 })}
                className="num bg-panel2 border border-line2 rounded px-2.5 h-8 w-24 text-[13px]" />
              <span className="text-[11px] text-mut">dB</span>
            </div>
          </label>
          <label className="block">
            <span className="text-[11px] text-mut">{tr("Max. Gain-Anpassung (Regel-Engine & Referenz)")}</span>
            <div className="flex items-center gap-2 mt-1">
              <input type="number" step={0.5} value={s.maxGainDb}
                onChange={(e) => updateSettings({ maxGainDb: parseFloat(e.target.value) || 6 })}
                className="num bg-panel2 border border-line2 rounded px-2.5 h-8 w-24 text-[13px]" />
              <span className="text-[11px] text-mut">dB</span>
            </div>
          </label>
          <label className="block">
            <span className="text-[11px] text-mut">{tr("Standard-Bit-Tiefe (Custom-Export)")}</span>
            <select value={s.defaultBitDepth} onChange={(e) => updateSettings({ defaultBitDepth: parseInt(e.target.value) as 16 | 24 | 32 })}
              className="num bg-panel2 border border-line2 rounded px-2.5 h-8 text-[12px] mt-1 w-full">
              <option value={16}>{tr("16-bit PCM (mit TPDF-Dither)")}</option>
              <option value={24}>{tr("24-bit PCM (mit TPDF-Dither)")}</option>
              <option value={32}>{tr("32-bit Float (kein Dither)")}</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-mut">{tr("Standard-Sample-Rate (Custom-Export)")}</span>
            <select value={String(s.defaultSampleRate)} onChange={(e) => updateSettings({ defaultSampleRate: e.target.value === "original" ? "original" : (parseInt(e.target.value) as 44100 | 48000 | 96000) })}
              className="num bg-panel2 border border-line2 rounded px-2.5 h-8 text-[12px] mt-1 w-full">
              <option value="original">{tr("Original-Sample-Rate")}</option>
              <option value="44100">{tr("44,1 kHz")}</option>
              <option value="48000">{tr("48 kHz")}</option>
              <option value="96000">{tr("96 kHz")}</option>
            </select>
          </label>
          <div className="flex items-center justify-between sm:col-span-2 border-t border-line pt-3">
            <div>
              <div className="text-[12px] text-ink">{tr("Auto-Loudness-Normalisierung (2. Render-Durchlauf)")}</div>
              <div className="text-[10px] text-dim">{tr("Korrigiert Abweichungen &gt; 0,75 LU mit True-Peak-Schutz und dokumentiert den Schritt (Regel NORM-01). Der Korrektur-Gain gilt nur für das Rendering – die Kette wird nicht verändert.")}</div>
              <div className="text-[10px] text-dim mt-1">{tr("Standard: aus. Ohne diese Freigabe verstärkt die Regel-Engine nicht automatisch.")}</div>
            </div>
            <Toggle on={s.autoNormalize} onChange={(v) => updateSettings({ autoNormalize: v })} label={tr("Auto-Normalisierung")} />
          </div>
          <div className="flex items-center justify-between sm:col-span-2 border-t border-line pt-3">
            <div>
              <div className="text-[12px] text-ink">{tr("Regel-Engine darf den Pegel anheben (GAIN-01)")}</div>
              <div className="text-[10px] text-dim">{tr("Nur mit dieser Freigabe verstärkt die Regel-Engine leise Titel automatisch. Absenkungen zum Schutz vor Übersteuerung bleiben immer aktiv. Standard: aus.")}</div>
            </div>
            <Toggle on={s.autoGain === true} onChange={(v) => updateSettings({ autoGain: v })} label={tr("Auto-Gain der Regel-Engine")} />
          </div>
          <div className="flex items-center justify-between sm:col-span-2 border-t border-line pt-3">
            <div>
              <div className="text-[12px] text-ink">{tr("Loudness-Angleichung beim Export")}</div>
              <div className="text-[10px] text-dim">{tr("Zieht die exportierte Datei auf das Plattform-Ziel. Standard: aus – der Export bleibt pegelneutral zum Master.")}</div>
            </div>
            <Toggle on={s.exportNormalize === true} onChange={(v) => updateSettings({ exportNormalize: v })} label={tr("Export-Normalisierung")} />
          </div>
        </div>
      </Panel>

      <Panel title={tr("Tastatursteuerung")} icon="sliders">
        <table className="w-full text-[12px]">
          <tbody>
            {SHORTCUTS.map(([k, v]) => (
              <tr key={k} className="border-t border-line/60 first:border-0">
                <td className="px-3.5 py-2"><span className="num text-[10.5px] bg-panel3 border border-line2 rounded px-1.5 py-0.5">{k}</span></td>
                <td className="px-3.5 py-2 text-mut">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel title={tr("Audio-Geräte & Ausgangstest (Web Audio)")} icon="headphones" tone="text-teal">
        <div className="p-3.5 grid gap-3 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-2">
            <Btn onClick={() => void loadAudioOutputs()}>{tr("Ausgabegeräte suchen")}</Btn>
            <Btn kind="blue" onClick={() => { creativeSynth.setA4(app.masterTuningMode !== "original" ? app.masterTargetHz : 440); creativeSynth.noteOn(69, 0.55, 0.6); }}>
              <Icon name="play" size={12} /> Testton A4 ({(app.masterTuningMode !== "original" ? app.masterTargetHz : 440).toFixed(1)} Hz)
            </Btn>
            <span className="num text-[10px] text-mut ml-auto">
              setSinkId: {sinkSupported ? tr("unterstützt") : tr("System-Standard (Browser-Limit)")}
            </span>
          </div>
          {sinkSupported && outputs.length > 0 && (
            <select value={selectedSink} onChange={async (e) => {
              const id = e.target.value;
              try {
                await masterBus.setOutputDevice(getAudioContext(), id);
                setSelectedSink(id);
                toast(tr("Audio-Ausgabegerät ohne Wiedergabeverlust gewechselt."));
              } catch {
                toast(tr("Ausgabegerät konnte nicht gewechselt werden."), "warn");
              }
            }} className="bg-panel2 border border-line2 rounded px-2.5 h-8 text-[12px]">
              <option value="">{tr("System-Standardausgabe")}</option>
              {outputs.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Audio-Ausgang ${i + 1}`}</option>
              ))}
            </select>
          )}
          <div className="border-t border-line/60 pt-3 grid gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11.5px] text-ink font-medium">{tr("Latenz des Ausgabepfads")}</span>
              <Btn kind="ghost" onClick={readLatency}>{tr("Messen")}</Btn>
              {latency ? (
                <span className="num text-[10.5px] text-mut">
                  {tr("Puffer")} {latency.baseMs} ms · {tr("Ausgabe")} {latency.outputMs} ms ·{" "}
                  <span className="text-ink">{tr("Roundtrip ≈ {ms} ms", { ms: String(latency.totalMs) })}</span>
                  {latency.quantumFrames !== null && <> · {latency.quantumFrames} Frames</>} ·{" "}
                  <span className={
                    latencyVerdict(latency.totalMs) === "sehr-gut" || latencyVerdict(latency.totalMs) === "gut"
                      ? "text-grn" : latencyVerdict(latency.totalMs) === "spuerbar" ? "text-amber" : "text-rd"
                  }>
                    {latencyVerdict(latency.totalMs) === "sehr-gut" ? tr("live-tauglich")
                      : latencyVerdict(latency.totalMs) === "gut" ? tr("gut spielbar")
                      : latencyVerdict(latency.totalMs) === "spuerbar" ? tr("spürbar verzögert")
                      : latencyVerdict(latency.totalMs) === "hoch" ? tr("zu hoch für Live-Einspielung")
                      : tr("keine Angabe vom Browser")}
                  </span>
                </span>
              ) : (
                <span className="num text-[10.5px] text-dim">{tr("noch nicht gemessen")}</span>
              )}
            </div>
            <p className="text-[10.5px] text-dim leading-relaxed">
              {tr("Gemessen wird, was der Browser selbst nennt (baseLatency + outputLatency) – keine Schätzung. Für Aufnahmen mit Hardware zählt die Roundtrip-Zeit inklusive Wandler-Latenz des Interfaces.")}
            </p>
          </div>
          <div className="border-t border-line/60 pt-3 grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11.5px] text-ink font-medium">{tr("Cue-Ausgang (Kopfhörer-Vorhören)")}</span>
              <span className={`num text-[10px] px-1.5 py-0.5 rounded border ${cueReady ? "border-[#2c6b49] text-grn" : "border-line text-dim"}`}>
                {cueReady ? tr("aktiv") : tr("nicht verfügbar")}
              </span>
            </div>
            {cueSupported ? (
              <>
                <select value={app.settings.cueOutputId ?? ""} onChange={(e) => { void setCueOutput(e.target.value); }}
                  className="bg-panel2 border border-line2 rounded px-2.5 h-8 text-[12px] max-w-[320px]">
                  <option value="">{tr("Kein Cue-Ausgang")}</option>
                  {cueDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>{d.label}</option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-[10.5px] text-mut">
                  {tr("Cue-Lautstärke")}
                  <input type="range" className="fader w-[160px]" min={0} max={1} step={0.02}
                    value={app.settings.cueLevel ?? 0.8}
                    onChange={(e) => setCueLevel(parseFloat(e.target.value))}
                    aria-label={tr("Cue-Lautstärke im Kopfhörer")} />
                  <span className="num text-ink">{Math.round((app.settings.cueLevel ?? 0.8) * 100)} %</span>
                </label>
                <p className="text-[10.5px] text-dim leading-relaxed">
                  {tr("Der Cue-Weg läuft über einen zweiten AudioContext mit eigenem Ausgabegerät (MediaStream-Brücke). Am Deck schaltet die CUE-Taste das Vorhören pre-fader ein – der Fader bleibt dabei geschlossen. Gerätelabels erscheinen erst nach erteilter Audio-Erlaubnis.")}
                </p>
              </>
            ) : (
              <p className="text-[10.5px] text-dim leading-relaxed">
                {cueBlock === "noWebAudio" ? tr("Web Audio ist in diesem Browser nicht verfügbar.")
                  : cueBlock === "noSinkId" ? tr("Dieser Browser kann kein zweites Ausgabegerät adressieren (setSinkId fehlt) – z. B. Safari.")
                  : tr("Die MediaStream-Brücke fehlt in diesem Browser – der Cue-Weg ist nicht möglich.")}
              </p>
            )}
          </div>
          <div className="border-t border-line/60 pt-3 grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Toggle on={app.splitCue} onChange={(v) => void setSplitCueEnabled(v)} label={tr("Split-Cue umschalten")} />
              <span className="text-[11.5px] text-ink font-medium">{tr("Split-Cue (L = Master, R = Kopfhörer)")}</span>
              {app.splitCue && <span className="num text-[10px] px-1.5 py-0.5 rounded border border-amber text-amber">{tr("aktiv · mono je Seite")}</span>}
            </div>
            <p className="text-[10.5px] text-dim leading-relaxed">
              {tr("Notbehelf für Rechner ohne zweites Ausgabegerät: der Master liegt nur links, der Cue nur rechts – beide mono. Funktioniert in jedem Browser, ersetzt aber kein echtes Cueing.")}
            </p>
            {app.cueEnabled && !app.splitCue && (
              <p className="num text-[10.5px] text-mut">
                {tr("Uhren-Drift Haupt ↔ Cue:")}{" "}
                {drift === null ? tr("wird gemessen …") : `${drift} ppm`}{" "}
                {drift !== null && (
                  <span className={driftVerdict(drift) === "kritisch" ? "text-amber" : "text-grn"}>
                    ({driftVerdict(drift) === "stabil" ? tr("stabil") : driftVerdict(drift) === "unkritisch" ? tr("unkritisch") : tr("kritisch – Set nach längerer Zeit neu starten")})
                  </span>
                )}
              </p>
            )}
            <p className="text-[10.5px] text-dim leading-relaxed">
              {tr("Direkt-Monitoring: Viele Interfaces mischen Kopfhörer und Master in der Hardware. Dann genügt ein einziger Stereo-Ausgang aus der App – das ist die stabilste Lösung, weil die Hardware die Kanäle führt.")}
            </p>
          </div>
          <p className="text-[10.5px] text-dim leading-relaxed"> {tr("Hinweis zu Browser-Grenzen: ASIO, WASAPI-Exclusive, CoreAudio-Aggregate und JACK sind im Browser nicht erreichbar – ein Desktop-Wrapper (Electron/Tauri) allein ändert das nicht, dafür bräuchte es ein eigenes natives Audio-Backend. Das Kopfhörer-Cueing ist dagegen über zwei Ausgabegeräte umgesetzt – siehe Cue-Ausgang oben. Machbarkeit & Aufwand einer nativen Engine:")} <span className="num text-ink">{tr("NATIVE_AUDIO_FEASIBILITY.md")}</span>.
          </p>
        </div>
      </Panel>

      <Panel title={tr("Installation & Offline-Betrieb")} icon="download">
        <div className="p-3.5 grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[12px] text-mut">{tr("Service Worker:")}</span>
            <span className={`num text-[11px] px-2 py-0.5 rounded border ${swState.startsWith("aktiv") ? "border-[#2c6b49] text-grn" : "border-line text-mut"}`}>{swState}</span>
            {installEvt && (
              <Btn kind="primary" onClick={() => { (installEvt as Event & { prompt?: () => void }).prompt?.(); setInstallEvt(null); }}>
                <Icon name="download" size={13} /> {tr("App installieren")} </Btn>
            )}
          </div>
          <p className="text-[11px] text-mut leading-relaxed"> {tr("Die App-Shell wird beim ersten Besuch gecacht und startet danach offline. Audioprojekte liegen in IndexedDB und sind ohne Internet verfügbar. Installation je nach Browser: Menü → „Installieren“ bzw. „Zum Startbildschirm hinzufügen“.")} </p>
        </div>
      </Panel>

      <Panel title={tr("Offline-Audio-Spiegel (OPFS)")} icon="layers" tone="text-teal">
        <div className="p-3.5 grid gap-3 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-mut">{tr("OPFS (Origin Private File System):")}</span>
            <span className={`num text-[11px] px-2 py-0.5 rounded border ${opfsSupported() ? "border-[#2c6b49] text-grn" : "border-line text-mut"}`}>
              {opfsSupported() ? tr("unterstützt (Chrome/Edge)") : tr("nicht verfügbar (Browser-Limit)")}
            </span>
            <Btn onClick={() => void refreshOpfs()}>{tr("Spiegel auflisten")}</Btn>
            <Btn kind="danger" onClick={() => void wipeOpfs()}>{tr("Spiegel leeren")}</Btn>
          </div>
          <p className="text-[10.5px] text-dim leading-relaxed">
            Gespeicherte Projekte liegen primär in IndexedDB. Zusätzlich wird jedes Projekt mit Audio als WAV-Datei in das
            OPFS gespiegelt – vom Browser verwaltete, schnelle Offline-Datei (Chrome/Edge). Ohne OPFS bleibt IndexedDB
            die einzige Quelle; alle Funktionen sind dann ehrliche No-Ops.
          </p>
          {opfsIds.length > 0 && (
            <p className="num text-[10.5px] text-mut">
              {opfsIds.length} Datei(en) im Spiegel{opfsIds.length > 8 ? ` · ${opfsIds.slice(0, 8).join(", ")}${opfsIds.length > 8 ? " …" : ""}` : ` · ${opfsIds.join(", ")}`}
            </p>
          )}
          {opfsMsg && <p className="text-[10.5px] text-teal">{opfsMsg}</p>}
        </div>
      </Panel>

      <Panel title={tr("Open-Source-Projekte & Umsetzungs-Matrix")} icon="layers" tone="text-teal">
        <div className="p-3.5 grid gap-3">
          <p className="text-[11.5px] text-mut leading-relaxed">
            <span className="text-ink font-medium">{tr("Warum eigenständige Browser-Implementierungen statt direkter GPL/AGPL-Einbindung?")}</span>{" "}
            Die meisten Audio-Referenzprojekte stehen unter <span className="num text-amber">{tr("GPL/AGPL")}</span> {tr("und/oder sind Python-/C++-Desktop-Werkzeuge (z. B. Matchering, Pedalboard, Essentia, SBaGen, Gnaural, Mixxx, Rubber Band). Statt Server-Abhängigkeiten oder Copyleft-Konflikte einzuführen, wurden")} <span className="text-ink">{tr("alle ihre zentralen DSP- & Analyse-Konzepte eigenständig, deterministisch und lizenzfrei in TypeScript")}</span> umgesetzt:
          </p>
          <div className="overflow-x-auto border border-line rounded-md">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="text-mut text-[9.5px] uppercase tracking-[0.12em] bg-panel2">
                  <th className="text-left px-2.5 py-2">{tr("Projekt")}</th>
                  <th className="text-left px-2 py-2">{tr("Lizenz")}</th>
                  <th className="text-left px-2 py-2">{tr("Bereich")}</th>
                  <th className="text-left px-2 py-2">{tr("Umsetzung in Indieaner")}</th>
                  <th className="text-left px-2.5 py-2">{tr("Modul")}</th>
                </tr>
              </thead>
              <tbody>
                {OPEN_SOURCE_MATRIX.map((row) => (
                  <tr key={row.name} className="border-t border-line/60 align-top">
                    <td className="px-2.5 py-2 text-ink font-semibold whitespace-nowrap">{row.name}</td>
                    <td className="px-2 py-2 num text-amber whitespace-nowrap">{row.license}</td>
                    <td className="px-2 py-2 text-teal whitespace-nowrap">{row.area}</td>
                    <td className="px-2 py-2 text-mut leading-snug">{row.integration}</td>
                    <td className="px-2.5 py-2 num text-dim whitespace-nowrap">{row.module}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10.5px] text-dim"> {tr("Vollständige Nachweise in")} <span className="num text-ink">{tr("THIRD_PARTY_LICENSES.md")}</span>,{" "}
            <span className="num text-ink">{tr("TECHNICAL_REFERENCES.md")}</span> und <span className="num text-ink">{tr("DEPENDENCY_AUDIT.md")}</span>.
          </p>
        </div>
      </Panel>

      <Panel title={`Interaktives Studio-Glossar (${filteredGlossary.length} Begriffe)`} icon="book" tone="text-amber">
        <div className="p-3.5 grid gap-3">
          <p className="text-[11.5px] text-mut"> {tr("Jeder gepunktet unterstrichene Begriff im gesamten Studio zeigt beim Überfahren mit der Maus sofort eine Erklärung. Hier lassen sich zusätzlich alle Fachbegriffe durchsuchen:")} </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={glossQuery}
              onChange={(e) => setGlossQuery(e.target.value)}
              placeholder={tr("Begriff suchen (z. B. LUFS, 432 Hz, Isochron, Bass-Swap) …")}
              className="flex-1 min-w-56 bg-panel2 border border-line2 rounded px-3 h-8 text-[12px] placeholder:text-dim"
            />
            <select value={glossCat} onChange={(e) => setGlossCat(e.target.value as GlossaryCategory | "Alle")}
              className="bg-panel2 border border-line2 rounded px-2.5 h-8 text-[12px]">
              {categories.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
            </select>
          </div>
          <div className="grid sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-1">
            {filteredGlossary.map((g) => (
              <div key={g.id} className="p-2.5 rounded-md border border-line bg-panel2/80">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display font-semibold text-[12px] text-amber">{g.term}</span>
                  <span className="text-[9px] uppercase tracking-wider text-dim shrink-0">{g.category}</span>
                </div>
                <p className="text-[11px] text-ink mt-1 leading-snug">{g.short}</p>
                <p className="text-[10.5px] text-mut mt-1 leading-relaxed">{g.detail}</p>
                {"example" in g && g.example && <p className="text-[10px] text-teal num mt-1">{g.example}</p>}
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <SpeicherSektion />

      <Hint> {tr("Alle Analysewerte dieser App entstehen aus echten Messungen am importierten Signal. Die Anwendung behauptet niemals ein „fehlerfreies Master“, ohne dass die Post-Render-Messung (QA) tatsächlich durchgeführt wurde.")} </Hint>
    </div>
  );
}
