'use strict';
// Erster Start: Willkommensfenster ansehen, verbinden, fertigstellen.
// Alles gegen Wegwerf-Ordner, echte Einstellungen bleiben unberuehrt. Aufruf: npm run smoke:setup
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'whipcap-setup-'));
app.setPath('userData', path.join(temp, 'profil'));
process.env.CLAUDE_CONFIG_DIR = path.join(temp, 'claude');
process.env.WHIPCAP_LANG = process.env.WHIPCAP_LANG || 'en';
// Die Rueckfrage beantwortet der Test selbst mit "Verbinden"
let asked = null;
dialog.showMessageBox = async (...args) => { asked = args.at(-1); return { response: 0 }; };
require('../main.js');

const out = path.join(__dirname, 'shots');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const check = (ok, text) => { if (!ok) problems.push(text); };
setTimeout(() => { console.log('Zeitueberschreitung'); app.exit(2); }, 30000);

app.on('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (event) => {
    if (event.level === 'error' || event.level === 'warning') problems.push(event.message);
  });
  win.webContents.on('preload-error', (_ev, _p, err) => problems.push(`Preload: ${err.message}`));
});

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  await wait(2500);
  const windows = BrowserWindow.getAllWindows();
  const welcome = windows.find((w) => w.webContents.getURL().includes('welcome.html'));
  const overlay = windows.find((w) => w.webContents.getURL().includes('index.html'));
  check(welcome && welcome.isVisible(), 'Willkommensfenster fehlt');
  check(!overlay.isVisible(), 'Overlay ist schon vor der Einrichtung zu sehen');

  const js = (code) => welcome.webContents.executeJavaScript(code);
  check(await js(`!document.getElementById('mic').checked`), 'Mikro ist vorab angehakt');
  await js(`document.getElementById('connect').click()`);
  await wait(800);
  const settings = path.join(process.env.CLAUDE_CONFIG_DIR, 'settings.json');
  check(asked && asked.detail.includes(settings), 'keine Rueckfrage vor dem Verbinden');
  check(fs.existsSync(settings) && Object.keys(JSON.parse(fs.readFileSync(settings)).hooks).length === 8, 'Hooks nicht geschrieben');
  fs.writeFileSync(path.join(out, `willkommen-${process.env.WHIPCAP_LANG}.png`), (await welcome.webContents.capturePage()).toPNG());

  const fits = await js(`document.documentElement.scrollHeight <= innerHeight`);
  check(fits, 'Willkommensfenster muss scrollen');
  await js(`document.getElementById('start').click()`);
  await wait(1500);
  check(welcome.isDestroyed(), 'Willkommensfenster bleibt offen');
  check(JSON.parse(fs.readFileSync(path.join(temp, 'profil', 'config.json'))).onboarded === true, 'Einrichtung nicht gemerkt');
  check(overlay.isVisible(), 'Overlay erscheint nicht (ist ein Claude-Fenster sichtbar?)');
  check(await overlay.webContents.executeJavaScript(`document.body.dataset.mic !== 'on' && localStorage.getItem('micOn') === 'false'`), 'Mikro laeuft ohne Zustimmung');

  console.log(JSON.stringify({ lang: process.env.WHIPCAP_LANG, problems }));
  app.exit(problems.length ? 1 : 0);
});
