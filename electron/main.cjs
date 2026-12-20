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
const {quickTarget, logRequest} = require('./minecraft.cjs');
const {makeReport} = require('./report.cjs');
const {checkSignature} = require('./signature.cjs');
let currentScan = null;
let signing = false;
let recentFiles = new Map();

function requireWindow(event) {
  if (!win || win.isDestroyed() || event.sender !== win.webContents ||
      event.senderFrame !== win.webContents.mainFrame) throw Error('Use the Sentrix main window.');
}
app.on('before-quit',()=>currentScan?.abort());
const {
  initUpdater
} = process.platform === 'linux' ? require('./linux-updates.cjs') : require('./updater.cjs');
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
  fs.writeFileSync(p, JSON.stringify(v, null, 2), {mode:0o600});
};
const data = n => path.join(app.getPath('userData'), n);
const engine = process.platform === 'win32' ? 'sentrix-scanner.exe' : 'sentrix-scanner';
const bin = () => app.isPackaged
  ? path.join(process.resourcesPath, 'bin', engine)
  : path.join(__dirname, '..', 'scanner', 'target', 'release', engine);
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
  win.webContents.on('render-process-gone', () => currentScan?.abort());
  win.on('closed', () => currentScan?.abort());
  const updater = initUpdater(() => win, () => !!currentScan || signing);
  win.webContents.once('did-finish-load', () => {
    if (process.platform !== 'linux') setTimeout(() => updater.check(), 2500);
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
ipcMain.handle('quick-target', (event, target) => {
  requireWindow(event);
  return quickTarget(app, target);
});
ipcMain.handle('minecraft-log', (event, source) => {
  requireWindow(event);
  return logRequest(app, dialog, win, source);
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
    exclusions: Array.isArray(v.exclusions) ? v.exclusions.filter(x => typeof x === 'string' && x.trim()).map(x=>x.trim()).slice(0, 100) : []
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
  requireWindow(event);
  if (currentScan) throw Error('A scan is already running.');
  if (!fs.existsSync(bin())) throw Error('The Sentrix scanner is missing. Reinstall Sentrix or check your antivirus protection history.');
  const exclusions = read(data('settings.json'), {}).exclusions || [];
  const controller = new AbortController();
  currentScan = controller;
  recentFiles.clear();
  let lastProgress = 0;
  let processed = 0;
  try {
    const reports = await scanPaths(bin(), paths, exclusions, item => {
      if (event.sender.isDestroyed() || controller.signal.aborted) return;
      if (item.type === 'report') {
        processed++;
        const now = Date.now();
        if (now - lastProgress < 100) return;
        lastProgress = now;
        event.sender.send('scan-progress', {type:'count', count:processed});
      } else {
        event.sender.send('scan-progress', {...item, count:processed});
      }
    }, undefined, controller.signal);
    recentFiles = new Map(reports.filter(r=>r.status==='complete' && r.sha256).map(r=>[r.path,r.sha256]));
    if (controller.signal.aborted) return {reports, stopped:true};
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
    return {reports, stopped:false};
  } finally {
    currentScan = null;
  }
});
ipcMain.handle('stop-scan', event => {
  requireWindow(event);
  if (!currentScan) return false;
  currentScan.abort();
  return true;
});
ipcMain.handle('check-signature', async (event,file,digest) => {
  requireWindow(event);
  if (typeof digest !== 'string' || recentFiles.get(file) !== digest) throw Error('Scan this file again to check its publisher.');
  if (signing || currentScan) throw Error('Wait for the other check to finish.');
  signing = true;
  try { return await checkSignature(file,digest); }
  finally { signing = false; }
});
ipcMain.handle('export-report', async (event,reports,stopped) => {
  requireWindow(event);
  const target = await dialog.showSaveDialog(win, {
    title: 'Save scan report with filenames and hashes',
    defaultPath: 'sentrix-scan-' + new Date().toISOString().replace(/[:.]/g,'-') + '.json',
    filters: [{name:'JSON report',extensions:['json']}]
  });
  if (target.canceled || !target.filePath) return false;
  if (path.extname(target.filePath).toLowerCase() !== '.json') throw Error('Choose a .json filename.');
  try {
    await fs.promises.writeFile(target.filePath,makeReport(reports,stopped),{encoding:'utf8',flag:'wx'});
  } catch(e) {
    if(e.code==='EEXIST') throw Error('Choose a new filename to avoid replacing an existing file.');
    throw Error('The report could not be saved in this folder.');
  }
  return true;
});
ipcMain.handle('get-quarantine', () => read(data('vault/index.json'), []));
ipcMain.handle('quarantine-file', (_e, p) => {
  const s = fs.lstatSync(p);
  if (!s.isFile() || s.isSymbolicLink()) throw Error('Only regular files supported');
  if (process.platform === 'linux' && s.nlink > 1) throw Error('This file has multiple hard links. Moving one link would leave the others in place.');
  const id = crypto.randomUUID();
  const dest = data('vault/' + id + '.isolated');
  fs.mkdirSync(path.dirname(dest), {
    mode: 0o700, recursive: true
  });
  fs.renameSync(p, dest);
  if (process.platform === 'linux') {
    try { fs.chmodSync(dest, 0o600); }
    catch (e) { fs.renameSync(dest, p); throw e; }
  }
  const list = [{
    id,
    path: p,
    stored: dest,
    mode: s.mode & 0o777,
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
  if (process.platform === 'linux' && Number.isInteger(item.mode)) {
    fs.chmodSync(item.path, item.mode & 0o777);
  }
  const remaining = all.filter(v => v.id !== id);
  write(data('vault/index.json'), remaining);
  return remaining;
});
require('./terminal.cjs').installTerminal(require('electron'), () => win);
