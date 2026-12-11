'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlay', {
  onHover: (fn) => ipcRenderer.on('hover', (_e, v) => fn(v)),
  onLocked: (fn) => ipcRenderer.on('locked', (_e, v) => fn(v)),
  onCrack: (fn) => ipcRenderer.on('crack', () => fn()),
  onMic: (fn) => ipcRenderer.on('mic', (_e, v) => fn(v)),
  onStatus: (fn) => ipcRenderer.on('status', (_e, v) => fn(v)),
  onAttached: (fn) => ipcRenderer.on('attached', (_e, v) => fn(v)),
  setLocked: (v) => ipcRenderer.send('set-locked', v),
  setHotRects: (rects) => ipcRenderer.send('hot-rects', rects),
  close: () => ipcRenderer.send('close'),
  dragStart: (who) => ipcRenderer.send('drag-start', who),
  dragMove: (dx, dy) => ipcRenderer.send('drag-move', { dx, dy }),
  dragEnd: () => ipcRenderer.send('drag-end')
});
