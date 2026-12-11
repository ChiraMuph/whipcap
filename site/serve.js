'use strict';
// Kleiner Server fuer die Vorschau auf diesem PC: baut die Seite und liefert site/dist aus.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { build } = require('./build.js');

const out = build();
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const port = Number(process.env.PORT) || 4173;

http.createServer((req, res) => {
  let file = path.join(out, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(out)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  const found = fs.existsSync(file);
  if (!found) file = path.join(out, '404.html');
  res.writeHead(found ? 200 : 404, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
