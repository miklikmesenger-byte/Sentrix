import { useState } from 'react';
import { AlertCircle, FileSearch, Download, Copy, ShieldCheck, ExternalLink } from 'lucide-react';

type Archive = {
  checked:number; nested?:number; skipped:number; partial:boolean; reason?:string;
  details:string[]; matches:string[];
};
export type Report = {
  path:string; size?:number; bytesScanned?:number; format?:string;
  sha256?:string; coverage?:string; risk:string; archive?:Archive|null;
  status?:'complete'|'excluded'|'error'; indicators?:string[]; error?:string;
};
export type ScanMessage =
  | { type:'count'; count:number }
  | { type:'progress'; count:number; path:string; bytesScanned:number; size:number }
  | { type:'history-error' };

export const fileName = (path:string) => path.split(/[\\/]/).pop() || path;
type Props = {
  reports:Report[]; quarantine:(path:string)=>void; busy:boolean;
  api?:Window['sentrix']; stopped?:boolean; historical?:boolean;
};
type Signature = {status:string; label:string; publisher:string};
const flagged = (r:Report) => !!r.indicators?.length || r.risk==='review' || r.risk==='notice';
const partial = (r:Report) => !!r.archive?.partial;
const incomplete = (r:Report) => !!r.error || partial(r) || (!r.status && !r.sha256);
const filters = ['All','Findings','Partial / skipped','Archives'] as const;
type Filter = typeof filters[number];
export function includesResult(r:Report, filter:Filter, query:string) {
  if (filter==='Findings' && !flagged(r)) return false;
  if (filter==='Partial / skipped' && !incomplete(r)) return false;
  if (filter==='Archives' && !r.archive) return false;
  const needle = query.trim().toLowerCase();
  return !needle || [r.path,r.sha256,r.format,...(r.indicators||[]),...(r.archive?.matches||[])]
    .some(field=>field?.toLowerCase().includes(needle));
}

function FileResult({r,api,busy,quarantine,historical}:Omit<Props,'reports'> & {r:Report}) {
  const [signature,setSignature]=useState<Signature|null>(null);
  const [working,setWorking]=useState('');
  const [message,setMessage]=useState('');
  const flags=r.indicators || [];
  const legacy=!r.status && !r.error && !!r.sha256;
  const badge=r.error ? (r.status==='excluded'?'SKIPPED':'READ ERROR') :
    flagged(r) ? (r.risk==='notice'?'NOTICE':'REVIEW') :
    partial(r) ? 'PARTIAL' : (r.status==='complete'||legacy) ? 'SCANNED' : 'INCOMPLETE';
  const canVerify=api?.platform === "win32" && !historical && /\.(exe|dll|msi)$/i.test(r.path) && !!r.sha256;
  async function act(action:'signature'|'copy'|'lookup') {
    if(!api || !r.sha256 || busy || working) return;
    setWorking(action);setMessage('');
    try {
      if(action==='signature') {
        setSignature(null);
        setSignature(await api.signature(r.path,r.sha256));
      } else if(action==='copy'){
        await navigator.clipboard.writeText(r.sha256);
        setMessage('SHA-256 copied.');
      } else {
        const response=await api.terminal('report',r.sha256);
        setMessage(response.join(' '));
      }
    } catch(e) {setMessage(e instanceof Error?e.message:String(e));}
    finally {setWorking('');}
  }
  return <div className="result">
    {r.error ? <AlertCircle/> : <FileSearch/>}
    <div>
      <b title={r.path}>{fileName(r.path)}</b>
      {r.error ? <small className="scan-failure">{r.error}</small> : <>
        <small>{r.format || 'Unknown format'} · {r.bytesScanned !== undefined
          ? r.bytesScanned.toLocaleString() + ' bytes checked'
          : (r.size ?? 0).toLocaleString() + ' bytes'}</small>
        <small>{flags.length ? flags.join(' • ') : badge==='SCANNED' ? 'No matching indicators. Safety unverified.'
          : partial(r) ? 'No matches in the parts checked.' : 'No completed scan recorded.'}</small>
        {legacy && <small>Earlier scan · limited coverage. Rescan to check the full file.</small>}
        {r.archive && <div className="archive-line">
          <small>{r.archive.checked.toLocaleString()} entries inspected{r.archive.nested ? ' · ' + r.archive.nested + ' nested archives opened' : ''} · {r.archive.skipped.toLocaleString()} skipped or partial</small>
          {r.archive.partial && <small className="limited">{r.archive.reason || 'Partial coverage. See scan details for skipped entries.'}</small>}
          {r.archive.matches.length>0 && <small>Matches in {r.archive.matches.join(', ')}</small>}
        </div>}
        <details>
          <summary>Scan details and SHA-256</summary>
          <small>{r.path}</small>
          <small>{r.coverage || 'Coverage unavailable for this scan.'}</small>
          {r.archive?.details.map((d,i)=><small key={i} className="limited">{d}</small>)}
          {!!r.archive && r.archive.skipped>r.archive.details.length && <small>Showing the first {r.archive.details.length} skipped entries.</small>}
          {r.sha256 && <code>{r.sha256}</code>}
          {api && r.sha256 && <div className="inspect-actions">
            <button disabled={busy||!!working} onClick={()=>act('copy')}><Copy size={14}/>Copy SHA-256</button>
            <button disabled={busy||!!working} onClick={()=>act('lookup')}><ExternalLink size={14}/>VirusTotal lookup</button>
            {canVerify && <button disabled={busy||!!working} onClick={()=>act('signature')}><ShieldCheck size={14}/>{working==='signature'?'Checking…':'Check publisher'}</button>}
          </div>}
          {canVerify && <small>Windows may contact certificate services to verify the signature.</small>}
          {signature && <div className="signature-result" role="status">
            <b>{signature.label}</b>
            {signature.publisher && <small>{signature.status==='Valid'?'Publisher':'Unverified signer'} · {signature.publisher}</small>}
            <small>A signature alone cannot establish file safety.</small>
          </div>}
          {message && <small role="status">{message}</small>}
        </details>
      </>}
    </div>
    <span className="badge" data-state={r.error ? 'failed' : flagged(r)||incomplete(r) ? 'review' : 'done'}>{badge}</span>
    {!r.error && <button disabled={busy||!!working} onClick={()=>quarantine(r.path)}>Quarantine</button>}
  </div>;
}

