'use strict';
const { app, ipcMain, dialog, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const { createDevMode } = require('./dev-mode.cjs');
const RELEASES = 'https://github.com/miklikmesenger-byte/Sentrix/releases';
function initUpdater(getWindow, isScanning = () => false) {
  const enabled = app.isPackaged && process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_FILE;
  const gate = createDevMode();
  const preview = /-dev\.\d+$/.test(app.getVersion());
  const channel = () => gate.active() ? 'dev' : preview ? 'locked' : 'stable';
  const reset = () => ({
    channel: channel(),
    phase: channel() === 'locked' ? 'locked' : enabled ? 'idle' : 'unsupported',
    version: app.getVersion(),
    message: channel() === 'locked' ? 'Log into Dev Mode in Settings to check for developer builds.'
      : enabled ? 'Ready to check for updates.' : 'In-app updates require the installed Windows version.'
  });
  let state = reset();
  const canUpdate = () => enabled && channel() !== 'locked';
  const trusted = event => {
    const win = getWindow();
    if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) {
      throw Error('This action requires the main window.');
    }
  };
  const emit = (phase, message, extra = {}) => {
    state = { ...state, phase, message, ...extra };
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('updates:state', state);
    return state;
  };
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  function useChannel() {
    autoUpdater.channel = gate.active() ? 'dev' : 'latest';
    autoUpdater.allowPrerelease = gate.active();
    // Setting channel enables downgrades in electron-updater. Disable them again.
    autoUpdater.allowDowngrade = false;
  }
  useChannel();
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.setFeedURL({ provider: 'github', owner: 'miklikmesenger-byte', repo: 'Sentrix', private: false });
  const fail = e => emit('error', String(e && e.message || e).slice(0, 500));
  autoUpdater.on('checking-for-update', () => emit('checking', 'Checking GitHub Releases…'));
  const eligible = version => gate.active() ? /^\d+\.\d+\.\d+-dev\.\d+$/.test(version) : /^\d+\.\d+\.\d+$/.test(version);
  autoUpdater.on('update-available', info => {
    if (!canUpdate() || !eligible(info.version)) return fail(Error('The release does not match your update channel.'));
    return emit('available', 'A new version is available.', {
    nextVersion: info.version, percent: 0,
    notes: typeof info.releaseNotes === 'string' ? info.releaseNotes.slice(0, 5000) : Array.isArray(info.releaseNotes) ? info.releaseNotes.map(n => String(n.note || '')).join('\n').slice(0,5000) : ''
    });
  });
  autoUpdater.on('update-not-available', () => emit('current', 'No newer version on the selected channel.', { nextVersion: undefined, notes: '', percent: 0 }));
  autoUpdater.on('download-progress', p => emit('downloading', 'Downloading and verifying update…', { percent: Math.min(100, Math.max(0, p.percent || 0)) }));
  autoUpdater.on('update-downloaded', info => {
    if (!canUpdate() || !eligible(info.version) || info.version !== state.nextVersion) return fail(Error('Unexpected download version.'));
    emit('ready', 'Update downloaded. Install when ready.', { nextVersion: info.version, percent: 100 });
  });
  autoUpdater.on('error', fail);
  async function check() {
    if (!canUpdate() || ['checking','downloading','ready','installing'].includes(state.phase)) return state;
    emit('checking', 'Checking GitHub Releases…');
    try { await autoUpdater.checkForUpdates(); } catch(e) { fail(e); }
    return state;
  }
  function refreshChannel() {
    useChannel();
    state = reset();
    return emit(state.phase, state.message);
  }
  const inFlight = () => ['checking','downloading','installing'].includes(state.phase);
  ipcMain.handle('dev:login', async (event, password) => {
    trusted(event);
    if (gate.active()) return true;
    if (inFlight()) throw Error('Wait for the current update check to finish.');
    const ok = await gate.login(password);
    if (ok) {
      if (inFlight()) { gate.lock(); throw Error('An update check started. Try again when it finishes.'); }
      refreshChannel();
    }
    return ok;
  });
  ipcMain.handle('dev:logout', event => {
    trusted(event);
    if (inFlight()) throw Error('Finish the update check or download before logging out.');
    gate.lock();
    return refreshChannel();
  });
  ipcMain.handle('updates:get', () => state);
  ipcMain.handle('updates:check', check);
  ipcMain.handle('updates:download', async () => {
    if (!canUpdate() || !eligible(state.nextVersion) || state.phase !== 'available') return state;
    emit('downloading', 'Downloading and verifying update…', { percent: 0 });
    try { await autoUpdater.downloadUpdate(); } catch(e) { fail(e); }
    return state;
  });
  ipcMain.handle('updates:install', async () => {
    if (!canUpdate() || !eligible(state.nextVersion) || state.phase !== 'ready') return state;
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
