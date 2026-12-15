/**
 * HOME – moderne Musik-App-Startseite.
 * Alles basiert auf echten, lokal analysierten Bibliotheksdaten:
 * Begrüßung, Hero-Player (rotierendes generatives Cover), personalisierte Auto-Mixes,
 * „Weiter hören“ aus echter Wiedergabehistorie, Bibliotheksraster, „Als Nächstes“
 * (Camelot/BPM-Kompatibilität) und echte Bibliotheksstatistiken.
 */
import { useMemo, useRef } from "react";
import type { PlaylistTrack } from "@/lib/audio/djmix";
import { buildAutoMixes, buildContinueListening, buildUpNext, greetingForHour, libraryStats } from "@/lib/audio/home";
import {
  addFilesToPlaylist, djPlayTrack, djTogglePlay, fmtTimeShort, playQueue, startInstantDemoPlayback,
  toggleHomeFavorite, useApp,
} from "@/lib/store";
import { usePlayhead } from "@/ui/transport";
import { CoverArt, MiniDisc } from "@/ui/CoverArt";
import { Icon } from "@/ui/components";
import { Term } from "@/ui/tooltip";

const ACCENT: Record<string, string> = {
  amber: "from-amber/28 to-transparent border-amber/40",
  teal: "from-teal/28 to-transparent border-teal/40",
  blue: "from-blu/28 to-transparent border-blu/40",
  grn: "from-grn/28 to-transparent border-grn/40",
  rose: "from-rd/24 to-transparent border-rd/40",
};

