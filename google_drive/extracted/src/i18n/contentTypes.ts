/** Typen für die übersetzten Langtexte (Glossar & Hilfe). */
import type { GlossaryId } from "@/lib/glossary";

export interface GlossaryEn {
  term?: string;
  short?: string;
  detail?: string;
  example?: string;
}

export interface HelpMetaEn {
  unit?: string;
  range?: string;
  impact?: string;
  useCase?: string;
  risks?: string;
  relations?: string;
}

export interface HelpEn {
  beginner?: string;
  advanced?: string;
  engineering?: string;
  meta?: HelpMetaEn;
}

export type GlossaryTable = Partial<Record<GlossaryId, GlossaryEn>>;
export type HelpTable = Partial<Record<GlossaryId, HelpEn>>;
