/**
 * P8.4/P6.3 Sound-Erklärung: spektraler Schwerpunkt + Flatness → Begriffe.
 * KI-frei, rein heuristisch – erklärt den Messwert in Klartext.
 */

/** Begriff für den spektralen Schwerpunkt (Hz). */
export function brightnessWord(spectralCentroid: number): string {
  if (!Number.isFinite(spectralCentroid) || spectralCentroid <= 0) return "unspezifisch";
  if (spectralCentroid < 300) return "sehr dunkel";
  if (spectralCentroid < 700) return "dunkel";
  if (spectralCentroid < 1500) return "warm";
  if (spectralCentroid < 3000) return "ausgewogen";
  if (spectralCentroid < 5000) return "hell";
  return "sehr hell / brillant";
}

/** Begriff für die Flatness (dB) – Rauheit/Verwaschenheit. */
export function textureWord(spectralFlatnessDb: number | undefined): string | null {
  if (spectralFlatnessDb === undefined || !Number.isFinite(spectralFlatnessDb)) return null;
  if (spectralFlatnessDb < -18) return "sehr rau/rauschend";
  if (spectralFlatnessDb < -12) return "etwas rau";
  if (spectralFlatnessDb < -7) return "ausgewogen";
  return "glatt/verwaschen";
}

/** Verständliche Gesamterklärung eines Analysewerts. */
export function describeSound(spectralCentroid: number, spectralFlatnessDb?: number): string {
  const b = brightnessWord(spectralCentroid);
  const t = textureWord(spectralFlatnessDb);
  const base = `Der Klang wirkt **${b}** (Schwerpunkt ${Math.round(spectralCentroid)} Hz)`;
  return t ? `${base}, die Textur ist **${t}**.` : `${base}.`;
}
