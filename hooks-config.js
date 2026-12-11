'use strict';
// Traegt die Whipcap-Hooks in die Claude-Code-Einstellungen ein und wieder aus.
// Fremde Eintraege bleiben unangetastet.
const fs = require('fs');
const os = require('os');
const path = require('path');

// Ereignis in Claude Code -> Aufruf von hook.js
const EVENTS = [
  ['UserPromptSubmit', 'prompt'],
  ['PreToolUse', 'tool'],
  ['PostToolUse', 'working'],
  ['PostToolUseFailure', 'failed'],
  ['PermissionRequest', 'permission'],
  ['Stop', 'done'],
  ['Interrupt', 'idle'],
  ['SessionEnd', 'idle']
];

// Installiert: ueber eine .cmd laeuft hook.js mit Whipcap.exe als Node, Node muss nicht installiert sein
const packagedHook = (resources) => ({ command: 'cmd.exe', args: ['/d', '/c', path.join(resources, 'hook', 'whipcap-hook.cmd')] });
// Aus dem Quellordner
const sourceHook = (folder) => ({ command: 'node', args: [path.join(folder, 'hook.js').replace(/\\/g, '/')] });

const isOurs = (h) => [h.command, ...(h.args || [])].some((s) =>
  /whipcap-hook\.cmd"?$/i.test(s) || /(claude-whip|whipcap)[\\/]hook\.js\b/i.test(s));

const entry = (base, mode) => ({ type: 'command', command: base.command, args: [...base.args, mode], async: true });

// Gehoert der Hook zu genau dieser Installation?
const from = (base) => (h) => h.command === base.command && base.args.every((a, i) => (h.args || [])[i] === a);

function disconnect(settings, match = isOurs) {
  const out = structuredClone(settings);
  if (!out.hooks) return out;
  for (const event of Object.keys(out.hooks)) {
    const groups = out.hooks[event];
    if (!Array.isArray(groups) || !groups.some((g) => (g.hooks || []).some(match))) continue;
    const kept = groups
      .map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !match(h)) }))
      .filter((g) => g.hooks.length);
    if (kept.length) out.hooks[event] = kept;
    else delete out.hooks[event];
  }
  if (!Object.keys(out.hooks).length) delete out.hooks;
  return out;
}

function connect(settings, base) {
  const out = disconnect(settings);
  out.hooks = out.hooks || {};
  for (const [event, mode] of EVENTS) {
    out.hooks[event] = [...(out.hooks[event] || []), { hooks: [entry(base, mode)] }];
  }
  return out;
}

// 'none' = nicht verbunden, 'current' = so wie jetzt noetig, 'other' = veraltet oder andere Installation
function state(settings, base) {
  const ours = [];
  for (const [event, groups] of Object.entries(settings.hooks || {})) {
    for (const group of Array.isArray(groups) ? groups : []) {
      for (const h of group.hooks || []) {
        if (isOurs(h)) ours.push(`${event} ${h.command} ${(h.args || []).join(' ')}`);
      }
    }
  }
  if (!ours.length) return 'none';
  const wanted = EVENTS.map(([event, mode]) => `${event} ${base.command} ${[...base.args, mode].join(' ')}`);
  return ours.sort().join('\n') === wanted.sort().join('\n') ? 'current' : 'other';
}

const settingsPath = (env = process.env) => path.join(env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json');

// Fehlende Datei = leer; unlesbare Datei wirft, damit sie nie ueberschrieben wird
function load(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (err) {
    if (err.code === 'ENOENT') return {};
    throw err;
  }
  return JSON.parse(text.replace(/^﻿/, ''));
}

function save(file, settings) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.whipcap-backup`);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

module.exports = { EVENTS, packagedHook, sourceHook, connect, disconnect, from, state, settingsPath, load, save };
