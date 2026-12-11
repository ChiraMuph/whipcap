'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I18n = require('../src/i18n.js');

const holes = (v) => String(v).match(/\{\w+\}/g) || [];

test('Deutsch und Englisch haben dieselben Texte und Platzhalter', () => {
  const { de, en } = I18n.STRINGS;
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(de).sort());
  for (const key in de) {
    assert.strictEqual(Array.isArray(en[key]), Array.isArray(de[key]), key);
    assert.deepStrictEqual(holes(en[key]).sort(), holes(de[key]).sort(), key);
  }
});

test('waehlt die Sprache und setzt Werte ein', () => {
  assert.strictEqual(I18n.make('de-AT')('permissionOf', { project: 'x' }), 'x braucht dein OK!');
  assert.strictEqual(I18n.make('fr')('permissionOf', { project: 'x' }), 'x needs your OK!');
  assert.ok(Array.isArray(I18n.make('en-US')('lines')));
});

test('alle im Code verwendeten Schluessel gibt es', () => {
  const root = path.join(__dirname, '..');
  const used = new Set();
  for (const file of ['src/app.js', 'src/index.html', 'src/welcome.js', 'src/welcome.html', 'main.js']) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const m of text.matchAll(/\bt\('(\w+)'|data-i18n(?:-title)?="(\w+)"/g)) used.add(m[1] || m[2]);
  }
  assert.ok(used.size > 30, `nur ${used.size} Schluessel gefunden`);
  for (const key of used) assert.ok(key in I18n.STRINGS.de, key);
});
