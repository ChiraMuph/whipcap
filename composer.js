'use strict';
// Startet composer-watch.ps1 und merkt sich, wo das Eingabefeld im Claude-Fenster liegt.
// state(): undefined = unbekannt (dann nach Fensterraendern ausrichten),
//          null = gerade kein Eingabefeld, sonst Abstaende zu den Fensterraendern
const { spawn } = require('child_process');
const path = require('path');

let helper = null;
let value;
let watched = 0;
let windowRect = null;
let restarts = 0;

function start() {
  const exe = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  // Installiert liegt das Skript neben dem Archiv, denn PowerShell kann nicht ins ASAR schauen.
  // Bypass gilt nur fuer diesen Prozess; ohne ihn blockiert ein frisches Windows jedes Skript.
  const script = path.join(__dirname, 'composer-watch.ps1').replace('app.asar', 'app.asar.unpacked');
  helper = spawn(exe, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-ParentId', String(process.pid)],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  let buffer = '';
  helper.stdout.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) receive(line.trim());
  });
  const gone = () => {
    if (!helper) return;
    helper = null;
    value = undefined;
    watched = 0;
    if (restarts++ < 3) setTimeout(start, 3000);
  };
  helper.on('exit', gone);
  helper.on('error', gone);
  helper.stdin.on('error', () => { /* Helfer ist schon weg */ });
}

function receive(line) {
  if (line === 'none') { value = null; return; }
  const [x, y, width, height] = line.split(' ').map(Number);
  if (![x, y, width, height].every(Number.isFinite) || !windowRect) return;
  value = {
    left: x - windowRect.x,
    right: windowRect.x + windowRect.width - (x + width),
    bottom: windowRect.y + windowRect.height - y
  };
}

// Bei jedem Takt mit dem Claude-Fenster (physische Pixel) aufrufen
function watch(hwnd, rect) {
  windowRect = rect;
  if (helper && hwnd !== watched) {
    watched = hwnd;
    value = undefined;
    helper.stdin.write(`${hwnd}\n`);
  }
}

function stop() {
  const h = helper;
  helper = null;
  if (h) h.kill();
}

module.exports = { start, stop, watch, state: () => value };
