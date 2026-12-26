# Machbarkeit „Native Audio Engine" — ASIO · CoreAudio · JACK · Mehrkanal

**Stand:** 2026-12-24 · **Status:** Machbarkeitsstudie, keine Umsetzung · **Gilt für:** `google_drive/extracted` (MUSCAL Studio)

---

## 0. Kurzfassung

1. ASIO, WASAPI-*Exclusive*, CoreAudio-Hog-Mode, JACK/PipeWire-Ports und freies Kanalrouting auf einem 4-Kanal-Interface sind **im Browser nicht erreichbar** — nicht „noch nicht implementiert", sondern architektonisch ausgeschlossen: Web Audio bekommt vom Betriebssystem nur einen fertig gemischten Stereo-Strom.
2. **Ein Desktop-Wrapper allein hilft nicht.** Electron bringt Chromium mit, Tauri bringt WebView2/WebKit — beide haben denselben Audio-Stack wie der Browser. Es braucht ein **eigenes natives Audio-Backend** (cpal / PortAudio / RtAudio) unter der Oberfläche.
3. **Empfehlung:** Web-App bleibt das Produkt. Wenn native Ausgabe wirklich gebraucht wird, ist der günstigste Weg ein **Sidecar mit der vorhandenen TypeScript-DSP** (läuft unter Node) plus nativem Audio-Addon — kein DSP-Neuschrieb in Rust. Grobe Hausnummer für ein belastbares MVP: **49–71 Personentage** zzgl. laufender Pflege.
4. **Vor jeder Umsetzung: Spike (4–6 PT)**, der die Latenz auf echter Hardware misst. Ohne diesen Messwert ist jede Architekturentscheidung geraten.

---

## 1. Zweck und Nicht-Ziele

**Zweck dieser Studie:** belastbare Entscheidungsgrundlage, ob und wie MUSCAL echte Studiokarten (ASIO), macOS-CoreAudio-Geräte, JACK/PipeWire-Routing und Mehrkanal-Ausgabe (Master + Kopfhörer auf einem Interface) bedienen kann — mit Aufwand, Lizenzlage und Risiken.

**Nicht-Ziele:** keine Umsetzung, keine Attrappen im Code, keine Zusage „kommt bald". Die Web-App bleibt in ihrer jetzigen Form vollständig funktionsfähig; native Audioausgabe wäre eine *optionale Ergänzung*, kein Ersatz.

---

## 2. Ausgangslage: was heute schon geht

