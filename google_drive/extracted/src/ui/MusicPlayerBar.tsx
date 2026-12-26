/**
 * Dauerhafte globale Musik-Player- & Live-DJ-Leiste am unteren Bildschirmrand.
 * Performance-optimiert: Fortschrittsbalken und Zeitanzeige werden direkt per
 * requestAnimationFrame über DOM-Refs aktualisiert (0 unnötige React-Re-Renders!).
 */
import { useEffect, useRef } from "react";
import { masterBus } from "@/lib/audio/masterBus";
import {
  djNext, djPrev, djSeek, djSetAutoDj, djSetLive432, djSetRepeat, djSetShuffle,
  djTogglePlay, djTriggerTransitionNow, fmtTimeShort, liveDj, player, seekTo,
  setExperienceMode, setGlobalMono, setGlobalVolume, setPage, setSleepTimer,
  togglePlay, useApp,
} from "@/lib/store";
import { Icon } from "./components";
import { tcolor } from "./theme";
import { Term, Tip } from "./tooltip";
import { tr } from "@/i18n";

export function StereoVuMeter({ width = 76 }: { width?: number }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    let holdL = 0, holdR = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const cv = cvRef.current;
      if (!cv) return;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      const f = masterBus.getVisualFrame();
      const l = f.l;
      const r = f.r;
      const clip = f.clip;
      holdL = l > holdL ? l : holdL * 0.94;
      holdR = r > holdR ? r : holdR * 0.94;

      const w = cv.width, h = cv.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = tcolor("bg");
      ctx.fillRect(0, 0, w, h);

      const drawBar = (val: number, hold: number, y: number, bh: number) => {
        const db = val > 1e-5 ? 20 * Math.log10(val) : -60;
        const pct = Math.max(0, Math.min(1, (db + 48) / 48));
        const hDb = hold > 1e-5 ? 20 * Math.log10(hold) : -60;
        const hPct = Math.max(0, Math.min(1, (hDb + 48) / 48));
        const g = ctx.createLinearGradient(0, 0, w - 6, 0);
        g.addColorStop(0, tcolor("grn"));
        g.addColorStop(0.72, tcolor("amber"));
        g.addColorStop(1, tcolor("rd"));
        ctx.fillStyle = tcolor("panel3");
        ctx.fillRect(0, y, w - 6, bh);
        ctx.fillStyle = g;
        ctx.fillRect(0, y, (w - 6) * pct, bh);
        if (hPct > 0.02) {
          ctx.fillStyle = tcolor("ink");
          ctx.fillRect((w - 6) * hPct - 1, y, 1.5, bh);
        }
      };
      drawBar(l, holdL, 1, 5);
      drawBar(r, holdR, 8, 5);
      ctx.fillStyle = clip ? tcolor("rd") : tcolor("line2");
      ctx.fillRect(w - 4, 1, 4, 12);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <Term id="vu_meter" underline={false}>
      <canvas ref={cvRef} width={width} height={14} className="rounded-sm border border-line" aria-label={tr("Live Stereo VU-Meter")} />
    </Term>
  );
}

