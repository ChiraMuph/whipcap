'use strict';
// Klatsch-Erkennung durch die echte Chromium-Audiokette: eine erzeugte WAV-Datei
// ersetzt das Mikrofon. Aufruf: npm run smoke:mic
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const SR = 48000;
const CLAPS = [3.0, 4.2, 5.4];

function makeWav(file) {
  const s = new Float32Array(SR * 10);
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < s.length; i++) s[i] = noise() * 0.002;
  for (const at of CLAPS) {
    // Rauschstoss, resonant um 2,2 kHz
    const w = (2 * Math.PI * 2200) / SR, a = Math.sin(w) / 1.8;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < SR * 0.06; i++) {
      const x = noise();
      const y = (a * x - a * x2 + 2 * Math.cos(w) * y1 - (1 - a) * y2) / (1 + a);
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      s[Math.round(at * SR) + i] += y * Math.exp(-i / (0.009 * SR)) * 1.4;
    }
  }
  // Vokalartige "Sprache" und leises Tippen duerfen nichts ausloesen
  for (let i = 0; i < SR * 1.2; i++) {
    const t = i / SR;
    let v = 0;
    for (let h = 1; h <= 25; h++) {
      const f = 140 * h;
      v += Math.sin(2 * Math.PI * f * t) * (Math.exp(-(((f - 600) / 300) ** 2)) + 0.03);
    }
    s[SR * 7 + i] += v * 0.17 * Math.min(1, t / 0.02) * Math.min(1, (1.2 - t) / 0.05);
  }
  for (let k = 0; k < 8; k++) {
    for (let i = 0; i < SR * 0.01; i++) s[Math.round((8.5 + k * 0.12) * SR) + i] += noise() * 0.05 * Math.exp(-i / 100);
  }
  const buf = Buffer.alloc(44 + s.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + s.length * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(s.length * 2, 40);
  s.forEach((v, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  fs.writeFileSync(file, buf);
}

const profile = path.join(app.getPath('temp'), 'claude-whip-smoke-mic');
fs.mkdirSync(profile, { recursive: true });
app.setPath('userData', profile);
fs.writeFileSync(path.join(profile, 'config.json'), '{"onboarded":true}');
const wav = path.join(profile, 'claps.wav');
makeWav(wav);
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-file-for-fake-audio-capture', `${wav}%noloop`);
app.commandLine.appendSwitch('disable-features', 'AudioServiceSandbox');
require('../main.js');

// Sicherheitsnetz: nie haengen bleiben
setTimeout(() => { console.log('Zeitueberschreitung'); app.exit(2); }, 30000);
const step = (msg) => console.log('-', msg);

app.whenReady().then(async () => {
  const win = BrowserWindow.getAllWindows()[0];
  step('Fenster erstellt');
  win.webContents.on('console-message', (e) => step(`console ${e.level}: ${e.message}`));
  win.webContents.on('render-process-gone', (_e, d) => step(`Renderer weg: ${d.reason}`));
  await new Promise((r) => win.webContents.once('did-finish-load', r));
  step('geladen');
  await win.webContents.executeJavaScript(`
    localStorage.clear();
    window.__claps = 0;
    window.__peak = 0;
    const original = ClapDetector.prototype.process;
    ClapDetector.prototype.process = function (...args) {
      const result = original.apply(this, args);
      if (result.clap) window.__claps++;
      window.__peak = Math.max(window.__peak, result.level);
      return result;
    };
    true;`);
  step('Zaehler aktiv');
  await new Promise((r) => setTimeout(r, 11000));
  const result = await win.webContents.executeJavaScript('({ claps: window.__claps, peak: window.__peak, mic: document.body.dataset.mic })');
  console.log(JSON.stringify({ expected: CLAPS.length, ...result }));
  app.exit(result.claps === CLAPS.length ? 0 : 1);
});
