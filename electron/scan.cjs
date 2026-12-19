'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const { createInterface } = require('node:readline');

// Treat exclusions as directory boundaries, not simple path prefixes.
function isExcluded(file, exclusions, paths = path) {
  return exclusions.some(entry => {
    if (!entry || !paths.isAbsolute(entry)) return false;
    const rel = paths.relative(entry, file);
    return rel === '' || (rel !== '..' && !rel.startsWith('..' + paths.sep) && !paths.isAbsolute(rel));
  });
}

async function scanPaths(binary, paths, exclusions, notify, start = spawn) {
  if (!Array.isArray(paths) || !paths.length || paths.length > 128 ||
      paths.some(p => typeof p !== 'string' || !path.isAbsolute(p) || p.includes('\0'))) {
    throw Error('Select 1–128 local files or folders.');
  }
  const picked = [];
  const reports = [];
  const record = data => {
    reports.push(data);
    notify({ type: 'report', data });
  };
  for (const p of new Set(paths)) {
    if (isExcluded(p, exclusions)) {
      record({ path: p, status: 'excluded', risk: 'unassessed', error: 'Excluded in Settings. This path was skipped.' });
    } else picked.push(p);
  }
  if (!picked.length) return reports;

  // Only the packaged scanner runs. Selected files are arguments, never commands.
  const child = start(binary, ['scan', '--json-lines', ...picked], {
    windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  let message = '';
  let received = 0;
  let done = null;
  let malformed = false;
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => { message = (message + chunk).slice(0, 2000); });
  lines.on('line', line => {
    if (!line.trim()) return;
    let item;
    try { item = JSON.parse(line); } catch { malformed = true; return; }
    if (done !== null || !item) { malformed = true; return; }
    if (item.type === 'report' && typeof item.data?.path === 'string' && typeof item.data.risk === 'string') {
      received++;
      record(item.data);
    } else if (item.type === 'progress' && typeof item.path === 'string') {
      notify(item);
    } else if (item.type === 'done' && Number.isSafeInteger(item.count)) {
      done = item.count;
    } else malformed = true;
  });
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
    child.stdout.once('error', reject);
    child.stderr.once('error', reject);
    lines.once('error', reject);
  });
  if (code !== 0) throw Error(message.trim() || 'The scanner stopped before finishing.');
  if (malformed || done !== received) throw Error('Incomplete scanner response. Run the scan again.');
  if (!received) throw Error('No files were found in the selected paths.');
  return reports;
}
module.exports = { isExcluded, scanPaths };
