'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, session, nativeImage, globalShortcut, shell, dialog } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const claude = require('./claude-window.js');
const composer = require('./composer.js');
const claudeStatus = require('./claude-status.js');
const hooks = require('./hooks-config.js');
const I18n = require('./src/i18n.js');

// Fensterhoehe und Platz links vom Maskottchen / rechts vom Maennchen
const HEIGHT = 190;
const GROUND_PAD = 10;
const PAD_LEFT = 90;
const PAD_RIGHT = 120;
// Abstaende der Figuren zum Eingabefeld von Claude
const DEFAULT_ANCHOR = { mascot: 224, stick: 283, lift: 32 };
// Ersatz, falls das Eingabefeld nicht ausgelesen werden kann: Abstaende zum Fensterrand
const FALLBACK = { left: 353, right: 415, bottom: 105 };
const HIDE_DELAY = 700;
const LOCK_SHORTCUT = 'CommandOrControl+Alt+W';

let win = null;
let tray = null;
let overlayHandle = 0;
let locked = false;
let userHidden = false;
let dismissed = false; // per X geschlossen: bis Claude neu geoeffnet wird
let attached = false;
let passthrough = false;
let barShown = false;
let barKeepUntil = 0;
let hotRects = {};
let anchor = { ...DEFAULT_ANCHOR };
let drag = null;
let status = { state: 'idle', doneAt: 0 };
let lastComposer = null;
let composerSeenAt = 0;
let welcome = null;
let onboarded = false;
let t = I18n.make('en');
let lang = 'en';

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const anchorFile = () => path.join(app.getPath('userData'), 'composer-anchor.json');
const configFile = () => path.join(app.getPath('userData'), 'config.json');
const hookBase = () => (app.isPackaged ? hooks.packagedHook(process.resourcesPath) : hooks.sourceHook(__dirname));

function loadConfig() {
  try { return JSON.parse(fs.readFileSync(configFile(), 'utf8')).onboarded === true; }
  catch { return false; }
}

function saveConfig(done) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(configFile(), JSON.stringify({ onboarded: done }));
  } catch { /* dann fragt die Einrichtung beim naechsten Mal wieder */ }
}

function loadAnchor() {
  try {
    const a = JSON.parse(fs.readFileSync(anchorFile(), 'utf8'));
    if (['mascot', 'stick', 'lift'].every((k) => Number.isFinite(a[k]))) return a;
  } catch { /* erster Start */ }
  return { ...DEFAULT_ANCHOR };
}

function saveAnchor() {
  try { fs.writeFileSync(anchorFile(), JSON.stringify(anchor)); } catch { /* nicht kritisch */ }
}

function send(channel, value) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, value);
}

function setPassthrough(value) {
  if (value === passthrough) return;
  passthrough = value;
  win.setIgnoreMouseEvents(value, { forward: true });
}

function setLocked(value) {
  locked = value;
  setPassthrough(true);
  send('locked', locked);
  buildTrayMenu();
}

function toggleVisible() {
  userHidden = !(userHidden || dismissed);
  dismissed = false;
  follow();
  buildTrayMenu();
}

// Soll-Position des Overlays im Claude-Fenster; box = Abstaende des Eingabefelds (DIP)
function targetBounds(c, box) {
  let mascot, stick, ground;
  if (box) {
    mascot = c.x + box.left - anchor.mascot;
    stick = c.x + c.width - box.right + anchor.stick;
    ground = c.y + c.height - box.bottom - anchor.lift;
  } else {
    mascot = c.x + FALLBACK.left;
    stick = c.x + c.width - FALLBACK.right;
    ground = c.y + c.height - FALLBACK.bottom;
  }
  mascot = Math.max(mascot, c.x + 45);
  stick = Math.min(stick, c.x + c.width - 60);
  if (stick - mascot < 260) {
    const mid = c.x + c.width / 2;
    mascot = mid - 130;
    stick = mid + 130;
  }
  const x = Math.round(mascot - PAD_LEFT);
  const y = Math.round(ground - (HEIGHT - GROUND_PAD));
  return { x, y: Math.max(c.y, y), width: Math.round(stick + PAD_RIGHT) - x, height: HEIGHT };
}

