import { useState } from 'react';
import { AlertCircle, FileSearch } from 'lucide-react';

export type Report = {
  path: string;
  size?: number;
  bytesScanned?: number;
  format?: string;
  sha256?: string;
  coverage?: string;
  risk: string;
  status?: 'complete' | 'excluded' | 'error';
  indicators?: string[];
  error?: string;
};
export type ScanMessage =
  | { type: 'report'; data: Report }
  | { type: 'progress'; path: string; bytesScanned: number; size: number }
  | { type: 'history-error' };

export const fileName = (path: string) => path.split(/[\\/]/).pop() || path;
type Props = { reports: Report[]; quarantine: (path: string) => void; busy: boolean };

export default function ScanResults({reports, quarantine, busy}: Props) {
  const [limit, setLimit] = useState(50);
  if (!reports.length) return null;
  const failed = reports.filter(item => item.error).length;
  return <section className="panel scan-results">
    <h3>Scan results</h3>
    <p>{(reports.length - failed).toLocaleString()} scanned · {failed.toLocaleString()} skipped or failed</p>
    {reports.slice(0,limit).map((r, i) => {
      const flags = r.indicators || [];
      const legacy = !r.status && !r.error && !!r.sha256;
      const badge = r.error ? (r.status === 'excluded' ? 'SKIPPED' : 'READ ERROR')
        : (flags.length || r.risk === 'review' || r.risk === 'notice') ? (r.risk === 'notice' ? 'NOTICE' : 'REVIEW')
        : (r.status === 'complete' || legacy) ? 'SCANNED' : 'INCOMPLETE';
      return <div key={i} className="result">
        {r.error ? <AlertCircle/> : <FileSearch/>}
        <div>
          <b title={r.path}>{fileName(r.path)}</b>
          {r.error ? <small className="scan-failure">{r.error}</small> : <>
            <small>{r.format || 'Unknown format'} · {r.bytesScanned !== undefined
              ? r.bytesScanned.toLocaleString() + ' bytes checked'
              : (r.size ?? 0).toLocaleString() + ' bytes'}</small>
            <small>{flags.length ? flags.join(' • ') : badge === 'SCANNED' ? 'No matching indicators. Safety unverified.' : 'No completed scan recorded.'}</small>
            {legacy && <small>Earlier scan · limited coverage. Rescan to check the full file.</small>}
            <details>
              <summary>Scan details and SHA-256</summary>
              <small>{r.path}</small>
              <small>{r.coverage || 'Coverage unavailable for this scan.'}</small>
              {r.sha256 && <code>{r.sha256}</code>}
            </details>
          </>}
        </div>
        <span className="badge" data-state={r.error ? 'failed' : flags.length ? 'review' : 'done'}>{badge}</span>
        {!r.error && <button disabled={busy} onClick={() => quarantine(r.path)}>Quarantine</button>}
      </div>;
    })}
    {reports.length > limit && <button className="secondary" onClick={()=>setLimit(n => n+50)}>Show more results</button>}
    <p className="warning">Static checks can miss threats, especially inside compressed installers. A match alone does not confirm malware.</p>
  </section>;
}
