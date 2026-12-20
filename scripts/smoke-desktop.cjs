// Test harness for CI only, not included in the shipped app.
// Load the actual main process, sandboxed preload, renderer and native Rust engine.
const {app,dialog} = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'sentrix-ui-'));
app.setPath('userData',root);
const downloads=path.join(root,'Downloads');
const mods=path.join(root,'.minecraft','mods');
const logs=path.join(root,'.minecraft','logs');
for (const dir of [downloads,mods,logs]) fs.mkdirSync(dir,{recursive:true});
app.setPath('appData',root);
if(process.platform==='linux') app.setPath('home',root);
app.setPath('downloads',downloads);
fs.writeFileSync(path.join(downloads,'download-demo.txt'),'local');
fs.writeFileSync(path.join(mods,'mod-demo.txt'),'local');
fs.writeFileSync(path.join(logs,'latest.log'),'PRIVATE\njava.lang.OutOfMemoryError: Java heap space\n');
const custom=path.join(root,'report.txt');
fs.writeFileSync(custom,'Incompatible mods found!');
dialog.showOpenDialog=async()=>({canceled:false,filePaths:[custom]});
app.disableHardwareAcceleration();
const sample=path.join(root,'demo č [1].EXE');
const report=path.join(root,'report.json');
const bytes=Buffer.alloc(1024);
bytes.write('MZ');bytes.writeUInt32LE(128,60);bytes.write('PE\0\0',128);bytes.writeUInt16LE(0x8664,132);
fs.writeFileSync(sample,bytes);
dialog.showSaveDialog=async()=>({canceled:false,filePath:report});
const expire=setTimeout(()=>{console.error('Desktop smoke test timed out');app.exit(1);},60000);
async function run(win) {
  const page=win.webContents;
  const js=source=>page.executeJavaScript(source);
  const wait=async condition=>{
    for(let i=0;i<120;i++){
      if(await js(condition))return;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw Error('UI timeout on '+condition+' while displaying '+(await js('document.body.innerText')).slice(-700));
  };
  const button=text=>'Array.from(document.querySelectorAll("button")).find(el=>el.textContent.includes('+JSON.stringify(text)+'))';
  const click=async text=>{
    const ref=button(text);
    await wait('Boolean('+ref+' && !'+ref+'.disabled)');
    await js(ref+'.click()');
  };
  await wait('!!(window.sentrix && document.querySelector(".hero"))');
  await click('Universal Scanner');
  await wait('!!document.querySelector(".drop")');
  page.debugger.attach('1.3');
  try {
    await js('(()=>{const el=document.createElement("input");el.type="file";el.id="testfile";document.body.appendChild(el)})()');
    const {root:documentRoot}=await page.debugger.sendCommand('DOM.getDocument');
    const {nodeId}=await page.debugger.sendCommand('DOM.querySelector',{nodeId:documentRoot.nodeId,selector:'#testfile'});
    await page.debugger.sendCommand('DOM.setFileInputFiles',{nodeId,files:[sample]});
    await js(`(()=>{
      const dt=new DataTransfer();
      dt.items.add(document.getElementById('testfile').files[0]);
      const target=document.querySelector('.drop');
      target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
    })()`);
    await wait('document.querySelector(".paths")?.innerText.includes("demo")===true');
  } finally {page.debugger.detach();}
  await click('Start scan');
  await wait('document.querySelector(".scan-results .badge")?.innerText==="SCANNED"');
  assert.equal(await js('document.querySelector(".scan-results code").textContent'),createHash('sha256').update(bytes).digest('hex'));
  await js('document.querySelector(".result summary").click()');
  if(process.platform==='win32') await wait('!!'+button('Check publisher'));
  else assert.equal(await js('Boolean('+button('Check publisher')+')'),false);
  await click('Findings');
  await wait('document.body.innerText.includes("No results match")');
  await click('All');
  await click('Export all to JSON');
  await wait('document.body.innerText.includes("Saved all results")');
  const data=JSON.parse(fs.readFileSync(report,'utf8'));
  assert.equal(data.files[0].name,path.basename(sample));
  assert.equal(data.files[0].bytesScanned,bytes.length);
  assert.equal(JSON.stringify(data).includes('sentrix-ui-'),false);
  await click('Overview');
  await click('Scan Downloads');
  await wait('document.querySelector(".scan-results .result b")?.textContent==="download-demo.txt"');
  await click('Minecraft');
  await click('Analyze latest.log');
  await wait('document.querySelector(".mc-report")?.innerText.includes("Java memory issue")===true');
  assert.equal(await js('document.querySelector(".mc-report").innerText.includes("PRIVATE")'),false);
  await click('Choose log');
  await wait('document.querySelector(".mc-report")?.innerText.includes("Missing or incompatible mods")===true');
  await click('Scan mods');
  await wait('document.querySelector(".scan-results .result b")?.textContent==="mod-demo.txt"');
  assert.equal(fs.readFileSync(path.join(root,'history.json'),'utf8').includes('PRIVATE'),false);
  await click('Settings');
  if(process.platform==='linux') await wait('!!'+button('Linux downloads'));
  else await wait('!!document.querySelector("input[type=password]")');
  console.log('Desktop smoke passed: real Electron preload drop, scan, SHA-256, filter, export, Downloads, Minecraft logs, mod scan, settings.');
}
app.once('browser-window-created',(_event,win)=>{
  win.webContents.once('did-finish-load',async()=>{
    try { await run(win);clearTimeout(expire);app.exit(0); }
    catch(e){ console.error(e);app.exit(1); }
  });
});
require('../electron/main.cjs');
