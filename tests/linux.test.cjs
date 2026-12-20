const test=require('node:test');
const assert=require('node:assert/strict');
const {latestLinux,compare}=require('../electron/linux-updates.cjs');
const {linuxConnections}=require('../electron/terminal.cjs');
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {scanPaths}=require('../electron/scan.cjs');
const bin=path.resolve('scanner/target/release/sentrix-scanner');
test('Linux updates select only complete published Linux packages and compare revisions numerically',()=>{
  function release(tag) {
    return {tag_name:'v'+tag,draft:false,assets:['amd64.deb','x86_64.AppImage'].map(suffix=>({
      state:'uploaded',size:10,name:'Sentrix-Eclipse-'+tag+'-'+suffix
    }))};
  }
  const bad=release('4.8.0-linux.1');
  bad.assets[0].state='open';
  assert.equal(latestLinux([release('4.5.0'),release('4.6.0-dev.6'),release('4.4.0-linux.10'),
    release('4.4.0-linux.2'),{...release('4.7.0-linux.3'),draft:true},bad]),'4.4.0-linux.10');
  assert.throws(()=>latestLinux([bad,release('4.5.0')]));
  assert.ok(compare('4.5.0-linux.1','4.4.0-linux.10')>0);
});
test('Linux connection monitor handles IPv6 and missing process permissions without displaying program names',()=>{
  const text='0 0 127.0.0.1:12 192.0.2.1:443 users:(("PRIVATE",pid=200,fd=5))\nESTAB 0 0 [::1]:80 [::1]:81\nLISTEN 0 0 *:80 *:*';
  assert.deepEqual(linuxConnections(text),['PID 200  192.0.2.1:443','PID –  [::1]:81']);
});
test('Linux scans a real ELF, checks its complete hash and skips virtual devices',{
  skip:process.platform!=='linux'||(!fs.existsSync(bin)&&!process.env.CI)
},async()=>{
  const [elf,device]=await scanPaths(bin,[process.execPath,'/dev/zero'],[],()=>{});
  assert.equal(elf.format,'ELF executable');
  assert.equal(elf.sha256,createHash('sha256').update(fs.readFileSync(process.execPath)).digest('hex'));
  assert.equal(device.status,'error');assert.match(device.error,/Virtual/);
});
