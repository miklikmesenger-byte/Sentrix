'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const LIMIT = 2 * 1024 * 1024;

// Only return predefined IDs and line numbers. No log text, profile names,
// access tokens, server addresses or absolute log paths cross the IPC bridge.
const checks = [
  ['java', /UnsupportedClassVersionError|compiled by a more recent version of the Java Runtime|Unsupported class file major version/i],
  ['memory', /OutOfMemoryError|Java heap space|GC overhead limit exceeded|Could not reserve enough space for object heap/i],
  ['mods', /Incompatible mods found|Mod resolution encountered an incompatible mod set|Missing or unsupported mandatory dependencies|MissingModsException|ModResolutionException|requires .{1,160}(?:which is missing|but only the wrong version|which is absent)/i],
  ['mixin', /Mixin apply (?:failed|for mod .{1,90} failed)|MixinTransformerError|InvalidMixinException|InjectionError|MixinApplyError/i],
  ['class', /NoClassDefFoundError|ClassNotFoundException/i],
  ['graphics', /GLFW error 6554[23]|does not appear to support OpenGL|Failed to create (?:the )?GLFW window/i],
  ['corrupt', /ZipException|zip END header not found|invalid (?:LOC|CEN) header/i],
  ['port', /Failed to bind to port|BindException: Address already in use/i]
];

function analyzeLog(text, truncated = false) {
  const findings = new Map();
  let start = 0, lines = 0;
  while (start < text.length) {
    const next = text.indexOf('\n', start);
    const end = next < 0 ? text.length : next;
    lines++;
    // Skip blank lines and short noise cheaply, even on a newline flood.
    if (end - start >= 10) {
      const row = text.slice(start, end);
      for (const [id, pattern] of checks) {
        if (!findings.has(id) && pattern.test(row)) findings.set(id, {id, line:lines});
      }
    }
    start = end + 1;
  }
  return {lines, truncated, findings:[...findings.values()]};
}

async function quickTarget(app, target) {
  if (target !== 'downloads' && target !== 'mods') throw Error('Unsupported scan shortcut.');
  const folder = target === 'mods' ? path.join(app.getPath(process.platform === 'linux' ? 'home' : 'appData'), '.minecraft', 'mods') : app.getPath('downloads');
  const stat = await fs.stat(folder).catch(()=>null);
  if (!stat?.isDirectory()) throw Error(target === 'mods'
    ? 'No default Minecraft mods folder found. Use Choose folder for a custom launcher.'
    : 'Downloads is unavailable. Use Choose folder to select a local folder.');
  return folder;
}

async function readLog(file) {
  if (!['.log','.txt'].includes(path.extname(file).toLowerCase())) throw Error('Choose a .log or .txt file.');
  const handle = await fs.open(file, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) throw Error('Choose a regular file.');
    const length = Math.min(LIMIT, stat.size);
    const bytes = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      const {bytesRead} = await handle.read(bytes, offset, length - offset, stat.size - length + offset);
      if (!bytesRead) throw Error('Log changed while reading.');
      offset += bytesRead;
    }
    if (bytes.includes(0)) throw Error('Unsupported binary or UTF-16 log.');
    return analyzeLog(bytes.toString('utf8'), stat.size > LIMIT);
  } finally { await handle.close(); }
}

async function logRequest(app, dialog, win, source) {
  if (source !== 'latest' && source !== 'choose') throw Error('Unsupported log source.');
  let file;
  if (source === 'choose') {
    const selected = await dialog.showOpenDialog(win, {
      title:'Choose a Minecraft log or crash report', properties:['openFile'],
      filters:[{name:'Minecraft logs and crash reports',extensions:['log','txt']}]
    });
    if (selected.canceled || !selected.filePaths.length) return null;
    file = selected.filePaths[0];
  } else file = path.join(app.getPath(process.platform === 'linux' ? 'home' : 'appData'), '.minecraft', 'logs', 'latest.log');
  try { return await readLog(file); }
  catch {
    throw Error(source === 'latest'
      ? 'Could not read the default latest.log. Choose a log from your launcher instead.'
      : 'Could not read this log. Choose an uncompressed UTF-8 .log or .txt file.');
  }
}
module.exports = {analyzeLog, quickTarget, logRequest, readLog, LIMIT};
