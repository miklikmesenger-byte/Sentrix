'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {scanPaths}=require('../electron/scan.cjs');
const {version,linuxRevision}=require('../package.json');
const digest=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
async function verify(){
  const source='scanner/target/release/sentrix-scanner';
  const base='dist/Sentrix-Eclipse-'+version+'-linux.'+linuxRevision;
  const targets=[process.execPath,base+'-amd64.deb',base+'-x86_64.AppImage'].map(p=>path.resolve(p));
  const types=['ELF executable','Debian package (DEB)','Linux AppImage (ELF)'];
  for(const root of process.argv.slice(2)){
    const engine=path.resolve(root,'resources/bin/sentrix-scanner');
    fs.accessSync(engine,fs.constants.X_OK);
    assert.equal(digest(source),digest(engine));
    assert.equal(fs.existsSync(engine+'.exe'),false);
    const reports=await scanPaths(engine,targets,[],()=>{});
    assert.equal(reports.length,targets.length);
    for(const [i,r] of reports.entries()){
      assert.equal(r.status,'complete');
      assert.equal(r.format,types[i]);
      assert.equal(r.bytesScanned,fs.statSync(targets[i]).size);
      assert.equal(r.sha256,digest(targets[i]));
    }
    console.log('Packaged native scanner verified for',root,types.join(', '));
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
