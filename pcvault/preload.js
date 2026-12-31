'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vaultAPI', {
  copySecret: (text) => ipcRenderer.invoke('clip:copySecret', text),
  clearCopiedSecret: () => ipcRenderer.invoke('clip:clearSecret'),
  pickFolder: () => ipcRenderer.invoke('vault:pickFolder'),
  pickVaultFile: () => ipcRenderer.invoke('vault:pickVaultFile'),
  pickFiles: () => ipcRenderer.invoke('vault:pickFiles'),
  importFileSize: (p) => ipcRenderer.invoke('vault:importFileSize', p),
  saveCopyAs: (suggestedName) => ipcRenderer.invoke('vault:saveCopyAs', suggestedName),
  saveFileAs: (suggestedName) => ipcRenderer.invoke('vault:saveFileAs', suggestedName),
  writeFile: (p, bytes) => ipcRenderer.invoke('vault:writeFile', p, bytes),
  readFile: (p) => ipcRenderer.invoke('vault:readFile', p),
  openIndexed: (p) => ipcRenderer.invoke('vault:openIndexed', p),
  readRecordChunk: (token, id, offset, length) => ipcRenderer.invoke('vault:readRecordChunk', token, id, offset, length),
  saveIndexed: (token, manifest, records) => ipcRenderer.invoke('vault:saveIndexed', token, manifest, records),
  writeFileAtomic: (p, bytes) => ipcRenderer.invoke('vault:writeFileAtomic', p, bytes),
  writeManifestAtomic: (p, manifest) => ipcRenderer.invoke('vault:writeManifestAtomic', p, manifest),
  copyFile: (src, dst) => ipcRenderer.invoke('vault:copyFile', src, dst),
  reveal: (p) => ipcRenderer.invoke('vault:reveal', p),
  pickBackup: () => ipcRenderer.invoke('backup:pick'),
  readBackupChunk: (token, id, offset, length) => ipcRenderer.invoke('backup:readChunk', token, id, offset, length),
  vaultSpace: () => ipcRenderer.invoke('vault:space'),
  leftovers: () => ipcRenderer.invoke('vault:leftovers'),
  revealLeftover: (name) => ipcRenderer.invoke('vault:revealLeftover', name),
  appVersion: () => ipcRenderer.invoke('app:version'),
  isDir: (p) => ipcRenderer.invoke('vault:isDir', p),
  exists: (p) => ipcRenderer.invoke('vault:exists', p),
  getLastPath: () => ipcRenderer.invoke('vault:getLastPath'),
  forgetPath: () => ipcRenderer.invoke('vault:forgetPath'),

  // Custom lock-screen background (image/video).
  pickBackground: () => ipcRenderer.invoke('vault:pickBackground'),
  clearBackground: () => ipcRenderer.invoke('vault:clearBackground'),
  getBackground: () => ipcRenderer.invoke('vault:getBackground'),

  // Delete originals after verified import (Settings → Originals).
  confirmDeleteOriginals: (files) => ipcRenderer.invoke('vault:confirmDeleteOriginals', files),
  deleteOriginals: (paths) => ipcRenderer.invoke('vault:deleteOriginals', paths),

  // Screenshot shield (Settings → Privacy).
  setShield: (on) => ipcRenderer.invoke('shield:set', on),

  // Frameless window controls (the page draws its own traffic lights).
  windowControls: {
    minimize: () => ipcRenderer.send('win:minimize'),
    toggleMaximize: () => ipcRenderer.send('win:toggleMaximize'),
    close: () => ipcRenderer.send('win:close'),
    getState: () => ipcRenderer.invoke('win:getState'),
    onMaximized: (cb) => ipcRenderer.on('win:maximized', (_e, v) => cb(v)),
    onFocus: (cb) => ipcRenderer.on('win:focused', (_e, v) => cb(v)),
  },
});
