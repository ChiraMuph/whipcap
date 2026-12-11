'use strict';
// Zeichnet das App-Symbol aus der Figur: electron build/make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<meta charset="utf-8">');
  await win.webContents.executeJavaScript(`${fs.readFileSync(path.join(__dirname, '..', 'src', 'draw.js'), 'utf8')};true`);
  const url = await win.webContents.executeJavaScript(`(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2536c4';
    ctx.beginPath();
    ctx.roundRect(16, 16, 480, 480, 108);
    ctx.fill();
    ctx.scale(5.6, 5.6);
    Draw.mascot(ctx, { x: 45.7, y: 74, sx: 1, sy: 1, tilt: 0, blink: false, lookX: 0.4, lookY: 0,
      eyes: 'open', armL: -4, armR: -4, legs: 0 });
    return canvas.toDataURL('image/png');
  })()`);
  fs.writeFileSync(path.join(__dirname, 'icon.png'), Buffer.from(url.split(',')[1], 'base64'));
  app.quit();
});
