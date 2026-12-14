/**
 * MUSCAL / Indieaner Mastering Studio – Unified Music Operating Environment:
 *  - PARTY:    Play · Playlist · Auto-DJ · Feel-Control
 *  - CREATIVE: Loops · Keyboard · Web MIDI · Rhythmustrainer · Musical Challenge · Playground
 *  - DJ:       Mix-Komposition · Dramaturgie · 7 Mix-Persönlichkeiten · Dual-Deck · Export
 *  - PRO:      Plattform-Mastering · 432 Hz · Audio-Analyse · MICA · Referenz · Projekte · Glossar
 *
 * Alle vier Ansichten teilen sich genau EINE Audio-Engine (masterBus), EINE Musikbibliothek,
 * EINEN Session-State und EINEN persistenten Player. Moduswechsel unterbrechen nie die Wiedergabe.
 */
import { useEffect } from "react";
import { qaOverall } from "./lib/audio/rules";
import { applyTheme, resolveTheme } from "./lib/themes";
import { ThemeMenu } from "./ui/ThemePicker";
import { ThemeParticles } from "./ui/ThemeParticles";
import type { GlossaryId } from "./lib/glossary";
import {
  addFilesToPlaylist, djNext, djStop, djTogglePlay, djTriggerTransitionNow, fmtTimeShort,
  importFile, loadDemoTrack, player, seekTo, setExperienceMode, setGlobalMono, setPage, setProfile,
  setShowWelcomeAssistant, startMastering, stopPlayback, toggleLoop, togglePlay, useApp,
  type ExperienceMode, type PageId,
} from "./lib/store";
import { Icon, Led, Toasts } from "./ui/components";
import { THEME_LIST } from "./lib/themes";
import { MasterControlBar } from "./ui/MasterControlBar";
import { MusicPlayerBar } from "./ui/MusicPlayerBar";
import { OneClickImproveModal } from "./ui/OneClickImprove";
import { Term } from "./ui/tooltip";
import { WelcomeAssistantModal } from "./ui/WelcomeAssistant";
import Analysis from "./pages/Analysis";
import CreativeMode from "./pages/CreativeMode";
import Mastering from "./pages/Mastering";
import MusicPage from "./pages/MusicPage";
import PartyMode from "./pages/PartyMode";
import PlaylistDj from "./pages/PlaylistDj";
import Presets from "./pages/Presets";
import Projects from "./pages/Projects";
import Reference from "./pages/Reference";
import Settings from "./pages/Settings";
import Studio from "./pages/Studio";
import TuningBrainwave from "./pages/TuningBrainwave";

const WORKSPACES: {
  id: ExperienceMode;
  label: string;
  sub: string;
  icon: string;
  term: GlossaryId;
  activeCls: string;
  textCls: string;
}[] = [
  { id: "party", label: "PARTY", sub: "Play · Scenes", icon: "headphones", term: "party_mode", activeCls: "bg-gradient-to-r from-amber/15 to-teal/10 border-amber2/70", textCls: "text-amber" },
  { id: "creative", label: "CREATIVE", sub: "Loops · Keys", icon: "note", term: "creative_mode", activeCls: "bg-teal/10 border-teal/70", textCls: "text-teal" },
  { id: "dj", label: "DJ MIX", sub: "Decks · Arc", icon: "shuffle", term: "mix_personality", activeCls: "bg-amber/12 border-amber2/70", textCls: "text-amber" },
  { id: "pro", label: "PRO", sub: "Master · QA", icon: "sliders", term: "pro_extension", activeCls: "bg-panel3 border-blu/60", textCls: "text-blu" },
];

const PRO_NAV: { id: PageId; label: string; icon: string; tone: string }[] = [
  { id: "studio", label: "Mastering Studio", icon: "wave", tone: "text-amber" },
  { id: "analyse", label: "Audio-Analyse", icon: "activity", tone: "text-blu" },
  { id: "musik", label: "Musik-Intelligenz", icon: "note", tone: "text-teal" },
  { id: "tuning", label: "Tuning & Hemi-Sync", icon: "tune", tone: "text-teal" },
  { id: "mastering", label: "Mastering Desk", icon: "sliders", tone: "text-amber" },
  { id: "referenz", label: "Referenz", icon: "disc", tone: "text-blu" },
  { id: "playlist", label: "DJ-Mixdown", icon: "headphones", tone: "text-amber" },
  { id: "presets", label: "Presets", icon: "save", tone: "text-teal" },
  { id: "projekte", label: "Projekte & Sessions", icon: "folder", tone: "text-ink" },
  { id: "einstellungen", label: "Einstellungen & OS", icon: "gear", tone: "text-ink" },
];

