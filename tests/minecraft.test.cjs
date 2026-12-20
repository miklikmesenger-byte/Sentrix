const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {analyzeLog, readLog, quickTarget, logRequest, LIMIT} = require('../electron/minecraft.cjs');

async function folders(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'sentrix-mc-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const downloads = path.join(root,'Downloads');
  const app = {getPath:key=>({appData:process.platform==='linux'?path.join(root,'.config'):root,home:root,downloads})[key]};
  const mods = path.join(root,'.minecraft','mods');
  const logs = path.join(root,'.minecraft','logs');
  await fs.mkdir(downloads);
  await fs.mkdir(logs,{recursive:true});
  return {app,mods,logs,downloads};
}

test('log findings include the first matching lines without revealing player information',()=>{
  const text = ['USER=PRIVATE','Incompatible mods found!', 'Caused by: java.lang.UnsupportedClassVersionError: PRIVATE',
    'java.lang.OutOfMemoryError: Java heap space','Mixin apply failed','Caused by: NoClassDefFoundError',
    'GLFW error 65542','java.util.zip.ZipException','FAILED TO BIND TO PORT!', 'OutOfMemoryError: PRIVATE'].join('\r\n');
  const result = analyzeLog(text);
  assert.deepEqual(result.findings.map(x=>x.id), ['mods','java','memory','mixin','class','graphics','corrupt','port']);
  assert.deepEqual(result.findings.map(x=>x.line), [2,3,4,5,6,7,8,9]);
  assert.equal(result.lines,10);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|USER|Caused/);
  assert.deepEqual(analyzeLog('[INFO] No errors.\nLoading 100 mods.\n').findings,[]);
  assert.equal(analyzeLog('').lines,0);
});
test('large logs use the bounded tail, reject binary files and keep paths private', async t=>{
  const {app,logs} = await folders(t);
  const latest = path.join(logs,'latest.log');
  await fs.writeFile(latest,'Incompatible mods found!\n'+' '.repeat(LIMIT)+'\nOutOfMemoryError\n');
  const result = await logRequest(app,null,null,'latest');
  assert.equal(result.truncated,true);
  assert.deepEqual(result.findings,[{id:'memory',line:2}]);
  await fs.writeFile(latest,Buffer.from([1,0,2]));
  await assert.rejects(readLog(latest),/binary/);
  await assert.rejects(logRequest(app,null,null,'latest'),e=>!e.message.includes(logs));
  await assert.rejects(logRequest(app,null,null,'unsupported'),/Unsupported/);
});
test('custom crash logs support the native chooser, cancellation and extension checks',async t=>{
  const {app,logs}=await folders(t);
  const file=path.join(logs,'crash.TXT');
  await fs.writeFile(file,'MixinApplyError');
  assert.deepEqual((await logRequest(app,{showOpenDialog:async()=>({filePaths:[file]})},null,'choose')).findings,[{id:'mixin',line:1}]);
  assert.equal(await logRequest(app,{showOpenDialog:async()=>({canceled:true})},null,'choose'),null);
  await assert.rejects(readLog(file+'.exe'),/Choose a/);
});
test('quick targets use the local profile paths and never create missing mod folders',async t=>{
  const {app,mods,downloads}=await folders(t);
  assert.equal(await quickTarget(app,'downloads'),downloads);
  await assert.rejects(quickTarget(app,'mods'),/Choose folder/);
  await assert.rejects(quickTarget(app,'unknown'),/Unsupported/);
  await fs.mkdir(mods);
  assert.equal(await quickTarget(app,'mods'),mods);
});
