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
  assert.equal(a.archive.checked,4);assert.equal(a.archive.skipped,0);
  assert.equal(a.archive.partial,false);assert.equal(a.archive.nested,1);
  assert.deepEqual(a.archive.matches,['example/Test.class']);
  assert.deepEqual(a.archive.details,[]);
  assert.deepEqual(a.indicators,['Credential storage reference']);
  assert.equal(b.archive.partial,true);assert.equal(b.archive.checked,0);
  assert.deepEqual(fs.readdirSync(dir).sort(),['bad.zip','mod.bin']);
});

const native = {skip:!fs.existsSync(bin) && !process.env.CI ? 'Build the native scanner for this test' : false};
test('folder scans prune excluded subtrees and files while scanning similar names',native,async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sentrix-scope-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const skip=path.join(dir,'private'),allowed=skip+'2',single=path.join(dir,'skip.exe');
  fs.mkdirSync(skip);fs.mkdirSync(allowed);
  fs.writeFileSync(path.join(skip,'secret.txt'),'ignored');
  fs.writeFileSync(path.join(allowed,'visible.txt'),'available');
  fs.writeFileSync(single,'ignored');
  const r=await scanPaths(bin,[dir],[process.platform==='win32'?skip.toUpperCase():skip,single],()=>{});
  assert.equal(r.length,3);
  assert.deepEqual(r.filter(x=>x.status==='excluded').map(x=>x.path).sort(),[skip,single].sort());
  assert.equal(r.find(x=>x.status==='complete').path,path.join(allowed,'visible.txt'));
  assert.doesNotMatch(JSON.stringify(r),/secret\.txt/);
});

// Small deterministic single-member ZIP writer. The test data is inert text.
function wrap(name,contents) {
  const {crc32,deflateRawSync}=require('node:zlib');
  const data=Buffer.from(contents), compressed=deflateRawSync(data), filename=Buffer.from(name);
  const local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50,0);
  local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);local.writeUInt16LE(33,12);
  local.writeUInt32LE(crc32(data),14);local.writeUInt32LE(compressed.length,18);
  local.writeUInt32LE(data.length,22);local.writeUInt16LE(filename.length,26);
  central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);
  local.copy(central,6,4,30);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(central.length+filename.length,12);
  end.writeUInt32LE(local.length+filename.length+compressed.length,16);
  return Buffer.concat([local,filename,compressed,central,filename,end]);
}
test('two nested ZIP levels report the exact inner match and deeper levels stay partial',native,async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sentrix-nested-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const contained=wrap('libs/mod.jar',wrap('data.bin',wrap('info.txt','Inert Login Data test')));
  assert.equal(contained.includes('Login Data'),false);
  const paths=['example.zip','deep.jar','broken.zip','large.jar'].map(p=>path.join(dir,p));
  fs.writeFileSync(paths[0],contained);
  fs.writeFileSync(paths[1],wrap('extra.jar',contained));
  fs.writeFileSync(paths[2],wrap('damaged.jar',Buffer.from([80,75,3,4,1,2,3])));
  fs.writeFileSync(paths[3],wrap('huge.txt',Buffer.alloc(16*1024*1024+1)));
  const [normal,deep,bad,large]=await scanPaths(bin,paths,[],()=>{});
  assert.equal(normal.archive.checked,3);
  assert.equal(normal.archive.nested,2);
  assert.equal(normal.archive.partial,false);
  assert.deepEqual(normal.archive.matches,['libs/mod.jar → data.bin → info.txt']);
  assert.deepEqual(normal.indicators,['Credential storage reference']);
  assert.equal(deep.archive.partial,true);assert.match(deep.archive.details[0],/two nested/);
  assert.equal(bad.archive.partial,true);assert.match(bad.archive.details[0],/damaged.jar/);
  assert.equal(large.archive.partial,true);assert.match(large.archive.details[0],/16 MiB/);
  assert.equal(fs.readdirSync(dir).length,4);
});
