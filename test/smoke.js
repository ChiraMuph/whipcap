'use strict';
// Startet die echte App, loest Hiebe aus und speichert Screenshots nach test/shots/.
// Aufruf: npm run smoke
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const out = path.join(__dirname, 'shots');
// Eigenes Profil, damit die Einstellungen der echten App unberuehrt bleiben
const profile = path.join(app.getPath('temp'), 'claude-whip-smoke');
app.setPath('userData', profile);
// Einrichtung gilt als erledigt, sonst bliebe das Overlay hinter dem Willkommensfenster
fs.mkdirSync(profile, { recursive: true });
fs.writeFileSync(path.join(profile, 'config.json'), '{"onboarded":true}');
// Echte Claude-Sitzungen sollen nicht in die gestellten Zustaende funken
require('../claude-status.js').read = () => ({ state: 'idle', doneAt: 0 });
require('../main.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

app.on('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (event) => {
    if (event.level === 'error' || event.level === 'warning') problems.push(event.message);
  });
  win.webContents.on('render-process-gone', (_ev, d) => problems.push(`Renderer weg: ${d.reason}`));
  win.webContents.on('preload-error', (_ev, _p, err) => problems.push(`Preload: ${err.message}`));
});

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  const win = BrowserWindow.getAllWindows()[0];
  const js = (code) => win.webContents.executeJavaScript(code);
  const shot = async (name) => fs.writeFileSync(path.join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  const click = (id) => js(`document.getElementById('${id}').click()`);

  await new Promise((r) => win.webContents.once('did-finish-load', r));
  await wait(1500);
  await shot('1-idle-transparent');
  // Halb dunkler, halb heller Hintergrund zur Kontrastpruefung
  await win.webContents.insertCSS('html { background: linear-gradient(90deg,#1e1e1e 50%,#f7f5f0 50%) !important; }');
  await wait(200);
  await shot('2-idle');
  await js(`document.body.classList.add('hover')`);
  await wait(400);
  await shot('3-leiste');
  await js(`document.body.classList.remove('hover')`);

  await click('btnTest');
  await wait(260);
  await shot('4-ausholen');
  await wait(110);
  await shot('5-hieb');
  await wait(100);
  await shot('6-treffer');
  await wait(550);
  await shot('7-reaktion');

  for (let i = 0; i < 4; i++) { await click('btnTest'); await wait(600); }
  await wait(1000);
  await shot('8-combo');

  // Neue Zustaende
  await wait(2500);
  await shot('9-ruhe-aufgerollt');
  await js(`window.whipTest.status({ state: 'working', doneAt: 0 })`);
  await wait(900);
  await shot('10-claude-arbeitet');
  await js(`window.whipTest.status({ state: 'permission', doneAt: 0 })`);
  await wait(500);
  await shot('11-claude-wartet');
  await js(`window.whipTest.status({ state: 'idle', doneAt: Date.now() })`);
  await wait(450);
  await shot('12-claude-fertig');
  await wait(2200);
  await js(`window.whipTest.pet()`);
  await wait(600);
  await shot('13-streicheln');
  await wait(2200);
  await js(`window.whipTest.setHits(30); window.whipTest.swing('mega')`);
  await wait(800);
  await shot('14-doppelknall');
  await wait(1800);
  await js(`window.whipTest.swing('duck')`);
  await wait(480);
  await shot('15-ausweichen');
  await wait(1500);
  await js(`window.whipTest.swing('grab')`);
  await wait(1100);
  await shot('16-geschnappt');
  await wait(1500);
  await js(`window.whipTest.setHits(0)`);

  // Taetigkeiten, Stoppuhr, Fehler, Projektname
  const status = (s) => js(`window.whipTest.status(Object.assign({ doneAt: 0, project: 'claude-whip' }, ${s}))`);
  await status(`{ state: 'working', activity: 'read', since: Date.now() - 95000 }`);
  await wait(900);
  await shot('17-liest-mit-stoppuhr');
  await status(`{ state: 'working', activity: 'run', since: Date.now() - 3725000 }`);
  await wait(500);
  await shot('18-befehl');
  await status(`{ state: 'working', activity: 'run', failedAt: Date.now() + 1 }`);
  await wait(600);
  await shot('19-fehler');
  await wait(1800);
  await status(`{ state: 'permission' }`);
  await wait(500);
  await shot('20-projekt-wartet');
  await status(`{ state: 'idle', doneAt: Date.now() + 5, doneProject: 'claude-whip' }`);
  await wait(500);
  await shot('21-projekt-fertig');
  await wait(2500);

  await click('btnCookie');
  await wait(350);
  await shot('22-keks-fliegt');
  await wait(800);
  await shot('23-keks-mampfen');
  await wait(2500);
  await shot('24-gute-laune');

  await js(`document.body.classList.add('hover')`);
  await click('btnStats');
  await wait(400);
  await shot('25-statistik');
  await click('btnStats');
  await js(`document.body.classList.remove('hover')`);

  // Mikro aus: Geraeusche im Raum duerfen hier nicht dazwischenfunken
  await click('btnMic');
  await js(`window.whipTest.sleep()`);
  await wait(2500);
  await shot('26-schlaeft');
  const count = () => js(`document.getElementById('count').textContent`);
  const before = await count();
  await js(`window.whipTest.clap()`);
  await wait(800);
  await shot('27-aufgewacht');
  if (await count() !== before) problems.push('Wecken durch Klatschen hat zugeschlagen');
  await click('btnMic');
  await js(`window.whipTest.xmas(false)`);
  await wait(3600);
  await shot('28-ohne-weihnachten');

  // Eigene Erweiterung (nur wenn private/local.js vorhanden ist)
  if (await js(`Boolean(document.getElementById('btnLocal'))`)) {
    await click('btnLocal');
    await js(`document.body.classList.add('hover')`);
    await wait(400);
    await shot('29-eigene-erweiterung');
    await click('btnLocal');
    await js(`document.body.classList.remove('hover')`);
  }

  // Click-Through ein und wieder aus
  await click('btnLock');
  await wait(300);
  const lockedOn = await js(`document.body.classList.contains('locked')`);
  await click('btnLock');
  await wait(300);
  const lockedOff = await js(`!document.body.classList.contains('locked')`);
  if (!lockedOn || !lockedOff) problems.push('Click-Through schaltet nicht um');

  const report = await js(`({
    mic: document.body.dataset.mic,
    dpr: devicePixelRatio,
    size: [innerWidth, innerHeight]
  })`);
  report.fps = await js(`new Promise((done) => {
    let n = 0; const start = performance.now();
    (function tick() { if (performance.now() - start < 2000) { n++; requestAnimationFrame(tick); } else done(Math.round(n / 2)); })();
  })`);
  report.visible = win.isVisible();
  report.composer = require('../composer.js').state();
  report.bounds = win.getBounds();
  if (!report.visible) problems.push('Overlay haengt an keinem Claude-Fenster');
  report.problems = problems;
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  app.exit(problems.length ? 1 : 0);
});
