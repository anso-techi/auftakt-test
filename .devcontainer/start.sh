#!/bin/bash
# Bei jedem Start des Codespaces: Auftakt mit frischen Demodaten starten (Log: /tmp/auftakt-vorschau.log).
cd "$(dirname "$0")/.."
pkill -f "scripts/demo.mjs" 2>/dev/null || true
setsid nohup npm run demo > /tmp/auftakt-vorschau.log 2>&1 < /dev/null &
