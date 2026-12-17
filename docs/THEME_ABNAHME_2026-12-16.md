# THEME-ABNAHME & UX-PRÜFÜBERSICHT — 2026-12-16

**Branch:** `arena/29b91b5b-frequnzytunetool` · **Stand:** Commit `6501f27` (+ lokale Prüferweiterungen, s. u.) · **PR:** #5 (offen)
**Regel:** Visuelle Prüfung wird nur dort als *bestanden* gemeldet, wo sie tatsächlich stattfand. Ohne Browser in der Sandbox ist sie als **OFFEN** markiert.

---

## 1 · Methoden & was wirklich geprüft wurde

| Methode | Status | Nachweis |
|---|---|---|
| Rechnerische WCAG-2.1-Kontrastmessung aller 12 Themes (echte Zahlen) | **DURCHGEFÜHRT** | `src/ui/__tests__/themeMatrix.test.ts` (7 Tests, grün) — Tabelle unten |
| Token-Struktur/Persistenz/Fallback (themeSystem.test) | **DURCHGEFÜHRT** | `src/ui/__tests__/themeSystem.test.ts` (12 Themes, Persistenz-Roundtrip, ungültig → retro-lcd, Legacy club→midnight) |
| DOM-/Boot-Prüfung aller Flächen (jsdom, kein ErrorBoundary, Render >500 Zeichen) | **DURCHGEFÜHRT** | `src/lib/__tests__/boot.test.ts` (grün) |
| Theme-Selektoren im ausgelieferten Bundle (13 `data-theme`) | **DURCHGEFÜHRT** | Bundle-Analyse (f368c65) |
| **Screenshots / Sichtprüfung im echten Browser (Chrome+Firefox)** | **OFFEN** | Sandbox ohne Browser-Executable; Ersatz: Live-Preview **5174**, Checkliste §4 |
| Hover/Active-States visuell | **OFFEN** (Code-geprüft: `--hw-*`-Tokens vorhanden) | CSS-Tokens: disabled/focus/hover in theme-tokens.css |
| Responsive Darstellung im echten Rendering | **OFFEN** (Code-geprüft: keine wandernden Leisten, Tabs ohne Scroll) | d80a6a6; verbleibende `overflow-x-auto` sind Content-Tabellen (Help/Settings/Studio), keine Navigation |
| LCD-Pegel-Scanner (T3) | OFFEN (nicht umgesetzt) | — |

---

## 2 · Kontrast-Messung (WCAG 2.1, Contrast Ratio — gemessen, nicht geschätzt)

Quelle: `theme-tokens.css` (6 Engine) bzw. `index.css` (Klassik + noir-Default `@theme`); LCD für Klassik = `:root`-Defaults.

| Theme | LCD fg/bg | ink/bg | mut/bg | dim/bg | amber/bg |
|---|---|---|---|---|---|
| retro-lcd | **15,17** | 15,79 | 7,34 | 3,91 | 10,64 |
| amber-studio | **10,93** | 16,20 | 7,71 | 3,88 | 10,74 |
| cyber-synth | **14,32** | 17,26 | 7,46 | 3,76 | 7,09 |
| analog-pro | **10,77** | 15,27 | 7,17 | 3,88 | 7,57 |
| vintage-hifi | **13,31** | 15,49 | 7,83 | 4,14 | 13,11 |
| minimal-oled | **21,00** | 19,26 | 8,33 | 4,12 | 18,43 |
| noir (Default) | **15,17** | 16,88 | 7,96 | 4,17 | 10,95 |
| graphite | **15,17** | 16,74 | 8,04 | 4,36 | 9,08 |
| midnight | **15,17** | 17,21 | 8,25 | 4,34 | 13,67 |
| aurora | **15,17** | 17,20 | 8,99 | 4,85 | 12,06 |
| vinyl | **15,17** | 15,75 | 8,20 | 4,41 | 10,12 |
| light | **15,17** | 15,82 | 6,93 | 4,16 | **3,37** |