// Nur dort zeigen, wo es ein Eingabefeld gibt (Chat), oder wenn Claude auf dich wartet
function composerBox(scale) {
  const state = composer.state();
  if (state === undefined) return { show: true, box: null };
  if (state) {
    lastComposer = { left: state.left / scale, right: state.right / scale, bottom: state.bottom / scale };
    composerSeenAt = Date.now();
    return { show: true, box: lastComposer };
  }
  const waiting = status.state === 'permission';
  return { show: waiting || Date.now() - composerSeenAt < HIDE_DELAY, box: lastComposer };
}

// An das Claude-Fenster heften; ohne sichtbares Claude-Fenster verschwindet das Overlay
function follow() {
  if (!win || win.isDestroyed()) return;
  const claudeWindow = claude.find();
  if (dismissed && !claude.isOpen()) { dismissed = false; buildTrayMenu(); }
  let found = userHidden || dismissed || !onboarded ? null : claudeWindow;
  let next = null;
  if (found) {
    composer.watch(found.hwnd, found.rect);
    const rect = screen.screenToDipRect(null, found.rect);
    const { show, box } = composerBox(found.rect.width / rect.width);
    if (show) next = targetBounds(rect, box);
    else found = null;
  }
  if (Boolean(found) !== attached) {
    attached = Boolean(found);
    if (attached) win.showInactive();
    else win.hide();
    send('attached', attached);
  }
  if (!found) return;
  const now = win.getBounds();
  if (['x', 'y', 'width', 'height'].some((k) => Math.abs(now[k] - next[k]) > 1)) win.setBounds(next);
  claude.placeAbove(overlayHandle, found.hwnd);
}

// Was Claude gerade tut (aus den Hooks)
function pollStatus() {
  if (userHidden || dismissed) return;
  const next = claudeStatus.read();
  if (JSON.stringify(next) === JSON.stringify(status)) return;
  status = next;
  send('status', status);
}

// Alles ist durchklickbar, ausser Figuren und sichtbarer Steuerleiste
function trackCursor() {
  if (!attached) return;
  const p = screen.getCursorScreenPoint();
  const b = win.getBounds();
  const over = (r) => Boolean(r) && p.x - b.x >= r.x && p.x - b.x <= r.x + r.width && p.y - b.y >= r.y && p.y - b.y <= r.y + r.height;

  const onBar = barShown && over(hotRects.bar);
  if (over(hotRects.stick) || onBar) barKeepUntil = Date.now() + 400;
  const show = Date.now() < barKeepUntil;
  if (show !== barShown) { barShown = show; send('hover', show); }

  const interactive = drag !== null || (locked
    ? barShown && over(hotRects.unlock)
    : over(hotRects.mascot) || over(hotRects.stick) || onBar);
  setPassthrough(!interactive);
}

// Kleine Tasten-Figur als Tray-Icon, direkt als Bitmap erzeugt
function trayImage() {
  const art = [
    '................',
    '...kkkkkkkkkk...',
    '..kwwwwwwwwwwk..',
    '..kwwwwwwwwwwk..',
    '..kwwkwwwwkwwk..',
    '..kwwkwwwwkwwk..',
    '.kswwwwwwwwwwsk.',
    '.kswwwwkkwwwwsk.',
    '.kswwwwwwwwwwsk.',
    'kssssssssssssssk',
    'kssssssssssssssk',
    '.kkkkkkkkkkkkkk.',
    '....kk....kk....',
    '....kk....kk....',
    '...kkk....kkk...',
    '................'
  ];
  const colors = { w: [251, 245, 244, 255], s: [218, 191, 185, 255], k: [99, 63, 59, 255], '.': [0, 0, 0, 0] }; // BGRA
  const data = Buffer.from(art.join('').split('').flatMap((c) => colors[c]));
  return nativeImage.createFromBitmap(data, { width: 16, height: 16 });
}

// Autostart: installiert ueber den Windows-Autostart, aus dem Quellordner als Verknuepfung in shell:startup
const startupLink = (name) => path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', `${name}.lnk`);
const autostartEnabled = () => (app.isPackaged
  ? app.getLoginItemSettings().openAtLogin
  : process.platform === 'win32' && fs.existsSync(startupLink('Whipcap')));

