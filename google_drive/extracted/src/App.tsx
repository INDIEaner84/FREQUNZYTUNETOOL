/**
 * MUSCAL · Indieaner Mastering Studio – Studio Evolution 3.0 Shell.
 *
 * Vereint PARTY · CREATIVE · DJ MIX · PRO auf genau EINER deterministischen Audio-Engine (masterBus):
 *  - 6 kalibrierte Themes (inkl. Precision Light) ohne Reload
 *  - Gegliederte Pro-Informationsarchitektur (4 Gruppen) + eigene Mobile-/Tablet-Navigation
 *  - Globale 3-Ebenen-Hilfe (Beginner · Advanced · Engineering), Help Center & interaktiver Lernmodus
 *  - Volle Unterstützung für prefers-reduced-motion & konfliktfreie Creative-Tastatursteuerung
 */
import { useEffect, useState } from "react";
import { HELP_LEVEL_LABELS } from "./lib/helpRegistry";
import { qaOverall } from "./lib/audio/rules";
import type { GlossaryId } from "./lib/glossary";
import {
  addFilesToPlaylist, cycleTheme, djNext, djStop, djTogglePlay, djTriggerTransitionNow,
  importFile, loadDemoTrack, player, setExperienceMode, setGlobalMono,
  setHelpLevel, setLearningTourStep, setPage, setProfile, setShowWelcomeAssistant,
  startMastering, stopPlayback, togglePlay, useApp, type ExperienceMode, type PageId,
  liveDj,
} from "./lib/store";
import { AmbientBackdrop, AudioHorizon, EqBars } from "./ui/Ambient";
import { Icon, Led, Toasts } from "./ui/components";
import { LearningModeDock } from "./ui/LearningMode";
import { MasterControlBar } from "./ui/MasterControlBar";
import { MusicPlayerBar } from "./ui/MusicPlayerBar";
import { OneClickImproveModal } from "./ui/OneClickImprove";
import { StudioMonitor } from "./ui/StudioMonitor";
import { UpdateNotice } from "./ui/UpdateNotice";
import { Term } from "./ui/tooltip";
import { invalidateTheme, isReducedMotionPreferred, THEMES, type HelpLevel } from "./ui/theme";
import { WelcomeAssistantModal } from "./ui/WelcomeAssistant";
import Analysis from "./pages/Analysis";
import Capture from "./pages/Capture";
import CreativeMode from "./pages/CreativeMode";
import PianoRoll from "./pages/PianoRoll";
import { SuggestionOverlay } from "./ui/SuggestionOverlay";
import { acquireWakeLock, releaseWakeLock } from "./lib/wakeLock";
import HelpCenter from "./pages/HelpCenter";
import Mastering from "./pages/Mastering";
import MusicPage from "./pages/MusicPage";
import Home from "./pages/Home";
import PartyMode from "./pages/PartyMode";
import PlaylistDj from "./pages/PlaylistDj";
import PracticeRoom from "./pages/PracticeRoom";
import Academy from "./pages/Academy";
import Presets from "./pages/Presets";
import Projects from "./pages/Projects";
import Reference from "./pages/Reference";
import Settings from "./pages/Settings";
import Studio from "./pages/Studio";
import TuningBrainwave from "./pages/TuningBrainwave";
import JamMachine from "@/ui/JamMachine";
import { tr } from "@/i18n";

const WORKSPACES: {
  id: ExperienceMode;
  label: string;
  sub: string;
  icon: string;
  term: GlossaryId;
  activeCls: string;
  textCls: string;
}[] = [
  { id: "party", label: "MUSIK", sub: "Home · Play", icon: "headphones", term: "party_mode", activeCls: "bg-amber/14 border-amber/70 shadow-[0_0_16px_-5px_var(--color-amber)]", textCls: "text-amber" },
  { id: "dj", label: "DJ MIX", sub: "Decks · Arc", icon: "shuffle", term: "mix_personality", activeCls: "bg-amber/14 border-amber/70 shadow-[0_0_16px_-5px_var(--color-amber)]", textCls: "text-amber" },
  { id: "pro", label: "PRO", sub: "Master · QA · Kreativ · Jam", icon: "sliders", term: "pro_extension", activeCls: "bg-blu/14 border-blu/65 shadow-[0_0_16px_-5px_var(--color-blu)]", textCls: "text-blu" },
];

