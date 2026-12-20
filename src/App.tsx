import Minecraft, { type LogRequest, type Target } from './Minecraft';
import { Blocks, Download } from 'lucide-react';
import ScanResults, { fileName, type Report, type ScanMessage } from './ScanResults';
import { version as appVersion } from '../package.json';
import UpdatePanel, { type UpdateAPI } from './UpdatePanel';
import { useEffect, useState } from 'react';
import AttackerTerminal from './AttackerTerminal';
import { Terminal, Shield, ShieldCheck, FileSearch, FolderOpen, History, Settings, Monitor, Lock, LayoutDashboard, UploadCloud, CheckCircle2, AlertCircle } from 'lucide-react';
type Vault = {
  id: string;
  path: string;
};
type Hist = {
  date: string;
  reports: Report[];
};
type Preferences = {
  accent: string;
  language: string;
  exclusions: string[];
};
type API = {
  platform: string;
  terminal: (action: 'monitor' | 'report' | 'feed' | 'quiz', value?: string) => Promise<string[]>;
  updates: UpdateAPI;
  quickTarget: (target:Target)=>Promise<string>;
  minecraftLog: LogRequest;
  selectFiles: () => Promise<string[]>;
  selectFolder: () => Promise<string[]>;
  scan: (p: string[]) => Promise<{reports:Report[]; stopped:boolean}>;
  onDropFiles: (fn:(paths:string[])=>void)=>()=>void;
  stopScan: ()=>Promise<boolean>;
  signature: (path:string,hash:string)=>Promise<{status:string;label:string;publisher:string}>;
  exportReport: (items:Report[],stopped:boolean)=>Promise<boolean>;
  getHistory: () => Promise<Hist[]>;
  getSettings: () => Promise<Preferences>;
  saveSettings: (s: Preferences) => Promise<Preferences>;
  getQuarantine: () => Promise<Vault[]>;
  quarantine: (p: string) => Promise<Vault[]>;
  restore: (id: string) => Promise<Vault[]>;
  systemInfo: () => Promise<{
    hostname: string;
    platform: string;
    cpus: number;
    memory: number;
    freeMemory: number;
  }>;
  onProgress: (fn: (v: ScanMessage) => void) => () => void;
};
declare global {
  interface Window {
    sentrix?: API;
  }
}
const nav = [['overview', 'Overview', LayoutDashboard], ['scanner', 'Universal Scanner', FileSearch], ['minecraft', 'Minecraft', Blocks], ['history', 'Scan History', History], ['quarantine', 'Quarantine', Lock], ['system', 'System Health', Monitor], ['terminal', 'Attacker Terminal', Terminal], ['settings', 'Settings', Settings]] as const;
export default function App() {
  const api = window.sentrix;
  const [page, show] = useState('overview'),
    [paths, setPaths] = useState<string[]>([]),
    [results, setResults] = useState<Report[]>([]),
    [history, setHistory] = useState<Hist[]>([]),
    [vault, setVault] = useState<Vault[]>([]),
    [prefs, setPrefs] = useState<Preferences>({
      accent: 'cyan',
      language: 'en',
      exclusions: []
    }),
    [sys, setSys] = useState<{
      hostname: string;
      platform: string;
      cpus: number;
      memory: number;
      freeMemory: number;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const [completed, setCompleted] = useState(0);
  const [stopped,setStopped] = useState(false);
  const [stopping,setStopping] = useState(false);
  const [historical,setHistorical] = useState(false);
  const [expanded, setExpanded] = useState(true);
  useEffect(() => {
    if (!api) return;
    api.getHistory().then(setHistory);
    api.getSettings().then(setPrefs);
    api.getQuarantine().then(setVault);
    api.systemInfo().then(setSys);
    return api.onProgress(m => {
      if (m.type === 'count') {
        setCompleted(m.count);
        setProgress('');
      } else if (m.type === 'progress') {
        setCompleted(m.count);
        setProgress(m.size === m.bytesScanned ? 'Checking archive contents · ' + fileName(m.path) : fileName(m.path) + ' · ' + m.bytesScanned.toLocaleString() + ' / ' + m.size.toLocaleString() + ' bytes');
      } else if (m.type === 'history-error') {
        setError('Results are ready, but Sentrix could not save the history.');
      }
    });
  }, [api]);
  useEffect(() => {
    document.documentElement.dataset.accent = prefs.accent;
  }, [prefs.accent]);
  function addPaths(items: string[]) {
    if (busy) {
      setError('Wait for the current scan to finish.');
      return;
    }
    show('scanner');
    setExpanded(true);
    if (!items.length) {
      setError('Could not read the file location. Use Choose files to select local files.');
      return;
    }
    const combined = [...new Set([...paths, ...items])];
    if (combined.length > 128) {
      setError('Select up to 128 paths or choose their folder.');
      return;
    }
    setStopped(false);
    setHistorical(false);
    setError('');
    setPaths(combined);
    setResults([]);
  }
  useEffect(() => api?.onDropFiles(addPaths), [api, busy, paths]);
  async function stopScan() {
    if (!api || !busy || stopping) return;
    setStopping(true);
    try { await api.stopScan(); }
    catch (e) { setStopping(false); setError(String(e)); }
  }
  async function choose(folder = false) {
    if (!api || busy) return;
    try {
      const p = folder ? await api.selectFolder() : await api.selectFiles();
      if (p.length) addPaths(p);
    } catch (e) {
      setError(String(e));
    }
  }
  async function scan(shortcut?:Target) {
    if (!api || (!shortcut && !paths.length) || busy) return;
    show('scanner');
    setBusy(true);
    setHistorical(false);
    setStopped(false);
    setStopping(false);
    setError('');
    setResults([]);
    setProgress('');
    setCompleted(0);
    setExpanded(false);
    try {
      const targets = shortcut ? [await api.quickTarget(shortcut)] : paths;
      if (shortcut) setPaths(targets);
      const output = await api.scan(targets);
      if (!output.stopped && !output.reports.length) throw Error('No files were scanned. Check the selection and exclusions in Settings.');
      setResults(output.reports);
      setStopped(output.stopped);
      if (!output.stopped) setHistory(await api.getHistory());
    } catch (e) {
      setError(String(e));
      setExpanded(true);
    } finally {
      setBusy(false);
      setStopping(false);
    }
  }
  async function quarantine(path: string) {
    if (!api || !confirm('Move this file into quarantine?')) return;
    try {
      setVault(await api.quarantine(path));
    } catch (e) {
      setError(String(e));
    }
  }
  async function restore(id: string) {
    if (!api) return;
    try {
      setVault(await api.restore(id));
    } catch (e) {
      setError(String(e));
    }
  }
  async function save(p: Preferences) {
    if (!api) return;
    setPrefs(await api.saveSettings(p));
  }
  useEffect(() => { document.querySelector('.content')?.scrollTo(0,0); }, [page]);
  const shortcuts = <div className="shortcuts">
    <button disabled={busy||!api} onClick={()=>scan('downloads')}><Download size={20}/>Scan Downloads<span>→</span></button>
    <button disabled={busy||!api} onClick={()=>scan('mods')}><Blocks size={20}/>Scan Minecraft mods<span>→</span></button>
  </div>;
  return <div className="shell"><aside><div className="logo"><div className="logoicon"><Shield /></div><div><b>SENTRIX<span>.</span></b><small>PROJECT ECLIPSE</small></div></div><div className="label">WORKSPACE</div>{nav.map(([key, title, Icon]) => <button key={key} className={'nav ' + (key === page ? 'active' : '')} onClick={() => show(key)}><Icon size={19} />{title}</button>)}<div className="bottom"><ShieldCheck size={24} /><b>LOCAL-FIRST SECURITY</b><p>Static analysis. Files stay on your machine.</p></div></aside><section className="area"><header><span>SENTRIX / {nav.find(n => n[0] === page)?.[1].toUpperCase()}</span><div className="online"><i /> {busy ? 'SCANNING' : api ? 'SCANNER READY' : 'DESKTOP APP REQUIRED'} <small>{appVersion} · ECLIPSE</small></div></header><div className="content">{error && <div className="error"><AlertCircle size={16} />{error}<button onClick={() => setError('')}>×</button></div>}{page === 'overview' && <><div className="hero"><div><div className="kicker">✦ NEXT GENERATION DEFENSE</div><h1>SECURITY<br /><em>OVERVIEW</em></h1><p>Your security workspace, redesigned. Analyze any file extension without executing it.</p><button className="primary" onClick={() => choose()} disabled={busy}>Choose files →</button><button className="secondary" onClick={() => choose(true)}>Choose folder</button></div><div className="radar"><div className="ring one" /><div className="ring two" /><div className="ring three" /><div className="sweep" /><ShieldCheck size={66} /></div></div>{shortcuts}<UpdatePanel api={api?.updates} /><h3>Security snapshot</h3><div className="cards"><Card title="FILES ANALYZED" value={history.reduce((a, b) => a + b.reports.filter(r => !r.error).length, 0).toString()} /><Card title="SCAN SESSIONS" value={history.length.toString()} /><Card title="QUARANTINED" value={vault.length.toString()} /><Card title="ENGINE" value="LOCAL" /></div><div className="panel"><h3>Quick actions</h3><div className="actions"><button onClick={() => choose()}><FileSearch /> Choose files</button><button onClick={() => choose(true)}><FolderOpen /> Choose folder</button><button onClick={() => show('history')}><History /> History</button></div></div></>}{page === 'scanner' && <><div className="heading"><span className="kicker">UNIVERSAL STATIC INSPECTION</span><h1>Universal <em>Scanner</em></h1><p>{api?.platform==='linux' ? 'ELF · APPIMAGE · DEB · EXE · JAR · ZIP · ANY EXTENSION' : 'EXE · DLL · MSI · JAR · APK · PDF · ZIP · ANY EXTENSION'}</p></div>
{expanded && !busy && !paths.length && shortcuts}
<div className="panel selection">
  {expanded && !busy && <div className="drop">
    <UploadCloud size={38} />
    <h2>Drop files or folders here</h2>
    <p>Select Start scan to inspect files without running them.</p>
    <button className="primary" onClick={() => choose()}>Choose files</button>
    <button className="secondary" onClick={() => choose(true)}>Choose folder</button>
  </div>}
  {busy ? <div role="status" className="scan-status">
    <div className="scan-live">
      <strong>{stopping ? 'Stopping…' : 'Scanning…'}</strong>
      <button className="secondary" disabled={stopping} onClick={stopScan}>Stop scan</button>
    </div>
    <span>{progress || (completed ? completed.toLocaleString() + ' processed' : 'Opening selected files…')}</span>
    <progress aria-label="Scan in progress" />
  </div> : <>
    <div className="row">
      <span>{paths.length} selected</span>
      {!expanded && <button className="secondary" onClick={() => setExpanded(true)}>Change selection</button>}
      {paths.length > 0 && <button className="secondary" onClick={() => {
                  setStopped(false);
                  setPaths([]);
                  setResults([]);
                  setError('');
                  setExpanded(true);
                }}>Clear</button>}
      <button className="primary" disabled={!paths.length || !api} onClick={()=>scan()}>Start scan →</button>
    </div>
    {expanded && <div className="paths">{paths.map(p => <div key={p}>{p}<button aria-label={'Remove ' + p} onClick={() => setPaths(a => a.filter(x => x !== p))}>×</button></div>)}</div>}
  </>}
</div>
 {stopped && <p className="warning" role="status">Scan stopped. Only finished results are shown. This partial scan was left out of history.</p>}
{results.length>0&&<ScanResults reports={results} busy={busy} stopped={stopped} historical={historical} quarantine={quarantine} api={api} />}
</>}{page === 'minecraft' && <Minecraft read={api?.minecraftLog} scanning={busy} scanMods={()=>scan('mods')} chooseFolder={()=>choose(true)}/>}
{page === 'history' && <><h1>Scan <em>History</em></h1><div className="panel">{history.length ? history.map((h, i) => <button className="history" key={i} disabled={busy} onClick={() => {
              setHistorical(true);
              setStopped(false);
              setResults(h.reports);
              setPaths([]);
              setExpanded(false);
              setError('');
              show('scanner');
            }}>{new Date(h.date).toLocaleString()} — {h.reports.length} file results →</button>) : <p>No history yet</p>}</div></>}{page === 'quarantine' && <><h1>Quarantine <em>Vault</em></h1><div className="panel">{vault.length ? vault.map(v => <div className="result" key={v.id}><Lock /><div><b>{fileName(v.path)}</b><small>{v.path}</small></div><button onClick={() => restore(v.id)}>Restore</button></div>) : <p>No quarantined files.</p>}</div><p className="warning">Quarantine moves a file. It is not complete malware isolation.</p></>}{page === 'system' && <><h1>System <em>Health</em></h1><div className="cards"><Card title="HOSTNAME" value={sys?.hostname || '–'} /><Card title="CPU THREADS" value={String(sys?.cpus || '–')} /><Card title="TOTAL RAM" value={sys ? (sys.memory / 1e9).toFixed(1) + ' GB' : '–'} /><Card title="FREE RAM" value={sys ? (sys.freeMemory / 1e9).toFixed(1) + ' GB' : '–'} /></div><p className="warning">Live metrics and storage SMART checks are not yet implemented.</p></>}{page === 'terminal' && <AttackerTerminal />}{page === 'settings' && <><h1>Eclipse <em>Settings</em></h1><UpdatePanel api={api?.updates} settings /><div className="panel"><h3>Accent color</h3>{['cyan', 'violet', 'green'].map(v => <button key={v} className="secondary" onClick={() => save({
              ...prefs,
              accent: v
            })}>{prefs.accent === v ? '✓ ' : ''}{v}</button>)}<h3>Language</h3>{['en', 'sk'].map(v => <button className="secondary" key={v} onClick={() => save({
              ...prefs,
              language: v
            })}>{prefs.language === v ? '✓ ' : ''}{v === 'en' ? 'English' : 'Slovenčina'}</button>)}<h3>Scanner exclusions</h3><p>One absolute path per line.</p><textarea value={prefs.exclusions.join('\n')} onChange={e => setPrefs({
              ...prefs,
              exclusions: e.target.value.split('\n')
            })} /><button className="primary" onClick={() => save(prefs)}>Save settings</button></div></>}<footer><CheckCircle2 size={14} /> SENTRIX ECLIPSE {appVersion} · LOCAL STATIC INSPECTION</footer></div></section></div>;
}
function Card({
  title,
  value
}: {
  title: string;
  value: string;
}) {
  return <div className="card"><small>{title}</small><strong>{value}</strong><div /></div>;
}
