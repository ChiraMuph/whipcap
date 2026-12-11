'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { summarize, nextEntry } = require('../claude-status.js');

const NOW = 10_000_000;
const e = (state, ago = 0, extra = {}) => ({ state, at: NOW - ago, ...extra });

test('ohne Sitzungen: idle', () => {
  assert.deepStrictEqual(summarize([], NOW), {
    state: 'idle', doneAt: 0, doneProject: '', project: '', activity: '', since: 0, failedAt: 0
  });
});

test('Freigabe geht vor Arbeiten', () => {
  assert.strictEqual(summarize([e('working'), e('permission')], NOW).state, 'permission');
});

test('eine arbeitende Sitzung reicht, fertige melden doneAt', () => {
  const r = summarize([e('working'), e('done', 500)], NOW);
  assert.strictEqual(r.state, 'working');
  assert.strictEqual(r.doneAt, NOW - 500);
});

test('veraltete Eintraege zaehlen nicht', () => {
  assert.strictEqual(summarize([e('working', 20 * 60_000), e('permission', 40 * 60_000)], NOW).state, 'idle');
});

test('Projekt, Taetigkeit und Beginn kommen von der massgeblichen Sitzung', () => {
  const r = summarize([
    e('working', 10, { project: 'alt', activity: 'run', since: NOW - 900 }),
    e('permission', 200, { project: 'whip', activity: 'code', since: NOW - 5000 }),
    e('done', 100, { project: 'fertig', failedAt: NOW - 300 })
  ], NOW);
  assert.strictEqual(r.project, 'whip');
  assert.strictEqual(r.activity, 'code');
  assert.strictEqual(r.since, NOW - 5000);
  assert.strictEqual(r.doneProject, 'fertig');
  assert.strictEqual(r.failedAt, NOW - 300);
});

const data = (tool_name) => ({ cwd: 'C:\\Users\\x\\Desktop\\claude-whip', tool_name, tool_input: { command: 'geheim' } });

test('gespeichert werden nur Zustand, Ordnername und Art der Taetigkeit', () => {
  assert.deepStrictEqual(nextEntry('tool', data('Bash'), null, NOW), {
    state: 'working', at: NOW, since: NOW, project: 'claude-whip', activity: 'run', failedAt: 0
  });
  assert.strictEqual(nextEntry('tool', data('Grep'), null, NOW).activity, 'read');
  assert.strictEqual(nextEntry('tool', data('Edit'), null, NOW).activity, 'code');
  assert.strictEqual(nextEntry('tool', data('mcp__x__y'), null, NOW).activity, '');
});

test('Rueckfragen von Claude zaehlen als Warten', () => {
  assert.strictEqual(nextEntry('tool', data('AskUserQuestion'), null, NOW).state, 'permission');
  assert.strictEqual(nextEntry('tool', data('ExitPlanMode'), null, NOW).state, 'permission');
});

test('die Dauer laeuft ueber eine Aufgabe weiter und beginnt danach neu', () => {
  const start = nextEntry('prompt', data(), null, NOW);
  const later = nextEntry('working', data('Read'), start, NOW + 40_000);
  assert.strictEqual(later.since, NOW);
  const done = nextEntry('done', data(), later, NOW + 50_000);
  assert.strictEqual(nextEntry('tool', data('Read'), done, NOW + 60_000).since, NOW + 60_000);
  assert.strictEqual(nextEntry('prompt', data(), later, NOW + 70_000).since, NOW + 70_000);
});

test('Fehler werden gemerkt', () => {
  const failed = nextEntry('failed', data('Bash'), null, NOW);
  assert.strictEqual(failed.state, 'working');
  assert.strictEqual(failed.failedAt, NOW);
  assert.strictEqual(nextEntry('working', data('Read'), failed, NOW + 10).failedAt, NOW);
});

test('ein verspaeteter Hook ueberschreibt nichts Neueres', () => {
  const waiting = nextEntry('permission', data('Bash'), null, NOW);
  assert.strictEqual(nextEntry('tool', data('Bash'), waiting, NOW - 20), null);
  assert.strictEqual(nextEntry('unsinn', data(), null, NOW), null);
});
