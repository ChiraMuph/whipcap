'use strict';
// Fotografiert den Kopf der gebauten Website als Vorschaubild zum Teilen (1200 x 630).
// Aufruf: npm run og
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

process.env.PORT = '4199';
require('../site/serve.js');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1200, height: 630, useContentSize: true, show: false, webPreferences: { offscreen: true } });
  await win.loadURL('http://127.0.0.1:4199/');
  win.webContents.setZoomFactor(1);
  await new Promise((r) => setTimeout(r, 6000)); // erst wenn die Taste gelandet ist
  // Knopf und Sprachwahl gehoeren nicht ins Bild
  await win.webContents.insertCSS('::-webkit-scrollbar { display: none } .top a:not(.brand), .pitch .get, .escHint { visibility: hidden }');
  await new Promise((r) => setTimeout(r, 500));
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(__dirname, '..', 'site', 'assets', 'og.png'), image.resize({ width: 1200, height: 630 }).toPNG());
  app.exit(0);
});
