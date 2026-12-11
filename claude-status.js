'use strict';
// Was die Claude-Code-Sitzungen gerade tun: hook.js schreibt, die App liest.
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIR = path.join(os.homedir(), '.whipcap', 'state');
// Danach gilt ein Eintrag als verwaist (z. B. App abgestuerzt)
const MAX_AGE = { working: 15 * 60_000, permission: 30 * 60_000, done: 60_000 };

// Aus dem Werkzeugnamen wird nur die Art der Taetigkeit gemerkt
const ACTIVITY = {
  Read: 'read', Grep: 'read', Glob: 'read', LS: 'read', NotebookRead: 'read', WebFetch: 'read', WebSearch: 'read',
  Edit: 'code', Write: 'code', NotebookEdit: 'code',
  Bash: 'run', PowerShell: 'run'
};
const ASKS = ['AskUserQuestion', 'ExitPlanMode'];
const MODES = { prompt: 'working', tool: 'working', working: 'working', failed: 'working', permission: 'permission', done: 'done' };

// Neuer Eintrag einer Sitzung nach einem Hook; null = nichts schreiben.
// at ist der Startzeitpunkt des Hooks: Hooks laufen nebeneinander, ein verspaeteter darf nichts Neueres ueberschreiben.
function nextEntry(mode, data, prev, at) {
  let state = MODES[mode];
  if (!state || (prev && prev.at > at)) return null;
  if (mode === 'tool' && ASKS.includes(data.tool_name)) state = 'permission';
  const running = prev && prev.state !== 'done' && mode !== 'prompt';
  const folder = String(data.cwd || '').split(/[\\/]/).filter(Boolean).pop() || (prev && prev.project) || '';
  return {
    state,
    at,
    since: (running && prev.since) || at,
    project: folder.length > 24 ? `${folder.slice(0, 23)}…` : folder,
    activity: data.tool_name ? ACTIVITY[data.tool_name] || '' : (running && prev.activity) || '',
    failedAt: mode === 'failed' ? at : (prev && prev.failedAt) || 0
  };
}

function summarize(entries, now) {
  const fresh = entries.filter((e) => now - e.at < (MAX_AGE[e.state] || 0));
  const newest = (s) => fresh.filter((e) => e.state === s).sort((a, b) => b.at - a.at)[0];
  const done = newest('done');
  const lead = newest('permission') || newest('working');
  return {
    state: lead ? lead.state : 'idle',
    doneAt: done ? done.at : 0,
    doneProject: (done && done.project) || '',
    project: (lead && lead.project) || '',
    activity: (lead && lead.activity) || '',
    since: (lead && lead.since) || 0,
    failedAt: Math.max(0, ...fresh.map((e) => e.failedAt || 0))
  };
}

function read(dir = DIR) {
  const entries = [];
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      try { entries.push(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))); }
      catch { /* wird gerade geschrieben */ }
    }
  } catch { /* noch keine Hooks gelaufen */ }
  return summarize(entries, Date.now());
}

module.exports = { read, summarize, nextEntry, DIR };
