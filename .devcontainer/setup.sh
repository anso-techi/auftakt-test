#!/bin/bash
# Einmal beim Anlegen des Codespaces: Node aus .nvmrc, Abhängigkeiten, Vorschau-Anpassungen.
# Lebt nur im Fork anso-techi/auftakt-test (siehe .devcontainer/vorschau.mjs).
set -euo pipefail
cd "$(dirname "$0")/.."
V=$(cat .nvmrc)
if [ "$(node --version 2>/dev/null)" != "v$V" ]; then
  T="node-v$V-linux-x64.tar.xz"
  command -v xz >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq xz-utils; }
  curl -fsSLO "https://nodejs.org/dist/v$V/$T"
  curl -fsSL "https://nodejs.org/dist/v$V/SHASUMS256.txt" | grep " $T\$" | sha256sum -c -
  sudo mkdir -p /usr/local/node
  sudo tar -xJf "$T" -C /usr/local/node --strip-components=1
  rm -f "$T"
  for b in node npm npx; do sudo ln -sfn "/usr/local/node/bin/$b" "/usr/local/bin/$b"; done
fi
export ELECTRON_SKIP_BINARY_DOWNLOAD=1  # die Vorschau braucht kein Electron
npm ci
npm --prefix server ci
npm --prefix client ci
node .devcontainer/vorschau.mjs
