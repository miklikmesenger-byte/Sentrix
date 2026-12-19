const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const {signatureRequest,signatureResult,checkSignature} = require('../electron/signature.cjs');
const {makeReport} = require('../electron/report.cjs');
const {scanPaths} = require('../electron/scan.cjs');

test('stopping an active scan returns only completed files, and never starts another program',async()=>{
  const ctrl=new AbortController();
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough()});
  let killed=0;
  child.kill=()=>{
    killed++;
    child.stdout.end('{"type":"report","data":{"path":"late","risk":"notice"}}\n');
    child.stderr.end();setImmediate(()=>child.emit('close',null));
    return true;
  };
  const expected={path:'a.exe',risk:'no_matches',status:'complete'};
  const result=scanPaths('scanner',[process.execPath],[],()=>{},()=>child,ctrl.signal);
  child.stdout.write(JSON.stringify({type:'report',data:expected})+'\n');
  ctrl.abort();
  assert.deepEqual(await result,[expected]);
  assert.equal(killed,1);
  assert.deepEqual(await scanPaths('scanner',[process.execPath],[],()=>{},()=>assert.fail(),ctrl.signal),[]);
});

test('drop bridge handles multiple files and folders, rejects virtual files, cleans up',()=>{
  let api;
  const listeners=new Map();
  const win={addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:(k,v)=>{if(listeners.get(k)===v)listeners.delete(k)}};
  vm.runInNewContext(fs.readFileSync(path.resolve('electron/preload.cjs'),'utf8'),{
    window:win,require:k=>{
      assert.equal(k,'electron');
      return {contextBridge:{exposeInMainWorld:(_,f)=>api=f},webUtils:{getPathForFile:f=>f.disk||''},ipcRenderer:{}};
    }
  });
  const drops=[];
  const unsubscribe=api.onDropFiles(paths=>drops.push([...paths]));
  const file=String.raw`C:\Downloads\example.EXE`,folder=String.raw`C:\módy`;
  let prevented=0;
  for(const files of [[{disk:file},{disk:folder}],[{disk:file},{}]]) {
    listeners.get('drop')({preventDefault:()=>prevented++,dataTransfer:{files}});
  }
  assert.equal(prevented,2);assert.deepEqual(drops,[[file,folder],[]]);unsubscribe();assert.equal(listeners.size,0);
});

test('export omits parent paths, raw failure messages and internal archive names',()=>{
  const result=makeReport([
    {path:'C:/SECRET/one.jar',status:'complete',archive:{skipped:1,checked:5,partial:true,details:['SECRET']}},
    {path:'C:/SECRET/two.exe',error:'cannot read C:/SECRET/two.exe'}
  ],true);
  assert.doesNotMatch(result,/SECRET/);
  const x=JSON.parse(result);
  assert.equal(x.stopped,true);assert.equal(x.files[0].name,'one.jar');
  assert.equal(x.files[0].status,'partial');assert.equal(x.files[1].status,'error');
});

test('signature lookup treats a file as data, rejects UNC paths, and sanitizes signer display',()=>{
  const file=String.raw`C:\Downloads\Widget's [v2] & test.exe`, hash='7'.repeat(64);
  const req=signatureRequest(file,hash,'C:\\Windows');
  assert.equal(req.opts.env.SENTRIX_SIGN_FILE,file);
  assert.equal(req.opts.shell,false);assert.equal(req.args.join(' ').includes(file),false);
  assert.match(req.args.at(-1),/Get-AuthenticodeSignature -LiteralPath/);
  assert.throws(()=>signatureRequest('\\\\server\\share\\a.exe',hash,'C:\\Windows'));
  assert.throws(()=>signatureRequest('C:/file.exe','bad','C:/Windows'));
  assert.equal(signatureResult('{"status":"Valid","publisher":"Demo\u202e"}').publisher,'Demo');
  assert.throws(()=>signatureResult('{"status":"Other","publisher":"Demo"}'));
});
test('Windows signature checks bind a real signed program to its scanned SHA-256', {
  skip: process.platform!=='win32' ? 'Windows trust provider required' : false
},async()=>{
  const file=process.execPath;
  const hash=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const current=await checkSignature(file,hash);
  assert.ok(current.publisher.length>0,JSON.stringify(current));
  assert.ok(['Valid','NotTrusted','UnknownError'].includes(current.status));
  assert.equal((await checkSignature(file,'0'.repeat(64))).status,'Changed');
  console.log('Windows publisher check:',current.label,current.publisher);
});
