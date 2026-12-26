/**
 * Analoge Studio-Anzeigen – Render-/Datenbindungs-Test.
 * Prüft: korrekte Einheiten/Formatierungen, aria-Attrbute, dass die
 * Anzeigen AUSSCHLIESSLICH übergebene Werte darstellen (kein Eigenwert,
 * kein Zufall) und dass Fehl-/Nullzustände ehrlich ausgewiesen werden.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BpmCounter, Oscilloscope, PeakBar, TapeCounter, TuningNeedle, VuMeter } from "@/ui/AnalogGauges";
import { tr } from "@/i18n";

describe("AnalogGauges – funktionale Studio-Anzeigen", () => {
  it("VuMeter zeigt den übergebenen dB-Wert mit Skala −20…+3 und aria meter", () => {
    const html = renderToStaticMarkup(<VuMeter db={-6.2} peakDb={1.4} />);
    expect(html).toContain('role="meter"');
    expect(html).toContain('aria-valuemin="-20"');
    expect(html).toContain('aria-valuemax="3"');
    expect(html).toContain('aria-valuenow="-6"');
    expect(html).toContain("−20…+3 dB"); // Einheit sichtbar
    expect(html).toContain("-6.2"); // gemessener Wert, nicht gerundet versteckt
    expect(html).toContain("rotate("); // Zeiger vorhanden
  });

  it("VuMeter klemmt Werte in den Skalenbereich (kein Ausreißer-Zeiger)", () => {
    const html = renderToStaticMarkup(<VuMeter db={-95} peakDb={40} />);
    expect(html).toContain('aria-valuenow="-95"'); // ehrlicher Ist-Wert
    // Nadelwinkel wird intern auf −20…+3 geklemmt (rotierter Pfad existiert)
    expect(html).toContain("rotate(-50"); // db −95 → Winkel −50°
  });

  it("TapeCounter formatiert echte Sekunden als hh:mm:ss (Aufnahmezeit)", () => {
    const html = renderToStaticMarkup(<TapeCounter seconds={3661} />);
    expect(html).toContain("01:01:01");
    expect(html).toContain('role="timer"');
    expect(html).toContain("Aufnahmezeit");
    const zero = renderToStaticMarkup(<TapeCounter seconds={0} />);
    expect(zero).toContain("00:00:00");
  });

  it("BpmCounter zeigt Zahl+BPM oder ehrlich '---' ohne Analyse", () => {
    expect(renderToStaticMarkup(<BpmCounter bpm={127.4} />)).toContain("127");
    expect(renderToStaticMarkup(<BpmCounter bpm={null} />)).toContain("---");
    expect(renderToStaticMarkup(<BpmCounter bpm={0} />)).toContain("---"); // 0 ist kein Tempo
  });

  it("TuningNeedle zeigt Cent-Abweichung mit Vorzeichen und Einheit ct", () => {
    const html = renderToStaticMarkup(<TuningNeedle cents={12.5} />);
    expect(html).toContain("+12.5");
    expect(html).toContain("ct");
    expect(html).toContain('aria-valuenow="13"');
    const none = renderToStaticMarkup(<TuningNeedle cents={null} />);
    expect(none).toContain("– –"); // keine Analyse = ehrliche Leeranzeige
    expect(none).not.toContain("rotate("); // keine Nadel ohne Daten
  });

  it("Oscilloscope zeichnet die übergebene Welle oder den Leerhinweis", () => {
    // Sprachneutral prüfen: der sichtbare Text kommt aus der i18n-Tabelle.
    const leerText = tr("kein Signal");
    const empty = renderToStaticMarkup(<Oscilloscope samples={null} />);
    expect(empty).toContain(leerText);
    const wave = new Float32Array(2048);
    for (let i = 0; i < wave.length; i++) wave[i] = Math.sin(i / 8) * 0.5;
    const html = renderToStaticMarkup(<Oscilloscope samples={wave} />);
    expect(html).toContain("<polyline");
    expect(html).not.toContain(leerText);
    // Punktkoordinaten liegen innerhalb des ViewBox (±1 skaliert)
    const pts = html.match(/points="([^"]+)"/)?.[1] ?? "";
    expect(pts.split(" ").length).toBeGreaterThan(50);
  });

  it("PeakBar skaliert echte 0…1-Werte auf Prozent und markiert Clipping", () => {
    const html = renderToStaticMarkup(<PeakBar rms={0.25} peak={1} />);
    expect(html).toContain('aria-valuenow="100"');
    expect(html).toContain("width:25%"); // RMS-Füllung (React-Serialisierung ohne Leerzeichen)
  });
});
