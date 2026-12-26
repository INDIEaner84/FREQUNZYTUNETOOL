/** Wiedergabe-Transport mit lautheitsangepasstem A/B-Vergleich. */
import { useEffect, useState } from "react";
import { fmtTime, player, setMatchLoudness, setVariant, stopPlayback, togglePlay, useApp } from "@/lib/store";
import type { VariantId } from "@/lib/audio/render";
import { Icon, Led, Segmented } from "./components";
import { Term } from "./tooltip";
import { tr } from "@/i18n";

/** rAF-Loop für flüssige Playhead-/Zeitanzeigen (~12 fps reicht für Zahlen). */
export function usePlayhead(fps = 12): number {
  const [, force] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last >= 1000 / fps) { last = t; force((x) => x + 1); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [fps]);
  return player.currentTime();
}

export function Transport({ compact = false }: { compact?: boolean }) {
  const app = useApp();
  const t = usePlayhead();
  const dur = player.duration();
  const variants: { id: VariantId; label: string; hint?: string }[] = [{ id: "original", label: "Original" }];
  if (app.master) variants.push({ id: "master", label: "Master" });
  if (app.reference) variants.push({ id: "reference", label: "Referenz" });
  const trim = player.trimDb(app.variant);

  return (
    <div className="flex flex-wrap items-center gap-3 px-3 py-2 bg-panel2 border-t border-line">
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={togglePlay} disabled={!app.track}
          aria-label={app.playing ? tr("Pause") : tr("Wiedergabe")}
          className="w-9 h-9 rounded-full bg-amber text-[#1a1206] flex items-center justify-center hover:brightness-110 active:scale-95 transition disabled:opacity-30 disabled:pointer-events-none shadow-[0_2px_12px_rgba(255,180,84,0.3)]">
          <Icon name={app.playing ? "pause" : "play"} size={17} />
        </button>
        <button type="button" onClick={stopPlayback} disabled={!app.track} aria-label={tr("Stopp")}
          className="w-8 h-8 rounded-full border border-line2 text-mut hover:text-ink hover:bg-panel3 flex items-center justify-center transition disabled:opacity-30">
          <Icon name="stop" size={13} />
        </button>
        <span className="num text-[13px] text-ink ml-1 tabular-nums">
          {fmtTime(t)} <span className="text-dim">/ {fmtTime(dur)}</span>
        </span>
      </div>
      <div className="flex items-center gap-2 ml-auto">
        <Segmented small options={variants.map((v) => ({ id: v.id, label: v.label }))}
          value={app.variant} onChange={(v) => setVariant(v)} />
        {!compact && (
          <label className="flex items-center gap-1.5 text-[11px] text-mut cursor-pointer select-none">
            <Led on={app.matchLoudness} color="amber" />
            <button type="button" onClick={() => setMatchLoudness(!app.matchLoudness)} className="hover:text-ink transition">
              <Term id="loudness_match">{tr("Loudness-Match")}</Term>
            </button>
            {app.matchLoudness && app.variant !== "original" && (
              <span className={`num text-[10px] px-1 rounded ${trim >= 0 ? "text-grn" : "text-amber"}`}>
                {trim >= 0 ? "+" : ""}{trim.toFixed(1)} dB
              </span>
            )}
          </label>
        )}
      </div>
    </div>
  );
}
