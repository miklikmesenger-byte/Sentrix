import {useEffect, useState} from 'react';

export default function OnlineTerminal() {
  const [watch,setWatch] = useState(false);
  const [rows,setRows] = useState<string[]>([]);
  const [alerts,setAlerts] = useState<string[]>([]);
  const [value,setValue] = useState('');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('Choose an action to get started.');
  const api = window.sentrix?.terminal;

  useEffect(()=>{
    if (!watch || !api) return;
    let active = true;
    let timer: number | undefined;
    let previous: Set<string> | undefined;
    async function poll() {
      try {
        const current = await api!('monitor');
        if (!active) return;
        const added = previous ? current.filter(row=>!previous!.has(row)) : [];
        if (added.length) {
          const time = new Date().toLocaleTimeString();
          setAlerts(old=>[...added.map(row=>time+'  New  '+row),...old].slice(0,8));
        }
        previous = new Set(current);
        setRows(current);
        timer = window.setTimeout(poll,5000);
      } catch {
        if (active) {
          setWatch(false);
          setMessage(window.sentrix?.platform==='linux' ? 'Connection monitor unavailable. Check that iproute2 is installed.' : 'Connection monitor unavailable. Requires Windows and netstat.');
        }
      }
    }
    void poll();
    return ()=>{active=false; window.clearTimeout(timer)};
  },[watch,api]);

  async function run(action:'report'|'feed'|'quiz') {
    if (!api || busy) return;
    setBusy(true);
    setMessage('Working…');
    try {
      const result = await api(action,action==='report'?value.trim():undefined);
      setMessage((action==='feed'?'CISA · Recently added known exploited vulnerabilities (via GitHub)\n\n':'')+result.join('\n'));
    } catch {
      setMessage('Request failed. Check your connection or browser and try again.');
    } finally {setBusy(false)}
  }

  return <>
    <p>VirusTotal opens in your browser after confirmation. Only enter public indicators.</p>
    {!api && <p>Open the updated Sentrix desktop app to use these tools.</p>}
    <div className="lab-console">
      <form onSubmit={event=>{event.preventDefault();void run('report')}}>
        <label htmlFor="indicator">lookup &gt;</label>
        <input id="indicator" value={value} onChange={event=>setValue(event.target.value)}
          placeholder="Public IPv4, domain or SHA-256" autoComplete="off" spellCheck={false} maxLength={253}/>
        <button disabled={!api||busy||!value.trim()}>VirusTotal ↗</button>
      </form>
      <div className="lab-tools lab-actions">
        <button disabled={!api||busy} onClick={()=>run('feed')}>Fetch CISA alerts</button>
        <button disabled={!api||busy} onClick={()=>run('quiz')}>Google phishing quiz ↗</button>
      </div>
      <div className="lab-output" role="status">{message}</div>
    </div>
    <h3>Local TCP monitor</h3>
    <p>{window.sentrix?.platform==='linux'?'Linux':'Windows'} · Checks every 5 seconds while this view is open. New connections alone do not indicate malware. Data stays on this PC.</p>
    <button disabled={!api} onClick={()=>{setRows([]);setAlerts([]);setWatch(!watch)}}>
      {watch?'Stop monitoring':'Start monitoring'}
    </button>
    {watch && <div className="lab-output">
      <div aria-live="polite" className="lab-command">{alerts.join('\n') || 'Watching for new connections…'}</div>
      <h4>Established connections · {rows.length}</h4>
      {rows.join('\n') || 'No established connections detected.'}
    </div>}
  </>;
}
