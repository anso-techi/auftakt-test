#!/bin/bash
# Bei jedem Start des Codespaces: einrichten, was fehlt, dann Auftakt mit frischen Demodaten
# starten. Alles landet in /tmp/auftakt-vorschau.log; nachsehen mit
#   tail -n 30 /tmp/auftakt-vorschau.log
# Von Hand neu starten (z. B. nach einem Fehler): bash .devcontainer/start.sh
cd "$(dirname "$0")/.."
# Immer „localhost“ abfragen, nie 127.0.0.1: Im Codespace lauscht Vite auf ::1 (04.12.2026).
LOG=/tmp/auftakt-vorschau.log
exec > >(tee -a "$LOG") 2>&1
echo "== $(date '+%d.%m. %H:%M') Vorschau startet"
if ! bash .devcontainer/setup.sh; then
  echo "FEHLER: Einrichtung fehlgeschlagen (siehe Zeilen darüber)."
  exit 1
fi
# Eine laufende Vorschau samt Server und Vite ganz beenden, sonst verweigert Vite den Neustart.
PIDFILE=/tmp/auftakt-vorschau.pid
[ -f "$PIDFILE" ] && kill -- -"$(cat "$PIDFILE")" 2>/dev/null
pkill -f "scripts/demo.mjs" 2>/dev/null
for _ in $(seq 1 30); do
  curl -fs -o /dev/null http://localhost:5317/ || curl -fs -o /dev/null http://localhost:4317/api/health || break
  sleep 0.5
done
setsid nohup npm run demo >> "$LOG" 2>&1 < /dev/null &
echo $! > "$PIDFILE"
echo "Auftakt startet mit Demodaten …"
for _ in $(seq 1 300); do
  if curl -fs -o /dev/null http://localhost:5317/; then
    echo "OK: Auftakt läuft (Port 5317)."
    exit 0
  fi
  sleep 1
done
echo "FEHLER: Auftakt antwortet nach 5 Minuten nicht (siehe Protokoll darüber)."
exit 1
