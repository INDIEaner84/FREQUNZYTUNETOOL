# Mutationstest-Bericht — Mastering-Reparatur

Erzeugt von `tools/mutation-check.mjs` (deterministisch, ohne Netzwerk/Dev-Abhängigkeiten).
Jede Mutation entfernt genau eine reparierte Regel; „getötet" heißt, dass ein echter
Unit-/Integrations-/E2E-Test rot wurde.

**Mutations-Score: 100 % (1/1 getötet)**

Keine überlebenden Mutanten.

| ID | Bereich | Mutierte Regel | Datei | Ergebnis |
|---|---|---|---|---|
| CLEARALL-JAMS | F | „Alle lokalen Daten löschen“ lässt Jams stehen | `src/lib/storage.ts` | ✅ getötet |

Reproduktion:

```bash
cd google_drive/extracted
node tools/mutation-check.mjs --list          # Mutationen anzeigen
node tools/mutation-check.mjs                 # alle laufen lassen
node tools/mutation-check.mjs --only=GAIN01-GATE,NORM-OFF
```

Hinweis: Der Ablauf stellt jede Quelldatei in `finally` wieder her. Ein Abbruch
(Ctrl-C, Timeout) kann höchstens die gerade mutierte Datei betreffen – im Zweifel
`git diff` prüfen und `git checkout -- <datei>` ausführen.
