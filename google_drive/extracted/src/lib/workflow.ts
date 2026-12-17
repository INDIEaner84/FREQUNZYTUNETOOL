/**
 * VISUAL WORKFLOW (Phase 7) – Vorbereitung als spätere Erweiterung.
 * --------------------------------------------------------------------------
 * Typen und Registry-Muster für einen modularen Workflow-Builder:
 * Analyse, regelbasierte Verarbeitung, Effekte und Export werden als
 * wiederverwendbare Knoten kombiniert. Es ist bewusst NOCH KEINE UI –
 * die Typen sichern die spätere Integration ab, ohne bestehende Module
 * zu berühren (keine KI, rein regelbasiert/DSP wie überall).
 *
 * Status: vorbereitet (Typen + Validierung), UI/Engine folgen in Iteration T+1.
 */

export type WorkflowNodeKind =
  | "analyze"      // EBU-Loudness, BPM/Key, Spektrum (bestehende Analysis-Pipeline)
  | "ruleMaster"   // regelbasierte Mastering-Vorschläge (runDecisionEngine)
  | "effect"       // Rack-Stufe aus dem bestehenden Effekt-Rack
  | "tuning"       // 432/440/frei Vari-Speed (bestehende Tuning-Engine)
  | "export";      // WAV/MP3-Export

export interface WorkflowNode {
  id: string;
  kind: WorkflowNodeKind;
  /** Kind-spezifische Konfiguration (z. B. RackStageId, LUFS-Target, Hz). */
  config: Record<string, string | number | boolean>;
  enabled: boolean;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  nodes: WorkflowNode[];
  createdAt: number;
  /** Schema-Version für künftige Migrationen. */
  version: 1;
}

export type WorkflowValidation = { ok: true } | { ok: false; problems: string[] };

/** Reihenfolge-sensible Validierung: Reihenfolge sinnvoll, IDs eindeutig. */
export function validateWorkflow(wf: WorkflowDefinition): WorkflowValidation {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const n of wf.nodes) {
    if (seen.has(n.id)) problems.push(`Doppelte Knoten-ID: ${n.id}`);
    seen.add(n.id);
    if (n.kind === "export" && wf.nodes.indexOf(n) !== wf.nodes.length - 1) {
      problems.push("Export muss der letzte Knoten sein.");
    }
    if (n.kind === "ruleMaster" && !wf.nodes.some((x) => x.kind === "analyze")) {
      problems.push("Mastering-Regeln brauchen einen vorgeschalteten Analyse-Knoten.");
    }
  }
  if (wf.nodes.length === 0) problems.push("Workflow ist leer.");
  return problems.length ? { ok: false, problems } : { ok: true };
}

/** Erzeugt eine minimale Beispiel-Definition (Analyse → Regeln → Export). */
export function defaultWorkflow(name = "Standard-Kette"): WorkflowDefinition {
  return {
    id: `wf-${Date.now()}`,
    name,
    version: 1,
    createdAt: Date.now(),
    nodes: [
      { id: "n1", kind: "analyze", config: {}, enabled: true },
      { id: "n2", kind: "ruleMaster", config: { targetLufs: -14 }, enabled: true },
      { id: "n3", kind: "export", config: { format: "wav", bitDepth: 24 }, enabled: true },
    ],
  };
}
