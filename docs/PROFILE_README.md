<!-- Profil-README – erscheint auf https://github.com/INDIEaner84 -->

<div align="center">

<img src="./assets/muscal-logo.png" width="96" height="96" alt="MUSCAL-Logo" />

# Hi, ich bin **INDIEaner84** 👋

**Ich baue Werkzeuge rund um Audio und Software-Entwicklung, die man
offen besitzen kann: lokal im Browser, ohne Server-Pflicht, ohne Upload.**

</div>

---

## 🎧 Vorstellung

Ich interessiere mich für **Audio, DSP und alles, was man deterministisch
reproduzierbar bauen kann** – und für Software, die ohne Umwege funktioniert.

Mein Hauptprojekt ist **MUSCAL**: eine **Offline-Audio-Workstation im Browser**.
Mastering, Messanalyse, DJ-Mix, Composer, Lernakademie und Jam-Session laufen
darin auf **einer** gemeinsamen Audio-Engine (`masterBus`) – ohne Server,
ohne Telemetrie, ohne KI-Zwang. Wer einen Track prüfen, hören, verändern oder
lernen will, erledigt das in einem Browser-Tab auf dem eigenen Rechner.

Daneben baue ich **Sicherheits-Werkzeuge**, **Peer-to-Peer-Komponenten**,
**Portierungen** und **Agenten-Workflows**, die andere wiederverwenden können.

> **Leitgedanke:** Software, die Audio anfasst, sollte man *besitzen* können –
> ohne Account, ohne Cloud-Zwang und ohne dass irgendwo eine Kopie liegt.
> Deshalb: **lokal, offline, nachvollziehbar.**

---

## 🧭 Meine Prinzipien

| Prinzip | Wie ich es umsetze |
|---|---|
| **Lokal first** | Web Audio API, IndexedDB (Primärquelle) + OPFS-Spiegel, Service Worker. Alles läuft ohne Netz. |
| **KI-frei, wo KI nicht nötig ist** | Analyse, Mastering, Transitions und Lernlogik sind **regelbasiert und deterministisch** – nachvollziehbar statt geraten. KI bleibt bewusst eine Owner-Entscheidung, nicht eine Abhängigkeit. |
| **Ehrliche Labels** | „Verifiziert" heißt mit Messwerten belegt. Was nur rechnerisch getestet ist, wird als solches markiert – Browser-, Geräte- und Hörabnahmen bleiben sichtbar **offen**, statt als erledigt zu gelten. |
| **Deterministisch & testbar** | Fester Zufall im Test, gleiche Eingabe → gleiches Ergebnis. Jede Kernrechnung hat Tests. |
| **Lizenz-sauber** | DSP-Konzepte eigenständig in TypeScript umgesetzt statt Copyleft-Bibliotheken einzubinden – mit Nachweisen in `THIRD_PARTY_LICENSES.md` und `DEPENDENCY_AUDIT.md`. |
| **Ohne Vendor-Lock-in** | Kein Framework-Zwang im Kern, kein CDN, keine Schriftarten-Fremdrequests, restriktive Content-Security-Policy. |

---

## 🎛️ Meine Projekte