**Ergebnis:**
- ✅ **LCD-Schrift: alle 12 ≥ 10,77:1** → AA (4,5) und AAA (7) durchgängig erfüllt.
- ✅ **Fließtext (ink): alle 12 ≥ 15,27:1** → AAA.
- ✅ **Sekundärtext (mut): alle 12 ≥ 6,93:1** → AA, nahe AAA.
- ⚠️ **Dezenttext (dim): 3,76–4,85** → AA-Large (≥3) erfüllt, AA-normal (≥4,5) bei 11/12 nicht. Nur für große/dekorative Nebeninfo geeignet — dokumentierter Befund, kein Blocker.
- ⚠️ **light-Theme Akzent amber = 3,37** → nur AA-Large. Für Kleinschrift auf light nachbessern (offener Punkt).
- ⚠️ **light-Mischzustand** (bekannt): VST-/LCD-Defaults bleiben dunkel, während die Seitenflächen aufhellen — bewusst, aber visuell zu prüfen.

---

## 3 · Flächen-Matrix (Struktur- statt Sichtprüfung)

| Fläche | Strukturell geprüft | Visuell geprüft |
|---|---|---|
| Hauptplayer (VST/LCD/Transport) | ✅ Boot-Test, `.vst-*` vollständig auf `--vst-*`/`--hw-*`-Tokens | OFFEN |
| Playlist (inkl. intelligente Leiste) | ✅ Boot-Test, Tailwind-Semantik `text-ink/mut/amber` überall | OFFEN |
| Musikbibliothek | ✅ Boot-Test, gleiche Tokens | OFFEN |
| Queue to Tracks (Fit-Balken) | ✅ Boot-Test | OFFEN |
| Navigation / Workspace-Tabs | ✅ App.tsx, Tabs ohne wandernde Leiste (d80a6a6) | OFFEN |
| Einstellungen + Theme-Karten | ✅ Echte Token-Miniaturen (`data-theme`-Scope), Fallback-Tests | OFFEN |
| Easy DJ (PlaylistDj) | ✅ Boot-Test, Panels auf Theme-Tokens | OFFEN |
| Creative / Frequency Lab | ✅ Boot-Test | OFFEN |
| PRO (Studio/Mastering/Analysis) | ✅ Boot-Test | OFFEN |
| Dialoge/Toasts/Ladezustände | ✅ Tailwind-Semantik (`--color-*` via @theme) | OFFEN |

---

## 4 · Manuelle Checkliste für die Browser-Abnahme (Preview 5174)

Für jedes der 12 Themes (Einstellungen → Design & Theme):
1. [ ] Hauptplayer: LCD lesbar, Scanlines dezent, Transport-Hover sichtbar
2. [ ] Playlist-Details (▾) öffnen: Badges/Balken lesbar
3. [ ] Bibliothek-Suche + Queue-Fit-Balken farblich korrekt
4. [ ] Tabs/Navigation: aktiver Zustand erkennbar, kein Layout-Sprung
5. [ ] Settings: Miniaturen zeigen echte Theme-Farben, Wechsel sofort + **Reload → Persistenz**
6. [ ] Theme „gibtsnicht" in localStorage eintragen → Fallback auf retro-lcd
7. [ ] Mobile Breite (~370 px): kein horizontaler Scroll der Navigation
8. [ ] `prefers-reduced-motion`: Animationen aus, Layout stabil
9. [ ] light-Theme: LCD-Mischzustand und amber-Akzent visuell bewerten
10. [ ] Browser-Konsole: keine Rot-Zeilen

---

## 5 · Offene Mängel (Zusammenfassung)

1. **Screenshot-/Sichtabnahme aller 12 Themes × 10 Flächen — OFFEN** (kein Browser in der Sandbox; Gate: Checkliste §4).
2. dim-Kontrast nur AA-Large (11/12 Themes); light-amber 3,37 (AA-Large).
3. light-Theme-Mischzustand (VST-Defaults dunkel).
4. T3 LCD-Pegel-Scanner, T4 dynamische Hex-Werte (Canvas/Cover), T5 Hover-Live-Vorschau — unverändert offen.

*Erstellt im Rahmen „Final Design Validation" · Messwerte reproduzierbar via `npx vitest run src/ui/__tests__/themeMatrix.test.ts`.*
