/**
 * Einstiegs-Assistent „Was möchtest du machen?“
 * Richtet MUSCAL mit einem Klick auf das Ziel des Nutzers aus, ohne Daten oder Wiedergabe zu verlieren.
 */
import {
  addDemoSetToPlaylist, loadDemoTrack, setExperienceMode, setPage,
  setPartyLevel, setShowWelcomeAssistant, useApp,
} from "@/lib/store";
import { Btn, Icon } from "./components";
import { tr } from "@/i18n";

const INTENTS: {
  title: string;
  desc: string;
  icon: string;
  accent: string;
  action: () => void;
}[] = [
  {
    title: tr("Ich möchte Musik hören"),
    desc: tr("Aufgeräumter Party Mode (Easy), Klang-Szenen, 432 Hz & entspannte Wiedergabe."),
    icon: "headphones",
    accent: "text-amber border-amber2/50 hover:border-amber",
    action: () => { setExperienceMode("party"); setPartyLevel("easy"); setShowWelcomeAssistant(false); },
  },
  {
    title: tr("Ich möchte ein DJ-Set erstellen"),
    desc: tr("DJ Mode mit Mix-Dramaturgie, Mix-Persönlichkeiten, erklärbaren Übergängen & WAV-Export."),
    icon: "shuffle",
    accent: "text-teal border-teal/40 hover:border-teal",
    action: () => { setExperienceMode("dj"); setShowWelcomeAssistant(false); },
  },
  {
    title: tr("Playlist automatisch mixen"),
    desc: tr("Zwei Decks, Live Auto-DJ, Beat-Sync, EQ-Drehregler & Zufalls-Übergänge."),
    icon: "disc",
    accent: "text-amber border-amber2/50 hover:border-amber",
    action: () => { setExperienceMode("party"); setPartyLevel("dj"); setShowWelcomeAssistant(false); },
  },
  {
    title: tr("Eigene Musik & Loops erzeugen"),
    desc: tr("Creative Mode mit 4-Slot Loop Station, Keyboard, Akkord-Pads & Frequency Playground."),
    icon: "brain",
    accent: "text-teal border-teal/40 hover:border-teal",
    action: () => { setExperienceMode("pro"); setPage("creative"); setShowWelcomeAssistant(false); },
  },
  {
    title: tr("Einen Track mastern"),
    desc: tr("Studio / Pro mit Spotify-, SoundCloud- & Club-Profilen, 432-Hz-Tuning, A/B & QA."),
    icon: "sliders",
    accent: "text-blu border-blu/40 hover:border-blu",
    action: () => { setExperienceMode("pro"); setPage("studio"); setShowWelcomeAssistant(false); },
  },
  {
    title: tr("Rhythmus & Gehör trainieren"),
    desc: tr("Metronom-Tap-Trainer (ms-genau) & Musical Challenge (Call-and-Response, 1–4 Spieler)."),
    icon: "note",
    accent: "text-grn border-grn/40 hover:border-grn",
    action: () => { setExperienceMode("creative"); setShowWelcomeAssistant(false); },
  },
];

export function WelcomeAssistantModal() {
  const app = useApp();
  if (!app.showWelcomeAssistant) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog" aria-modal="true" aria-label={tr("Was möchtest du machen?")}>
      <div className="w-full max-w-2xl rounded-xl border border-line2 bg-panel shadow-2xl shadow-black/70 overflow-hidden toast-in">
        <header className="flex items-center justify-between px-5 h-12 border-b border-line bg-panel2">
          <div>
            <h2 className="font-display font-bold text-[15px] text-ink tracking-tight">{tr("Was möchtest du machen?")}</h2>
          </div>
          <button type="button" onClick={() => setShowWelcomeAssistant(false)} className="text-mut hover:text-ink p-1" aria-label={tr("Schließen")}>
            <Icon name="x" size={16} />
          </button>
        </header>
        <div className="p-5 grid gap-4">
          <p className="text-[12px] text-mut leading-relaxed"> {tr("Alle Ansichten teilen sich")} <strong className="text-ink">{tr("dieselbe Musikbibliothek, dieselbe Audio-Engine und denselben Player")}</strong> {tr("– 100 % lokal, deterministisch und ohne KI. Du kannst jederzeit oben umschalten, ohne die Musik zu unterbrechen.")} </p>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {INTENTS.map((item) => (
              <button key={item.title} type="button" onClick={item.action}
                className={`text-left rounded-lg border bg-panel2/80 hover:bg-panel3/80 p-3.5 transition-all flex items-start gap-3 ${item.accent}`}>
                <div className="w-9 h-9 rounded-lg bg-bg border border-line flex items-center justify-center shrink-0">
                  <Icon name={item.icon} size={17} />
                </div>
                <div>
                  <div className="font-display font-semibold text-[13px] text-ink">{item.title}</div>
                  <div className="text-[11px] text-mut mt-0.5 leading-snug">{item.desc}</div>
                </div>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line">
            <span className="text-[11px] text-dim mr-1">{tr("Direkt testen ohne eigene Datei:")}</span>
            <Btn kind="blue" onClick={() => { void addDemoSetToPlaylist(); setExperienceMode("dj"); setShowWelcomeAssistant(false); }}>
              <Icon name="zap" size={12} /> {tr("3-Track DJ-Demo laden")} </Btn>
            <Btn onClick={() => { loadDemoTrack(); setExperienceMode("pro"); setPage("studio"); setShowWelcomeAssistant(false); }}> {tr("Demo-Track mastern")} </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}
