/**
 * Globaler Error Boundary – verhindert die „weiße Seite“.
 *
 * Fängt Render-/Lifecycle-Fehler aus dem gesamten React-Baum, zeigt eine
 * lesbare deutsche Meldung mit Fehlertext und bietet zwei ehrliche Wege an:
 * erneut rendern (Reset) oder neu laden. Es wird nichts hochgeladen und
 * nichts stillschweigend verschluckt.
 */
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  info: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, info: "" };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.setState({ info: info.componentStack ?? "" });
    // Nur Konsole – kein Netzwerk, keine Telemetrie.
    console.error("MUSCAL ErrorBoundary:", error, info.componentStack);
  }

  private reset = (): void => this.setState({ error: null, info: "" });

  render(): ReactNode {
    const { error, info } = this.state;
    if (!error) return this.props.children;

    return (
      <div
        role="alert"
        aria-live="assertive"
        style={{
          minHeight: "100vh",
          background: "#0e1116",
          color: "#ebf0f8",
          padding: "28px 20px",
          fontFamily: '"Instrument Sans Variable", "Instrument Sans", system-ui, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: 760,
            margin: "0 auto",
            border: "1px solid #34435e",
            borderRadius: 12,
            background: "#121722",
            padding: 20,
          }}
        >
          <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: "#ffb454" }}>
            Die Oberfläche ist auf einen Fehler gestoßen
          </h1>
          <p style={{ fontSize: 13, color: "#9ba7bd", margin: "8px 0 14px" }}>
            Deine Audiodaten und Projekte sind unverändert – es wurde nichts hochgeladen und nichts
            gespeichert überschrieben. Du kannst neu rendern oder die Seite neu laden.
          </p>
          <pre
            style={{
              fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace',
              fontSize: 11.5,
              lineHeight: 1.5,
              background: "#0b0e14",
              border: "1px solid #263147",
              borderRadius: 8,
              padding: 12,
              overflow: "auto",
              maxHeight: 220,
              color: "#ff8f8f",
              whiteSpace: "pre-wrap",
            }}
          >
            {error.message || String(error)}
            {info ? `\n\n${info.trim()}` : ""}
          </pre>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button type="button" onClick={this.reset} style={btnStyle}>
              Erneut versuchen
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ ...btnStyle, background: "#ffb454", color: "#20160a", borderColor: "#ffb454" }}
            >
              Seite neu laden
            </button>
          </div>
        </div>
      </div>
    );
  }
}

const btnStyle: React.CSSProperties = {
  font: "inherit",
  fontSize: 12.5,
  padding: "7px 14px",
  borderRadius: 8,
  border: "1px solid #34435e",
  background: "#171e2c",
  color: "#ebf0f8",
  cursor: "pointer",
};
