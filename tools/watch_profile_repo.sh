#!/usr/bin/env bash
# Wartet darauf, dass das Profil-Repo INDIEaner84/INDIEaner84 existiert,
# und publiziert dann README + Logo automatisch (once).
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$HERE"
for i in $(seq 1 120); do
  if gh repo view INDIEaner84/INDIEaner84 >/dev/null 2>&1; then
    echo "[watcher] Profil-Repo gefunden - publiziere jetzt (Versuch $i)."
    if bash tools/publish_profile_readme.sh; then
      echo "[watcher] Fertig."
      exit 0
    fi
  fi
  sleep 30
done
echo "[watcher] Zeitfenster abgelaufen - Profil-Repo existiert weiterhin nicht."
exit 1
