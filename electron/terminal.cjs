const {isIPv4} = require('node:net');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const path = require('node:path');
const feed = 'https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json';

function report(value) {
  if (typeof value !== 'string' || value.length > 253 || /[^a-z0-9.-]/i.test(value)) return null;
  const root = 'https://www.virustotal.com/gui/';
  if (/^[a-f0-9]{64}$/i.test(value)) return root + 'file/' + value.toLowerCase();
  if (isIPv4(value)) {
    const [a,b,c] = value.split('.').map(Number);
    if ([0,10,127].includes(a) || a>=224 || (a===100 && b>=64 && b<=127) ||
        (a===169 && b===254) || (a===172 && b>=16 && b<=31) ||
        (a===192 && (b===168 || (b===0 && [0,2].includes(c)) || (b===88 && c===99))) ||
        (a===198 && ([18,19].includes(b) || (b===51 && c===100))) ||
        (a===203 && b===0 && c===113)) return null;
    return root + 'ip-address/' + value;
  }
  if (/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value)
      && !/\.(local|internal|lan|home|localhost|test|invalid|example|arpa|corp|onion)$/i.test(value))
    return root + 'domain/' + value.toLowerCase();
  return null;
}

function parseConnections(output) {
  const rows = new Set();
  for (const line of output.split('\n')) {
    const [,remote,pid] = line.match(/^\s*TCP\s+\S+\s+([\da-f:.%\[\]]+:\d+)\s+ESTABLISHED\s+(\d+)\s*$/i) || [];
    if (remote) rows.add('PID ' + pid + '  ' + remote);
  }
  return [...rows];
}

// ss is run in read-only mode with numeric endpoints and no DNS lookups.
function linuxConnections(output) {
  const rows=new Set();
  for (const line of output.split('\n')) {
    const fields=line.trim().replace(/^ESTAB\s+/,'').split(/\s+/);
    const peer=fields[3];
    if(!/^\d+$/.test(fields[0]) || !/^\d+$/.test(fields[1]) || !/^[a-f\d:.%\[\]_-]+:\d+$/i.test(peer)) continue;
    const pid=line.match(/\bpid=(\d+)\b/)?.[1] || '–';
    rows.add('PID '+pid+'  '+peer);
  }
  return [...rows];
}

async function advisories(request = fetch) {
  const response = await request(feed, {redirect:'error',signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('Feed unavailable');
  const data = await response.json();
  const items = data.vulnerabilities.filter(v => typeof v?.vulnerabilityName === 'string'
    && /^CVE-\d{4}-\d+$/.test(v.cveID) && typeof v.dateAdded === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.dateAdded));
  if (!items.length) throw Error('Empty feed');
  return items.sort((a,b)=>b.dateAdded.localeCompare(a.dateAdded)).slice(0,5)
    .map(v=>v.dateAdded+'  '+v.cveID+'  '+v.vulnerabilityName.slice(0,180));
}

function installTerminal({ipcMain,shell,dialog},getWindow) {
  ipcMain.handle('terminal:action',async (event,action,value)=>{
    const win = getWindow();
    if (!win || win.isDestroyed() || event.sender !== win.webContents ||
        event.senderFrame !== win.webContents.mainFrame) throw Error('Invalid sender');
    if (action === 'feed') return advisories();
    if (action === 'monitor') {
      if (process.platform === 'linux') {
        const exe=['/usr/bin/ss','/bin/ss','/usr/sbin/ss','/sbin/ss'].find(p=>require('node:fs').existsSync(p));
        if(!exe) throw Error('Install iproute2 for the local TCP monitor.');
        const {stdout}=await promisify(execFile)(exe,['-Htnp','state','established'],{shell:false,timeout:4000,maxBuffer:4194304});
        return linuxConnections(stdout);
      }
      if (process.platform !== 'win32') throw Error('Unsupported system');
      const exe = path.join(process.env.SystemRoot,'System32','netstat.exe');
      const {stdout} = await promisify(execFile)(exe,['-no'],{windowsHide:true, timeout:4000,maxBuffer:4194304});
      return parseConnections(stdout);
    }
    if (action === 'quiz') {
      await shell.openExternal('https://phishingquiz.withgoogle.com/');
      return ['Opened the phishing quiz in your browser.'];
    }
    const url = action === 'report' && report(value);
    if (!url) return ['Enter a public IPv4 address, public domain or SHA-256 hash.'];
    const choice = await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Open report'],
      defaultId:0,cancelId:0,message:'Share this indicator with VirusTotal?',
      detail:value+'\nYour browser will open the report. Avoid private identifiers. No file is uploaded.'});
    if (choice.response !== 1) return ['Cancelled.'];
    await shell.openExternal(url);
    return ['Opened the VirusTotal report in your browser.'];
  });
}
module.exports = {installTerminal, report, parseConnections, linuxConnections, advisories};
