'use strict';
const {contextBridge, ipcRenderer, webUtils} = require('electron');

function listen(channel, callback) {
  const listener=(_event, message)=>callback(message);
  ipcRenderer.on(channel,listener);
  return ()=>ipcRenderer.off(channel,listener);
}

// Resolve disk-backed File objects in the isolated preload. Only plain strings
// cross the bridge. Browser-created File objects have no local path.
function onDropFiles(callback) {
  const over = e => {
    if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect='copy';
  };
  const drop = e => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files || []);
    if (!files.length) return;
    const paths = files.map(file => {
      try { return webUtils.getPathForFile(file); }
      catch { return ''; }
    });
    callback(paths.every(Boolean) ? paths : []);
  };
  window.addEventListener('dragover', over);
  window.addEventListener('drop', drop);
  return ()=>{
    window.removeEventListener('dragover',over);
    window.removeEventListener('drop',drop);
  };
}

contextBridge.exposeInMainWorld('sentrix',{
  platform:typeof process === 'undefined' ? 'unknown' : process.platform,
  terminal:(action,value)=>ipcRenderer.invoke('terminal:action',action,value),
  updates:{
    login:password=>ipcRenderer.invoke('dev:login',password),
    logout:()=>ipcRenderer.invoke('dev:logout'),
    get:()=>ipcRenderer.invoke('updates:get'),
    check:()=>ipcRenderer.invoke('updates:check'),
    download:()=>ipcRenderer.invoke('updates:download'),
    install:()=>ipcRenderer.invoke('updates:install'),
    releases:()=>ipcRenderer.invoke('updates:releases'),
    onState:cb=>listen('updates:state',cb)
  },
  onDropFiles,
  quickTarget:target=>ipcRenderer.invoke('quick-target',target),
  minecraftLog:source=>ipcRenderer.invoke('minecraft-log',source),
  selectFiles:()=>ipcRenderer.invoke('select-files'),
  selectFolder:()=>ipcRenderer.invoke('select-folder'),
  scan:paths=>ipcRenderer.invoke('scan-paths',paths),
  exportReport:(reports,stopped)=>ipcRenderer.invoke('export-report',reports,stopped),
  stopScan:()=>ipcRenderer.invoke('stop-scan'),
  signature:(path,digest)=>ipcRenderer.invoke('check-signature',path,digest),
  getHistory:()=>ipcRenderer.invoke('get-history'),
  quarantine:path=>ipcRenderer.invoke('quarantine-file',path),
  restore:id=>ipcRenderer.invoke('restore-file',id),
  getQuarantine:()=>ipcRenderer.invoke('get-quarantine'),
  getSettings:()=>ipcRenderer.invoke('get-settings'),
  saveSettings:settings=>ipcRenderer.invoke('save-settings',settings),
  systemInfo:()=>ipcRenderer.invoke('system-info'),
  onProgress:cb=>listen('scan-progress',cb)
});
