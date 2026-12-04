// Macht aus dem ausgecheckten Auftakt-Quelltext die Testvariante „Auftakt Test“.
//
// Lebt nur im Fork anso-techi/auftakt-test und läuft nur im Workflow test-build.yml, nie im
// Hauptrepo. Die Test-App wird auf einem Arbeitsrechner NEBEN der echten Auftakt-Installation
// benutzt und darf deren Daten unter keinen Umständen erreichen. Jede Ersetzung muss deshalb
// genau einmal passen: Hat upstream den Quelltext umgebaut, bricht der Bau ab, statt eine
// Test-App zu liefern, die still mit der echten kollidiert.
//
// Name, appId, productName und Updater-Ziel setzt der Workflow über electron-builder; hier
// steht nur, was im Quelltext selbst geändert werden muss.
//
// Aufruf (im Wurzelverzeichnis des Auftakt-Quelltexts):
//   TEST_BRANCH=<branch> TEST_RUN=<nr> node <pfad>/variant.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const branch = process.env.TEST_BRANCH || '?';
const run = process.env.TEST_RUN || '?';

function patch(file, from, to, why) {
  const src = readFileSync(file, 'utf8');
  const count = src.split(from).length - 1;
  if (count !== 1) {
    console.error(
      `::error file=${file}::Testvariante: „${from}“ erwartet genau 1×, gefunden ${count}×. ` +
        `Zweck: ${why}. Muster in .github/test-build/variant.mjs an den neuen Quelltext anpassen.`,
    );
    process.exit(1);
  }
  // Funktion statt String, damit `$&` & Co. im Ersatztext nichts bedeuten.
  writeFileSync(file, src.replace(from, () => to));
  console.log(`ok  ${file}: ${why}`);
}

const html = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 1. Eigener Port. Die echte App lauscht auf 127.0.0.1:4317, und eine zweite App, die dort
//    eine Antwort bekommt, öffnet ihr Fenster gegen die Datenbank der ERSTEN (siehe den
//    Kommentar zu requestSingleInstanceLock in electron/main.ts). Die Sperre dagegen greift
//    hier nicht, weil sie am Datenordner hängt und die Test-App einen eigenen hat.
patch(
  'electron/main.ts',
  'Number(process.env.AUFTAKT_PORT) || 4317',
  'Number(process.env.AUFTAKT_PORT) || 4417',
  'eigener Port 4417, nie der Server der echten App',
);

// 2. Eigene Taskleisten-Kennung, passend zur appId aus dem Workflow.
patch(
  'electron/main.ts',
  "app.setAppUserModelId('com.auftakt.app')",
  "app.setAppUserModelId('com.auftakt.app.test')",
  'eigene Taskleisten-Kennung',
);

// 3. Keine Sicherungen. Jede Sicherung legt einen datierten Ordner „auftakt…“ an und löscht
//    alles über den neuesten 30 (BACKUP_KEEP). Zeigt die Test-App auf denselben Ordner wie
//    die echte, würden Test-Starts deren Sicherungen verdrängen.
patch(
  'server/src/routes/backup.ts',
  'export function runBackup(backupDir: string): { dir: string; files: string[] } {',
  'export function runBackup(backupDir: string): { dir: string; files: string[] } {\n' +
    "  throw new Error('Auftakt Test legt keine Sicherungen an.');",
  'Sicherungen abgeschaltet',
);

// 4. Und deshalb auch nie nach einem Sicherungsordner fragen.
patch(
  'server/src/routes/backup.ts',
  'prompted: cfg.prompted',
  'prompted: true',
  'keine Frage nach einem Sicherungsordner',
);

// 5. Kein Updater, weder Suche noch Installation. Ein Update für „Auftakt Test“ wäre ein
//    normaler Auftakt-Installer, und der würde die ECHTE Installation ersetzen. Zusätzlich
//    zeigt das Updater-Ziel auf den Fork, der keine Releases hat (siehe test-build.yml).
patch(
  'electron/updater.ts',
  "const canInstall = () => process.platform === 'win32' && app.isPackaged;",
  'const canInstall = () => false;',
  'nie ein Update installieren',
);
patch(
  'electron/updater.ts',
  'async function performCheck(): Promise<UpdateStatus> {',
  'async function performCheck(): Promise<UpdateStatus> {\n' +
    "  throw new Error('Auftakt Test sucht keine Updates.');",
  'nie nach Updates suchen',
);

// 6. Unverwechselbar: Fenstertitel, oranger Rahmen und Schild „TESTVERSION“ (nicht im Druck).
patch('client/index.html', '<title>Auftakt</title>', '<title>Auftakt TEST</title>', 'Fenstertitel');
const label = html(`TESTVERSION · ${branch} · #${run}`);
patch(
  'client/index.html',
  '</body>',
  '<style>@media print{.auftakt-test-mark{display:none!important}}</style>\n' +
    '<div class="auftakt-test-mark" aria-hidden="true" style="position:fixed;inset:0;' +
    'border:4px solid #f97316;pointer-events:none;z-index:2147483647"></div>\n' +
    '<div class="auftakt-test-mark" aria-hidden="true" style="position:fixed;left:50%;bottom:0;' +
    'transform:translateX(-50%);padding:2px 12px;background:#f97316;color:#fff;' +
    'font:600 12px/1.7 system-ui,sans-serif;border-radius:6px 6px 0 0;pointer-events:none;' +
    `z-index:2147483647">${label}</div>\n</body>`,
  'TESTVERSION-Rahmen und -Schild',
);
