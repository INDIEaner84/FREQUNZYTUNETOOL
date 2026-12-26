/**
 * Interactive Learning Mode – Nicht-destruktiver, schrittweiser Studio-Rundgang.
 * Verknüpft Audio-Wissen direkt mit den echten Anzeigen und Bedienelementen,
 * ohne laufende Wiedergabe oder Bearbeitungsparameter unbeabsichtigt zu verändern.
 */
import type { GlossaryId } from "@/lib/glossary";
import { getContextualMeasurementHint, getHelpEntry, HELP_LEVEL_LABELS } from "@/lib/helpRegistry";
import {
  loadDemoTrack, setExperienceMode, setHelpLevel, setLearningTourStep,
  setPage, useApp, type PageId,
} from "@/lib/store";
import { Btn, Icon } from "./components";
import type { HelpLevel } from "./theme";
import { tr } from "@/i18n";

export interface LearningLesson {
  id: string;
  title: string;
  question: string;
  termId: GlossaryId;
  targetPage: PageId;
  tryHint: string;
}

export const LEARNING_LESSONS: LearningLesson[] = [
  {
    id: "flow",
    title: "1. Signalfluss & Non-Destructive Prinzip",
    question: tr("Wie fließt mein Song durch das Studio?"),
    termId: "signal_flow",
    targetPage: "studio",
    tryHint: tr("Klicke im Studio oben auf einen beliebigen Baustein der Signalkette, um Ein- und Ausgangswerte live zu inspizieren."),
  },
  {
    id: "eq",
    title: "2. Equalizer (Frequenz, Gain & Q)",
    question: "Was macht ein Equalizer im Mastering?",
    termId: "parametric_eq",
    targetPage: "mastering",
    tryHint: tr("Bewege im Mastering Desk links ein Bell-Band um ±1,5 dB oder halte Shift beim Drehen für 10× Feinjustierung."),
  },
  {
    id: "comp",
    title: "3. Kompressor & Transienten",
    question: "Wie verdichtet ein Kompressor ohne Pumpen?",
    termId: "compressor",
    targetPage: "mastering",
    tryHint: tr("Achte auf Attack (≥ 20 ms lässt Drums knackig) und prüfe rechts nach dem Rendern die gelbe Gain-Reduction-Kurve."),
  },
  {
    id: "tp",
    title: "4. True Peak & Brickwall-Limiter",
    question: tr("Warum ist True Peak (−1,0 dBTP) so wichtig?"),
    termId: "true_peak",
    targetPage: "analyse",
    tryHint: tr("Vergleiche Sample Peak (dBFS) und 4×-Oversampling True Peak (dBTP) in den oberen Analyse-Karten."),
  },
  {
    id: "phase",
    title: "5. Phasenkorrelation & Goniometer",
    question: tr("Was bedeutet Mono-Kompatibilität?"),
    termId: "goniometer",
    targetPage: "analyse",
    tryHint: tr("Betrachte das runde Vektorskop im Stereo Lab und klicke auf „Mono-Check testen“, um Phasenauslöschungen sofort zu hören."),
  },
  {
    id: "lufs",
    title: "6. LUFS-Normalisierung & ehrliches A/B",
    question: tr("Wie funktioniert gehörrichtige Lautheit?"),
    termId: "loudness_match",
    targetPage: "studio",
    tryHint: tr("Aktiviere beim Vorher/Nachher-Hören „Loudness-Match“, damit das Ohr echte Klangqualität statt bloßer Lautstärke bewertet."),
  },
];

