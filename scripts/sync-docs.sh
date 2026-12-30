#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

mkdir -p docs/icons
cp -r src/* docs/
if [ -d icons ]; then
  cp -r icons/* docs/icons/
fi

if ! git diff --quiet -- docs/; then
  git add docs/
  git commit -m "chore: sincronizar docs/ con src/ e icons/"
  echo "docs/ actualizado y commiteado."
else
  echo "docs/ ya estaba sincronizado."
fi
