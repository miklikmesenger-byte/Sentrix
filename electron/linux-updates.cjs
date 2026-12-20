'use strict';
// Linux packages are installed by the user. Never download or run an installer here.
const {version,linuxRevision} = require('../package.json');
const repo='miklikmesenger-byte/Sentrix';
const local=version+'-linux.'+linuxRevision;
const base='https://github.com/'+repo+'/releases/tag/v';
const pattern=/^v(\d{1,6})\.(\d{1,6})\.(\d{1,6})-linux\.(\d{1,6})$/;

function compare(a,b) {
  const x=pattern.exec('v'+a), y=pattern.exec('v'+b);
  for(let i=1;i<=4;i++) if(+x[i]!==+y[i]) return +x[i]-y[i];
  return 0;
}
function latestLinux(data) {
  if(!Array.isArray(data)) throw Error('Bad release list');
  const versions=[];
  for(const entry of data) {
    if(entry?.draft!==false || !pattern.test(entry?.tag_name) || !Array.isArray(entry.assets)) continue;
    const tag=entry.tag_name.slice(1);
    const names=entry.assets.filter(a=>a?.state==='uploaded'&&a.size>0).map(a=>a.name);
    if(names.includes('Sentrix-Eclipse-'+tag+'-x86_64.AppImage') &&
       names.includes('Sentrix-Eclipse-'+tag+'-amd64.deb')) versions.push(tag);
  }
  if(!versions.length) throw Error('No Linux releases');
  return versions.sort(compare).at(-1);
}

function initUpdater(getWindow) {
  const {ipcMain,shell}=require('electron');
  let target=local;
  let state={channel:'linux',version:local,phase:'idle',message:'Check GitHub for new Linux releases.'};
  function trusted(e) {
    const win=getWindow();
    if(!win||win.isDestroyed()||e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame) throw Error('Invalid sender');
  }
  function update(phase,message) {
    state={...state,phase,message};
    const win=getWindow();
    if(win&&!win.isDestroyed()) win.webContents.send('updates:state',state);
    return state;
  }
  async function check() {
    if(state.phase==='checking') return state;
    update('checking','Checking Linux releases…');
    try {
      const r=await fetch('https://api.github.com/repos/'+repo+'/releases?per_page=100',
        {redirect:'error',headers:{'User-Agent':'Sentrix-Eclipse-Linux'},signal:AbortSignal.timeout(12000)});
      if(!r.ok) throw Error('GitHub unavailable');
      const newest=latestLinux(await r.json());
      if(compare(newest,local)>0) {
        target=newest;
        return update('available','Linux '+target+' is available. Open Linux downloads to update.');
      }
      return update('current','You have the latest Linux build.');
    } catch {return update('error','Could not check Linux releases. Try again later.');}
  }
  ipcMain.handle('updates:get',e=>{trusted(e);return state;});
  ipcMain.handle('updates:check',e=>{trusted(e);return check();});
  ipcMain.handle('updates:releases',e=>{trusted(e);return shell.openExternal(base+target);});
  return {check};
}
module.exports={initUpdater,latestLinux,compare};
