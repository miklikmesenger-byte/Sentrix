const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { scanPaths, isExcluded } = require('../electron/scan.cjs');

const bin = path.resolve('scanner/target/release', process.platform === 'win32' ? 'sentrix-scanner.exe' : 'sentrix-scanner');
const target = path.resolve('Fólder with spaces', 'číslo (1) & test.EXE');
function fake(output) {
  return (program, args, opts) => {
    assert.equal(program, bin);
    assert.deepEqual(args,['scan','--json-lines',target]);
    assert.equal(opts.shell,false);
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    setImmediate(() => {
      for (const b of Buffer.from(output)) child.stdout.write(Buffer.from([b]));
      child.stdout.end();
      child.stderr.end();
      setImmediate(()=>child.emit('close',0));
    });
    return child;
  };
}

test('retains the exact Windows filename, handles split UTF-8 output and no final newline',async()=>{
  const data = { path:target, status:'complete', risk:'no_matches', bytesScanned:3 };
  const lines = [{type:'progress',path:target,size:3,bytesScanned:1},{type:'report',data},{type:'done',count:1}];
  const events=[];
  const result=await scanPaths(bin,[target,target],[],e=>events.push(e),fake(lines.map(x=>JSON.stringify(x)).join('\r\n')));
  assert.deepEqual(result,[data]);
  assert.equal(events[0].type,'progress');
});
test('missing reports and malformed output cannot become a successful scan',async()=>{
  for (const content of ['','not json','{"type":"done","count":1}', '{"type":"done","count":0}']) {
    await assert.rejects(scanPaths(bin,[target],[],()=>{},fake(content)),/Incomplete|No files/);
  }
});
test('excluded items are reported explicitly and not launched',async()=>{
  const result=await scanPaths(bin,[target],[path.dirname(target)],()=>{},()=>assert.fail('unexpected launch'));
  assert.equal(result[0].status,'excluded');
  assert.ok(result[0].error);
  assert.equal(isExcluded('C:/Games/Foo.EXE',['c:/GAMES'],path.win32),true);
  assert.equal(isExcluded('C:/Games2/Foo.EXE',['c:/GAMES'],path.win32),false);
});
test('Windows scanner must be present in CI and must scan all bytes of an EXE', {
  skip: !fs.existsSync(bin) && !process.env.CI ? 'Build the native scanner to run the integration fixture' : false
},async t=>{
  assert.ok(fs.existsSync(bin));
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sentrix-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  // Inert header-only fixture; deliberately no instructions or program sections.
  const header = Buffer.alloc(128);
  header.write('MZ');header.writeUInt32LE(80,60);header.write('PE\0\0',80);header.writeUInt16LE(0x8664,84);
  const a=path.join(dir,'sample.EXE'), b=path.join(dir,'example č (2).exe');
  const bytes=Buffer.concat([header,Buffer.alloc(17*65536-header.length-4),Buffer.from('LoGiN DaTa','utf16le')]);
  fs.writeFileSync(a,header);fs.writeFileSync(b,bytes);
  const r=await scanPaths(bin,[dir,path.join(dir,'missing.exe')],[],()=>{});
  assert.equal(r.length,3);
  const first=r.find(item=>item.path===a);
  assert.equal(first.status,'complete');
  assert.equal(first.risk,'no_matches');
  assert.equal(first.bytesScanned,128);
  assert.match(first.format,/Windows PE executable/);
  const second=r.find(item=>item.path===b);
  assert.equal(second.risk,'notice');
  assert.deepEqual(second.indicators,['Credential storage reference']);
  assert.equal(second.bytesScanned,bytes.length);
  assert.equal(second.sha256,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(r[2].status,'error');
  assert.ok(r[2].error);
  assert.equal(r[2].sha256,undefined);
});

test('compressed Fabric mod and damaged ZIP report real coverage without writing entries', {
  skip: !fs.existsSync(bin) && !process.env.CI ? 'Build the native scanner to run the archive fixture' : false
},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sentrix-zip-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  // Deflated test strings only, including a one-level nested archive.
  const bytes=Buffer.from('UEsDBBQAAAAIABOnk11Dv6ajBAAAAAIAAAAPAAAAZmFicmljLm1vZC5qc29uq64FAFBLAwQUAAAACAATp5Nd5enVfiYAAAAmAAAAEgAAAGV4YW1wbGUvVGVzdC5jbGFzc/MqLS5RSFTISCzKzUktLlYoSQXyi0uKMvPSFXzy0zPzFFwSSxIBUEsDBBQAAAAIABOnk10fJI2cUwAAAIcAAAAPAAAAbGlicy9uZXN0ZWQuamFyC/BmZhFhYGDgYBBePjn2kea/CH4gjxeIuYE4tSIxtyAnVa+kouT0GW9drUCP02s0NHW9WBkCvBmZRJhx64SBBkYGVHMCvFnZQEKMQGgJpC3AygBQSwECFAMUAAAACAATp5NdQ7+mowQAAAACAAAADwAAAAAAAAAAAAAAgAEAAAAAZmFicmljLm1vZC5qc29uUEsBAhQDFAAAAAgAE6eTXeXp1X4mAAAAJgAAABIAAAAAAAAAAAAAAIABMQAAAGV4YW1wbGUvVGVzdC5jbGFzc1BLAQIUAxQAAAAIABOnk10fJI2cUwAAAIcAAAAPAAAAAAAAAAAAAACAAYcAAABsaWJzL25lc3RlZC5qYXJQSwUGAAAAAAMAAwC6AAAABwEAAAAA','base64');
  const mod=path.join(dir,'mod.bin'), broken=path.join(dir,'bad.zip');
  fs.writeFileSync(mod,bytes);fs.writeFileSync(broken,bytes.subarray(0,45));
  const [a,b]=await scanPaths(bin,[mod,broken],[],()=>{});
  assert.equal(a.format,'Minecraft Fabric mod');
  assert.equal(a.archive.checked,2);assert.equal(a.archive.skipped,1);
  assert.equal(a.archive.partial,true);
  assert.deepEqual(a.archive.matches,['example/Test.class']);
  assert.match(a.archive.details[0],/nested archive/);
  assert.deepEqual(a.indicators,['Credential storage reference']);
  assert.equal(b.archive.partial,true);assert.equal(b.archive.checked,0);
  assert.deepEqual(fs.readdirSync(dir).sort(),['bad.zip','mod.bin']);
});
