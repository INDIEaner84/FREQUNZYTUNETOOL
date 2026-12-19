# EAI – External Audio Capture & Intelligence

**Stand:** 2026-12-18 · Branch `arena/c973f30b-frequnzytunetool` · Status: **EAI 1.0 (Browser-Capture) implementiert, lokal verifiziert, nicht gepusht (Owner-Freigabe offen)**

---

## 1 · Architektur (umgesetzt)

```
Externe Quelle                Capture-Schnittstelle (EINE Pipeline)        Verarbeitung
─────────────────             ─────────────────────────────────────        ─────────────────────
Browser-Tab/Fenster  ──┐
 (getDisplayMedia,      │      eaiCapture.ts: startBrowserCapture()        Live (parallel,
  explizite Freigabe)   └──►   → EaiSession { info, analyser,              destruktiv-frei):
                              metrics(), takePcm(), stop() }                · Metriken (Peak/RMS/
Desktop-Loopback            │                                              Clipping/NaN/Dropout)
 (PipeWire – Spec,          │      PCM-Pfad: Float32, Original-Rate,       · 16-Bin-Spektrum
  s. §3)                    │      tatsächliche Kanäle, unverändert        │
                             ▼                                              ▼ (nach Stop)
                    ┌──────────────────┐                          ┌─────────────────────────┐
                    │ EaiLiveMetrics   │ (Blockweise, 4096)       │ takePcm() → Original    │
                    │ + AnalyserNode   │                          ├─────────────────────────┤
                    └──────────────────┘                          │ adoptCaptureAsTrack()   │
                                                                  │  → makePlaylistTrack()  │
                                                                  │  → Track Registry       │
                                                                  │  (BPM/Key/LUFS/Mood…)   │
                                                                  ├─────────────────────────┤
                                                                  │ adoptCaptureForStudio() │
                                                                  │  → Mastering (nicht-    │
                                                                  │    destruktiv)          │
                                                                  ├─────────────────────────┤
                                                                  │ encodeWav 16/24/32-float│
                                                                  │  → Download, Metadaten  │
                                                                  │  = tatsächliche Parameter│
                                                                  └─────────────────────────┘
```

**Prinzipien (verifiziert):**
- **Ein Capture-Pfad:** `EaiSession` ist die einzige AudioSource-Schnittstelle; Browser- und (später) Desktop-Modus teilen sie. Keine zweite Recording-Pipeline.
- **Original unverändert:** Der PCM-Pfad sammelt nur Kopien der Eingangsblöcke; Analyse (`metrics()`, `analyser`) liest parallel, ohne je zu schreiben.
- **Kein Upload, keine Hintergrundaufnahme:** Start nur per Nutzerklick (Freigabe-Dialog), sichtbare REC-LED + globales Badge, automatische Freigabe bei Stop/Tab-Verlust/Limit (10 Min → Speicherschutz).
- **Registry statt Dublette:** Übernahme nutzt exakt dieselbe Pipeline wie Loop-Transfer (`makePlaylistTrack` → `setPlaylistSynced`).

## 2 · Implementierte Dateien

| Datei | Inhalt |
|---|---|
| `src/lib/audio/eaiCapture.ts` | Engine: `startBrowserCapture`, `EaiSession`, `updateMetrics` (Peak/RMS/Clipping/NaN/Dropout), `concatBlocks`, `EaiError` |
| `src/pages/Capture.tsx` | UI: Quelle, Start/Stop, REC-LED, Live-Metriken/Pegel/Spektrum, Übernahme (Bibliothek/Studio), WAV-Export 16/24/32, Desktop-Hinweis |
| `src/lib/store.ts` | `PageId + "capture"`, `eaiRecording` (globales Badge), `adoptCaptureAsTrack`, `adoptCaptureForStudio` |
| `src/App.tsx` | Nav „External Audio" (Spezial-Engines), Titel, Render, REC-Badge |
| `src/lib/audio/__tests__/eaiCapture.test.ts` | 12 Tests (Metriken, PCM, Lifecycle, Fehlerpfade, Registry) |

## 3 · Desktop-Loopback (Modus 2) – Spezifikation, NICHT implementiert

**Warum nicht:** Eine reine Browser-PWA kann ohne explizite Systemkomponente kein systemweites Audio abgreifen; die Sandbox hat keinen PipeWire-Daemon (`pipewire/pactl` nicht vorhanden) – Code ohne Prüfbarkeit wäre ein ungetestetes Versprechen.

