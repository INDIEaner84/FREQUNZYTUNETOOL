/**
 * Kompakte Speicherung von Master-Versionen: statt voller Float32-PCM-Kopien im RAM
 * wird jede Version als interleaved 16-bit-PCM (50 % Größe, ~96 dB SNR) gehalten und
 * beim Aktivieren bei Bedarf wieder in Float32 dekodiert.
 */
import type { Analysis } from "./audio/analysis";
import type { ProfileId, QaCheck, Decision } from "./audio/rules";
import type { PlatformId } from "./audio/platforms";
import type { TuningAnalysis } from "./audio/tuning";
import { decodePcm16, encodePcm16 } from "./storageCompaction";

/** Strukturell identisch zu MasterState in store.ts (dort definiert, um Import-Zyklen zu vermeiden). */
export interface MasterSnapshot {
  channels: Float32Array[];
  sampleRate: number;
  duration: number;
  peaks: { min: Float32Array; max: Float32Array };
  analysis: Analysis;
  tuning: TuningAnalysis | null;
  platformId: PlatformId;
  qa: QaCheck[];
  grCurveComp: Float32Array;
  grCurveLim: Float32Array;
  grStep: number;
  decisions: Decision[];
  renderedAt: number;
}

export interface StoredMasterAudio {
  sampleRate: number;
  bitDepth: 16;
  pcm: Int16Array;
  channelCount: number;
  length: number;
}

export interface MasterVersion {
  id: string;
  label: string;
  createdAt: number;
  platformId: PlatformId;
  profile: ProfileId;
  targetHz: number | null;
  lufs: number;
  truePeakDb: number;
  qaStatus: "PASS" | "WARNUNG" | "FAIL";
  snapshot: MasterSnapshot;
  /** Kompakte Audio-Kopie (16-bit-PCM); snapshot.channels ist dann leer ([]) */
  storedAudio?: StoredMasterAudio;
}

export function encodeMasterPcm(channels: Float32Array[], sampleRate: number): StoredMasterAudio {
  const enc = encodePcm16(channels);
  return { sampleRate, bitDepth: 16, pcm: enc.pcm, channelCount: enc.channelCount, length: enc.length };
}

export function decodeMasterPcm(stored: StoredMasterAudio): Float32Array[] {
  return decodePcm16(stored.pcm, stored.channelCount, stored.length);
}

/**
 * Leert die schweren Float32-Kanäle einer Master-Version, nachdem sie als 16-bit-PCM
 * gesichert wurden. Metadaten, Analyse, QA und Wellenform-Peaks bleiben erhalten.
 */
export function compactMasterVersion(ver: MasterVersion): MasterVersion {
  if (ver.storedAudio) return { ...ver, snapshot: { ...ver.snapshot, channels: [] } };
  const storedAudio = encodeMasterPcm(ver.snapshot.channels, ver.snapshot.sampleRate);
  return { ...ver, storedAudio, snapshot: { ...ver.snapshot, channels: [] } };
}

/** Stellt die Float32-Kanäle einer Version her (aus storedAudio oder aus dem alten Snapshot). */
export function restoreMasterChannels(ver: MasterVersion): { channels: Float32Array[]; sampleRate: number } {
  if (ver.storedAudio) return { channels: decodeMasterPcm(ver.storedAudio), sampleRate: ver.storedAudio.sampleRate };
  return { channels: ver.snapshot.channels, sampleRate: ver.snapshot.sampleRate };
}
