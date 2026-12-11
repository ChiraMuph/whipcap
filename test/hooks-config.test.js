'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const hooks = require('../hooks-config.js');

const packaged = hooks.packagedHook('C:\\Users\\a b\\AppData\\Local\\Programs\\whipcap\\resources');
const source = hooks.sourceHook('C:\\Users\\x\\Desktop\\claude-whip');

const foreign = () => ({
  theme: 'dark',
  hooks: {
    PostToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: 'prettier' }] }],
    Notification: [{ hooks: [{ type: 'command', command: 'beep' }] }]
  }
});

const commands = (settings, event) => (settings.hooks[event] || []).flatMap((g) => g.hooks.map((h) => h.command));

test('verbinden ergaenzt alle Ereignisse und laesst Fremdes stehen', () => {
  const before = foreign();
  const after = hooks.connect(before, packaged);
  assert.deepStrictEqual(before, foreign(), 'Eingabe bleibt unveraendert');
  assert.strictEqual(after.theme, 'dark');
  assert.deepStrictEqual(commands(after, 'PostToolUse'), ['prettier', 'cmd.exe']);
  assert.deepStrictEqual(commands(after, 'Notification'), ['beep']);
  for (const [event, mode] of hooks.EVENTS) {
    const ours = after.hooks[event].at(-1).hooks[0];
    assert.strictEqual(ours.args.at(-1), mode, event);
    assert.strictEqual(ours.async, true, event);
  }
});

test('trennen stellt den alten Stand wieder her', () => {
  assert.deepStrictEqual(hooks.disconnect(hooks.connect(foreign(), packaged)), foreign());
  assert.deepStrictEqual(hooks.disconnect(hooks.connect({}, source)), {});
});

test('zweimal verbinden verdoppelt nichts, eine alte Installation wird ersetzt', () => {
  const once = hooks.connect(foreign(), packaged);
  assert.deepStrictEqual(hooks.connect(once, packaged), once);
  assert.deepStrictEqual(hooks.connect(hooks.connect(foreign(), source), packaged), once);
});

test('beim Deinstallieren faellt nur die eigene Installation weg', () => {
  const dev = hooks.connect(foreign(), source);
  assert.deepStrictEqual(hooks.disconnect(dev, hooks.from(packaged)), dev);
  assert.deepStrictEqual(hooks.disconnect(hooks.connect(foreign(), packaged), hooks.from(packaged)), foreign());
});

test('erkennt den Verbindungsstand', () => {
  assert.strictEqual(hooks.state(foreign(), packaged), 'none');
  assert.strictEqual(hooks.state(hooks.connect(foreign(), packaged), packaged), 'current');
  assert.strictEqual(hooks.state(hooks.connect(foreign(), source), packaged), 'other');
});

test('schreibt mit Sicherungskopie und ruehrt kaputte Dateien nicht an', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whipcap-'));
  const file = path.join(dir, 'settings.json');
  assert.deepStrictEqual(hooks.load(file), {});
  hooks.save(file, { theme: 'dark' });
  hooks.save(file, { theme: 'light' });
  assert.deepStrictEqual(hooks.load(file), { theme: 'light' });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(`${file}.whipcap-backup`, 'utf8')), { theme: 'dark' });
  fs.writeFileSync(file, '{ kaputt');
  assert.throws(() => hooks.load(file));
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '{ kaputt');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('beachtet CLAUDE_CONFIG_DIR', () => {
  assert.strictEqual(hooks.settingsPath({ CLAUDE_CONFIG_DIR: 'D:\\cfg' }), path.join('D:\\cfg', 'settings.json'));
  assert.strictEqual(hooks.settingsPath({}), path.join(os.homedir(), '.claude', 'settings.json'));
});
