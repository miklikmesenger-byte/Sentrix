import { useEffect, useState } from 'react';
export type UpdateState = { phase: string; version: string; message: string; nextVersion?: string; percent?: number; notes?: string };
export type UpdateAPI = { get:()=>Promise<UpdateState>; check:()=>Promise<UpdateState>; download:()=>Promise<UpdateState>; install:()=>Promise<UpdateState>; releases:()=>Promise<void>; onState:(cb:(state:UpdateState)=>void)=>()=>void };
export default function UpdatePanel({api}:{api?:UpdateAPI}) {
 const [state,setState]=useState<UpdateState|null>(null);
 const [pending,setPending]=useState(false);
 const [failure,setFailure]=useState('');
 useEffect(()=>{ if(!api)return; let live=true; const off=api.onState(v=>{if(live)setState(v)}); api.get().then(v=>{if(live)setState(v)}).catch(e=>{if(live)setFailure(String(e))}); return()=>{live=false;off()}; },[api]);
 async function act(action:'check'|'download'|'install'){if(!api||pending)return;setPending(true);setFailure('');try{setState(await api[action]())}catch(e){setFailure(String(e))}finally{setPending(false)}}
 if(!api)return null;
 const phase=state?.phase||'idle';
 const locked=pending||['checking','downloading','installing'].includes(phase);
 return <section className="panel" aria-live="polite">
 <div className="kicker">ECLIPSE LIVE UPDATE · STABLE</div>
 <h3 style={{marginTop:12}}>Application updates {state?.version&&<small> · {state.version}</small>}</h3>
 <p>{failure||state?.message||'Loading update service…'} {state?.nextVersion&&' · '+state.nextVersion}</p>
 {phase==='downloading'&&<><progress max={100} value={state?.percent||0} style={{width:'100%',accentColor:'var(--accent)'}}/><p>{Math.round(state?.percent||0)}%</p></>}
 {state?.notes&&['available','downloading','ready'].includes(phase)&&<details><summary>Release notes</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{state.notes}</p></details>}
 {!['unsupported','ready','available'].includes(phase)&&<button className="secondary" disabled={locked||!state} onClick={()=>act('check')}>Check for updates</button>}
 {phase==='available'&&<button className="primary" disabled={locked} onClick={()=>act('download')}>Download update</button>}
 {phase==='ready'&&<button className="primary" disabled={locked} onClick={()=>act('install')}>Install and restart</button>}
 <button className="secondary" onClick={()=>api.releases().catch(e=>setFailure(String(e)))}>View GitHub releases</button>
 <p>Updates require your approval. Installed Windows builds only. SHA-512 integrity checks; no independent publisher signature yet.</p>
 </section>;
}