**Plan (Referenz Linux, später WASAPI/CoreAudio):**
1. Native Komponente (kleines CLI, z. B. Rust/C) liest die **Monitor-Quelle** des aktiven Ausgangs (`pw-record --target <monitor>` bzw. PipeWire-Loopback-Modul) als PCM in eine lokal lesende Pipe/FIFO – **keine Root-Rechte**, keine Systemkonfiguration, nur Nutzer-Session.
2. App verbindet sich über eine lokale, vom Nutzer gestartete Brücke (z. B. `localhost`-WebSocket mit One-Shot-Token) – Freigabe bleibt sichtbar und manuell.
3. Ausgabe fließt in **dieselbe `EaiSession`-Schnittstelle** (einheitlicher Pfad, s. §1).
4. Anwendungs-Isolierung (nur Spotify etc.): PipeWire-App-Filter prüfen; nur implementieren, wenn der Architekturbedarf real bestätigt ist.

**Grenzen (einhaltlich):** kein DRM-/Access-Control-Umgehen, keine versteckte Aufnahme, keine Automatisierung ohne Nutzerhandlung.

## 4 · Kompatibilität (Stand: Spezifikation, ECHTE Browser-Messung OFFEN)

| Plattform | Browser-Capture | Anmerkung |
|---|---|---|
| Chrome/Edge Desktop | erwartet ✓ | „Share tab audio" / „Share entire screen" mit Ton |
| Firefox | erwartet ✓ | Audio-Freigabe beim Teilen zusetzen |
| Safari | eingeschränkt | getDisplayMedia-Audio unzuverlässig → Fallback nötig |
| Mobile PWA | meist ✗ | keine Tab-Audio-Freigabe → Klartext-Fehler (`unsupported`) |
| Linux PipeWire | OFFEN | Modus 2 (§3) |

**OFFEN (Gate):** echter Aufnahme-Test in Chrome+Firefox an der Live-Preview (Page „External Audio"): Freigabe, Wiedergabe parallel, Pegel, WAV-Abgleich, Stop-Freigabe.

## 5 · Teststatus (reproduzierbar)

| Befehl (CWD `google_drive/extracted`) | Ergebnis |
|---|---|
| `npx vitest run src/lib/audio/__tests__/eaiCapture.test.ts` | **12/12 PASS** |
| `npx tsc --noEmit` | **0 Fehler** |

Nicht durchgeführt: echte Browser-Aufnahme (s. §4), Desktop-Loopback (§3).

## 6 · Roadmap (Schnittstellen vorbereitet)

1. **EAI 1.0** ✓ Capture + Live-Metriken + Registry/WAV — *jetzt*
2. **EAI 2.0** Signal Intelligence: True-Peak-Live, Transienten, STFT auf dem Capture-Pfad (Module in `analysis.ts` wiederverwenden)
3. **EAI 3.0** Fingerprinting/Referenz-Suche über `buildTrackIntelligence`/Camelot
4. **EAI 4.0** Adaptive DSP: Capture-Profile → Rack/Decision-Engine
5. **EAI 5.0** Routing: mehrere Quellen, A/B-Referenzmodus (externer Stream vs. eigene Bearbeitung)

## 7 · Risiken & offene Punkte

- **Ram:** intern Float32 (≈0,4 MB/s stereo) → 10-Min-Limit automatisch; längere Aufnahmen als Iteration (Stream-zu-Disk).
- ~~**ScriptProcessor** deprecated~~ → **E3 ERLEDIGT (2026-12-14):** AudioWorklet
  als Blob-Modul (`eai-capture`; sammelt die 128er-Render-Quanta des
  AudioThreads zu `EAI_BLOCK_SIZE`-Blöcken und schickt sie per
  `port.postMessage` an den Hauptthread) mit automatischem
  ScriptProcessor-Fallback (alte Browser, jsdom-Tests). Beide Pfade
  teilen sich einen `ingestBlock`-Faktor (Metriken/PCM/Limit unverändert).
  Tests: 2 neue Worklet-/Fallback-Tests (eaiCapture 14/14).
  OFFEN: echter Browser-Durchsatz-/Dropout-Vergleich gehört zur
  E2-Abnahme an der Preview.
- **Safari/mobile:** `unsupported`-Pfad getestet, aber echte Geräte OFFEN.
- **Kein Commit/Push ohne Owner-Freigabe** (Auftragsvorbehalt).
