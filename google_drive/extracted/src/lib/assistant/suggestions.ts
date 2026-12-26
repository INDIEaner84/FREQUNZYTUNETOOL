/**
 * P8.2 Vorschlags-Mechanik (§20 kontrolliert übernehmen):
 * NIE automatisch editieren – jede Übernahme braucht einen Klick;
 * Schreibaktionen (writesData) brauchen zusätzlich eine explizite Freigabe.
 */
import { matchIntent, type IntentMatch } from "./intents";

export interface Suggestion {
  match: IntentMatch;
  /** true = Schreibaktion: erst nach expliziter Freigabe übernehmbar. */
  requiresApproval: boolean;
}

export function buildSuggestion(query: string): Suggestion | null {
  const match = matchIntent(query);
  if (!match) return null;
  return { match, requiresApproval: match.intent.writesData };
}

/** Ohne Freigabe darf bei Schreibaktionen nichts passieren (§20-Schreibsperre). */
export function canAccept(s: Suggestion, approved: boolean): boolean {
  return !s.requiresApproval || approved;
}

/** Ehrliche Meldung nach dem Übernehmen-Klick. */
export function acceptanceMessage(s: Suggestion, approved: boolean): string {
  if (!canAccept(s, approved)) return `„${s.match.intent.label}“ ist eine Schreibaktion – zuerst freigeben.`;
  if (s.requiresApproval) return `Freigegeben & übernommen: ${s.match.intent.label}.`;
  return `Übernommen: ${s.match.intent.label}.`;
}
