'use strict';
// Smoke-test the *packaged* Rust binary on a real Windows program without ever
// launching the scan target. Verify both installers have the expected PE magic.
const path = require('node:path');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { scanPaths } = require('../electron/scan.cjs');
const { version } = require('../package.json');
async function verify() {
  assert.match(version, /^\d+\.\d+\.\d+-dev\.\d+$/);
  for (const kind of ['Setup', 'Portable']) {
    const filename = path.join('dist', 'Sentrix-Eclipse-' + kind + '-' + version + '-x64.exe');
    const fp = fs.openSync(filename, 'r');
    const magic = Buffer.alloc(2);
    try { fs.readSync(fp, magic, 0, 2, 0); } finally { fs.closeSync(fp); }
    assert.equal(magic.toString(), 'MZ');
  }
  const bin = path.resolve('dist/win-unpacked/resources/bin/sentrix-scanner.exe');
  const target = process.execPath;
  const [report] = await scanPaths(bin, [target], [], () => {});
  assert.equal(report.status, 'complete');
  assert.match(report.format, /Windows PE executable \(x64\)/);
  assert.equal(report.bytesScanned, fs.statSync(target).size);
  assert.equal(report.sha256, createHash('sha256').update(fs.readFileSync(target)).digest('hex'));
  console.log('Packaged scanner verified on', report.format, report.bytesScanned, 'bytes');
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
