'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Stats = require('../src/stats.js');

test('zaehlt je Tag und summiert die Woche', () => {
  let s = Stats.add({}, '2026-12-10', 'hits', 2);
  s = Stats.add(s, '2026-12-11', 'hits');
  s = Stats.add(s, '2026-12-11', 'cookies');
  s = Stats.add(s, '2026-12-11', 'tasks');
  assert.deepStrictEqual(Stats.day(s, '2026-12-11'), { hits: 1, cookies: 1, tasks: 1 });
  assert.deepStrictEqual(Stats.week(s, '2026-12-11'), { hits: 3, cookies: 1, tasks: 1 });
});

test('aelter als 7 Tage faellt weg, auch ueber den Monatswechsel', () => {
  let s = Stats.add({}, '2026-11-24', 'hits', 5);
  s = Stats.add(s, '2026-11-25', 'hits', 7);
  s = Stats.add(s, '2026-12-01', 'hits');
  assert.deepStrictEqual(Object.keys(s).sort(), ['2026-11-25', '2026-12-01']);
  assert.strictEqual(Stats.week(s, '2026-12-02').hits, 1);
});

test('uebernimmt den alten Tageszaehler', () => {
  assert.strictEqual(Stats.day(Stats.load(null, { day: '2026-12-11', n: 9 }), '2026-12-11').hits, 9);
  const stored = Stats.add({}, '2026-12-11', 'hits');
  assert.strictEqual(Stats.load(stored, { day: '2026-12-11', n: 9 }), stored);
  assert.deepStrictEqual(Stats.load(null, null), {});
});
