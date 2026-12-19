const {
  app,
  BrowserWindow,
  dialog,
  ipcMain
} = require('electron');
const {
  scanPaths
} = require('./scan.cjs');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
let win;
let activeScans = 0;
const {
  initUpdater
} = require('./updater.cjs');
const read = (p, f) => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return f;
  }
};
const write = (p, v) => {
  fs.mkdirSync(path.dirname(p), {
    recursive: true
  });
  fs.writeFileSync(p, JSON.stringify(v, null, 2));
};
const data = n => path.join(app.getPath('userData'), n);
const bin = () => app.isPackaged ? path.join(process.resourcesPath, 'bin', 'sentrix-scanner.exe') : path.join(__dirname, '..', 'scanner', 'target', 'release', process.platform === 'win32' ? 'sentrix-scanner.exe' : 'sentrix-scanner');
app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1400,
    height: 850,
    minWidth: 1000,
    minHeight: 650,
    backgroundColor: '#070a12',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  if (!app.isPackaged && process.env.SENTRIX_DEV === '1') win.loadURL('http://127.0.0.1:5173');else win.loadFile(path.join(__dirname, '..', 'build', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({
    action: 'deny'
  }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  const updater = initUpdater(() => win, () => activeScans > 0);
  win.webContents.once('did-finish-load', () => {
    setTimeout(() => updater.check(), 2500);
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
ipcMain.handle('select-files', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{name:'All files',extensions:['*']}] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('select-folder', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openDirectory']
  });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('get-history', () => read(data('history.json'), []));
ipcMain.handle('get-settings', () => read(data('settings.json'), {
  accent: 'cyan',
  language: 'en',
  exclusions: []
}));
ipcMain.handle('save-settings', (_e, v) => {
  const s = {
    accent: ['cyan', 'violet', 'green'].includes(v.accent) ? v.accent : 'cyan',
    language: v.language === 'sk' ? 'sk' : 'en',
    exclusions: Array.isArray(v.exclusions) ? v.exclusions.filter(x => typeof x === 'string').slice(0, 100) : []
  };
  write(data('settings.json'), s);
  return s;
});
ipcMain.handle('system-info', () => ({
  hostname: os.hostname(),
  platform: process.platform,
  cpus: os.cpus().length,
  memory: os.totalmem(),
  freeMemory: os.freemem(),
  arch: os.arch()
}));
ipcMain.handle('scan-paths', async (event, paths) => {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw Error('Scan unavailable outside the main window.');
  if (activeScans) throw Error('A scan is already running.');
  if (!fs.existsSync(bin())) throw Error('The Sentrix scanner is missing. Reinstall Sentrix or check your antivirus protection history.');
  const exclusions = read(data('settings.json'), {}).exclusions || [];
  activeScans++;
  try {
    const reports = await scanPaths(bin(), paths, exclusions, item => {
      if (!event.sender.isDestroyed()) event.sender.send('scan-progress', item);
    });
    try {
      write(data('history.json'), [{
        date: new Date().toISOString(),
        reports
      }, ...read(data('history.json'), [])].slice(0, 50));
    } catch {
      if (!event.sender.isDestroyed()) event.sender.send('scan-progress', {
        type: 'history-error'
      });
    }
    return reports;
  } finally {
    activeScans--;
  }
});
ipcMain.handle('get-quarantine', () => read(data('vault/index.json'), []));
ipcMain.handle('quarantine-file', (_e, p) => {
  const s = fs.lstatSync(p);
  if (!s.isFile() || s.isSymbolicLink()) throw Error('Only regular files supported');
  const id = crypto.randomUUID();
  const dest = data('vault/' + id + '.isolated');
  fs.mkdirSync(path.dirname(dest), {
    recursive: true
  });
  fs.renameSync(p, dest);
  const list = [{
    id,
    path: p,
    stored: dest,
    date: new Date().toISOString()
  }, ...read(data('vault/index.json'), [])];
  write(data('vault/index.json'), list);
  return list;
});
ipcMain.handle('restore-file', (_e, id) => {
  const all = read(data('vault/index.json'), []);
  const item = all.find(v => v.id === id);
  if (!item) throw Error('Missing quarantine item');
  if (fs.existsSync(item.path)) throw Error('Destination exists');
  fs.mkdirSync(path.dirname(item.path), {
    recursive: true
  });
  fs.renameSync(item.stored, item.path);
  const remaining = all.filter(v => v.id !== id);
  write(data('vault/index.json'), remaining);
  return remaining;
});
require('./terminal.cjs').installTerminal(require('electron'), () => win);
