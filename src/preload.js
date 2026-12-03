const { contextBridge, ipcRenderer } = require('electron');

const ON = ['geometry', 'settings', 'key', 'cursor', 'activity', 'cmd', 'reminder', 'focus', 'data', 'panel:shown'];
const INVOKE = ['data:get', 'notes:save', 'notes:delete', 'rem:add', 'rem:delete', 'settings:set', 'focus:start', 'focus:stop'];

contextBridge.exposeInMainWorld('beep', {
  on: (channel, fn) => {
    if (!ON.includes(channel)) return;
    ipcRenderer.on(channel, (_e, data) => fn(data));
  },
  invoke: (channel, ...args) => (INVOKE.includes(channel) ? ipcRenderer.invoke(channel, ...args) : Promise.reject(new Error('blocked'))),
  setIgnore: (ignore) => ipcRenderer.send('set-ignore', ignore),
  showMenu: () => ipcRenderer.send('show-menu'),
  openPanel: (pt) => ipcRenderer.send('panel:open', pt),
  closePanel: () => ipcRenderer.send('panel:close'),
});