function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-2.5">
      <div>
        <h2 className="font-display font-bold text-[17px] tracking-tight text-ink leading-tight">{title}</h2>
        {sub && <p className="text-[11.5px] text-mut mt-0.5">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export default function Home() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const tracks = app.playlist;
  const time = usePlayhead(12);
  const hour = new Date().getHours();

  const dj = app.dj;
  const activeDeck = dj.activeDeck === "A" ? dj.deckA : dj.deckB;
  const current = tracks.find((t) => t.id === activeDeck.trackId) ?? tracks.find((t) => t.id === dj.deckA.trackId) ?? tracks.find((t) => t.id === dj.deckB.trackId) ?? null;
  const isPlaying = dj.playing;
  const heroTrack: PlaylistTrack | null = current ?? tracks[0] ?? null;

  const mixes = useMemo(() => buildAutoMixes(tracks), [tracks]);
  const continueList = useMemo(() => buildContinueListening(tracks, 8), [tracks]);
  const upNext = useMemo(() => buildUpNext(tracks, heroTrack?.id ?? null, 5), [tracks, heroTrack?.id]);
  const stats = useMemo(() => libraryStats(tracks), [tracks]);

  const posSec = activeDeck.position;
  const posFrac = activeDeck.duration > 0 ? Math.min(1, posSec / activeDeck.duration) : 0;

  return (
    <div className="max-w-[1460px] mx-auto px-3 sm:px-5 lg:px-6 pt-4 pb-10 page-enter">
      <input ref={fileRef} type="file" multiple accept=".wav,.wave,.flac,.mp3,.ogg,.oga,.m4a,audio/*" className="hidden"
        onChange={(e) => { if (e.target.files?.length) void addFilesToPlaylist(e.target.files); e.currentTarget.value = ""; }} />

      {/* Begrüßung */}
      <div className="flex items-end justify-between gap-3 flex-wrap mb-5">
        <div>
          <div className="text-[10.5px] uppercase tracking-[0.28em] text-dim font-display font-semibold">
            {greetingForHour(hour)} · {["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date().getDay()]}, {new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "short" })}
          </div>
          <h1 className="font-display font-extrabold text-[26px] sm:text-[34px] leading-[1.05] tracking-tight text-ink mt-1">
            {tracks.length === 0 ? "Dein Studio ist bereit." : <>Bereit für <span className="bg-gradient-to-r from-amber via-teal to-blu bg-clip-text text-transparent">Musik</span>?</>}
          </h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-line2 bg-panel2 text-ink text-[12.5px] font-medium hover:border-amber hover:-translate-y-px transition-all">
            <Icon name="upload" size={14} /> Musik hinzufügen
          </button>
          {tracks.length === 0 && (
            <button type="button" onClick={() => void startInstantDemoPlayback()}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-gradient-to-b from-amber to-amber2 text-[#1a1206] text-[12.5px] font-bold hover:brightness-110 hover:-translate-y-px transition-all shadow-[0_4px_20px_-6px_var(--color-amber)]">
              <Icon name="play" size={14} /> Sofort losspielen
            </button>
          )}
        </div>
      </div>

      {tracks.length === 0 ? (
        <EmptyHome onPick={() => fileRef.current?.click()} onDemo={() => void startInstantDemoPlayback()} />
      ) : (
        <div className="grid gap-8">
          {/* HERO */}
          <section className="relative rounded-2xl border border-line bg-panel/85 backdrop-blur-sm overflow-hidden">
            <div className="absolute inset-0 pointer-events-none opacity-60"
              style={{ background: heroTrack ? coverGlow(heroTrack) : undefined }} />
            <div className="relative grid lg:grid-cols-[auto_1fr] gap-6 p-5 sm:p-7 items-center">
              {heroTrack && (
                <CoverArt track={heroTrack} size={220} spinning={isPlaying} className="mx-auto lg:mx-0" rounded="rounded-2xl" />
              )}
              <div className="min-w-0 text-center lg:text-left">
                <div className="text-[10px] uppercase tracking-[0.22em] text-teal font-display font-semibold">
                  {isPlaying ? "Wird gerade gespielt" : current ? "Zuletzt im Deck" : "Bereit zum Start"}
                </div>
                <h2 className="font-display font-bold text-[24px] sm:text-[30px] tracking-tight text-ink mt-1.5 truncate">{heroTrack?.name?.replace(/\.[^.]+$/, "")}</h2>
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-3 gap-y-1 mt-2 text-[12px] text-mut">
                  <span>{heroTrack?.artist ?? "Lokal"}</span>
                  <span className="text-dim">·</span>
                  <span className="num">{heroTrack?.bpm} BPM</span>
                  <span className="text-dim">·</span>
                  <span className="text-teal">{heroTrack?.keyName} {heroTrack?.keyMode} ({heroTrack?.camelot.code})</span>
                  <span className="text-dim">·</span>
                  <span>{heroTrack?.mood}</span>
                  <span className="text-dim">·</span>
                  <span className="num">{fmtTimeShort(heroTrack?.duration ?? 0)}</span>
                </div>

                {/* Fortschritt (echte Position) */}
                <div className="mt-4 max-w-xl mx-auto lg:mx-0">
                  <div className="h-1.5 rounded-full bg-panel3 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-amber to-teal transition-[width] duration-150" style={{ width: `${posFrac * 100}%` }} />
                  </div>
                  <div className="flex justify-between num text-[10px] text-dim mt-1">
                    <span>{fmtTimeShort(posSec)}</span>
                    <span>{fmtTimeShort(activeDeck.duration || heroTrack?.duration || 0)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 mt-5">
                  <button type="button" onClick={() => (isPlaying ? djTogglePlay() : playQueue(tracks.map((t) => t.id), heroTrack ? Math.max(0, tracks.findIndex((t) => t.id === heroTrack.id)) : 0))}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-gradient-to-b from-amber to-amber2 text-[#1a1206] text-[13.5px] font-bold hover:brightness-110 active:scale-[0.98] transition-all shadow-[0_6px_24px_-8px_var(--color-amber)]">
                    <Icon name={isPlaying ? "pause" : "play"} size={16} /> {isPlaying ? "Pause" : "Abspielen"}
                  </button>
                  {current && (
                    <button type="button" onClick={() => void startInstantDemoPlayback()}
                      className="inline-flex items-center gap-2 h-11 px-5 rounded-full border border-line2 bg-panel2/80 text-ink text-[13px] font-medium hover:border-teal hover:text-teal transition-all">
                      <Icon name="shuffle" size={14} /> Zufall
                    </button>
                  )}
                  {heroTrack && (
                    <button type="button" onClick={() => toggleHomeFavorite(heroTrack.id)} aria-label="Favorit umschalten"
                      className={`w-11 h-11 rounded-full border flex items-center justify-center transition-all ${heroTrack.favorite ? "border-amber text-amber bg-amber/15" : "border-line2 bg-panel2/80 text-mut hover:text-amber"}`}>
                      <Icon name="star" size={16} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* AUTO-MIXES */}
          {mixes.length > 0 && (
            <section>
              <SectionTitle title="Für dich erstellt" sub="Auto-Mixes aus deinen echten Track-Analysen – Energie, Tonart, Klangfarbe" />
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {mixes.map((mix) => {
                  const first = tracks.find((t) => t.id === mix.trackIds[0]);
                  const second = tracks.find((t) => t.id === mix.trackIds[1]);
                  return (
                    <Term key={mix.id} id="dramaturgy" underline={false} className="w-full">
                      <button type="button" onClick={() => playQueue(mix.trackIds)}
                        className="group relative w-full aspect-square rounded-xl border bg-gradient-to-br to-panel2 overflow-hidden text-left transition-all hover:-translate-y-1 hover:shadow-[0_16px_36px_-14px_rgba(0,0,0,0.8)]"
                        title={mix.reason}>
                        <div className={`absolute inset-0 bg-gradient-to-br ${ACCENT[mix.accent]}`} />
                        {first && second && (
                          <div className="absolute inset-0 p-3">
                            <div className="absolute right-3 top-3 w-[46%] aspect-square rounded-lg rotate-6 opacity-80 shadow-lg">
                              <CoverArt track={second} size={120} rounded="rounded-lg" className="!w-full !h-full" />
                            </div>
                            <div className="absolute left-3 top-3 w-[56%] aspect-square rounded-lg -rotate-3 shadow-xl">
                              <CoverArt track={first} size={160} rounded="rounded-lg" className="!w-full !h-full" />
                            </div>
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/75 via-black/35 to-transparent">
                          <div className="font-display font-bold text-[13px] text-white leading-tight drop-shadow">{mix.title}</div>
                          <div className="text-[10.5px] text-white/75 mt-0.5 num">{mix.subtitle}</div>
                        </div>
                        <span className="absolute right-3 bottom-3 w-9 h-9 rounded-full bg-amber text-[#1a1206] flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all shadow-lg">
                          <Icon name="play" size={14} />
                        </span>
                      </button>
                    </Term>
                  );
                })}
              </div>
            </section>
          )}

          {/* WEITER HÖREN + ALS NÄCHSTES */}
          <div className="grid lg:grid-cols-[1.35fr_1fr] gap-8">
            <section>
              <SectionTitle title="Weiter hören" sub="Zuletzt gespielt zuerst, danach neue Empfehlungen" />
              <ul className="grid gap-1">
                {continueList.map((t, i) => {
                  const playing = t.id === activeDeck.trackId && isPlaying;
                  return (
                    <li key={t.id}>
                      <button type="button" onClick={() => djPlayTrack(tracks.findIndex((x) => x.id === t.id))}
                        className={`group w-full flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors ${playing ? "bg-amber/12" : "hover:bg-panel2"}`}>
                        <span className="num text-[11px] text-dim w-5 text-right shrink-0">{i + 1}</span>
                        <MiniDisc track={t} playing={playing} size={40} />
                        <div className="min-w-0 flex-1">
                          <div className={`text-[13px] font-medium truncate ${playing ? "text-amber" : "text-ink"}`}>{t.name.replace(/\.[^.]+$/, "")}</div>
                          <div className="num text-[10.5px] text-mut truncate">{t.artist ?? "Lokal"} · {t.bpm} BPM · {t.keyName} {t.keyMode}</div>
                        </div>
                        {t.playCount ? <span className="num text-[10px] text-dim hidden sm:inline">{t.playCount}× gehört</span> : <span className="text-[10px] text-teal hidden sm:inline">Neu</span>}
                        <span className="num text-[10.5px] text-dim">{fmtTimeShort(t.duration)}</span>
                        <Icon name={playing ? "pause" : "play"} size={14} className={`shrink-0 ${playing ? "text-amber" : "text-dim group-hover:text-ink"}`} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {heroTrack && (
              <section>
                <SectionTitle title="Als Nächstes" sub="Passend zum aktuellen Track (Camelot & BPM)" />
                <ul className="grid gap-1">
                  {upNext.map(({ track: t, fit, why }) => (
                    <li key={t.id}>
                      <Term id="camelot" underline={false} className="w-full">
                        <button type="button" onClick={() => djPlayTrack(tracks.findIndex((x) => x.id === t.id))}
                          className="group w-full flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-panel2 transition-colors text-left">
                          <MiniDisc track={t} playing={false} size={36} />
                          <div className="min-w-0 flex-1">
                            <div className="text-[12.5px] font-medium text-ink truncate">{t.name.replace(/\.[^.]+$/, "")}</div>
                            <div className="text-[10.5px] text-mut truncate">{why}</div>
                          </div>
                          <div className="w-11 h-1.5 rounded-full bg-panel3 overflow-hidden shrink-0" title={`Kompatibilität ${fit} %`}>
                            <div className={`h-full rounded-full ${fit >= 70 ? "bg-grn" : fit >= 45 ? "bg-amber" : "bg-rd"}`} style={{ width: `${fit}%` }} />
                          </div>
                          <span className="num text-[10px] text-dim w-7 text-right shrink-0">{fit} %</span>
                        </button>
                      </Term>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* BIBLIOTHEK */}
          <section>
            <SectionTitle title="Deine Bibliothek" sub={`${stats.count} Tracks · ${stats.minutes} Min · Ø ${Math.round(stats.avgBpm)} BPM · Ø Energie ${Math.round(stats.avgEnergy * 100)} % · ${Math.round(stats.minorShare * 100)} % Moll`}
              action={<span className="text-[10.5px] text-dim hidden sm:inline">Klick startet die Wiedergabe</span>} />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {tracks.map((t) => {
                const playing = t.id === activeDeck.trackId && isPlaying;
                return (
                  <button key={t.id} type="button" onClick={() => djPlayTrack(tracks.findIndex((x) => x.id === t.id))}
                    className={`group relative text-left rounded-xl border p-2.5 transition-all hover:-translate-y-1 hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.8)] ${playing ? "border-amber bg-amber/10" : "border-line bg-panel/80 hover:border-line2"}`}>
                    <CoverArt track={t} size={150} spinning={playing} rounded="rounded-lg" className="!w-full !h-auto aspect-square" />
                    <div className="mt-2 min-w-0">
                      <div className={`text-[12px] font-semibold truncate ${playing ? "text-amber" : "text-ink"}`}>{t.name.replace(/\.[^.]+$/, "")}</div>
                      <div className="num text-[10px] text-mut truncate">{t.artist ?? "Lokal"} · {t.bpm} BPM</div>
                    </div>
                    <span className={`absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center shadow-lg transition-all ${playing ? "bg-amber text-[#1a1206] opacity-100" : "bg-black/60 text-white opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0"}`}>
                      <Icon name={playing ? "pause" : "play"} size={13} />
                    </span>
                    {t.favorite && <Icon name="star" size={12} className="absolute top-4 left-4 text-amber" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* STATS-Leiste */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatTile label="Tracks" value={`${stats.count}`} icon="disc" />
            <StatTile label="Spieldauer" value={`${stats.minutes}`} unit="Min" icon="wave" />
            <StatTile label="Ø Tempo" value={`${Math.round(stats.avgBpm)}`} unit="BPM" icon="activity" />
            <StatTile label="Moll-Anteil" value={`${Math.round(stats.minorShare * 100)}`} unit="%" icon="note" />
          </section>
        </div>
      )}
      <div className="hidden">{time}</div>
    </div>
  );
}

function coverGlow(t: PlaylistTrack): string {
  const bright = t.brightness ?? 0.5;
  const minor = t.keyMode === "Moll";
  const hue = minor ? 190 + bright * 50 : 30 + (1 - bright) * 30;
  return `radial-gradient(700px 360px at 20% 10%, hsla(${Math.round(hue)} 70% 45% / 0.22), transparent 65%), radial-gradient(600px 320px at 90% 90%, hsla(${(Math.round(hue) + 60) % 360} 60% 40% / 0.16), transparent 65%)`;
}

function StatTile({ label, value, unit, icon }: { label: string; value: string; unit?: string; icon: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel/85 px-3.5 py-3 flex items-center gap-3">
      <div className="w-9 h-9 rounded-lg bg-panel3 flex items-center justify-center text-teal shrink-0"><Icon name={icon} size={16} /></div>
      <div>
        <div className="text-[10px] uppercase tracking-wider text-dim">{label}</div>
        <div className="num text-[17px] font-bold text-ink leading-tight">{value}{unit && <span className="text-[10.5px] text-mut ml-1 font-normal">{unit}</span>}</div>
      </div>
    </div>
  );
}

function EmptyHome({ onPick, onDemo }: { onPick: () => void; onDemo: () => void }) {
  return (
    <div className="relative rounded-2xl border border-dashed border-line2 bg-panel/60 p-8 sm:p-12 text-center overflow-hidden">
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: "radial-gradient(600px 300px at 50% 0%, rgba(255,180,84,0.10), transparent 70%)" }} />
      <div className="relative">
        <div className="mx-auto w-20 h-20 rounded-full bg-gradient-to-br from-amber to-teal p-[3px] pulse-ring">
          <div className="w-full h-full rounded-full bg-bg flex items-center justify-center text-amber"><Icon name="disc" size={30} /></div>
        </div>
        <h2 className="font-display font-bold text-[22px] text-ink mt-5">Musik hören in Sekunden</h2>
        <p className="text-mut text-[13px] mt-1.5 max-w-md mx-auto leading-relaxed">
          Ziehe deinen Musikordner hierher oder starte das Demo-Set – MUSCAL analysiert BPM, Tonart, Energie und Klangfarbe lokal und baut daraus deine personalisierten Mixes.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 mt-6">
          <button type="button" onClick={onPick} className="inline-flex items-center gap-2 h-10 px-5 rounded-full border border-line2 bg-panel2 text-ink text-[12.5px] font-medium hover:border-amber transition-all">
            <Icon name="upload" size={14} /> Musik-Ordner wählen
          </button>
          <button type="button" onClick={onDemo} className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-gradient-to-b from-amber to-amber2 text-[#1a1206] text-[12.5px] font-bold hover:brightness-110 transition-all shadow-[0_6px_20px_-8px_var(--color-amber)]">
            <Icon name="play" size={14} /> Demo-Set sofort abspielen
          </button>
        </div>
        <div className="flex flex-wrap justify-center gap-4 mt-7 text-[11px] text-dim">
          <span className="flex items-center gap-1.5"><Icon name="check" size={12} className="text-grn" /> 100 % lokal</span>
          <span className="flex items-center gap-1.5"><Icon name="check" size={12} className="text-grn" /> ohne KI</span>
          <span className="flex items-center gap-1.5"><Icon name="check" size={12} className="text-grn" /> offline-fähig</span>
        </div>
      </div>
    </div>
  );
}
