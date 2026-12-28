const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  openAnimationFile: () => ipcRenderer.invoke('dialog:open-animation'),
  openVrmFile: () => ipcRenderer.invoke('dialog:open-vrm'),
  saveVrmaFile: (defaultName, data) =>
    ipcRenderer.invoke('dialog:save-vrma', { defaultName, data }),
});