function setAutostart(on) {
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: on });
    return true;
  }
  if (!on) {
    fs.rmSync(startupLink('Whipcap'), { force: true });
    return true;
  }
  return shell.writeShortcutLink(startupLink('Whipcap'), {
    target: path.join(process.env.SystemRoot, 'System32', 'wscript.exe'),
    args: `"${path.join(__dirname, 'start-overlay.vbs')}"`,
    cwd: __dirname,
    description: 'Whipcap'
  });
}

function claudeConnected() {
  try { return hooks.state(hooks.load(hooks.settingsPath()), hookBase()) === 'current'; }
  catch { return false; }
}

// Verbinden oder trennen, immer erst nach Rueckfrage
async function changeClaude(connect, parent) {
  const file = hooks.settingsPath();
  try {
    hooks.load(file); // eine kaputte Datei sofort melden
    const options = {
      type: 'question',
      title: 'Whipcap',
      message: t('connectTitle'),
      detail: connect
        ? t('connectDetail', { file, events: hooks.EVENTS.map(([event]) => event).join(', ') })
        : t('disconnectDetail', { file }),
      buttons: [t(connect ? 'connectButton' : 'disconnectButton'), t('cancel')],
      defaultId: 0,
      cancelId: 1,
      noLink: true
    };
    const { response } = await (parent ? dialog.showMessageBox(parent, options) : dialog.showMessageBox(options));
    if (response === 0) {
      const settings = hooks.load(file);
      hooks.save(file, connect ? hooks.connect(settings, hookBase()) : hooks.disconnect(settings));
    }
  } catch (err) {
    dialog.showErrorBox('Whipcap', t('settingsError', { file, message: err.message }));
  }
  buildTrayMenu();
  return claudeConnected();
}

function openWelcome() {
  if (welcome) { welcome.show(); return; }
  welcome = new BrowserWindow({
    width: 520,
    height: 600,
    useContentSize: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: 'Whipcap',
    icon: trayImage(),
    webPreferences: { preload: path.join(__dirname, 'welcome-preload.js') }
  });
  welcome.removeMenu();
  welcome.once('ready-to-show', () => welcome.show());
  welcome.loadFile(path.join(__dirname, 'src', 'welcome.html'), { query: { lang } });
  welcome.on('closed', () => {
    welcome = null;
    if (!onboarded) finishSetup({ mic: false }); // einfach zugemacht: ohne Mikro weiter
  });
}

function finishSetup({ mic, autostart }) {
  if (typeof autostart === 'boolean' && autostart !== autostartEnabled()) setAutostart(autostart);
  send('mic', Boolean(mic));
  onboarded = true;
  saveConfig(true);
  buildTrayMenu();
}

const fromWelcome = (event) => welcome && event.sender === welcome.webContents;

ipcMain.handle('welcome:get', (e) => (fromWelcome(e)
  ? { onboarded, autostart: autostartEnabled(), connected: claudeConnected() } : null));
ipcMain.handle('welcome:connect', (e) => (fromWelcome(e) ? changeClaude(true, welcome) : false));
ipcMain.on('welcome:finish', (e, choice) => {
  if (!fromWelcome(e)) return;
  finishSetup(choice || {});
  welcome.close();
});

// Beim Deinstallieren: eigene Hooks, Statusdateien und Autostart wieder entfernen
function cleanUp() {
  try {
    const file = hooks.settingsPath();
    const settings = hooks.load(file);
    const mine = hooks.from(hookBase());
    const next = hooks.disconnect(settings, mine);
    if (JSON.stringify(next) !== JSON.stringify(settings)) hooks.save(file, next);
  } catch { /* kaputte Datei nicht anfassen */ }
  fs.rmSync(path.join(os.homedir(), '.whipcap'), { recursive: true, force: true });
  app.setLoginItemSettings({ openAtLogin: false });
}

