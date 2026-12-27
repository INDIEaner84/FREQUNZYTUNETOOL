/**
 * HOME – Retro-VST-Player (Design-Template der App-Startseite).
 *
 * Layout-Prinzip (Designauslage für Themes, siehe .vst-* in index.css):
 *  1. Hauptfenster = VST-Einheit: Metallpanel mit Schrauben, LCD-Display
 *     (Track · BPM · Tonart · Zeit + Fortschritt) und Transport-Knöpfen.
 *  2. Darunter zwei Spalten wie ein Media-Player: Playlist / „Queue to Tracks"
 *     links, „Musikbibliothek" rechts – beide direkt sichtbar.
 *  3. Kein Begrüßungs-Hero, keine Werbe-Knöpfe ("Musik hinzufügen",
 *     "Sofort losspielen") – Import läuft über das kleine "+" der Bibliothek
 *     oder Drag & Drop.
 * Workspace-Ebenen (MUSIK · CREATIVE · DJ MIX · PRO · JAM) bleiben im
 * globalen Header über diesem Hauptfenster.
 */
import { useMemo, useRef, useState } from "react";
import { buildUpNext, libraryStats } from "@/lib/audio/home";
import {
  addFilesToPlaylist, djNext, djPlayTrack, djPrev, djSetRepeat, djSetShuffle, djStop,
  djTogglePlay, fmtTimeShort, playQueue, setGlobalVolume, toggleHomeFavorite, useApp,
} from "@/lib/store";
import {
  buildTrackIntelligence, compatibilityFit, playlistFilter, playlistSort,
  PLAYLIST_SORT_LABELS, type EvidenceSource, type PlaylistSortMode,
} from "@/lib/trackRegistry";
import { usePlayhead } from "@/ui/transport";
import { CoverArt, MiniDisc } from "@/ui/CoverArt";
import { Icon } from "@/ui/components";
import { tr } from "@/i18n";
import { BpmCounter, TuningNeedle } from "@/ui/AnalogGauges";

/** Kleines Evidenz-Badge: Messung vs. Schätzung vs. Interpretation. */
function EvidenceBadge({ source, confidence, label }: {
  source: EvidenceSource; confidence: number | null; label?: string;
}) {
  const txt = source === "measured" ? "Messung" : source === "estimated" ? "Schätzung" : "Interpretation";
  const color = source === "measured" ? "var(--vst-grn)"
    : source === "estimated" ? "var(--vst-amber)" : "var(--color-dim)";
  return (
    <span className="num text-[9px] px-1 rounded border align-middle"
      style={{ color, borderColor: `${color}66` }}
      title={confidence != null ? `${txt} · Konfidenz ${Math.round(confidence * 100)} %` : txt}>
      {label ? `${label} · ` : ""}{txt}{confidence != null ? ` ${Math.round(confidence * 100)}%` : ""}
    </span>
  );
}