export default function ScanResults({reports,api,quarantine,busy,stopped=false,historical}:Props) {
  const [limit,setLimit]=useState(50);
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<Filter>('All');
  const [exportMessage,setExportMessage]=useState('');
  const [saving,setSaving]=useState(false);
  if(!reports.length) return null;
  const visible=reports.filter(r=>includesResult(r,filter,query));
  const warnings=reports.filter(flagged).length;
  const gaps=reports.filter(incomplete).length;
  async function exportAll() {
    if(!api||saving) return;
    setSaving(true);setExportMessage('');
    try {
      const saved=await api.exportReport(reports,stopped);
      if(saved) setExportMessage('Saved all results without local folder paths.');
    } catch(e) {setExportMessage(String(e));}
    finally {setSaving(false);}
  }
  return <section className="panel scan-results">
    <div className="result-head">
      <div>
        <h3>Scan results</h3>
        <p>{reports.length.toLocaleString()} files · {warnings.toLocaleString()} with findings · {gaps.toLocaleString()} partial, skipped or failed</p>
      </div>
      {api && <button className="secondary" disabled={saving||busy} title="Includes filenames and hashes. Omits local folders." onClick={exportAll}><Download size={15}/>Export all to JSON</button>}
    </div>
    {exportMessage && <p role="status">{exportMessage}</p>}
    <div className="filter-bar">
      <input type="search" placeholder="Search name, SHA-256 or finding" aria-label="Search results" value={query} onChange={e=>{setQuery(e.target.value);setLimit(50)}}/>
      {filters.map(f=><button key={f} aria-pressed={f===filter} onClick={()=>{setFilter(f);setLimit(50)}}>{f}</button>)}
    </div>
    {!visible.length && <p>No results match these filters.</p>}
    {visible.slice(0,limit).map((r,i)=><FileResult key={r.path+'|'+r.sha256+'|'+i} r={r} api={api} historical={historical} busy={busy} quarantine={quarantine}/>)}
    {visible.length>limit && <button className="secondary" onClick={()=>setLimit(n=>n+50)}>Show more results</button>}
    <p className="warning">Static checks can miss threats. A match alone does not confirm malware.</p>
  </section>;
}
