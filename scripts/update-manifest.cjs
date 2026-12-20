'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { version } = require('../package.json');
const dir = path.join(__dirname, '..', 'dist');
const filename = 'Sentrix-Eclipse-Setup-' + version + '-x64.exe';
const installer = path.join(dir, filename);
const portable = path.join(dir, 'Sentrix-Eclipse-Portable-' + version + '-x64.exe');
if (!fs.existsSync(installer) || !fs.existsSync(portable)) throw Error('Expected Windows binaries missing');
const bytes = fs.readFileSync(installer);
const sha512 = crypto.createHash('sha512').update(bytes).digest('base64');
// JSON is valid YAML; pin metadata to the installer, never the portable executable.
const info = {version, files:[{url:filename,sha512,size:bytes.length}],path:filename,sha512,releaseDate:new Date().toISOString()};
fs.writeFileSync(path.join(dir, /-dev\.\d+$/.test(version) ? 'dev.yml' : 'latest.yml'),JSON.stringify(info,null,2)+'\n');
console.log('Update manifest generated for '+filename);