export default function Home() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const tracks = app.playlist;
  const time = usePlayhead(12);
  const [leftTab, setLeftTab] = useState<"playlist" | "queue">("playlist");

  /* Intelligente Playlist (Phase 2/8): Sortierung, Filter, Mehrfach-
   * auswahl und aufklappbare Details – Logik zentral aus der Track Registry. */
  const [sortMode, setSortMode] = useState<PlaylistSortMode>("manual");
  const [plQuery, setPlQuery] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleSelected = (id: string) =>
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const [libQuery, setLibQuery] = useState("");

  const dj = app.dj;
  const activeDeck = dj.activeDeck === "A" ? dj.deckA : dj.deckB;
  const current = tracks.find((t) => t.id === activeDeck.trackId) ?? null;
  const isPlaying = dj.playing;
  const heroTrack = current ?? tracks[0] ?? null;

  const upNext = useMemo(() => buildUpNext(tracks, heroTrack?.id ?? null, 14), [tracks, heroTrack?.id]);

  /* Sichtbare Playlist: Filter → Sortierung (Registry-Logik). Nach
   * activeDeck, weil die Kompatibilitätssortierung den aktiven Track braucht. */
  const visibleTracks = useMemo(() => {
    const filtered = playlistFilter(tracks, { query: plQuery, favoritesOnly: favOnly });
    return playlistSort(filtered, sortMode, activeDeck.trackId ?? null);
  }, [tracks, plQuery, favOnly, sortMode, activeDeck.trackId]);

  const selectedTracks = visibleTracks.filter((t) => selected.has(t.id));
  const stats = useMemo(() => libraryStats(tracks), [tracks]);

  const posSec = activeDeck.position;
  const duration = activeDeck.duration || heroTrack?.duration || 0;
  const posFrac = duration > 0 ? Math.min(1, posSec / duration) : 0;

  const filtered = useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter((t) =>
      `${t.name} ${t.artist ?? ""} ${t.keyName} ${t.keyMode} ${t.bpm}`.toLowerCase().includes(q),
    );
  }, [tracks, libQuery]);

  const cycleRepeat = () => djSetRepeat(dj.repeat === "off" ? "all" : dj.repeat === "all" ? "one" : "off");
  const playAt = (id: string) => {
    const idx = tracks.findIndex((t) => t.id === id);
    if (idx >= 0) djPlayTrack(idx);
  };

  return (
    <div className="max-w-[1460px] mx-auto px-3 sm:px-5 lg:px-6 pt-4 pb-10 page-enter">
      <input ref={fileRef} type="file" multiple accept=".wav,.wave,.flac,.mp3,.ogg,.oga,.m4a,audio/*" className="hidden"
        onChange={(e) => { if (e.target.files?.length) void addFilesToPlaylist(e.target.files); e.currentTarget.value = ""; }} />

      {/* ================= HAUPTFENSTER · VST-EINHEIT ================= */}
      <section className="vst-shell rounded-xl overflow-hidden">
        <div className="vst-topbar">
          <span className="vst-screw" />
          <span className="vst-brand">{tr("Muscal · Player Unit")}</span>
          <span className="ml-auto flex items-center gap-2">
            <span className={`vst-led ${isPlaying ? "on" : ""}`} title={isPlaying ? "Play" : "Pause"} />
            <span className={`vst-led amber ${dj.shuffle ? "on" : ""}`} title={tr("Shuffle")} />
            <span className="num text-[9px] uppercase tracking-[0.18em] text-mut">
              {dj.repeat === "off" ? "Rep off" : dj.repeat === "all" ? "Rep all" : "Rep 1"}
            </span>
            <span className="vst-screw" />
          </span>
        </div>

        <div className="p-3.5 sm:p-4 grid sm:grid-cols-[auto_1fr] gap-3.5 items-center">
          <div className="hidden sm:block">
            {heroTrack ? (
              <CoverArt track={heroTrack} size={92} spinning={isPlaying} rounded="rounded-md" />
            ) : (
              <div className="w-[92px] h-[92px] rounded-md border border-black/70 bg-black/45 flex items-center justify-center shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)]">
                <Icon name="disc" size={28} className="text-[color:var(--vst-lcd-dim)]" />
              </div>
            )}
          </div>

          {/* LCD-Display */}
          <div className="vst-lcd px-3.5 py-2.5 grid gap-1.5 min-w-0">
            <div className="flex items-baseline gap-3 relative z-10">
              <span className="text-[13px] sm:text-[15px] font-bold truncate">
                {heroTrack ? heroTrack.name.replace(/\.[^.]+$/, "") : tr("— keine musik —")}
              </span>
              <span className="ml-auto num text-[11px] shrink-0">
                {fmtTimeShort(posSec)} / {fmtTimeShort(duration)}
              </span>
            </div>
            <div className="num text-[10px] truncate vst-lcd-dim relative z-10">
              {heroTrack
                ? `${heroTrack.artist ?? "Lokal"} · ${heroTrack.bpm} BPM · ${heroTrack.keyName} ${heroTrack.keyMode} (${heroTrack.camelot.code}) · ${heroTrack.mood}`
                : tr("Dateien über + oder Drag & Drop importieren")}
            </div>
            <div className="vst-progress relative z-10">
              <div style={{ width: `${posFrac * 100}%` }} />
            </div>
          </div>
        </div>

        {/* Analoge Statusanzeigen – ausschließlich echte Track-Analysewerte
            (BPM aus MusicAnalysis, Cent-Abweichung aus TuningAnalysis) */}
        {app.track && (app.track.music || app.track.tuning) && (
          <div className="px-3.5 sm:px-4 pb-1 flex flex-wrap items-start gap-4">
            <BpmCounter bpm={app.track.music?.bpm ?? null} />
            <div className="w-[210px] max-w-full">
              <TuningNeedle cents={app.track.tuning?.offsetFrom440Cents ?? null} />
            </div>
            <span className="num text-[9.5px] text-dim max-w-[240px] leading-relaxed">
              Live aus der Track-Analyse – keine Schätzung, keine Deko-Werte.
            </span>
          </div>
        )}

        {/* Transport */}
        <div className="px-3.5 sm:px-4 pb-3.5 flex flex-wrap items-center gap-2.5">
          <button type="button" className="vst-tbtn" onClick={djPrev} aria-label={tr("Vorheriger Track")}>
            <Icon name="prev" size={15} />
          </button>
          <button type="button" className="vst-tbtn primary" onClick={djTogglePlay} aria-label={isPlaying ? tr("Pause") : tr("Abspielen")}>
            <Icon name={isPlaying ? "pause" : "play"} size={20} />
          </button>
          <button type="button" className="vst-tbtn" onClick={djNext} aria-label={tr("Nächster Track")}>
            <Icon name="next" size={15} />
          </button>
          <button type="button" className="vst-tbtn" onClick={djStop} aria-label={tr("Stopp")}>
            <Icon name="stop" size={13} />
          </button>

          <span className="w-px h-8 bg-black/50 mx-1 hidden sm:block" />

          <button type="button" className={`vst-tbtn ${dj.shuffle ? "on" : ""}`} onClick={() => djSetShuffle(!dj.shuffle)} aria-label={tr("Shuffle")}>
            <Icon name="shuffle" size={14} />
          </button>
          <button type="button" className={`vst-tbtn ${dj.repeat !== "off" ? "on" : ""}`} onClick={cycleRepeat} aria-label={tr("Repeat")}>
            <Icon name="repeat" size={14} />
          </button>
          {heroTrack && (
            <button type="button" className={`vst-tbtn ${heroTrack.favorite ? "on" : ""}`}
              onClick={() => toggleHomeFavorite(heroTrack.id)} aria-label={tr("Favorit")}>
              <Icon name="star" size={14} />
            </button>
          )}

          {/* Master-Volume als Fader */}
          <div className="ml-auto flex items-center gap-2.5">
            <Icon name="volume" size={14} className="text-mut" />
            <input type="range" min={0} max={1} step={0.01} value={app.masterVolume}
              onChange={(e) => setGlobalVolume(Number(e.target.value))}
              className="vst-fader" aria-label={tr("Master-Lautstärke")} />
            <span className="num text-[10px] text-mut w-8 text-right">{Math.round(app.masterVolume * 100)}%</span>
          </div>
        </div>
      </section>

      {/* ================= PLAYLIST / QUEUE  +  BIBLIOTHEK ================= */}
      <div className="grid lg:grid-cols-[1.05fr_1fr] gap-4 mt-4 items-start">
        {/* Linke Spalte: Playlist & Queue to Tracks */}
        <section className="vst-shell rounded-xl overflow-hidden">
          <div className="vst-topbar">
            <span className="vst-screw" />
            <button type="button" className={`vst-tab ${leftTab === "playlist" ? "on" : ""}`} onClick={() => setLeftTab("playlist")}> {tr("Playlist")} </button>
            <button type="button" className={`vst-tab ${leftTab === "queue" ? "on" : ""}`} onClick={() => setLeftTab("queue")}> {tr("Queue to Tracks")} </button>
            <span className="ml-auto num text-[10px] text-mut">
              {leftTab === "playlist"
                ? tr("{n} Titel", { n: tracks.length })
                : tr("{n} Vorschläge", { n: upNext.length })}
            </span>
            <span className="vst-screw" />
          </div>

          {/* Intelligent Playlist: Suche, Sortierung, Filter, Mehrfachauswahl */}
          <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-black/40">
            <input value={plQuery} onChange={(e) => setPlQuery(e.target.value)} placeholder={tr("Filtern…")}
              aria-label={tr("Playlist filtern")}
              className="h-6 px-1.5 w-20 sm:w-28 rounded border border-black/60 bg-bg text-[10.5px] text-ink placeholder:text-dim outline-none focus:border-amber/60" />
            <select value={sortMode} onChange={(e) => setSortMode(e.target.value as PlaylistSortMode)}
              aria-label={tr("Sortierung der Playlist")}
              className="h-6 rounded border border-black/60 bg-bg text-[10.5px] text-ink outline-none">
              {Object.entries(PLAYLIST_SORT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{tr(v)}</option>
              ))}
            </select>
            <button type="button" onClick={() => setFavOnly((v) => !v)}
              aria-pressed={favOnly} aria-label={tr("Nur Favoriten")}
              className={`vst-tbtn !w-6 !h-6 ${favOnly ? "!text-amber" : ""}`}>
              <Icon name="star" size={11} />
            </button>
            <span className="ml-auto num text-[9.5px] text-mut">{visibleTracks.length}/{tracks.length}</span>
          </div>

          {selected.size > 0 && (
            <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-black/40 num text-[10px]">
              <span className="text-amber">{selected.size} gewählt</span>
              <button type="button" className="vst-tbtn !h-6 !px-2 !text-[10px]"
                onClick={() => playQueue(selectedTracks.map((t) => t.id))}> {tr("▶ Queue")} </button>
              <button type="button" className="vst-tbtn !h-6 !px-2 !text-[10px]"
                onClick={() => { for (const t of selectedTracks) if (!t.favorite) toggleHomeFavorite(t.id); }}> {tr("★ Favorit")} </button>
              <button type="button" className="vst-tbtn !h-6 !px-2 !text-[10px] ml-auto"
                onClick={() => setSelected(new Set())}> {tr("Auswahl auf")} </button>
            </div>
          )}

          <div className="p-2 max-h-[430px] overflow-y-auto grid gap-0.5">
            {leftTab === "playlist" ? (
              visibleTracks.length === 0 ? (
                <p className="text-[12px] text-mut px-2 py-6 text-center">
                  {tracks.length === 0
                    ? tr("Playlist leer – starte Titel aus der Musikbibliothek.")
                    : tr("Kein Treffer für diesen Filter.")}
                </p>
              ) : (
                visibleTracks.map((t, i) => {
                  const playing = t.id === activeDeck.trackId;
                  const intel = buildTrackIntelligence(t, {
                    masterVersionCount: app.masterVersions.length > 0 && app.track?.name === t.name
                      ? app.masterVersions.length : 0,
                    keyConfidence: app.track?.name === t.name
                      ? app.track.music?.keyConfidence ?? null : null,
                  });
                  const compat = heroTrack && heroTrack.id !== t.id
                    ? compatibilityFit(heroTrack, t) : null;
                  return (
                    <div key={t.id}>
                      <div role="button" tabIndex={0}
                        onClick={() => playAt(t.id)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); playAt(t.id); } }}
                        className={`vst-row cursor-pointer ${playing ? "playing" : ""}`}>
                        <input type="checkbox" checked={selected.has(t.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelected(t.id)}
                          aria-label={`${t.name} auswählen`}
                          className="shrink-0 w-3.5 h-3.5 accent-[var(--vst-amber)] cursor-pointer" />
                        <span className="num text-[11px] w-6 text-right shrink-0" style={{ color: playing ? "var(--vst-amber)" : "var(--color-dim)" }}>
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <MiniDisc track={t} playing={playing && isPlaying} size={34} />
                        <div className="min-w-0 flex-1">
                          <div className={`text-[12.5px] font-medium truncate ${playing ? "text-amber" : "text-ink"}`}>
                            {t.name.replace(/\.[^.]+$/, "")}
                            {t.favorite && <Icon name="star" size={10} className="inline ml-1.5 text-amber" />}
                            {intel.mastering.status === "applied" && (
                              <span className="num text-[9px] ml-1.5 px-1 rounded text-[#091f1d]" style={{ background: "var(--vst-grn)" }}>{tr("M")}</span>
                            )}
                          </div>
                          <div className="num text-[10px] text-mut truncate">
                            {t.bpm} BPM · {t.camelot.code} · {t.keyName} {t.keyMode}
                            {compat && <span style={{ color: "var(--vst-lcd)" }}> · Fit {compat.fit}%</span>}
                          </div>
                        </div>
                        <span className="num text-[10.5px] text-dim shrink-0">{fmtTimeShort(t.duration)}</span>
                        <button type="button"
                          onClick={(e) => { e.stopPropagation(); setExpandedId(expandedId === t.id ? null : t.id); }}
                          aria-expanded={expandedId === t.id}
                          aria-label={`${t.name} Details`}
                          className="vst-tbtn !w-6 !h-6 shrink-0">
                          <Icon name="chevron" size={11} className={expandedId === t.id ? "rotate-90" : ""} />
                        </button>
                        <Icon name={playing && isPlaying ? "pause" : "play"} size={13}
                          className={`shrink-0 ${playing ? "text-amber" : "text-dim"}`} />
                      </div>

                      {/* Progressive Disclosure: Messwerte & Confidence erst auf Klick */}
                      {expandedId === t.id && (
                        <div className="mx-1 mb-1 mt-0.5 rounded-md border border-white/10 p-2 grid gap-1.5 text-[10.5px]"
                          style={{ background: "#0b0e13", color: "var(--vst-lcd-dim)" }}>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span> {tr("Analyse:")} <b style={{ color: "var(--vst-lcd)" }}>
                                {intel.analysis.status === "full" ? tr("vollständig") : intel.analysis.status === "partial" ? tr("teilweise") : tr("keine")}
                              </b>
                            </span>
                            <EvidenceBadge source="measured" confidence={intel.analysis.bpm?.confidence ?? null} label={tr("BPM")} />
                            <EvidenceBadge source={intel.analysis.key?.source ?? "measured"} confidence={intel.analysis.key?.confidence ?? null} label={tr("Tonart")} />
                          </div>
                          {intel.analysis.energy && (
                            <div className="flex items-center gap-2">
                              <span className="w-14 shrink-0">{tr("Energie")}</span>
                              <div className="flex-1 h-1.5 rounded-full bg-panel3 overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${Math.round(intel.analysis.energy.value * 100)}%`, background: "var(--vst-amber)" }} />
                              </div>
                              <span className="num">{Math.round(intel.analysis.energy.value * 100)} %</span>
                              <EvidenceBadge source="measured" confidence={intel.analysis.energy.confidence} label={tr("Messung")} />
                            </div>
                          )}
                          {intel.analysis.mood && (
                            <div className="flex items-center gap-2">
                              <span className="w-14 shrink-0">{tr("Charakter")}</span>
                              <span className="text-ink">{intel.analysis.mood.value}</span>
                              <EvidenceBadge source="interpreted" confidence={intel.analysis.mood.confidence} label={tr("Interpretation")} />
                            </div>
                          )}
                          <div className="flex flex-wrap gap-x-3 gap-y-1 num">
                            {intel.analysis.loudnessLufs && (
                              <span>Lautheit {intel.analysis.loudnessLufs.value.toFixed(1)} LUFS <EvidenceBadge source="measured" confidence={1} label={tr("R128")} /></span>
                            )}
                            {intel.analysis.tuningA4 && (
                              <span>Stimmung {intel.analysis.tuningA4.value.toFixed(1)} Hz
                                {intel.analysis.tuningA4.confidence != null && <> · Konf. {Math.round(intel.analysis.tuningA4.confidence * 100)} %</>}
                                <EvidenceBadge source="measured" confidence={intel.analysis.tuningA4.confidence} label={tr("Autokorr.")} />
                              </span>
                            )}
                          </div>
                          {intel.analysis.vocal && (
                            <div className="num">
                              Vokal-Anteil ≈ {Math.round(intel.analysis.vocal.value * 100)} %
                              <EvidenceBadge source="estimated" confidence={intel.analysis.vocal.confidence} label={tr("Schätzung")} />
                            </div>
                          )}
                          <div className="flex flex-wrap gap-x-3 gap-y-1 num border-t border-white/10 pt-1.5">
                            <span>Wiedergabe: {intel.playback.playCount}×</span>
                            <span>Master: {intel.mastering.status === "applied" ? `${intel.mastering.versionCount} Version(en) (Studio)` : "—"}</span>
                            {compat && <span style={{ color: "var(--vst-lcd)" }}>{compat.why}</span>}
                          </div>
                          {(t.tags?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {t.tags!.map((tag) => (
                                <span key={tag} className="num text-[9px] px-1.5 py-0.5 rounded-full border border-white/15">{tag}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )
            ) : heroTrack ? (
              upNext.map(({ track: t, fit, why }) => (
                <div key={t.id} role="button" tabIndex={0}
                  onClick={() => playAt(t.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); playAt(t.id); } }}
                  className="vst-row cursor-pointer">
                  <MiniDisc track={t} playing={false} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-medium text-ink truncate">{t.name.replace(/\.[^.]+$/, "")}</div>
                    <div className="text-[10px] text-mut truncate">{why}</div>
                  </div>
                  <div className="w-11 h-1.5 rounded-full bg-panel3 overflow-hidden shrink-0" title={`Kompatibilität ${fit} %`}>
                    <div className={`h-full rounded-full ${fit >= 70 ? "bg-grn" : fit >= 45 ? "bg-amber" : "bg-rd"}`} style={{ width: `${fit}%` }} />
                  </div>
                  <span className="num text-[10px] text-dim w-7 text-right shrink-0">{fit} %</span>
                </div>
              ))
            ) : (
              <p className="text-[12px] text-mut px-2 py-6 text-center"> {tr("Spiele zuerst einen Track – danach erscheinen hier passende Vorschläge (Camelot & BPM).")} </p>
            )}
          </div>
        </section>

        {/* Rechte Spalte: Musikbibliothek */}
        <section className="vst-shell rounded-xl overflow-hidden">
          <div className="vst-topbar">
            <span className="vst-screw" />
            <span className="vst-brand">{tr("Musikbibliothek")}</span>
            <input value={libQuery} onChange={(e) => setLibQuery(e.target.value)} placeholder={tr("Suchen…")}
              aria-label={tr("Bibliothek durchsuchen")}
              className="ml-auto h-7 px-2 w-28 sm:w-40 rounded border border-black/60 bg-bg text-[11.5px] text-ink placeholder:text-dim outline-none focus:border-amber/60" />
            <button type="button" onClick={() => fileRef.current?.click()}
              className="vst-tbtn !w-7 !h-7" title={tr("Musik hinzufügen")} aria-label={tr("Musik hinzufügen")}>
              <Icon name="plus" size={13} />
            </button>
            <span className="vst-screw" />
          </div>

          <div className="px-3 py-1.5 num text-[10px] border-b border-black/40"
            style={{ color: "var(--vst-lcd-dim)" }}>
            {tr("{n} Titel · {min} Min · Ø {bpm} BPM · Ø Energie {e} %", {
              n: stats.count, min: stats.minutes,
              bpm: Math.round(stats.avgBpm), e: Math.round(stats.avgEnergy * 100),
            })}
          </div>

          <div className="p-2 max-h-[430px] overflow-y-auto grid gap-0.5">
            {filtered.length === 0 ? (
              <p className="text-[12px] text-mut px-2 py-6 text-center">
                {tracks.length === 0
                  ? tr("Noch keine Musik – über das + hinzufügen oder Dateien hierher ziehen.")
                  : tr("Kein Treffer.")}
              </p>
            ) : (
              filtered.map((t) => {
                const playing = t.id === activeDeck.trackId;
                return (
                  <div key={t.id} role="button" tabIndex={0}
                    onClick={() => playAt(t.id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); playAt(t.id); } }}
                    className={`vst-row cursor-pointer ${playing ? "playing" : ""}`}>
                    <MiniDisc track={t} playing={playing && isPlaying} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className={`text-[12.5px] font-medium truncate ${playing ? "text-amber" : "text-ink"}`}>
                        {t.name.replace(/\.[^.]+$/, "")}
                        {t.favorite && <Icon name="star" size={10} className="inline ml-1.5 text-amber" />}
                      </div>
                      <div className="num text-[10px] text-mut truncate">
                        {t.artist ?? "Lokal"} · {t.bpm} BPM · {t.keyName} {t.keyMode} ({t.camelot.code})
                      </div>
                    </div>
                    <span className="num text-[10.5px] text-dim shrink-0">{fmtTimeShort(t.duration)}</span>
                    <Icon name={playing && isPlaying ? "pause" : "play"} size={13}
                      className={`shrink-0 ${playing ? "text-amber" : "text-dim"}`} />
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <div className="hidden">{time}</div>
    </div>
  );
}
