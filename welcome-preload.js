'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('setup', {
  get: () => ipcRenderer.invoke('welcome:get'),
  connect: () => ipcRenderer.invoke('welcome:connect'),
  finish: (choice) => ipcRenderer.send('welcome:finish', choice)
});
