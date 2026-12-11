'use strict';
// Baut die Website nach site/dist. Die Buehne ist der echte Code des Overlays aus src/.
// Aufruf: npm run site
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('./config.js');
const content = require('./content.js');
const pages = require('./pages.js');

const root = path.join(__dirname, '..');
// Nur diese Dateien aus src/ gehen ins Netz
const SHARED = ['i18n.js', 'clap-detector.js', 'stats.js', 'sfx.js', 'mic.js', 'draw.js', 'whip.js', 'app.js', 'styles.css'];

function release() {
  const installer = path.join(root, 'dist', 'Whipcap-Setup.exe');
  if (!fs.existsSync(installer)) return {};
  return { sha256: crypto.createHash('sha256').update(fs.readFileSync(installer)).digest('hex') };
}

// Die Buehne ist die Oberflaeche des Overlays plus eine Bruecke zur Seite
function stagePage() {
  return fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8')
    .replace('<link rel="stylesheet" href="styles.css">', '<link rel="stylesheet" href="styles.css">\n  <link rel="stylesheet" href="stage.css">')
    .replace('<script src="i18n.js"></script>', '<script src="shim.js"></script>\n  <script src="i18n.js"></script>');
}

function build(out = path.join(__dirname, 'dist')) {
  fs.rmSync(out, { recursive: true, force: true });
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    fs.writeFileSync(path.join(out, file), text);
  };
  const copy = (from, to) => {
    fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true });
    fs.copyFileSync(from, path.join(out, to));
  };

  for (const file of SHARED) copy(path.join(root, 'src', file), `stage/${file}`);
  copy(path.join(__dirname, 'assets', 'shim.js'), 'stage/shim.js');
  copy(path.join(__dirname, 'assets', 'stage.css'), 'stage/stage.css');
  write('stage/stage.html', stagePage());
  for (const file of ['site.css', 'chase.js', 'page.js', 'own-whip.js', 'mugshots.js', 'letters.js', 'hunt.js', 'lost.js']) {
    copy(path.join(__dirname, 'assets', file), `assets/${file}`);
  }
  copy(path.join(root, 'build', 'icon.png'), 'assets/icon.png');
  copy(path.join(__dirname, 'assets', 'og.png'), 'assets/og.png');
  const fonts = path.join(root, 'node_modules', '@fontsource-variable');
  copy(path.join(fonts, 'anybody', 'files', 'anybody-latin-standard-normal.woff2'), 'fonts/anybody.woff2');
  copy(path.join(fonts, 'atkinson-hyperlegible-next', 'files', 'atkinson-hyperlegible-next-latin-wght-normal.woff2'), 'fonts/atkinson.woff2');
  copy(path.join(fonts, 'anybody', 'LICENSE'), 'fonts/anybody-LICENSE.txt');
  copy(path.join(fonts, 'atkinson-hyperlegible-next', 'LICENSE'), 'fonts/atkinson-LICENSE.txt');

  const { en, de } = content;
  const info = release();
  // ohne fertigen Installer kein Download-Knopf, der ins Leere fuehrt
  const settings = info.sha256 ? config : { ...config, downloadUrl: '' };
  write('index.html', pages.home(en, '', settings, info, 'de/index.html'));
  write('de/index.html', pages.home(de, '../', settings, info, '../index.html'));
  write('privacy.html', pages.privacy(en, '', settings, 'de/privacy.html'));
  write('de/privacy.html', pages.privacy(de, '../', settings, '../privacy.html'));
  write('imprint.html', pages.imprint(en, '', settings, 'de/imprint.html'));
  write('de/imprint.html', pages.imprint(de, '../', settings, '../imprint.html'));
  write('404.html', pages.notFound(en, de, config.base));
  return out;
}

module.exports = { build };

if (require.main === module) {
  const out = build();
  console.log(`Website gebaut: ${out}`);
  const open = [];
  if (!config.sourceUrl) open.push('Adressen (kommen auf GitHub von selbst)');
  if (!config.imprint.name || !config.imprint.contact) open.push('Impressum');
  if (open.length) console.log(`Vor dem Veroeffentlichen in site/config.js ausfuellen: ${open.join(', ')}`);
}
