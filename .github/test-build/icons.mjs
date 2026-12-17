// Erzeugt .github/test-build/icon.ico, das Windows-Logo von „Auftakt Test“: orange statt
// dunkelgrau, ab 32 px mit einem Band „TEST“. So ist die Test-App in Taskleiste, Startmenü
// und auf dem Desktop nicht mit der echten zu verwechseln. test-build.yml baut sie statt
// build/icon.ico ein (`-c.win.icon`).
//
// Das Bild selbst kommt aus upstreams scripts/icons.mjs (gleiche Vorlage logo.svg, gleiche
// Behandlung kleiner Größen); hier ändern sich nur Farbe und Band. Neu erzeugen, wenn
// upstream das Logo ändert. Braucht wie upstream `rsvg-convert` (Linux: librsvg2-bin).
//
// Aufruf (im Wurzelverzeichnis des Forks): node .github/test-build/icons.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ORANGE = '#f97316'; // wie Rahmen und Schild aus variant.mjs
const INK = '#3c3c3b';
const OUT = new URL('./icon.ico', import.meta.url);

/** `from` muss genau einmal vorkommen, sonst hat upstream umgebaut. */
function swap(src, from, to, what) {
  const count = src.split(from).length - 1;
  if (count !== 1) throw new Error(`${what}: „${from}“ erwartet genau 1×, gefunden ${count}×`);
  return src.replace(from, () => to);
}

const work = mkdtempSync(join(tmpdir(), 'auftakt-test-icons-'));
try {
  // upstreams Skript als Bibliothek laden: statt main() auszuführen, seine Bausteine exportieren.
  const lib = join(work, 'icons.mjs');
  writeFileSync(
    lib,
    swap(
      readFileSync('scripts/icons.mjs', 'utf8'),
      '\nmain();\n',
      '\nexport { extractFigure, iconSvg, buildIco, ICO_SIZES };\n',
      'scripts/icons.mjs',
    ),
  );
  const { extractFigure, iconSvg, buildIco, ICO_SIZES } = await import(pathToFileURL(lib).href);
  const figure = extractFigure(readFileSync('logo.svg', 'utf8'));

  const testSvg = (size) => {
    let svg = swap(iconSvg(figure, 'win', size), `fill="${INK}"`, `fill="${ORANGE}"`, 'Platte');
    // Darunter wäre die Schrift nur noch ein Streifen; dort trägt allein die Farbe.
    if (size >= 32) {
      svg = swap(
        svg,
        '</g></g>\n</svg>',
        `</g>\n<rect x="0" y="742" width="1024" height="282" fill="${INK}"/>\n` +
          '<text x="512" y="955" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" ' +
          'font-weight="700" font-size="230" letter-spacing="12" fill="#ffffff">TEST</text>\n</g>\n</svg>',
        'Band',
      );
    }
    return svg;
  };

  const entries = ICO_SIZES.map((size) => {
    const svg = join(work, `${size}.svg`);
    const png = join(work, `${size}.png`);
    writeFileSync(svg, testSvg(size));
    execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), svg, '-o', png]);
    return { size, data: readFileSync(png) };
  });
  writeFileSync(OUT, buildIco(entries));
  console.log(`ok  .github/test-build/icon.ico (${ICO_SIZES.join(', ')} px)`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
