'use strict';
// Run the GitHub provider used by 4.3.0 against the actual candidate manifest.
// Only the network responses are simulated for this pre-publication check.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {GitHubProvider} = require('electron-updater/out/providers/GitHubProvider.js');
const {gt} = require('semver');
const {version,name,build,dependencies} = require('../package.json');

async function checkStableFeed(bytes) {
  assert.equal(name,'sentrix-eclipse');
  assert.equal(build.appId,'dev.sentrix.eclipse');
  assert.equal(build.productName,'Sentrix Eclipse');
  assert.equal(dependencies['electron-updater'],'6.3.9');
  assert.match(version,/^\d+\.\d+\.\d+$/);
  const currentVersion='4.3.0';
  const base='/miklikmesenger-byte/Sentrix/releases';
  const release=base+'/download/v'+version+'/';
  const file='Sentrix-Eclipse-Setup-'+version+'-x64.exe';
  const executor={request:async options=>{
    assert.equal(options.hostname,'github.com');
    if(options.path===base+'.atom') {
      return '<feed>'+['v4.4.0-dev.4','v'+version,'v'+currentVersion].map(tag=>
        '<entry><title>Sentrix '+tag+'</title><link href="https://github.com'+base+'/tag/'+tag+'"/><content>Notes</content></entry>').join('')+'</feed>';
    }
    if(options.path===base+'/latest')return JSON.stringify({tag_name:'v'+version});
    assert.equal(options.path,release+'latest.yml');
    return bytes;
  }};
  const provider=new GitHubProvider(build.publish[0],{currentVersion,allowPrerelease:false},{platform:'win32',executor});
  const info=await provider.getLatestVersion();
  assert.equal(info.version,version);
  assert.ok(gt(info.version,currentVersion));
  assert.equal(info.path,file);
  const files=provider.resolveFiles(info);
  assert.equal(files.length,1);
  assert.equal(files[0].url.href,'https://github.com'+release+file);
  return info;
}

if(require.main===module) {
  checkStableFeed(fs.readFileSync('dist/latest.yml','utf8')).then(info=>{
    const file=fs.readFileSync('dist/'+info.path);
    assert.equal(info.sha512,createHash('sha512').update(file).digest('base64'));
    assert.equal(info.files[0].sha512,info.sha512);
    assert.equal(info.files[0].size,file.length);
    console.log('Stable provider resolved the verified installer from 4.3.0 to '+info.version);
  }).catch(err=>{console.error(err);process.exitCode=1;});
}
module.exports={checkStableFeed};