export function MusicPlayerBar() {
  const app = useApp();
  const posRef = useRef<HTMLSpanElement>(null);
  const durRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);

  const hasPlaylist = app.playlist.length > 0;
  const djMode = app.dj.playing || (!app.playing && hasPlaylist && (app.page === "playlist" || !app.track));
  const liveSnap = djMode ? liveDj.getSnapshot() : null;
  const liveDeck = liveSnap ? (liveSnap.activeDeck === "A" ? liveSnap.deckA : liveSnap.deckB) : null;

  const isPlaying = djMode ? app.dj.playing : app.playing;
  const title = djMode
    ? (liveDeck?.trackId ? liveDeck.name : app.playlist[0]?.name ?? "Musikbibliothek bereit")
    : (app.track?.name ?? "Kein Track geladen");
  const sub = djMode
    ? (liveDeck?.trackId
      ? `Deck ${app.dj.activeDeck} · ${liveDeck.bpm} BPM · ${liveDeck.camelot}${app.dj.liveTuneEnabled ? ` · Live ${app.dj.liveTargetA4Hz.toFixed(0)} Hz` : ""}`
      : `${app.playlist.length} Tracks in Bibliothek`)
    : (app.track
      ? `${app.variant === "master" ? "Master" : app.variant === "reference" ? "Referenz" : "Studio"} · ${app.track.sampleRate / 1000} kHz`
      : "Datei oder Musik-Ordner laden");

  // Leichtgewichtiges DOM-Ref-Update per rAF statt teurer React-State-Intervalle
  useEffect(() => {
    let raf = 0;
    const syncDom = () => {
      const snap = djMode ? liveDj.getSnapshot() : null;
      const deck = snap ? (snap.activeDeck === "A" ? snap.deckA : snap.deckB) : null;
      const pos = djMode ? (deck?.position ?? 0) : player.currentTime();
      const dur = djMode ? (deck?.duration ?? 0) : player.duration();
      const pct = dur > 0 ? Math.min(100, Math.max(0, (pos / dur) * 100)) : 0;
      if (posRef.current) posRef.current.textContent = fmtTimeShort(pos);
      if (durRef.current) durRef.current.textContent = fmtTimeShort(dur);
      if (fillRef.current) fillRef.current.style.width = `${pct}%`;
      if (isPlaying) raf = requestAnimationFrame(syncDom);
    };
    syncDom();
    return () => cancelAnimationFrame(raf);
  }, [djMode, isPlaying, app.track, app.variant, app.playlist.length]);

  const cycleRepeat = () => {
    const next = app.dj.repeat === "all" ? "one" : app.dj.repeat === "one" ? "off" : "all";
    djSetRepeat(next);
  };

  const currentDur = () => {
    if (djMode) {
      const s = liveDj.getSnapshot();
      return (s.activeDeck === "A" ? s.deckA : s.deckB).duration;
    }
    return player.duration();
  };

  return (
    <div className="relative z-20 shrink-0 border-t border-line2 bg-panel/96 backdrop-blur-md px-3 sm:px-4 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {/* Track-Info */}
      <button type="button" onClick={() => {
        if (djMode) setExperienceMode("dj");
        else { setExperienceMode("pro"); setPage("studio"); }
      }}
        className="flex items-center gap-2.5 min-w-0 w-44 sm:w-56 text-left group" title={tr("Zur aktiven Ansicht springen")}>
        <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 border ${
          app.dj.transitioning
            ? "bg-teal/20 border-teal text-teal animate-pulse"
            : isPlaying ? "bg-amber/15 border-amber2 text-amber" : "bg-panel2 border-line text-mut"
        }`}>
          <Icon name={djMode ? "headphones" : "disc"} size={15} />
        </div>
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-ink truncate group-hover:text-amber transition-colors">{title}</div>
          <div className="num text-[9.5px] text-mut truncate">
            {app.dj.transitioning ? `Übergang: ${app.dj.transitionType} (${Math.round(app.dj.transitionProgress * 100)} %)` : sub}
          </div>
        </div>
      </button>

      {/* Haupt-Steuerung + Fortschritt */}
      <div className="flex-1 min-w-[210px] flex flex-col gap-1">
        <div className="flex items-center justify-center gap-2">
          {djMode && (
            <button type="button" onClick={() => djSetShuffle(!app.dj.shuffle)} title={tr("Zufällige Trackfolge (Shuffle)")}
              className={`p-1 rounded transition ${app.dj.shuffle ? "text-amber bg-panel3" : "text-dim hover:text-ink"}`}>
              <Icon name="shuffle" size={13} />
            </button>
          )}
          <button type="button" onClick={() => (djMode ? djPrev() : seekTo(0))} disabled={!hasPlaylist && !app.track}
            aria-label={tr("Vorheriger Track")} className="p-1 text-mut hover:text-ink disabled:opacity-30">
            <Icon name="prev" size={14} />
          </button>
          <button type="button"
            onClick={() => (djMode ? djTogglePlay() : togglePlay())}
            disabled={!hasPlaylist && !app.track}
            aria-label={isPlaying ? tr("Pause") : tr("Abspielen")}
            className="w-8.5 h-8.5 rounded-full bg-amber text-[#1a1206] flex items-center justify-center hover:brightness-110 active:scale-95 transition disabled:opacity-30 shadow-[0_2px_10px_rgba(255,180,84,0.28)]">
            <Icon name={isPlaying ? "pause" : "play"} size={15} />
          </button>
          <button type="button" onClick={() => (djMode ? djNext() : undefined)} disabled={!djMode || !hasPlaylist}
            aria-label={tr("Nächster Track")} className="p-1 text-mut hover:text-ink disabled:opacity-30">
            <Icon name="next" size={14} />
          </button>
          {djMode && (
            <button type="button" onClick={cycleRepeat} title={`Wiederholen: ${app.dj.repeat === "all" ? "Alle" : app.dj.repeat === "one" ? "Einzelner Track" : tr("Aus")}`}
              className={`px-1.5 py-0.5 rounded text-[10px] num flex items-center gap-0.5 transition ${app.dj.repeat !== "off" ? "text-teal bg-panel3" : "text-dim hover:text-ink"}`}>
              <Icon name="repeat" size={12} />
              {app.dj.repeat === "one" && <span>1</span>}
            </button>
          )}
          {djMode && hasPlaylist && app.playlist.length > 1 && (
            <button type="button" onClick={djTriggerTransitionNow} disabled={app.dj.transitioning}
              className="ml-1 px-2 h-6 rounded border border-teal/50 bg-teal/14 text-teal text-[10.5px] font-medium hover:brightness-115 disabled:opacity-40 transition"
              title={tr("Sofort den gewählten DJ-Übergang zum nächsten Track starten")}> {tr("Übergang →")} </button>
          )}
        </div>

        {/* Suchbalken */}
        <div className="flex items-center gap-2">
          <span ref={posRef} className="num text-[10px] text-dim w-9 text-right">0:00</span>
          <div className="relative flex-1 h-2 bg-panel3 rounded-full cursor-pointer group"
            onPointerDown={(e) => {
              const dur = currentDur();
              if (dur <= 0) return;
              const r = e.currentTarget.getBoundingClientRect();
              const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
              if (djMode) djSeek(frac * dur); else seekTo(frac * dur);
            }}>
            <div ref={fillRef} className={`h-full rounded-full ${app.dj.transitioning ? "bg-teal" : "bg-amber"}`} style={{ width: "0%" }} />
          </div>
          <span ref={durRef} className="num text-[10px] text-dim w-9">0:00</span>
        </div>
      </div>

      {/* Rechte Werkzeuge */}
      <div className="flex items-center gap-2 ml-auto">
        {hasPlaylist && (
          <Tip title={tr("Live Auto-DJ")} short="Aktiv: Übergänge laufen automatisch vor Track-Ende." detail={tr("Deaktiviert: Tracks laufen normal nacheinander wie in einem Standard-Musikplayer.")}>
            <button type="button" onClick={() => djSetAutoDj(!app.dj.autoDj)}
              className={`num text-[10px] px-2 h-6 rounded border transition ${app.dj.autoDj ? "bg-teal/15 border-teal/60 text-teal font-semibold" : "bg-panel2 border-line text-dim hover:text-ink"}`}> {tr("AUTO-DJ")} </button>
          </Tip>
        )}

        {hasPlaylist && (
          <Term id="live_432" underline={false}>
            <button type="button" onClick={() => djSetLive432(!app.dj.liveTuneEnabled, app.mixConfig.targetA4Hz)}
              className={`num text-[10px] px-2 h-6 rounded border transition ${app.dj.liveTuneEnabled ? "bg-amber/18 border-amber text-amber font-semibold" : "bg-panel2 border-line text-mut hover:text-ink"}`}>
              {app.mixConfig.targetA4Hz.toFixed(0)} Hz
            </button>
          </Term>
        )}

        <Term id="sleep_timer" underline={false}>
          <select
            aria-label={tr("Sleep-Timer")}
            value={app.sleepTimerEndsAt ? "active" : "0"}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (!Number.isNaN(v)) setSleepTimer(v);
            }}
            className={`hidden xl:block num text-[10px] px-1.5 h-6 rounded border bg-panel2 ${app.sleepTimerEndsAt ? "border-teal text-teal" : "border-line text-dim"}`}>
            {app.sleepTimerEndsAt && (
              <option value="active">⏱ {Math.max(1, Math.ceil((app.sleepTimerEndsAt - Date.now()) / 60000))}m</option>
            )}
            <option value="0">{tr("Timer")}</option>
            <option value="15">15 min</option>
            <option value="30">30 min</option>
            <option value="45">45 min</option>
            <option value="60">60 min</option>
          </select>
        </Term>

        <Term id="mono_compat" underline={false}>
          <button type="button" onClick={() => setGlobalMono(!app.monoMonitor)}
            className={`num text-[10px] px-2 h-6 rounded border transition ${app.monoMonitor ? "bg-rd/18 border-rd text-rd font-semibold" : "bg-panel2 border-line text-mut hover:text-ink"}`}> {tr("MONO")} </button>
        </Term>

        <div className="hidden md:block">
          <StereoVuMeter />
        </div>

        <div className="hidden sm:flex items-center gap-1.5 w-24">
          <Icon name="volume" size={13} className="text-mut shrink-0" />
          <input type="range" className="fader" min={0} max={1} step={0.01} value={app.masterVolume}
            onChange={(e) => setGlobalVolume(parseFloat(e.target.value))} aria-label={tr("Master-Lautstärke")} />
        </div>
      </div>
    </div>
  );
}