| Repository | Worum es geht | Sprache |
|---|---|---|
| [**FREQUNZYTUNETOOL**](https://github.com/INDIEaner84/FREQUNZYTUNETOOL) | **MUSCAL** – Offline-Audio-Workstation (Mastering, Analyse, DJ-Mix, Composer, Lernakademie, Jam) **+** FREQUNZY Tune Tool (Kammerton-Erkennung & -Umnstimmung, 415–528 Hz) | TypeScript |
| [**MUSCAL-Agentic-dev-template**](https://github.com/INDIEaner84/MUSCAL-Agentic-dev-template) | Wiederverwendbare GitHub-Template für autonome Multi-Agent-Entwicklung mit KI-Orchestrierung und persistentem Agentengedächtnis | Python |
| [**MUSCAL-AGI-DEVICE-CLIENT**](https://github.com/INDIEaner84/MUSCAL-AGI-DEVICE-CLIENT) | Browser-OS-Schicht: WebGPU-Sync, WebRTC, Geräteanbindung | TypeScript |
| [**Sonic-DSP-Sound-modulation-Matrix**](https://github.com/INDIEaner84/Sonic-DSP-Sound-modulation-Matrix) | Sound-Manipulation und Modulationsmatrix | JavaScript |
| [**muscal-proof-verifer**](https://github.com/INDIEaner84/muscal-proof-verifer) | Reproduzierbare Offline-Verifikation von Proof-Artefakten des MUSCAL-Ökosystems | — |
| [**CyberGuardian**](https://github.com/INDIEaner84/CyberGuardian) | Ethical-Hacking- & Security-Suite | Python |
| [**QR-CONNECT-p2p**](https://github.com/INDIEaner84/QR-CONNECT-p2p) | Peer-to-Peer-Verbindung per QR | — |
| [**Bioresonaztherapy-**](https://github.com/INDIEaner84/Bioresonaztherapy-) | CLI für Spooky2 in einem Podman-Container, mit GUI und Jupyter-Workflow | C++ |
| [**OpenApoc**](https://github.com/INDIEaner84/OpenApoc) | Open-Source-Neuimplementierung der XCOM-Apocalypse-Engine | C++ |
| [**tmp**](https://github.com/INDIEaner84/tmp) | Unabhängige Proof-Verifikations-Komponente für das MUSCAL-Ökosystem | — |

---

## 🎚️ Woran ich gerade arbeite

### MUSCAL – was bereits steht

*Stand: Commit `22ef9f7` (14.12.2026) · `tsc` fehlerfrei · **459/459 Tests** in 51 Dateien grün · Produktions-Build läuft durch*

**Analyse & Mastering**
- Deterministische Messanalyse: **LUFS nach ITU-R BS.1770-4 / EBU R128**, True-Peak (4×-Polyphasen-Sinc), Crest-Faktor, Dynamik
- Regelbasiertes Mastering mit Lookahead-True-Peak-Limiter – jeder Regler hat einen messbaren Effekt
- **Kammerton & Tuning**: A4-Erkennung (415/421,6/430,54/432/435/440/442/444/528 Hz), cent-genau, mit Tonart-Erkennung (Dur/Moll)
- Export als WAV (16/24 Bit) mit TPDF-Dither, Master-Zielpegel für Spotify, Apple Music, YouTube, Amazon Music, Tidal, Deezer

**DJ-Mix**
- Zwei Decks mit **Camelot**-Harmonik, **Equal-Power**-Übergängen und Beatgrid
- „Das Deck bestimmt das Ziel, die Bibliothek liefert den Inhalt": Track-Auswahl zielt immer auf ein Deck, Laden startet **nicht** automatisch
- Auto-Cues, Loop-Section, Master-Ausgang mit Ausgabegeräte-Wahl (`setSinkId`)

**Kreativ & Lernen**
- **Composer mit Piano-Roll**: Pattern-Versionierung (jede Änderung hängt eine Version an, nichts wird überschrieben), Take → Pattern, **.mid-Export**
- **Stimmen-A/B mit Equal-Power-Crossfade** (0–2000 ms) – beide Stimmen gleichzeitig, konstante Gesamtleistung
- **Lernakademie** mit echten Messwerten statt Fake-Feedback: „Falscher Ton" (Skala aus der erkannten Tonart) und „Klangquelle lesen" (Onsets, Centroid, Flatness)
- **Jam Machine** mit Akkord-Engine, Progressionen, Sync-Warteschlange und Offline-Rückfall

**Offline & Datenschutz**
- IndexedDB als Primärquelle, **OPFS-Spiegel** für schnelle Offline-Dateien (Chrome/Edge – ohne OPFS laufen alle Funktionen als ehrliche No-Ops)
- Service Worker mit App-Shell-Precache, restriktive CSP, **keine externen Requests, keine Telemetrie**
- Feature-Gates pro Browser: die App bleibt ohne MIDI, ohne Worklet, ohne WakeLock voll benutzbar

### Ehrlich offen

Was ich nicht in einem Browser-Test nachweisen kann, steht auch als offen drin:
Geräte- und Hörabnahmen (MIDI-Clock, Ausgabegeräte, Crossfade-Hörprobe, Mobile-DJ,
Touch & Drag-and-Drop), die PWA-Installation im echten Browser, OPFS mit echter
Browser-Quote sowie Entscheidungen, die am Eigentümer hängen (Feature-Freeze,
Desktop-Wrapper, KI-Freigabe).

---

## 🛠️ Werkzeuge, mit denen ich arbeite

- **Audio/DSP:** Web Audio API, Web Worker für Rendering, OfflineAudioContext, eigene FFT-/Loudness-/Limiter-Implementierungen
- **Frontend:** TypeScript, React 19, Vite 7, Tailwind CSS 4, PWA (Service Worker, Manifest, OPFS, IndexedDB)
- **Test & Qualität:** Vitest, jsdom, striktes `tsc`, CI auf jedem Push
- **Werkzeuge & Portierungen:** Python, C++, Container-Workflows (Podman), Jupyter
- **Agenten-Entwicklung:** Multi-Agent-Orchestrierung mit GitHub Actions und persistentem Agentengedächtnis

---

## 📬 Kontakt

Fragen, Kritik oder ein Fund aus der Praxis sind willkommen – am besten als
**Issue** im jeweiligen Repository. Ich arbeite nachvollziehbar und antworte
auf konkrete, reproduzierbare Beobachtungen.

<sub>Profil-README · Stand Dezember 2026 · Quellcode & Doku: <a href="https://github.com/INDIEaner84/FREQUNZYTUNETOOL">FREQUNZYTUNETOOL</a></sub>
