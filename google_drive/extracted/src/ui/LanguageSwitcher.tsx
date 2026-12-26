/**
 * Sprachumschalter DE/EN. Bewusst klein und immer erreichbar (Header),
 * zusätzlich in den Einstellungen erklärt.
 */
import { LANGUAGES, setLang, tr, useLang } from "@/i18n";

export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const lang = useLang();
  return (
    <div
      role="group"
      aria-label={tr("Sprache")}
      title={tr("Sprache der Oberfläche (Deutsch / Englisch)")}
      className={`flex items-center rounded-md border border-line bg-panel2 p-0.5 gap-0.5 ${className}`}
    >
      {LANGUAGES.map((l) => {
        const active = lang === l.id;
        return (
          <button
            key={l.id}
            type="button"
            onClick={() => setLang(l.id)}
            aria-pressed={active}
            title={l.native}
            className={`h-6 px-1.5 rounded text-[10px] font-display font-bold tracking-[0.08em] transition ${
              active
                ? "bg-amber/16 text-amber border border-amber/50"
                : "border border-transparent text-mut hover:text-ink hover:bg-panel"
            }`}
          >
            {l.id.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}

export default LanguageSwitcher;
