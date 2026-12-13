'use strict';
const { app, ipcMain, dialog, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const RELEASES = 'https://github.com/miklikmesenger-byte/Sentrix/releases';
function initUpdater(getWindow, isScanning = () => false) {
  const enabled = app.isPackaged && process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_FILE;
  let state = { phase: enabled ? 'idle' : 'unsupported', version: app.getVersion(), message: enabled ? 'Ready to check for updates.' : 'Use the installed Windows version for in-app updates.' };
  const emit = (phase, message, extra = {}) => {
    state = { ...state, phase, message, ...extra };
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('updates:state', state);
    return state;
  };
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.setFeedURL({ provider: 'github', owner: 'miklikmesenger-byte', repo: 'Sentrix', private: false });
  const fail = e => emit('error', String(e && e.message || e).slice(0, 500));
  autoUpdater.on('checking-for-update', () => emit('checking', 'Checking GitHub Releases…'));
  autoUpdater.on('update-available', info => emit('available', 'A new version is available.', {
    nextVersion: info.version, percent: 0,
    notes: typeof info.releaseNotes === 'string' ? info.releaseNotes.slice(0, 5000) : Array.isArray(info.releaseNotes) ? info.releaseNotes.map(n => String(n.note || '')).join('\n').slice(0,5000) : ''
  }));
  autoUpdater.on('update-not-available', () => emit('current', 'You are on the latest stable version.', { nextVersion: undefined, notes: '', percent: 0 }));
  autoUpdater.on('download-progress', p => emit('downloading', 'Downloading and verifying update…', { percent: Math.min(100, Math.max(0, p.percent || 0)) }));
  autoUpdater.on('update-downloaded', info => emit('ready', 'Update downloaded. Install when ready.', { nextVersion: info.version, percent: 100 }));
  autoUpdater.on('error', fail);
  async function check() {
    if (!enabled || ['checking','downloading','ready','installing'].includes(state.phase)) return state;
    emit('checking', 'Checking GitHub Releases…');
    try { await autoUpdater.checkForUpdates(); } catch(e) { fail(e); }
    return state;
  }
  ipcMain.handle('updates:get', () => state);
  ipcMain.handle('updates:check', check);
  ipcMain.handle('updates:download', async () => {
    if (!enabled || state.phase !== 'available') return state;
    emit('downloading', 'Downloading and verifying update…', { percent: 0 });
    try { await autoUpdater.downloadUpdate(); } catch(e) { fail(e); }
    return state;
  });
  ipcMain.handle('updates:install', async () => {
    if (!enabled || state.phase !== 'ready') return state;
    if (isScanning()) return { ...state, message: 'Finish the current scan before updating.' };
    const answer = await dialog.showMessageBox(getWindow(), {
      type: 'warning', buttons: ['Cancel','Install and restart'], defaultId: 0, cancelId: 0,
      title: 'Install Sentrix update?',
      message: 'Install Sentrix ' + state.nextVersion + '?',
      detail: 'The download is checked against GitHub release metadata. Releases are not independently publisher-signed. Install only if you trust the repository and have reviewed the release. Sentrix will close and restart.'
    });
    if (answer.response !== 1 || state.phase !== 'ready' || isScanning()) return state;
    emit('installing', 'Restarting to install update…');
    try { autoUpdater.quitAndInstall(false, true); } catch(e) { fail(e); }
    return state;
  });
  ipcMain.handle('updates:releases', () => shell.openExternal(RELEASES));
  return { check };
}
module.exports = { initUpdater };