export function LearningModeDock() {
  const app = useApp();
  const step = app.learningTourStep;
  if (step === null) return null;

  const idx = Math.min(LEARNING_LESSONS.length - 1, Math.max(0, step));
  const lesson = LEARNING_LESSONS[idx];
  const entry = getHelpEntry(lesson.termId);
  const level: HelpLevel = app.settings.helpLevel ?? "beginner";
  const liveHint = getContextualMeasurementHint(lesson.termId, app.track?.analysis, app.master?.analysis);

  const goToStep = (nextIdx: number) => {
    const clamped = Math.min(LEARNING_LESSONS.length - 1, Math.max(0, nextIdx));
    const target = LEARNING_LESSONS[clamped];
    setLearningTourStep(clamped);
    setExperienceMode("pro");
    setPage(target.targetPage);
  };

  return (
    <aside
      aria-label={tr("Interaktiver Lernmodus")}
      className="fixed bottom-16 right-4 z-40 w-[390px] max-w-[calc(100vw-2rem)] rounded-xl border-2 border-teal/70 bg-panel/98 text-ink shadow-2xl shadow-black/65 backdrop-blur-md toast-in overflow-hidden"
    >
      <header className="flex items-center justify-between gap-2 px-3.5 py-2 bg-panel2 border-b border-line">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name="compass" size={15} className="text-teal shrink-0" />
          <span className="font-display font-bold text-[11px] uppercase tracking-[0.12em] text-teal truncate">
            Lernmodus · Schritt {idx + 1}/{LEARNING_LESSONS.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {(["beginner", "advanced", "engineering"] as HelpLevel[]).map((lv) => (
            <button key={lv} type="button" onClick={() => setHelpLevel(lv)}
              className={`num text-[9.5px] px-1.5 py-0.5 rounded border transition ${
                level === lv ? "border-amber text-amber bg-panel3 font-semibold" : "border-line text-mut hover:text-ink"
              }`}>
              {HELP_LEVEL_LABELS[lv].short}
            </button>
          ))}
          <button type="button" onClick={() => setLearningTourStep(null)} aria-label={tr("Lernmodus beenden")}
            className="ml-1 text-mut hover:text-ink px-1.5 py-0.5 rounded hover:bg-panel3">
            ×
          </button>
        </div>
      </header>

      <div className="p-3.5 grid gap-2.5 text-[12px]">
        <div>
          <div className="text-[10.5px] text-amber font-medium">{lesson.question}</div>
          <h3 className="font-display font-bold text-[13.5px] text-ink mt-0.5">{lesson.title}</h3>
        </div>

        <p className="text-[11.5px] text-ink/95 leading-relaxed">
          {entry.levels[level]}
        </p>

        <div className="rounded-md border border-line bg-bg/75 px-2.5 py-2 text-[11px] text-mut leading-snug">
          <strong className="text-teal">{tr("Direkt ausprobieren:")}</strong> {lesson.tryHint}
        </div>

        {liveHint ? (
          <div className="rounded-md border border-amber/40 bg-amber/10 px-2.5 py-1.5 num text-[10.5px] text-amber">
            {liveHint}
          </div>
        ) : !app.track ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-line bg-panel2 px-2.5 py-1.5 text-[10.5px] text-mut">
            <span>{tr("Noch kein Track für Live-Messwerte geladen.")}</span>
            <Btn kind="blue" onClick={loadDemoTrack} className="h-6 text-[10px] px-2">{tr("Demo laden")}</Btn>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-line">
          <Btn kind="ghost" disabled={idx === 0} onClick={() => goToStep(idx - 1)} className="h-7 text-[11px]"> {tr("← Zurück")} </Btn>
          <div className="flex gap-1">
            {LEARNING_LESSONS.map((l, i) => (
              <button key={l.id} type="button" onClick={() => goToStep(i)} aria-label={`Zu Lektion ${i + 1}`}
                className={`w-2 h-2 rounded-full transition ${i === idx ? "bg-teal scale-125" : "bg-line2 hover:bg-mut"}`} />
            ))}
          </div>
          {idx < LEARNING_LESSONS.length - 1 ? (
            <Btn kind="primary" onClick={() => goToStep(idx + 1)} className="h-7 text-[11px]"> {tr("Weiter →")} </Btn>
          ) : (
            <Btn kind="primary" onClick={() => setLearningTourStep(null)} className="h-7 text-[11px]"> {tr("Fertig ✓")} </Btn>
          )}
        </div>
      </div>
    </aside>
  );
}