export interface NavItemDef { id: PageId; label: string; icon: string; tone: string }

export const PRO_NAV_GROUPS: { group: string; items: NavItemDef[] }[] = [
  {
    group: "Workflow",
    items: [
      { id: "studio", label: "Mastering Studio", icon: "wave", tone: "text-amber" },
      { id: "analyse", label: "Audio-Analyse", icon: "activity", tone: "text-blu" },
      { id: "musik", label: "Musik-Intelligenz", icon: "note", tone: "text-teal" },
      { id: "mastering", label: "Mastering Desk", icon: "sliders", tone: "text-amber" },
      { id: "referenz", label: "Referenz-Matching", icon: "disc", tone: "text-blu" },
    ],
  },
  {
    group: "Kreativ & Jam",
    items: [
      { id: "creative", label: "Kreativ Studio", icon: "note", tone: "text-teal" },
      { id: "roll", label: "Piano Roll", icon: "note", tone: "text-teal" },
      { id: "jam", label: "Jam Machine", icon: "play", tone: "text-teal" },
    ],
  },
  {
    group: "Spezial-Engines",
    items: [
      { id: "capture", label: "External Audio", icon: "wave", tone: "text-rd" },
      { id: "tuning", label: "Tuning & Hemi-Sync", icon: "tune", tone: "text-teal" },
      { id: "playlist", label: "DJ-Mixdown", icon: "headphones", tone: "text-amber" },
    ],
  },
  {
    group: "Verwaltung",
    items: [
      { id: "presets", label: "Presets", icon: "save", tone: "text-teal" },
      { id: "projekte", label: "Projekte & Sessions", icon: "folder", tone: "text-ink" },
      { id: "einstellungen", label: "Einstellungen & OS", icon: "gear", tone: "text-ink" },
    ],
  },
  {
    group: "Wissen",
    items: [
      { id: "hilfe", label: "Help Center & Lexikon", icon: "help", tone: "text-amber" },
    ],
  },
];

const ALL_PRO_NAV: NavItemDef[] = PRO_NAV_GROUPS.flatMap((g) => g.items);

const TITLES: Record<PageId, [string, string]> = {
  roll: ["Piano Roll", tr("Notenraster über deine Patterns – neue Version pro Klick, nie überschrieben")],
  academy: ["Academy", tr("Übungskatalog · Beat-Timing · Tonhöhe · Sequenz – bestehende Engine, Fortschritt im Song")],
  ueben: ["Üben", "PracticePassage – Abschnitt wiederholen, Tempo-Rampe, Audio + Song-MIDI"],
  studio: ["Mastering Studio", "Interaktiver Signalfluss · Plattform-Profile · 432 Hz · Master-Versionen · QA"],
  analyse: ["Audio Intelligence & Stereo Lab", "BS.1770 Loudness · Spektrum · STFT-Wasserfall · Goniometer & Phasenanalyse"],
  musik: ["Music Intelligence (MICA)", "Tempo · Tonart · Struktur · Klangcharakter – algorithmisch, ohne KI"],
  capture: ["External Audio Capture (EAI)", "Digitaler Tab-Loopback · Live-Intelligence · Track-Registry & WAV-Export (16/24/32)"],
  creative: ["Kreativ Studio", tr("Loops · Keyboard · Rhythmustrainer · Frequency Playground – jetzt als PRO-Tab")],
  jam: ["Jam Machine", "Akkord-Engine, Progressionen & Instrumente – eigene PRO-Ansicht"],
  tuning: ["Präzisions-Tuning & Brainwave Studio", "Kammerton-Analyse · 64-Tap Sinc / WSOLA · Isochron, Binaural & Hemi-Sync"],
  mastering: ["Mastering Desk", "Vollständige DSP-Kette · Spektrum Vorher/Nachher · Gain Reduction · Regelprotokoll"],
  referenz: ["Reference Matching", "Kontrollierte Annäherung an einen Referenztrack – begrenzt & dokumentiert"],
  playlist: ["Bibliothek, Mix-Komposition & DJ-Mixdown", "Auto-432-Hz · Camelot · Dramaturgie · 8 Übergänge · WAV + Cue-Sheet"],
  presets: ["Presets & Mastering-Ketten", "Gespeicherte DSP-Ketten · Export/Import (JSON) · Profilübersicht"],
  projekte: ["Projekte, Party-Sessions & Speicher", tr("Lokale Projektverwaltung (IndexedDB) – kein Upload")],
  einstellungen: ["Einstellungen, Themes, Audio-Geräte & Open Source", "6 Themes · Hilfe-Tiefe · Reduced Motion · Ausgabegerät · Lizenz-Matrix"],
  hilfe: ["Help Center, Parameter-Enzyklopädie & Lernmodus", "3 Erklärungsebenen (Beginner · Advanced · Engineering) · 100 % Parameter-Coverage"],
};

