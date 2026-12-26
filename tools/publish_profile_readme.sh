#!/usr/bin/env bash
# Publiziert das GitHub-Profil-README (Profil-Repo INDIEaner84/INDIEaner84).
#
# Wichtig: Ein GitHub-App-Installationstoken darf keine NEUEN Repositories
# anlegen (403 "Resource not accessible by integration"). Das Profil-Repo muss
# daher einmalig manuell angelegt werden:
#
#   https://github.com/new   ->  Repository name: INDIEaner84
#                                ->  Public
#                                ->  "Add a README file" (optional)
#
# Danach dieses Skript ausfuehren - es schreibt README + Logo per Contents-API.
set -uo pipefail

REPO_OWNER="INDIEaner84"
REPO_NAME="INDIEaner84"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_README="$HERE/docs/PROFILE_README.md"
SRC_LOGO="$HERE/google_drive/extracted/public/icon-1254.png"

if [ ! -f "$SRC_README" ]; then
  echo "FEHLER: Quelle fehlt: $SRC_README" >&2
  exit 1
fi

if ! gh repo view "$REPO_OWNER/$REPO_NAME" >/dev/null 2>&1; then
  cat >&2 <<EOF
FEHLER: Profil-Repo $REPO_OWNER/$REPO_NAME existiert nicht.
  Bitte einmalig anlegen: https://github.com/new
    - Repository name: $REPO_NAME
    - Public
  Danach: bash tools/publish_profile_readme.sh
EOF
  exit 1
fi

put_file() {
  local path="$1" file="$2" msg="$3" sha=""
  sha=$(gh api "repos/$REPO_OWNER/$REPO_NAME/contents/$path" --jq .sha 2>/dev/null || echo "")
  if [ -n "$sha" ]; then
    gh api --method PUT "repos/$REPO_OWNER/$REPO_NAME/contents/$path" \
      -f message="$msg" -f content="$(base64 -w0 "$file")" -f sha="$sha" >/dev/null
  else
    gh api --method PUT "repos/$REPO_OWNER/$REPO_NAME/contents/$path" \
      -f message="$msg" -f content="$(base64 -w0 "$file")" >/dev/null
  fi
  echo "published: $path"
}

put_file "README.md" "$SRC_README" "docs: Profil-README aktualisieren"

if [ -f "$SRC_LOGO" ]; then
  TMP_LOGO="$(mktemp -d)/muscal-logo.png"
  cp "$SRC_LOGO" "$TMP_LOGO"
  put_file "assets/muscal-logo.png" "$TMP_LOGO" "assets: Logo aktualisieren"
fi

gh repo view "$REPO_OWNER/$REPO_NAME" --json url --jq '"Profil-Repo: \(.url)"'