function buildTrayMenu() {
  if (!tray) return;
  const connected = claudeConnected();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: t('testWhip'), click: () => send('crack') },
    { label: t('trayLock'), type: 'checkbox', checked: locked, accelerator: LOCK_SHORTCUT, click: () => setLocked(!locked) },
    { label: t(userHidden || dismissed ? 'show' : 'hide'), click: toggleVisible },
    { label: t('autostart'), type: 'checkbox', checked: autostartEnabled(), visible: process.platform === 'win32', click: (item) => { setAutostart(item.checked); buildTrayMenu(); } },
    { label: t(connected ? 'disconnectMenu' : 'connectMenu'), click: () => changeClaude(!connected) },
    { label: t('resetPosition'), click: () => { anchor = { ...DEFAULT_ANCHOR }; saveAnchor(); follow(); } },
    { label: t('micSettings'), visible: process.platform === 'win32', click: () => shell.openExternal('ms-settings:privacy-microphone') },
    { label: t('setupMenu'), click: openWelcome },
    { type: 'separator' },
    { label: t('quit'), click: () => app.quit() }
  ]));
}

function setupPermissions() {
  const ours = (wc) => win && wc === win.webContents;
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const audioOnly = !(details.mediaTypes || []).includes('video');
    callback(ours(wc) && permission === 'media' && audioOnly);
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, _origin, details) =>
    ours(wc) && permission === 'media' && details.mediaType !== 'video');
}

function createWindow() {
  anchor = loadAnchor();
  win = new BrowserWindow({
    width: 900,
    height: HEIGHT,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    focusable: false, // Klicks auf die Figuren nehmen Claude nicht den Tastaturfokus
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    title: 'Whipcap',
    icon: trayImage(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      backgroundThrottling: false // Mikrofon und Animation laufen auch verdeckt weiter
    }
  });
  overlayHandle = Number(win.getNativeWindowHandle().readBigUInt64LE());
  passthrough = true;
  win.setIgnoreMouseEvents(true, { forward: true });
  const query = { lang };
  if (fs.existsSync(path.join(__dirname, 'private', 'local.js'))) query.local = '1';
  win.loadFile(path.join(__dirname, 'src', 'index.html'), { query });
  win.webContents.on('did-finish-load', () => {
    send('locked', locked);
    send('hover', barShown);
    send('attached', attached);
    send('status', status);
  });

  composer.start();
  const timers = [setInterval(follow, 30), setInterval(trackCursor, 60), setInterval(pollStatus, 300)];
  win.on('closed', () => { timers.forEach(clearInterval); win = null; });
}

ipcMain.on('set-locked', (_e, value) => setLocked(Boolean(value)));
ipcMain.on('hot-rects', (_e, rects) => { hotRects = rects; });
ipcMain.on('close', () => { dismissed = true; follow(); buildTrayMenu(); });
// Figuren ziehen verschiebt sie relativ zum Eingabefeld
const limit = (v) => Math.max(-100, Math.min(1500, v));
ipcMain.on('drag-start', (_e, who) => { drag = { who, from: { ...anchor } }; });
ipcMain.on('drag-move', (_e, { dx, dy }) => {
  if (!drag) return;
  if (drag.who === 'mascot') anchor.mascot = limit(drag.from.mascot - dx);
  else anchor.stick = limit(drag.from.stick + dx);
  anchor.lift = limit(drag.from.lift - dy);
  follow();
});
ipcMain.on('drag-end', () => { drag = null; saveAnchor(); });

const autostartArg = process.argv.find((a) => a.startsWith('--autostart='));

if (process.argv.includes('--uninstall-cleanup')) {
  app.whenReady().then(() => { cleanUp(); app.exit(0); });
} else if (autostartArg) {
  // Nur den Autostart ein- oder austragen, ohne das Overlay zu oeffnen
  app.whenReady().then(() => app.exit(setAutostart(autostartArg.endsWith('=on')) ? 0 : 1));
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (!onboarded) { openWelcome(); return; }
    userHidden = false;
    follow();
    buildTrayMenu();
  });
  app.whenReady().then(() => {
    lang = process.env.WHIPCAP_LANG || app.getLocale();
    t = I18n.make(lang);
    onboarded = loadConfig();
    createWindow();
    setupPermissions();
    tray = new Tray(trayImage());
    tray.setToolTip(t('trayTooltip'));
    tray.on('click', toggleVisible);
    buildTrayMenu();
    globalShortcut.register(LOCK_SHORTCUT, () => setLocked(!locked));
    if (!onboarded) openWelcome();
  });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); composer.stop(); });
  app.on('window-all-closed', () => app.quit());
}
