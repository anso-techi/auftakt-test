// Macht den ausgecheckten Quelltext im Codespace zur Browser-Vorschau („Auftakt Vorschau“).
//
// Lebt nur im Fork anso-techi/auftakt-test und läuft nur beim Anlegen eines Codespaces
// (.devcontainer/setup.sh), nie im Hauptrepo und nie in einem Commit. Der Codespace ist privat
// (hinter dem GitHub-Login seiner Besitzerin) und läuft nur mit Demodaten (`npm run demo`).
//
// Der Server lässt absichtlich nur Anfragen an localhost und von einer festen Liste von
// Absendern zu (server/src/index.ts, Schutz gegen DNS-Rebinding und fremde Webseiten). Die
// Vorschau öffnet das für GENAU EINE Adresse: die weitergeleitete Adresse dieses Codespaces.
// Jede andere fremde Adresse bleibt gesperrt. Jede Ersetzung muss genau einmal passen.
import { readFileSync, writeFileSync } from 'node:fs';

const name = process.env.CODESPACE_NAME;
const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev';
if (!name || !/^[a-z0-9-]+$/i.test(name) || !/^[a-z0-9.-]+$/i.test(domain)) {
  console.error('Vorschau: kein Codespace erkannt (CODESPACE_NAME fehlt). Nichts geändert.');
  process.exit(1);
}
const host = `${name}-5317.${domain}`.toLowerCase();
const origin = `https://${host}`;

function patch(file, from, to, why) {
  const src = readFileSync(file, 'utf8');
  if (src.includes(to)) {
    console.log(`ok  ${file}: ${why} (schon angepasst)`);
    return;
  }
  const count = src.split(from).length - 1;
  if (count !== 1) {
    console.error(`Vorschau: „${from}“ in ${file} erwartet genau 1×, gefunden ${count}×. Zweck: ${why}.`);
    process.exit(1);
  }
  writeFileSync(file, src.replace(from, () => to));
  console.log(`ok  ${file}: ${why}`);
}

// 1. Server: die Codespace-Adresse als Host und als Absender zulassen, sonst nichts.
patch(
  'server/src/index.ts',
  "const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);",
  `const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', ${JSON.stringify(host)}]);\n` +
    `ALLOWED_ORIGINS.add(${JSON.stringify(origin)}); // Auftakt Vorschau (Codespace)`,
  `nur ${origin} zusätzlich zulassen`,
);

// 2. Vite: dieselbe Adresse zulassen; kein Live-Neuladen (in der Vorschau ändert niemand Code).
patch(
  'client/vite.config.ts',
  '    strictPort: true,',
  `    strictPort: true,\n    allowedHosts: [${JSON.stringify(host)}],\n    hmr: false,`,
  'Vite für die Codespace-Adresse',
);
