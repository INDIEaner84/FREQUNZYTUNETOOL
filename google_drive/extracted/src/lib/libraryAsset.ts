/**
 * Zentrale Musikbibliothek ↔ Mastering (Audit 2026-12-24, Teil A).
 *
 * Vorher gab es drei getrennte Einstiege ins Studio (Datei-Import, Bibliothek,
 * Loop-Aufnahme). Jeder erzeugte eine eigene Kopie ohne Verbindung zum Titel –
 * Analysewerte und Master-Status waren danach nicht mehr zuordenbar.
 *
 * Diese Datei kapselt die Übergabe als reine Funktionen:
 *  - die Asset-ID des Bibliothekstitels wird mitgeführt,
 *  - das Audio wird für die Verarbeitung kopiert (Original bleibt unverändert),
 *  - eine vorhandene Analyse wird wiederverwendet statt neu berechnet.
 */
import type { Analysis } from "./audio/analysis";

export type AssetSourceKind = "import" | "library" | "demo" | "loop" | "recording";

export interface LibraryAssetLike {
  id: string;
  name: string;
  channels: Float32Array[];
  sampleRate: number;
}

export interface AssetAnalysisSnapshot<M = unknown, T = unknown, F = unknown> {
  analysis: Analysis;
  music: M | null;
  tuning: T | null;
  findings: F[];
}

export interface AssetTransfer<M = unknown, T = unknown, F = unknown> {
  /** ID des Bibliothekstitels – identisch in Bibliothek, Studio und Master-Version. */
  assetId: string;
  name: string;
  sampleRate: number;
  /** Verarbeitungskopie; das Original in der Bibliothek wird nicht angefasst. */
  channels: Float32Array[];
  sourceKind: AssetSourceKind;
  sourceLabel: string;
  /** Wiederverwendete Analyse (identische Messwerte, keine Neuberechnung). */
  cached: AssetAnalysisSnapshot<M, T, F> | null;
  /** True, wenn die Analyse aus dem Cache kommt (kein Re-Import nötig). */
  reusedAnalysis: boolean;
}

/** Tiefe Kopie der Kanaldaten – nie die Bibliotheks-Originale weiterverarbeiten. */
export function copyForProcessing(channels: Float32Array[]): Float32Array[] {
  if (!Array.isArray(channels)) return [];
  return channels.map((c) => new Float32Array(c));
}

/** Ein Titel ist nur dann masterbar, wenn wirklich Audiodaten und eine Rate da sind. */
export function isValidLibraryAsset(asset: Partial<LibraryAssetLike> | null | undefined): boolean {
  if (!asset || !Array.isArray(asset.channels) || asset.channels.length === 0) return false;
  if (!((asset.sampleRate ?? 0) > 0)) return false;
  return asset.channels.every((c) => c instanceof Float32Array && c.length > 0);
}

export function channelsEqual(a: Float32Array[], b: Float32Array[]): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let ch = 0; ch < a.length; ch++) {
    if (a[ch].length !== b[ch].length) return false;
    for (let i = 0; i < a[ch].length; i++) {
      if (a[ch][i] !== b[ch][i]) return false;
    }
  }
  return true;
}

/**
 * Bereitet die Übergabe Bibliothek → Studio/Mastering vor.
 * `cached` ist die bereits vorhandene Analyse zum Asset (oder null).
 */
export function prepareLibraryTransfer<M, T, F>(
  asset: LibraryAssetLike,
  cached: AssetAnalysisSnapshot<M, T, F> | null,
): AssetTransfer<M, T, F> {
  if (!isValidLibraryAsset(asset)) {
    throw new Error("Bibliothekstitel enthält keine nutzbaren Audiodaten.");
  }
  const channels = copyForProcessing(asset.channels);
  return {
    assetId: asset.id,
    name: asset.name,
    sampleRate: asset.sampleRate,
    channels,
    sourceKind: "library",
    sourceLabel: "Musikbibliothek",
    cached,
    reusedAnalysis: cached !== null,
  };
}

export interface MasterStatus {
  at: number;
  lufs: number;
  truePeakDb: number;
  versionId: string;
  profile: string;
  qaStatus: "PASS" | "WARNUNG" | "FAIL";
}

/** Statusdatensatz, der am Bibliothekstitel gespeichert wird (Analyse + Mastering). */
export function buildMasterStatus(args: {
  lufs: number; truePeakDb: number; versionId: string; profile: string;
  qaStatus: "PASS" | "WARNUNG" | "FAIL"; at?: number;
}): MasterStatus {
  return {
    at: args.at ?? Date.now(),
    lufs: args.lufs,
    truePeakDb: args.truePeakDb,
    versionId: args.versionId,
    profile: args.profile,
    qaStatus: args.qaStatus,
  };
}