const TITLES: Record<PageId, [string, string]> = {
  studio: ["Mastering Studio", "Versionierte Plattform-Profile (Spotify, SoundCloud …) · 432 Hz · Master-Versionen · QA"],
  analyse: ["Audio Intelligence", "Technische Messanalyse – Loudness, Spektrum, Dynamik, Stereo"],
  musik: ["Music Intelligence (MICA)", "Tempo · Tonart · Struktur · Klangcharakter – algorithmisch, ohne KI"],
  tuning: ["Präzisions-Tuning (432 Hz) & Brainwave Studio", "Grundton-/Kammerton-Analyse · 64-Tap Sinc / WSOLA · Isochron, Binaural & Hemi-Sync"],
  mastering: ["Mastering Desk", "Regelbasierte Kette: EQ · Kompressor · Transient · Stereo · Limiter"],
  referenz: ["Reference Matching", "Kontrollierte Annäherung an einen Referenztrack – begrenzt & dokumentiert"],
  presets: ["Presets & Mastering-Ketten", "Gespeicherte DSP-Ketten · Export/Import (JSON) · Profilübersicht"],
  playlist: ["Bibliothek, Mix-Komposition & DJ-Mixdown", "Auto-432-Hz · Camelot · Dramaturgie · 8 Übergänge · WAV + Cue-Sheet"],
  projekte: ["Projekte, Party-Sessions & Speicher", "Lokale Projektverwaltung (IndexedDB) – kein Upload"],
  einstellungen: ["Einstellungen, Audio-Geräte, Open Source & Glossar", "Zielwerte · Ausgabegerät · Open-Source-Matrix · Glossar aller Fachbegriffe"],
};

