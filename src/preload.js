const { contextBridge, ipcRenderer } = require('electron');
const CHANNELS = ['state', 'tab', 'bound', 'answer', 'toast', 'mode', 'cursor', 'miss', 'verdict', 'talk'];
contextBridge.exposeInMainWorld('por', {
  call: (name, arg) => ipcRenderer.invoke('call', name, arg),
  on: (ch, cb) => { if (CHANNELS.includes(ch)) ipcRenderer.on(ch, (_e, d) => cb(d)); },
});
