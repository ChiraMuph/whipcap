'use strict';
// Prueft die gepackte App aus dist/win-unpacked (vorher: npm run dist). Aufruf: npm run smoke:dist
// Alles laeuft gegen Wegwerf-Ordner; der Installer selbst wird nicht ausgefuehrt.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const hooks = require('../hooks-config.js');

const root = path.join(__dirname, '..');
const unpacked = path.join(root, 'dist', 'win-unpacked');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'whipcap-dist-'));
const home = path.join(temp, 'heim ordner');
const app = path.join(temp, 'mit leerzeichen'); // Benutzernamen mit Leerzeichen gibt es oft
fs.mkdirSync(home, { recursive: true });
fs.symlinkSync(unpacked, app, 'junction');

const problems = [];
const report = {};
const check = (ok, text) => { if (!ok) problems.push(text); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = { ...process.env, USERPROFILE: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude') };
delete clean.ELECTRON_RUN_AS_NODE;
// ohne Node im Suchpfad, wie auf einem frischen PC
const pathKey = Object.keys(clean).find((k) => k.toLowerCase() === 'path');
clean[pathKey] = path.join(process.env.SystemRoot, 'System32');

async function main() {
  // 1. Inhalt
  const resources = path.join(app, 'resources');
  const list = spawnSync(process.execPath, [require.resolve('@electron/asar/bin/asar.js'), 'list', path.join(unpacked, 'resources', 'app.asar')], { encoding: 'utf8' }).stdout;
  // jede Datei, die der Code laedt, muss im Archiv liegen; sonst stuerzt die App beim Start ab
  const packed = new Set(list.split(/\r?\n/).map((f) => f.replace(/\\/g, '/').replace(/^\//, '')));
  const missing = [];
  for (const file of ['main.js', 'preload.js', 'welcome-preload.js', 'composer.js', 'claude-window.js', 'claude-status.js', 'hooks-config.js', 'hook.js']) {
    if (!packed.has(file)) missing.push(file);
    for (const m of fs.readFileSync(path.join(root, file), 'utf8').matchAll(/require\('\.\/([^']+)'\)/g)) {
      if (!packed.has(m[1])) missing.push(m[1]);
    }
  }
  if (missing.length) {
    // gar nicht erst starten: das gaebe nur ein Fehlerfenster auf dem Bildschirm
    console.log(JSON.stringify({ problems: [`fehlt im Archiv: ${[...new Set(missing)].join(', ')}`] }));
    process.exitCode = 1;
    return;
  }
  check(!/private|test[\\/]/i.test(list), 'private Dateien oder Tests sind im Archiv');
  check(fs.existsSync(path.join(resources, 'app.asar.unpacked', 'composer-watch.ps1')), 'composer-watch.ps1 nicht ausgepackt');

  // 2. Hook genau so, wie Claude Code ihn aufruft
  const base = hooks.packagedHook(resources);
  const state = path.join(home, '.whipcap', 'state', 'probe.json');
  const run = (mode) => spawnSync(base.command, [...base.args, mode], {
    env: clean, encoding: 'utf8',
    input: JSON.stringify({ session_id: 'probe', cwd: 'C:\\x\\mein-projekt', tool_name: 'Read' })
  });
  const started = Date.now();
  const hook = run('tool');
  report.hookMs = Date.now() - started;
  check(hook.status === 0 && !hook.stdout && !hook.stderr, `Hook: ${hook.status} ${hook.stdout}${hook.stderr}`);
  check(fs.existsSync(state) && JSON.parse(fs.readFileSync(state)).activity === 'read', 'Hook hat nichts geschrieben');
  run('idle');
  check(!fs.existsSync(state), 'Hook idle loescht nicht');

  // 3. Start mit frischem, bereits eingerichtetem Profil
  const profile = path.join(temp, 'profil');
  fs.mkdirSync(profile);
  fs.writeFileSync(path.join(profile, 'config.json'), '{"onboarded":true}');
  const child = spawn(path.join(app, 'Whipcap.exe'), [`--user-data-dir=${profile}`, '--remote-debugging-port=9333'],
    { env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined }, stdio: 'ignore' });
  try {
    await wait(6000);
    const pages = await (await fetch('http://127.0.0.1:9333/json/list')).json();
    const page = pages.find((p) => p.url.includes('index.html'));
    check(page, 'Overlay-Seite fehlt');
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => { socket.onopen = r; });
    const call = (method, params) => new Promise((r) => {
      const id = Math.floor(Math.random() * 1e9);
      const on = (e) => { const m = JSON.parse(e.data); if (m.id === id) { socket.removeEventListener('message', on); r(m.result); } };
      socket.addEventListener('message', on);
      socket.send(JSON.stringify({ id, method, params }));
    });
    const view = await call('Runtime.evaluate', {
      returnByValue: true,
      expression: `({ width: innerWidth, visible: document.visibilityState, local: Boolean(document.getElementById('btnLocal')),
        mic: document.body.dataset.mic, button: document.getElementById('btnTest').textContent })`
    });
    report.view = view.result.value;
    check(!report.view.local, 'eigene Erweiterung in der gepackten App');
    const helpers = spawnSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | ForEach-Object CommandLine"], { encoding: 'utf8' }).stdout;
    check(helpers.includes('app.asar.unpacked\\composer-watch.ps1'), 'Eingabefeld-Helfer laeuft nicht');
    const shot = await call('Page.captureScreenshot', {});
    fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, 'shots', 'gepackt.png'), Buffer.from(shot.data, 'base64'));
    socket.close();
  } finally {
    child.kill();
  }

  // 4. Deinstallieren: nur die eigenen Eintraege verschwinden
  const settings = hooks.settingsPath(clean);
  const foreign = { theme: 'dark', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'beep' }] }] } };
  hooks.save(settings, hooks.connect(foreign, base));
  fs.mkdirSync(path.dirname(state), { recursive: true });
  fs.writeFileSync(state, '{}');
  spawnSync(path.join(app, 'Whipcap.exe'), [`--user-data-dir=${path.join(temp, 'weg')}`, '--uninstall-cleanup'], { env: clean, timeout: 30000 });
  check(JSON.stringify(hooks.load(settings)) === JSON.stringify(foreign), `Aufraeumen: ${JSON.stringify(hooks.load(settings))}`);
  check(!fs.existsSync(path.join(home, '.whipcap')), 'Statusordner blieb zurueck');

  console.log(JSON.stringify({ ...report, problems }));
  process.exitCode = problems.length ? 1 : 0;
}

main().catch((err) => { console.error(err); process.exitCode = 2; });