| Fähigkeit | Stand | Ort im Code |
|---|---|---|
| Zwei getrennte Ausgabegeräte (Master + Kopfhörer-Cue) | ✅ umgesetzt, `setSinkId` + MediaStream-Brücke | `src/lib/audio/outputs.ts`, `liveDj` (Cue-Bus pre-fader) |
| Gerätewahl Hauptausgang | ✅ | `masterBus.setOutputDevice()` |
| Latenz messbar machen | ✅ umgesetzt (Einstellungen → „Latenz des Ausgabepfads") | `src/lib/audio/latency.ts` |
| Sample-genaue Synchronität zweier Geräte | ❌ zwei unabhängige AudioContexts; die Drift wird jetzt **gemessen und angezeigt** statt verschwiegen | `cueRouter.sampleDrift()`, `driftPpm()` |
| Mehr als zwei Ausgabekanäle adressieren | ❌ nur Geräte-Ebene, keine Kanalwahl | — |
| ASIO / JACK / WASAPI-Exclusive | ❌ | — |

Wichtig für die Bewertung: Der Cue-Weg im Browser ist **echt** (zwei Geräte, eigener Kontext), aber er ist **nicht sample-locked**. Für Vorhören reicht das; für eine Aufnahmesession mit Hardware-Instrumenten nicht.

---

## 3. Die Grenze, technisch erklärt

```
Anwendung  ──────────────►  Audio-Server des OS  ──────────────►  Treiber  ──►  Wandler
(Browser/Electron/Tauri)     (CoreAudio / WASAPI-Shared /      (WDM, CoreAudio,
                              PipeWire / PulseAudio)            ASIO, JACK)
```

Ein Browser-Prozess landet **immer** beim Audio-Server, nie direkt beim Treiber. Daraus folgen die fünf harten Grenzen:

| Grenze | Ursache |
|---|---|
| Kein ASIO | ASIO ist eine Windows-Treiber-API; Web Audio hat dafür kein Backend. |
| Kein WASAPI-*Exclusive* | Der Browser öffnet immer Shared-Mode-Streams; Exclusive-Mode gehört der Anwendung. |
| Keine Kanalwahl (3/4 = Kopfhörer) | `setSinkId` wählt ein *Gerät*, nicht Kanäle innerhalb eines Geräts. |
| Keine CoreAudio-Aggregate-/Hog-Devices | Systemkonfiguration, keine Web-API. |
| Keine JACK-/PipeWire-Port-Verbindung | Der Browser ist kein JACK-Client; er ist Client des Audio-Servers. |

Dazu die Latenz: Web Audio liegt typisch bei **10–40 ms** Gesamtlatenz (WASAPI-Shared, 44,1 kHz, 256–512 Frames; macOS eher am unteren Ende). ASIO mit 128 Frames @ 48 kHz liegt bei **3–8 ms**. Das ist der Unterschied zwischen „spielbar" und „spürbar verzögert" bei Live-Einspielung — nicht bei Wiedergabe/Mastering, wo ein paar Millisekunden niemanden stören.

---

## 4. Korrektur einer verbreiteten Annahme

> „Dann bauen wir es halt als Tauri-/Electron-App, da geht ASIO."

Das ist **falsch**. Verbreitet werden muss der Satz:

> Tauri/Electron geben Dateisystem-, Plugin- und Prozess-Zugriff — **aber kein anderes Audio-Backend**. Für ASIO/JACK/Multichannel braucht es zusätzlich eine native Audio-Schicht.

Genau diese native Schicht ist der Aufwand. Der Wrapper ist der billige Teil (1–2 PT), die Engine der teure (siehe §7).

---

## 5. Optionen im Vergleich

| # | Weg | Architektur | Aufwand (MVP) | Latenz | Lizenzlage | Risiko |
|---|---|---|---|---|---|---|
| **A** | Browser bleiben, Punkt. | — | 0 | 10–40 ms | unkritisch | Kein ASIO/JACK/Multichannel — dauerhaft. |
| **B** | **Sidecar mit vorhandener TS-DSP** | Web-UI (PWA oder Tauri-Fenster) + Node-Prozess mit der bestehenden TypeScript-DSP, Ausgabe über natives Addon (RtAudio/PortAudio) oder `node-web-audio-api` | **45–65 PT** | 5–15 ms (JS-Worker + Ringpuffer) | MIT/Apache-2.0 + ASIO-Agreement | Jitter im JS-Eventloop, Paketgröße (~80–150 MB inkl. Node-Laufzeit) |
| **C** | Tauri + Rust/cpal, DSP in Rust | kompletter DSP-Neuschrieb in Rust | **120–200 PT** | 3–8 ms | Apache-2.0/MIT + ASIO-Agreement | Sehr hoch: Analyse, Mastering-Kette, DJ-Mix, FLAC, Stems neu — und zwei Codebasen, die auseinanderlaufen |
| **D** | JUCE-/eigene C++-App | Native App mit VST3/AU-Hosting | **200+ PT** | 3–8 ms | JUCE: GPLv3 **oder** kommerziell | Höchste Kosten, dafür Plugin-Ökosystem |
| **E** | Hardware-Workaround, kein Code | Interface/Controller mit eigenem Direct-Monitoring-Mixer (die Hardware routet Master/Kopfhörer selbst) | 0 | Hardwareabhängig | unkritisch | Funktioniert nur mit passender Hardware; kein Kanalrouting durch die App |

**Warum B und nicht C:** Der Wert von MUSCAL steckt in der DSP (`dsp.ts`, `render.ts`, `analysis.ts`, `djmix.ts`, `flac.ts`, `stems.ts`, `music.ts`) — rund 15.000 Zeilen erprobter, getesteter TypeScript-Code. Ein Neuschrieb in Rust würde Monate kosten und die Testabdeckung (225 Tests) komplett neu erfordern. Ein Sidecar führt **denselben** Code aus; nur der Ausgabepfad wird ersetzt.

**Wichtige Einschränkung von B:** Ein Sidecar ist kein Echtzeit-System. Für Wiedergabe, Mastering, Export, DJ-Mix mit 128–256-Frame-Blöcken ist das ausreichend (Ringpuffer + Vorlauf). Für Monitoring mit < 5 ms oder für Aufnahmen mit Latenzkompensation ist es die falsche Architektur — dann bleibt nur C/D.

---

## 6. Empfohlene Zielarchitektur (Option B)

```
┌──────────────────────────────┐       ┌────────────────────────────────────────┐
│ Web-UI (React, PWA)          │  IPC  │ Audio-Sidecar (Node, ein Prozess)      │
│  · bestehende Seiten         │◄─────►│  · lädt die vorhandene TS-DSP          │
│  · neue Seite „Audio-Engine" │ JSON  │  · Geräte-/Kanalrouting, Ringpuffer    │
│  · Fallback = Web Audio      │       │  · natives Addon: ASIO/WASAPI/CoreAudio│
└──────────────────────────────┘       └────────────────────────────────────────┘
        (läuft auch ohne Sidecar)                (optional, nur wenn vorhanden)
```

Leitplanken:

- **Immer lauffähig ohne Sidecar.** Fehlt der native Prozess, verhält sich die App exakt wie heute (Web Audio, zwei Geräte). Kein Feature darf ausschließlich nativ existieren.
- **Eine DSP-Quelle.** Der Sidecar importiert dieselben Module wie der Browser — keine Kopie, keine zweite Wahrheit.
- **Kein Copyleft im Repo.** ASIO-SDK bleibt Build-Input (wie `lame.min.js`), niemals eingecheckt, niemals in CI-Artefakten.

### 6.1 IPC-Vertrag (Skizze, noch nicht implementiert)

```ts
// UI → Engine
type EngineCommand =
  | { type: "listDevices" }
  | { type: "openDevice"; deviceId: string; sampleRate: number; blockSize: number; channels: number }
  | { type: "route"; outputs: { channel: number; bus: "master" | "cue" }[] }
  | { type: "loadTrack"; id: string; pcmPath: string }
  | { type: "transport"; action: "play" | "pause" | "seek"; positionSec?: number }
  | { type: "setBlockSize"; frames: number };

// Engine → UI
type EngineEvent =
  | { type: "devices"; devices: { id: string; name: string; api: "asio" | "wasapi" | "coreaudio" | "jack" | "alsa"; channels: number; sampleRates: number[] }[] }
  | { type: "latency"; inputMs: number; outputMs: number; xruns: number }
  | { type: "state"; playing: boolean; positionSec: number; peakL: number; peakR: number }
  | { type: "error"; code: "deviceBusy" | "unsupportedRate" | "driverError"; message: string };
```

### 6.2 Verzeichnisstruktur (Vorschlag)

```
google_drive/extracted/        # bleibt unverändert (Web-Produkt)
native/                        # neues, eigenständiges Paket
  engine/                      # Node-Sidecar, importiert ../google_drive/extracted/src/lib/audio/*
  binding/                     # natives Addon (RtAudio/PortAudio) oder node-web-audio-api
  shell/                       # optional: Tauri-Fenster, das die Web-UI lädt
  scripts/fetch-asio-sdk.mjs   # dokumentierter, manueller Schritt (SDK nicht im Repo)
```

---

## 7. Arbeitspakete und Aufwand

Annahmen: 1 Personentag (PT) = 8 h, erfahrene Entwicklerin, Web-Teil bereits vorhanden. Schätzungen sind **Bandbreiten**, keine Zusagen.

| # | Paket | Inhalt | PT |
|---|---|---|---|
| **M0** | **Latenz-Spike** | Node + natives Addon, 30-s-WAV über ASIO-Gerät ausgeben, Roundtrip per Loopback messen (Klick + Kreuzkorrelation), Bericht mit Zahlen auf 2–3 Interfaces | **4–6** |
| M1 | Engine-Kern | Geräte-Enumeration, Stream-Öffnen, Ringpuffer, Blockgrößen, Sampleraten-Konvertierung (44,1 ↔ 48 ↔ 96), Kanalrouting, Underrun-Erkennung | 12–18 |
| M2 | IPC + Zustand | Vertrag aus §6.1, Reconnect, Fehlerpfade, Fallback auf Web Audio, gemeinsame Typen im Repo | 8–12 |
| M3 | UI | Seite „Audio-Engine": Geräte, Kanäle, Latenz, XRuns, Routing-Matrix; Testton | 5–7 |
| M4 | Packaging | Installer/Bundles für Windows/macOS/Linux, Code-Signing, Notarisierung, Auto-Update | 8–10 |
| M5 | CI | Build-Matrix, ASIO-SDK als env-provided Input (nie im Artefakt), Checksummen-Doku | 4–6 |
| M6 | QA | Latenz-/Stabilitätsmatrix auf echter Hardware, 8-h-Dauerlauf, Fehlerfälle (Gerät abgezogen, Rate gewechselt) | 5–8 |
| M7 | Doku/Support | Handbuch, Troubleshooting, Datenschutz (kein Telemetrie-Zwang) | 3–4 |
|  | **Summe MVP** |  | **49–71** |

Laufender Aufwand danach: **~15–20 % einer Stelle** für Treiber-/OS-Updates, Signaturzertifikate, Supportfälle.

**Kosten außerhalb der Arbeit:** Apple Developer Program 99 €/Jahr (für Notarisierung), Windows-Code-Signing-Zertifikat ca. 200–400 €/Jahr (OV/EV), CI-Minuten für drei OS-Matrizen.

---

## 8. Lizenzlage (Stand Dezember 2026)

| Baustein | Lizenz | Konsequenz für MUSCAL (UNLICENSED/kommerziell) |
|---|---|---|
| **ASIO SDK** (Steinberg) | **Dual:** proprietär (royalty-free, Vertrag) **oder** GPLv3-Variante (seit Okt. 2025) | GPLv3 scheidet aus (würde das gesamte Produkt GPLv3 machen). Also **proprietärer Vertrag**: kostenlos, aber vor externer Verteilung zu unterzeichnen; **SDK darf nicht weitergegeben** werden — nur als Build-Input, analog zu LAME. Gilt ausdrücklich auch für reine Host-Anwendungen, die ASIO-Treiber ansprechen. |
| **VST3 SDK 3.8** | **MIT** (seit Okt. 2025) | Plugin-Hosting ist lizenzlich offen — der frühere GPL-Zwang ist entfallen. Ändert nichts am Aufwand. |
| **cpal** (Rust) | Apache-2.0 / MIT | unkritisch; `asio`-Feature braucht SDK + LLVM/Clang, `asio-new` (pure Rust) ist experimentell — Lizenzpflichten für ASIO-Technologie bleiben davon unberührt. |
| **PortAudio / RtAudio** | MIT-artig / MIT | unkritisch, ASIO-Support ebenfalls nur mit SDK baubar. |
| **CoreAudio / WASAPI** | Teil des OS-SDK | unkritisch, aber Plattformbindung. |
| **JACK (libjack)** | GPL/LGPL-gemischt | für ein geschlossenes Produkt Grauzone → **PipeWire/ALSA bevorzugen**. |
| **Tauri / Electron** | MIT / Apache-2.0 | unkritisch (Electron bringt aber kein ASIO, siehe §4). |
| **node-web-audio-api** | laut Projekt Apache-2.0 | vor Einsatz prüfen; ASIO-Support nicht zugesichert. |

> Keine Rechtsberatung. Vor einer Veröffentlichung: ASIO-Vertrag mit Steinberg, Lizenztexte in `THIRD_PARTY_LICENSES.md` ergänzen, Anwalt für die Vertriebsform.

---

## 9. Risiken und Gegenmaßnahmen

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Jitter/XRuns im Node-Sidecar | Knistern, Aussetzer | Spike in M0 misst es **vor** dem Bau; Ringpuffer ≥ 4 Blöcke; Worker-Thread; notfalls Option C |
| Zwei Codebasen (Web + nativ) | Divergenz, Testlast | Sidecar importiert dieselben Module; CI baut beide aus einem Commit |
| ASIO-Vertrag nicht rechtzeitig | kein Release möglich | Vertrag parallel zu M0/M1 starten (Bearbeitung dauert) |
| Signierung/Notarisierung | SmartScreen-/Gatekeeper-Warnungen, Installation scheitert | früh in M4, Zertifikate vorher beschaffen |
| Paketgröße (~80–150 MB) | Hürde gegenüber 1,3-MB-PWA | Sidecar optional und separat verteilen; PWA bleibt Standard |
| Nur ein ASIO-Treiber pro Prozess | Konflikte mit DAW | dokumentieren, klare Fehlermeldung (`deviceBusy`) |
| Nutzer erwarten Browser-Parität | Enttäuschung | Feature-Matrix veröffentlichen: „nativ = Ausgabe/Latenz, nicht mehr Funktionen" |

---

## 10. Go-/No-Go-Kriterien

**Go**, wenn mindestens zwei Punkte zutreffen:

- Nutzer brauchen **mehr als zwei Ausgabekanäle** (Master + Cue auf einem Interface) oder **< 10 ms** Latenz.
- Es soll **VST3-Hosting** oder **MIDI-Clock-Sync zu Hardware** dazukommen.
- Es gibt **Aufnahmesessions** mit Latenzkompensation als echten Anwendungsfall.
- M0-Spike bestätigt ≤ 15 ms Gesamtlatenz bei 256 Frames auf typischer Hardware.

**No-Go**, wenn:

- Master-/Export-Workflow der Kern bleibt (dort sind Millisekunden irrelevant) — dann ist Option A plus §11 die richtige Antwort.
- M0 zeigt > 20 ms oder hörbare Aussetzer → JS-Sidecar ungeeignet, Entscheidung neu (Option C/D) statt „irgendwie hinbiegen".

---

## 11. Kleine Schritte — **umgesetzt** (Commit `9k` siehe Git-Historie, 2026-12-24)

| Schritt | Stand | Wo | Nutzen |
|---|---|---|---|
| **Latenz-Anzeige** (`baseLatency` + `outputLatency`, Roundtrip-Auswertung, Quantum, Bewertung) | ✅ umgesetzt | `src/lib/audio/latency.ts` + Einstellungen → „Latenz des Ausgabepfads" (Button „Messen") | „Warum fühlt sich das schwammig an?" ist beantwortet, statt geraten |
| **Split-Cue** (L = Master, R = Cue auf einem Stereo-Ausgang) | ✅ umgesetzt | `masterBus.setSplitCue()` (`ChannelMergerNode`), Schalter in den Einstellungen | Vorhören ohne zweites Gerät; mono, aber echt — und ausdrücklich als Notbehelf benannt |
| **Direct-Monitoring-Hinweis** für Interfaces mit eigenem Mixer | ✅ umgesetzt | Einstellungen → Audio-Geräte | Nutzer erfahren, dass ihre Hardware das Problem schon löst (Option E) |
| **Cue-Weg härten** (Drift-Warnung) | ✅ umgesetzt | `cueRouter.sampleDrift()` + `driftPpm()`, Anzeige in ppm mit Bewertung | Ehrlichkeit statt stiller Fehler: zwei Kontexte sind nicht sample-locked, jetzt messbar |

Damit ist im Browser erreicht, was ohne native Engine erreichbar ist. Der verbleibende Unterschied zu ASIO ist ausschließlich Latenz (< 10 ms), Kanalrouting und Treiber-Exklusivität — siehe §10 (Go/No-Go).

---

## 12. Quellen (für die Lizenzaussagen)

- Steinberg: ASIO SDK — proprietäre Lizenz-FAQ (royalty-free, Vertrag, keine SDK-Weitergabe, gilt auch für Host-Anwendungen) und Open-Source-Variante unter GPLv3.
- Steinberg/heise: VST3 SDK 3.8 unter MIT, ASIO zusätzlich unter GPLv3 (Oktober 2025).
- cpal-Dokumentation: `asio`-Feature (SDK + LLVM/Clang, `CPAL_ASIO_DIR`), `asio-new` experimentell; JACK via Feature, CoreAudio auf macOS, WASAPI auf Windows.

*(Lizenzangaben nach bestem Wissen zum Stand 2026-12-24; vor Vertragsabschluss an den Originaltexten prüfen.)*
