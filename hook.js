'use strict';
// Claude-Code-Hook: merkt sich je Sitzung Zustand, Ordnername und Art der Taetigkeit, keine Inhalte.
// Aufruf: node hook.js prompt|tool|working|failed|permission|done|idle   (Hook-Daten kommen ueber stdin)
// Gibt nichts aus und endet immer mit 0, damit er Claude nie beeinflusst.
const fs = require('fs');
const path = require('path');
const { DIR, nextEntry } = require('./claude-status.js');

const startedAt = Date.now() - Math.round(process.uptime() * 1000);

let input = '';
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  try {
    const mode = process.argv[2];
    const data = JSON.parse(input);
    const id = String(data.session_id).replace(/[^\w-]/g, '');
    const file = path.join(DIR, `${id}.json`);
    if (mode === 'idle') {
      fs.rmSync(file, { force: true });
      return;
    }
    let prev = null;
    try { prev = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* neue Sitzung */ }
    const entry = nextEntry(mode, data, prev, startedAt);
    if (!entry) return;
    fs.mkdirSync(DIR, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(entry));
    fs.renameSync(tmp, file);
  } catch { /* niemals Claude stoeren */ }
});