export default function App() {
  const app = useApp();
  const mode = app.experienceMode;
  const isPro = mode === "pro";
  /* Ausklapp-Menüs statt Scrollen: Header-Mehr-Menü (< xl) und Mobile-Pro-Nav (< md) */
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const themeId = app.settings.theme ?? "noir";
  const motionMode = app.settings.motionMode ?? "auto";
  const helpLevel: HelpLevel = app.settings.helpLevel ?? "beginner";
  const themeMeta = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  // Theme & Motion-Attribut ohne Neuladen anwenden
  useEffect(() => {
    document.documentElement.dataset.theme = themeId;
    invalidateTheme();
  }, [themeId]);

  useEffect(() => {
    const applyMotion = () => {
      document.documentElement.dataset.motion = isReducedMotionPreferred(motionMode) ? "reduced" : "full";
    };
    applyMotion();
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener?.("change", applyMotion);
      return () => mq.removeEventListener?.("change", applyMotion);
    }
    return undefined;
  }, [motionMode]);

  // Globales Drag & Drop
  useEffect(() => {
    const over = (e: DragEvent) => { e.preventDefault(); };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      const files = e.dataTransfer?.files;
      if (!files || files.length === 0) return;
      if (files.length === 1 && app.experienceMode === "pro" && app.page !== "playlist") {
        const f = files[0];
        if (f.type.startsWith("audio/") || /\.(wav|wave|flac|mp3|ogg|oga|m4a|aac|aif|aiff)$/i.test(f.name)) {
          void importFile(f);
        }
      } else {
        void addFilesToPlaylist(files);
      }
    };
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => { window.removeEventListener("dragover", over); window.removeEventListener("drop", drop); };
  }, [app.experienceMode, app.page]);

  // Konfliktfreie Tastatursteuerung (im Creative-Workspace haben Musik-/Klaviertasten Vorrang!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "SELECT" || tgt.tagName === "TEXTAREA" || tgt.isContentEditable)) return;
      /* Leertaste ist die Standard-Aktivierung eines fokussierten Knopfes.
       * Vorher hat der globale Shortcut sie abgefangen (`preventDefault`), sodass
       * Tastaturbedienung auf Buttons/Tabs stattdessen die Wiedergabe schaltete. */
      if ((e.key === " " || e.key === "Spacebar")
        && tgt?.closest?.("button, a[href], summary, [role='button'], [role='tab'], [role='switch'], [role='slider']")) return;

      if (e.key === "Escape") {
        stopPlayback();
        djStop();
        setShowWelcomeAssistant(false);
        return;
      }

      // Im Creative-Modus greifen Einzeltasten-Shortcuts nur mit Alt, damit Keyboard-Spiel nie kollidiert
      if (mode === "creative" && !e.altKey) return;

      if (e.code === "Space") {
        e.preventDefault();
        if (app.dj.playing || (!app.playing && app.playlist.length > 0 && (!isPro || app.page === "playlist" || !app.track))) {
          djTogglePlay();
        } else {
          togglePlay();
        }
      } else if (e.key === "b" || e.key === "B") {
        if (app.master) player.setVariant(player.variant === "master" ? "original" : "master");
      } else if (e.key === "m" && !e.shiftKey) {
        void startMastering();
      } else if (e.key === "M" && e.shiftKey) {
        setGlobalMono(!app.monoMonitor);
      } else if (e.key === "t" || e.key === "T") {
        if (app.playlist.length >= 2) djTriggerTransitionNow();
      } else if (e.key === "n" || e.key === "N") {
        if (app.playlist.length > 0) djNext();
      } else if (e.key === "p" || e.key === "P") {
        setExperienceMode(isPro ? "party" : "pro");
      } else if (e.key === "?") {
        setExperienceMode("pro");
        setPage("hilfe");
      } else if (e.key === "1") setProfile("neutral");
      else if (e.key === "2") setProfile("warm");
      else if (e.key === "3") setProfile("powerful");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [app.master, app.dj.playing, app.playing, app.playlist.length, app.page, app.track, app.monoMonitor, isPro, mode]);

  const qa = app.master ? qaOverall(app.master.qa) : null;
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  // P2.6: WakeLock-Haltung solange Studio- oder DJ-Wiedergabe läuft (2-s-Abtastung).
  useEffect(() => {
    const check = () => {
      const djPlaying = liveDj.getSnapshot().playing;
      const on = app.playing || djPlaying;
      void (on ? acquireWakeLock() : Promise.resolve()).then(() => {
        if (!on) releaseWakeLock();
      });
    };
    check();
    const iv = window.setInterval(check, 2000);
    return () => { window.clearInterval(iv); releaseWakeLock(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.playing]);
  const [title, subtitle] = TITLES[app.page];
  const anyLoopPlaying = app.loopSlots.some((s) => s.playing || s.recording);
  const somethingPlaying = app.playing || app.dj.playing || app.playgroundRunning || anyLoopPlaying;

  const cycleHelpLevel = () => {
    const order: HelpLevel[] = ["beginner", "advanced", "engineering"];
    setHelpLevel(order[(order.indexOf(helpLevel) + 1) % order.length]);
  };

  const badgeFor = (id: PageId) =>
    id === "analyse" && app.track ? app.track.findings.length
      : id === "musik" && app.track?.music ? app.track.music.sections.length
      : id === "playlist" ? app.playlist.length
      : id === "presets" ? app.presets.length
      : id === "capture" && app.eaiRecording ? 1
      : 0;

  return (
    <div className="h-full flex flex-col bg-bg relative">
      <AmbientBackdrop />

      {/* Kopfzeile */}
      <header className="relative z-20 flex items-center gap-2 sm:gap-3 h-13 px-3 sm:px-4 border-b border-line bg-panel/88 backdrop-blur-md shrink-0 overflow-visible">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber via-amber2 to-teal text-[#12161d] flex items-center justify-center shadow-[0_0_18px_-3px_var(--color-amber)]">
            <Icon name="wave" size={17} />
          </div>
          <div className="leading-none hidden md:block">
            <div className="font-display font-bold tracking-[0.14em] text-[12px]">{tr("MUSCAL")}</div>
            <div className="text-[7.5px] tracking-[0.28em] text-mut uppercase mt-1">{tr("Indieaner Studio 3")}</div>
          </div>
          <EqBars playing={somethingPlaying} className="hidden sm:flex ml-0.5" />
        </div>

        {/* 4 Workspaces */}
        <div className="flex items-center rounded-lg border border-line2 bg-bg/75 p-0.5 gap-0.5 shrink-0" role="tablist" aria-label={tr("Music Workspace")}>
          {WORKSPACES.map((ws) => {
            const active = mode === ws.id;
            return (
              <Term key={ws.id} id={ws.term} underline={false}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={ws.label}
                  title={ws.label}
                  onClick={() => setExperienceMode(ws.id)}
                  className={`flex items-center gap-1.5 px-2 sm:px-2.5 h-8 rounded-md border transition-all duration-150 active:scale-[0.97] ${
                    active ? `${ws.activeCls} text-ink` : "border-transparent text-mut hover:text-ink hover:bg-panel2/70"
                  }`}
                >
                  <Icon name={ws.icon} size={13} className={active ? ws.textCls : ""} />
                  <span className="text-left leading-none hidden sm:block">
                    <span className={`block font-display text-[10.5px] font-bold tracking-[0.09em] uppercase ${active ? ws.textCls : ""}`}>
                      {ws.label}
                    </span>
                    <span className="hidden lg:block text-[8px] text-mut mt-0.5">{ws.sub}</span>
                  </span>
                </button>
              </Term>
            );
          })}
        </div>

        {/* Kontext-Kontinuitäts-Pill beim Workspace-Wechsel */}
        {app.contextBanner && (
          <div role="status" className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-teal/50 bg-teal/14 text-teal num text-[10px] toast-in shrink-0">
            <Icon name="check" size={11} />
            <span>{tr(app.contextBanner)}</span>
          </div>
        )}

        {/* Schnellzugriffe */}
        <div className="hidden xl:flex items-center gap-1.5 ml-1 pl-2.5 border-l border-line shrink-0">
          <button type="button" onClick={() => setShowWelcomeAssistant(true)}
            className="text-[11px] text-teal hover:bg-panel2 px-2 h-7 rounded border border-teal/35 flex items-center gap-1 transition">
            <Icon name="info" size={12} /> {tr("Assistent")} </button>
          <button type="button" onClick={() => setSuggestionsOpen(true)}
            className="text-[11px] text-amber hover:bg-panel2 px-2 h-7 rounded border border-amber/35 flex items-center gap-1 transition">
            <Icon name="spark" size={12} /> {tr("Vorschlag")}
          </button>
          <button type="button" onClick={() => {
            if (app.learningTourStep !== null) setLearningTourStep(null);
            else { setLearningTourStep(0); setExperienceMode("pro"); setPage("studio"); }
          }}
            className={`text-[11px] px-2 h-7 rounded border flex items-center gap-1 transition ${
              app.learningTourStep !== null ? "border-amber bg-amber/16 text-amber font-semibold" : "border-line text-mut hover:text-ink hover:bg-panel2"
            }`}>
            <Icon name="compass" size={12} /> {tr("Lernmodus")} </button>
          {isPro && !app.track && (
            <button type="button" onClick={loadDemoTrack} className="text-[11px] text-mut hover:text-ink px-2 h-7 rounded hover:bg-panel2 flex items-center gap-1 transition">
              <Icon name="zap" size={12} className="text-amber" /> {tr("Demo-Track")} </button>
          )}
        </div>

        {/* Rechte Werkzeugleiste: Help Center, Theme-Cycler, Engine-Status, Mehr-Ausklappen */}
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <Term id="help_level" underline={false}>
            <button
              type="button"
              onClick={cycleHelpLevel}
              className="hidden xl:inline-flex items-center gap-1 h-7 px-2 rounded-md border border-line bg-panel2 hover:border-amber text-[10px] num text-mut hover:text-ink transition"
            >
              <span className="text-amber font-semibold">{tr("Hilfe:")}</span>
              <span>{tr(HELP_LEVEL_LABELS[helpLevel].short)}</span>
            </button>
          </Term>

          <button
            type="button"
            onClick={() => { setExperienceMode("pro"); setPage("hilfe"); }}
            title={tr("Zentrales Help Center & Parameter-Suche öffnen (Taste ?)")}
            aria-label={tr("Help Center öffnen")}
            className={`w-7 h-7 rounded-md border flex items-center justify-center transition ${
              isPro && app.page === "hilfe" ? "border-amber bg-amber/16 text-amber" : "border-line bg-panel2 text-mut hover:text-amber"
            }`}
          >
            <Icon name="help" size={14} />
          </button>

          {/* 6-Theme-Cycler */}
          <button type="button" onClick={cycleTheme} title={tr("Theme wechseln – aktiv: {name}", { name: themeMeta.name })}
            className="group flex items-center gap-1.5 h-7 px-2 rounded-md border border-line bg-panel2 hover:border-amber2/70 transition">
            <span className="flex -space-x-1">
              {THEMES.slice(0, 4).map((t) => (
                <span key={t.id} className="w-2.5 h-2.5 rounded-full border border-black/35 group-hover:scale-110 transition-transform"
                  style={{ background: `linear-gradient(135deg, ${t.swatch[1]}, ${t.swatch[2]})` }} />
              ))}
            </span>
            <span className="hidden 2xl:inline text-[9.5px] num text-mut group-hover:text-ink transition">{themeMeta.name}</span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 pl-1" title={tr("Status: Signal · Aktiv/Master · QA")}>
            <Led on={!!app.track || app.playlist.length > 0} color="amber" />
            <Led on={!!app.master || somethingPlaying} />
            <span className={`led ${qa === "PASS" ? "on" : qa === "WARNUNG" ? "on amber" : qa === "FAIL" ? "on red" : ""}`} />
          </div>

          {/* Mehr (⋯): Assistent/Lernmodus/Demo/Hilfe-Level erst hier ausgeklappt – statt Header zu überladen */}
          <div className="relative xl:hidden">
            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              aria-label={tr("Weitere Optionen ausklappen")}
              className={`w-7 h-7 rounded-md border flex items-center justify-center transition ${
                moreOpen ? "border-amber bg-amber/16 text-amber" : "border-line bg-panel2 text-mut hover:text-ink"
              }`}
            >
              <Icon name="list" size={14} />
            </button>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-20" aria-hidden onClick={() => setMoreOpen(false)} />
                <div className="absolute right-0 top-full mt-1 z-30 w-52 grid gap-1 p-1.5 rounded-lg border border-line2 bg-panel shadow-xl shadow-black/40 toast-in">
                  <button type="button" onClick={() => { setShowWelcomeAssistant(true); setMoreOpen(false); }}
                    className="flex items-center gap-2 px-2 h-8 rounded-md text-[11.5px] text-teal hover:bg-panel2 transition text-left">
                    <Icon name="info" size={13} /> {tr("Assistent")} </button>
                  <button type="button" onClick={() => {
                      if (app.learningTourStep !== null) setLearningTourStep(null);
                      else { setLearningTourStep(0); setExperienceMode("pro"); setPage("studio"); }
                      setMoreOpen(false);
                    }}
                    className={`flex items-center gap-2 px-2 h-8 rounded-md text-[11.5px] transition text-left ${
                      app.learningTourStep !== null ? "bg-amber/16 text-amber font-semibold" : "text-mut hover:text-ink hover:bg-panel2"
                    }`}>
                    <Icon name="compass" size={13} /> {tr("Lernmodus")} </button>
                  {isPro && !app.track && (
                    <button type="button" onClick={() => { loadDemoTrack(); setMoreOpen(false); }}
                      className="flex items-center gap-2 px-2 h-8 rounded-md text-[11.5px] text-mut hover:text-ink hover:bg-panel2 transition text-left">
                      <Icon name="zap" size={13} className="text-amber" /> {tr("Demo-Track")} </button>
                  )}
                  <button type="button" onClick={() => { cycleHelpLevel(); }}
                    className="flex items-center gap-2 px-2 h-8 rounded-md text-[11.5px] text-mut hover:text-ink hover:bg-panel2 transition text-left num">
                    <span className="text-amber font-semibold">{tr("Hilfe:")}</span> {tr(HELP_LEVEL_LABELS[helpLevel].short)}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Live Audio-Horizont */}
      <div className="relative z-10 border-b border-line/60">
        <AudioHorizon height={14} />
      </div>

      <div className="flex flex-1 min-h-0 relative z-10">
        {/* Desktop / Tablet-Landscape Gegliederte Pro-Sidebar (ab md) */}
        {isPro && (
          <nav className="hidden md:flex md:w-52 shrink-0 border-r border-line bg-panel/75 backdrop-blur-sm flex-col py-2.5 gap-3 overflow-y-auto" aria-label={tr("Pro Navigation")}>
            {PRO_NAV_GROUPS.map((grp) => (
              <div key={grp.group} className="grid gap-0.5">
                <div className="px-4 pb-1 text-[9px] uppercase tracking-[0.18em] text-dim font-display font-semibold">
                  {grp.group}
                </div>
                {grp.items.map((n) => (
                  <NavLink key={n.id} {...n} active={app.page === n.id} badge={badgeFor(n.id)} />
                ))}
              </div>
            ))}
            <div className="mt-auto px-3.5 pt-2.5 border-t border-line/60">
              <div className="text-[9px] uppercase tracking-[0.18em] text-dim leading-relaxed"> {tr("Studio Gen 3 · 100 % Lokal")}<br />{tr("Keine KI · Offline-PWA")} </div>
            </div>
          </nav>
        )}

        <main className="flex-1 min-w-0 overflow-y-auto">
          {/* Eigene Mobile-Navigation für Pro-Ansichten auf Smartphones (< md) */}
          {isPro && (
            <div className="md:hidden sticky top-0 z-20 px-3 py-2 bg-panel/95 backdrop-blur-md border-b border-line" role="navigation" aria-label={tr("Mobile Pro Navigation")}>
              {/* Aktuelle Seite sichtbar, Rest erst aufklappen – keine wandernde Leiste */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen((o) => !o)}
                  aria-expanded={mobileNavOpen}
                  className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md border text-[11.5px] font-medium transition ${
                    mobileNavOpen ? "bg-panel3 border-amber text-ink font-semibold" : "bg-panel2/60 border-line text-mut"
                  }`}
                >
                  <Icon name={ALL_PRO_NAV.find((n) => n.id === app.page)?.icon ?? "list"} size={13}
                    className={ALL_PRO_NAV.find((n) => n.id === app.page)?.tone ?? ""} />
                  <span className="truncate max-w-[170px]">{ALL_PRO_NAV.find((n) => n.id === app.page) ? tr(ALL_PRO_NAV.find((n) => n.id === app.page)!.label) : tr("Navigation")}</span>
                  <Icon name="chevron" size={11} className={`transition-transform ${mobileNavOpen ? "-rotate-90" : "rotate-90"}`} />
                </button>
                {mobileNavOpen && (
                  <>
                    <div className="fixed inset-0 z-10" aria-hidden onClick={() => setMobileNavOpen(false)} />
                    <div className="absolute left-0 top-full mt-1 z-20 w-[min(280px,calc(100vw-2rem))] grid gap-0.5 max-h-[65vh] overflow-y-auto rounded-md border border-line2 bg-panel p-1.5 shadow-xl shadow-black/40 toast-in">
                      {ALL_PRO_NAV.map((n) => {
                        const active = app.page === n.id;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => { setPage(n.id); setMobileNavOpen(false); }}
                            className={`inline-flex items-center gap-2 px-2.5 h-9 rounded-md border text-[11.5px] font-medium transition text-left ${
                              active ? "bg-panel3 border-amber text-ink font-semibold" : "bg-panel2/60 border-line text-mut hover:text-ink"
                            }`}
                          >
                            <Icon name={n.icon} size={14} className={active ? n.tone : ""} />
                            <span>{n.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {mode === "party" && (
            <div key={`party-${app.partyLevel}`} className="page-enter max-w-[1460px] mx-auto px-3 sm:px-5 lg:px-6 pt-3.5 pb-8">
              {app.partyLevel === "easy" ? (
                <>
                  <Home />
                  <div className="mt-8"><PartyMode /></div>
                </>
              ) : (
                <PartyMode />
              )}
            </div>
          )}
          {mode === "dj" && (
            <div key="dj" className="page-enter max-w-[1460px] mx-auto px-3 sm:px-5 lg:px-6 pt-3.5 pb-8 grid gap-4">
              <MasterControlBar />
              <PlaylistDj />
            </div>
          )}
          {isPro && (
            <div key={`pro-${app.page}`} className="page-enter">
              <div className="px-3 sm:px-5 lg:px-6 pt-4 pb-2.5 flex items-baseline justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <h1 className={`font-display text-[19px] sm:text-[21px] font-bold tracking-tight ${ALL_PRO_NAV.find((n) => n.id === app.page)?.tone ?? "text-ink"}`}>
                      {tr(title)}
                    </h1>
                    <p className="text-[11.5px] text-mut max-w-xl">{tr(subtitle)}</p>
                  </div>
                  <div className="mt-1.5 h-[2.5px] w-14 rounded-full bg-gradient-to-r from-amber to-teal" />
                </div>
              </div>
              <div className="px-3 sm:px-5 lg:px-6 pb-8 grid gap-4">
                <MasterControlBar proDetails />
                {app.page === "studio" && <Studio />}
                {app.page === "analyse" && <Analysis />}
                {app.page === "capture" && <Capture />}
                {app.page === "creative" && <CreativeMode />}
                {app.page === "roll" && <PianoRoll />}
                {app.page === "jam" && (
                  <div className="grid gap-4">
                    <JamMachine />
                  </div>
                )}
                {app.page === "musik" && <MusicPage />}
                {app.page === "tuning" && <TuningBrainwave />}
                {app.page === "mastering" && <Mastering />}
                {app.page === "referenz" && <Reference />}
                {app.page === "playlist" && <PlaylistDj />}
                {app.page === "ueben" && <PracticeRoom />}
                {app.page === "academy" && <Academy />}
                {app.page === "presets" && <Presets />}
                {app.page === "projekte" && <Projects />}
                {app.page === "einstellungen" && <Settings />}
                {app.page === "hilfe" && <HelpCenter />}
              </div>
            </div>
          )}
        </main>
      </div>

      {(app.track || app.playlist.length > 0 || app.playgroundRunning || anyLoopPlaying) && <MusicPlayerBar />}

      <footer className="relative z-10 h-7 shrink-0 border-t border-line bg-panel/88 backdrop-blur-sm flex items-center gap-4 px-4 text-[10px] text-dim">
        {app.busy.active ? (
          <span className="flex items-center gap-2 text-amber num">
            <span className="inline-block w-16 h-1.5 bg-panel3 rounded overflow-hidden">
              <span className="block h-full busy-stripes" style={{ width: `${Math.round(app.busy.fraction * 100)}%` }} />
            </span>
            {tr(app.busy.label)} {Math.round(app.busy.fraction * 100)} %
          </span>
        ) : (
          <span className="num">
            {mode.toUpperCase()}{isPro ? ` · ${app.page}` : mode === "party" ? ` · ${app.partyLevel}` : ""} · {tr("Hilfe:")} {tr(HELP_LEVEL_LABELS[helpLevel].short)}
          </span>
        )}
        {app.track?.analysis && (
          <span className="num hidden sm:inline">
            {app.track.analysis.integratedLufs.toFixed(1)} LUFS · {app.track.analysis.truePeakDb.toFixed(1)} dBTP
          </span>
        )}
        <span className="ml-auto num hidden 2xl:inline">{tr("Leertaste: Play · P: Party/Pro · ?: Hilfe · B: A/B · M: Mastern · T: Übergang")}</span>
        <div className="ml-auto 2xl:ml-3"><StudioMonitor /></div>
      </footer>

      <LearningModeDock />
      <WelcomeAssistantModal />
      <OneClickImproveModal />
      <Toasts />
      <UpdateNotice />
      <SuggestionOverlay open={suggestionsOpen} onClose={() => setSuggestionsOpen(false)}
        analysis={app.track?.analysis ? { spectralCentroid: app.track.analysis.spectralCentroid, spectralFlatnessDb: app.track.analysis.spectralFlatnessDb } : null} />
    </div>
  );
}

function NavLink({ id, label, icon, tone, active, badge }: {
  id: PageId; label: string; icon: string; tone: string; active: boolean; badge: number;
}) {
  return (
    <button
      type="button"
      onClick={() => setPage(id)}
      aria-current={active ? "page" : undefined}
      title={label}
      className={`relative flex items-center gap-2.5 mx-2 px-2.5 h-8.5 rounded-md text-[12px] transition-all duration-150 ${
        active ? "bg-panel3 text-ink font-semibold" : "text-mut hover:text-ink hover:bg-panel2 hover:translate-x-0.5"
      }`}
    >
      {active && <span className={`absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full ${tone.replace("text-", "bg-")}`} />}
      <span className={active ? tone : ""}><Icon name={icon} size={15} /></span>
      <span className="truncate">{label}</span>
      {badge > 0 && (
        <span className="ml-auto num text-[9px] px-1.5 rounded-full bg-panel3 border border-line text-mut">{badge}</span>
      )}
    </button>
  );
}