export default function App() {
  const app = useApp();
  const mode = app.experienceMode;
  const isPro = mode === "pro";
  const themeId = resolveTheme(app.settings.theme);
  const themeDef = THEME_LIST.find((t) => t.id === themeId) ?? THEME_LIST[0];

  // Theme (Farben + FX-Flags) auf das Dokument anwenden, sobald es sich ändert
  useEffect(() => {
    applyTheme(themeId);
  }, [themeId]);

  // Globales Drag & Drop (1 Datei im Pro-Studio → Mastering; sonst gemeinsame Bibliothek)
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

  // Tastatursteuerung über alle 4 Workspaces
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "SELECT" || tgt.tagName === "TEXTAREA" || tgt.isContentEditable)) return;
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
      } else if (e.key === "l" || e.key === "L") {
        if (app.track && !app.dj.playing) toggleLoop();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const d = player.duration();
        if (d > 0 && !app.dj.playing) seekTo(Math.max(0, player.currentTime() - d * 0.05));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        const d = player.duration();
        if (d > 0 && !app.dj.playing) seekTo(Math.min(d - 0.01, player.currentTime() + d * 0.05));
      } else if (e.key === "1") setProfile("neutral");
      else if (e.key === "2") setProfile("warm");
      else if (e.key === "3") setProfile("powerful");
      else if (e.key === "Escape") { stopPlayback(); djStop(); setShowWelcomeAssistant(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [app.master, app.dj.playing, app.playing, app.playlist.length, app.page, app.track, app.monoMonitor, isPro]);

  const qa = app.master ? qaOverall(app.master.qa) : null;
  const [title, subtitle] = TITLES[app.page];
  const anyLoopPlaying = app.loopSlots.some((s) => s.playing || s.recording);

  return (
    <div className={`h-full flex flex-col bg-bg theme-${themeId}`} data-theme-active={themeId}>
      <ThemeParticles kind={themeDef.fx.particles} />
      {/* Kopfzeile mit zentralem 4-Workspace-Selector (PARTY · CREATIVE · DJ MIX · PRO) */}
      <header className="flex items-center gap-2 sm:gap-3 h-13 px-3 sm:px-4 border-b border-line bg-panel shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-amber to-teal text-bg flex items-center justify-center shadow-[0_0_16px_rgba(255,180,84,0.3)]">
            <Icon name="wave" size={16} />
          </div>
          <div className="leading-none hidden md:block">
            <div className="font-display font-bold tracking-[0.18em] text-[12.5px]">MUSCAL</div>
            <div className="text-[8px] tracking-[0.26em] text-mut uppercase mt-0.5">Indieaner Studio</div>
          </div>
        </div>

        {/* 4 Haupt-Workspaces auf derselben gemeinsamen Audio-Engine */}
        <div className="flex items-center rounded-lg border border-line2 bg-bg p-0.5 gap-0.5 shrink-0" role="tablist" aria-label="Music Workspace">
          {WORKSPACES.map((ws) => {
            const active = mode === ws.id;
            return (
              <Term key={ws.id} id={ws.term} underline={false}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setExperienceMode(ws.id)}
                  className={`flex items-center gap-1.5 px-2.5 h-8 rounded-md border transition-all ${
                    active ? `${ws.activeCls} text-ink shadow-inner` : "border-transparent text-mut hover:text-ink"
                  }`}
                >
                  <Icon name={ws.icon} size={13} className={active ? ws.textCls : ""} />
                  <span className="text-left leading-none">
                    <span className={`block font-display text-[11px] font-bold tracking-[0.11em] uppercase ${active ? ws.textCls : ""}`}>
                      {ws.label}
                    </span>
                    <span className="hidden lg:block text-[8px] text-mut mt-0.5">{ws.sub}</span>
                  </span>
                </button>
              </Term>
            );
          })}
        </div>

        {/* Schnellzugriffe */}
        <div className="hidden xl:flex items-center gap-1 ml-1 pl-2.5 border-l border-line shrink-0">
          <button type="button" onClick={() => setShowWelcomeAssistant(true)}
            className="text-[11px] text-teal hover:bg-panel2 px-2 h-7 rounded border border-teal/35 flex items-center gap-1 transition">
            <Icon name="info" size={12} /> Was möchtest du machen?
          </button>
          {!isPro && (
            <>
              <button type="button" onClick={() => { setExperienceMode("pro"); setPage("projekte"); }}
                className="text-[11px] text-mut hover:text-ink px-2 h-7 rounded hover:bg-panel2 flex items-center gap-1 transition">
                <Icon name="folder" size={12} /> Projekte
              </button>
              <button type="button" onClick={() => { setExperienceMode("pro"); setPage("einstellungen"); }}
                className="text-[11px] text-mut hover:text-ink px-2 h-7 rounded hover:bg-panel2 flex items-center gap-1 transition">
                <Icon name="book" size={12} /> Glossar & OS
              </button>
            </>
          )}
          {isPro && !app.track && (
            <button type="button" onClick={loadDemoTrack} className="text-[11px] text-mut hover:text-ink px-2 h-7 rounded hover:bg-panel2 flex items-center gap-1 transition">
              <Icon name="zap" size={12} className="text-amber" /> Demo-Track
            </button>
          )}
          {isPro && app.track && (
            <span className="text-[10.5px] text-mut max-w-44 truncate px-1.5">
              <strong className="text-ink font-medium">{app.track.name}</strong> · <span className="num">{fmtTimeShort(app.track.duration)}</span>
            </span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2 shrink-0">
          <button type="button" onClick={() => setShowWelcomeAssistant(true)} title="Assistent: Was möchtest du machen?"
            className="xl:hidden w-7 h-7 rounded-md border border-teal/40 text-teal flex items-center justify-center hover:bg-panel2">
            <Icon name="info" size={13} />
          </button>
          <ThemeMenu />
          <div className="hidden sm:flex items-center gap-1.5" title="Status: Signal · Aktiv/Master · QA">
            <Led on={!!app.track || app.playlist.length > 0} color="amber" />
            <Led on={!!app.master || app.dj.playing || anyLoopPlaying} />
            <span className={`led ${qa === "PASS" ? "on" : qa === "WARNUNG" ? "on amber" : qa === "FAIL" ? "on red" : ""}`} />
          </div>
          <span className="hidden 2xl:inline-flex items-center gap-1.5 text-[10px] num px-2 py-1 rounded border border-line bg-panel2 text-mut">
            <Icon name="check" size={11} className="text-grn" /> 1 Engine · 100 % lokal · ohne KI
          </span>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {isPro && (
          <nav className="w-14 lg:w-52 shrink-0 border-r border-line bg-panel flex flex-col py-3 gap-0.5 overflow-y-auto" aria-label="Pro Navigation">
            <div className="hidden lg:block px-4 pb-1.5 text-[9px] uppercase tracking-[0.18em] text-dim font-display font-semibold">
              Studio / Pro
            </div>
            {PRO_NAV.map((n) => {
              const active = app.page === n.id;
              const badge = n.id === "analyse" && app.track ? app.track.findings.length
                : n.id === "musik" && app.track?.music ? app.track.music.sections.length
                : n.id === "playlist" ? app.playlist.length
                : 0;
              return <NavLink key={n.id} {...n} active={active} badge={badge} />;
            })}
            <div className="mt-auto px-3 pt-3 border-t border-line/60 hidden lg:block">
              <div className="text-[9px] uppercase tracking-[0.2em] text-dim leading-relaxed">
                MUSCAL Music 2.0<br />Unified Engine · Offline
              </div>
            </div>
          </nav>
        )}

        <main className="flex-1 min-w-0 overflow-y-auto">
          {mode === "party" && (
            <div className="max-w-[1460px] mx-auto px-4 lg:px-6 pt-4 pb-8">
              <PartyMode />
            </div>
          )}
          {mode === "creative" && (
            <div className="max-w-[1460px] mx-auto px-4 lg:px-6 pt-4 pb-8">
              <CreativeMode />
            </div>
          )}
          {mode === "dj" && (
            <div className="max-w-[1460px] mx-auto px-4 lg:px-6 pt-4 pb-8 grid gap-4">
              <MasterControlBar />
              <PlaylistDj />
            </div>
          )}
          {isPro && (
            <>
              <div className="px-4 lg:px-6 pt-4 pb-2 flex items-baseline gap-3 flex-wrap">
                <h1 className={`font-display text-[19px] font-bold tracking-tight ${PRO_NAV.find((n) => n.id === app.page)?.tone ?? "text-ink"}`}>{title}</h1>
                <p className="text-[11.5px] text-mut">{subtitle}</p>
              </div>
              <div className="px-4 lg:px-6 pb-8 pt-2 grid gap-4">
                <MasterControlBar proDetails />
                {app.page === "studio" && <Studio />}
                {app.page === "analyse" && <Analysis />}
                {app.page === "musik" && <MusicPage />}
                {app.page === "tuning" && <TuningBrainwave />}
                {app.page === "mastering" && <Mastering />}
                {app.page === "referenz" && <Reference />}
                {app.page === "playlist" && <PlaylistDj />}
                {app.page === "presets" && <Presets />}
                {app.page === "projekte" && <Projects />}
                {app.page === "einstellungen" && <Settings />}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Persistent Bottom Player – überlebt jeden Workspace-Wechsel unterbrechungsfrei */}
      {(app.track || app.playlist.length > 0 || app.playgroundRunning || anyLoopPlaying) && <MusicPlayerBar />}

      <footer className="h-7 shrink-0 border-t border-line bg-panel flex items-center gap-4 px-4 text-[10px] text-dim">
        {app.busy.active ? (
          <span className="flex items-center gap-2 text-amber num">
            <span className="inline-block w-16 h-1.5 bg-panel3 rounded overflow-hidden">
              <span className="block h-full busy-stripes" style={{ width: `${Math.round(app.busy.fraction * 100)}%` }} />
            </span>
            {app.busy.label} {Math.round(app.busy.fraction * 100)} %
          </span>
        ) : (
          <span className="num">
            {mode.toUpperCase()}{isPro ? ` (${app.page})` : mode === "party" ? ` (${app.partyLevel})` : ""} · bereit
          </span>
        )}
        {app.track?.analysis && (
          <span className="num hidden sm:inline">
            {app.track.analysis.integratedLufs.toFixed(1)} LUFS · {app.track.analysis.truePeakDb.toFixed(1)} dBTP
          </span>
        )}
        <span className="ml-auto num hidden lg:inline">Leertaste: Play · P: Party/Pro · B: A/B · M: Mastern · T: Übergang · Shift+M: Mono</span>
      </footer>

      <WelcomeAssistantModal />
      <OneClickImproveModal />
      <Toasts />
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
      className={`relative flex items-center gap-2.5 mx-2 px-2.5 h-9 rounded-md text-[12.5px] transition-colors duration-120 ${active ? "bg-panel3 text-ink" : "text-mut hover:text-ink hover:bg-panel2"}`}
    >
      {active && <span className={`absolute left-0 top-2 bottom-2 w-0.5 rounded ${tone.replace("text-", "bg-")}`} />}
      <span className={active ? tone : ""}><Icon name={icon} size={16} /></span>
      <span className="hidden lg:inline font-medium">{label}</span>
      {badge > 0 && (
        <span className="hidden lg:inline-flex ml-auto num text-[9px] px-1.5 rounded-full bg-panel3 border border-line text-mut">{badge}</span>
      )}
    </button>
  );
}
