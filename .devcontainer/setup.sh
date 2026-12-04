#!/bin/bash
# Einrichtung der Vorschau, nur was fehlt: Node aus .nvmrc, Abhängigkeiten, Vorschau-Anpassungen.
# Läuft aus .devcontainer/start.sh. Lebt nur im Fork anso-techi/auftakt-test.
set -euo pipefail
cd "$(dirname "$0")/.."
SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo
V=$(cat .nvmrc)
if [ "$(node --version 2>/dev/null)" != "v$V" ]; then
  echo "Node $V installieren …"
  T="node-v$V-linux-x64.tar.xz"
  command -v xz >/dev/null || { $SUDO apt-get update -qq && $SUDO apt-get install -y -qq xz-utils; }
  curl -fsSLO "https://nodejs.org/dist/v$V/$T"
  curl -fsSL "https://nodejs.org/dist/v$V/SHASUMS256.txt" | grep " $T\$" | sha256sum -c -
  $SUDO rm -rf /usr/local/node && $SUDO mkdir -p /usr/local/node
  $SUDO tar -xJf "$T" -C /usr/local/node --strip-components=1
  rm -f "$T"
  for b in node npm npx; do $SUDO ln -sfn "/usr/local/node/bin/$b" "/usr/local/bin/$b"; done
fi
echo "Node $(node --version), npm $(npm --version)"
# better-sqlite3 baut beim Installieren mit node-gyp, und das braucht Python, make und einen
# C++-Compiler. Das Codespace-Grundsystem hat sie nicht (am 04.12.2026 daran gescheitert).
if ! command -v python3 >/dev/null || ! command -v make >/dev/null || ! command -v g++ >/dev/null; then
  echo "Bauwerkzeuge installieren (python3, make, g++) …"
  $SUDO apt-get update -qq
  $SUDO apt-get install -y -qq python3 make g++
fi
# Die Markierung liegt in node_modules: `npm ci` löscht sie mit, ein abgebrochener Lauf hinterlässt keine.
if [ ! -f node_modules/.vorschau-installiert ]; then
  echo "Abhängigkeiten installieren …"
  export ELECTRON_SKIP_BINARY_DOWNLOAD=1  # die Vorschau braucht kein Electron
  npm ci
  npm --prefix server ci
  npm --prefix client ci
  touch node_modules/.vorschau-installiert
fi
node .devcontainer/vorschau.mjs
