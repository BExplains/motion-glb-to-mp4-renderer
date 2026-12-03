const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('exportVideo', {
  start: config => ipcRenderer.invoke('export:start', config),
  frame: bytes => ipcRenderer.invoke('export:frame', bytes),
  finish: () => ipcRenderer.invoke('export:finish'),
  cancel: () => ipcRenderer.invoke('export:cancel')
});
