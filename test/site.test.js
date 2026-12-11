'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { build } = require('../site/build.js');
const content = require('../site/content.js');
const { base } = require('../site/config.js');

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'whipcap-site-'));
build(out);
const all = fs.readdirSync(out, { recursive: true }).map((f) => f.replace(/\\/g, '/'));
const pages = all.filter((f) => f.endsWith('.html'));

test('beide Sprachen haben dieselben Texte', () => {
  // Wortlisten duerfen je Sprache verschieden lang sein
  const shape = (v) => (Array.isArray(v) && v.every((x) => typeof x === 'string' && !x.includes(' ')) ? 'words'
    : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);
  assert.deepStrictEqual(shape(content.de), shape(content.en));
});

test('alle Seiten entstehen, ohne Luecken', () => {
  for (const page of ['index.html', 'de/index.html', 'privacy.html', 'de/privacy.html', 'imprint.html', 'de/imprint.html', '404.html', 'stage/stage.html']) {
    assert.ok(all.includes(page), page);
  }
  for (const page of pages) {
    const html = fs.readFileSync(path.join(out, page), 'utf8');
    assert.ok(!/undefined|\[object Object\]|\$\{/.test(html), page);
    assert.ok(!/<script(?![^>]*(src=|type="application\/json"))[^>]*>/.test(html), `${page}: Skript im HTML verletzt die CSP`);
    assert.ok(!/\sstyle="/.test(html), `${page}: style-Attribut verletzt die CSP`);
  }
});

test('jede eingebundene Datei ist da und nichts kommt von fremden Servern', () => {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(out, page), 'utf8');
    for (const [, tag, url] of html.matchAll(/<(script|link|img|iframe)\b[^>]*?(?:src|href)="([^"]+)"/g)) {
      assert.ok(!/^(https?:)?\/\//.test(url), `${page}: ${tag} laedt ${url}`);
      const file = url.split(/[?#]/)[0];
      // absolute Pfade (404-Seite) beginnen mit dem Unterordner, unter dem die Website liegt
      const target = file.startsWith('/') ? path.join(out, file.replace(base, '/')) : path.join(out, path.dirname(page), file);
      assert.ok(fs.existsSync(target), `${page}: ${url} fehlt`);
    }
  }
  const css = fs.readFileSync(path.join(out, 'assets', 'site.css'), 'utf8');
  for (const [, url] of css.matchAll(/url\('([^']+)'\)/g)) assert.ok(fs.existsSync(path.join(out, 'assets', url)), url);
});

test('nichts aus private/ kommt auf die Website', () => {
  assert.ok(!all.some((f) => /private|local\.js/.test(f)));
});
