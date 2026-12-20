import { useEffect, useState } from 'react';
export type UpdateState = { channel: 'stable'|'dev'|'locked'|'linux'; phase: string; version: string; message: string; nextVersion?: string; percent?: number; notes?: string };
export type UpdateAPI = { login:(password:string)=>Promise<boolean>; logout:()=>Promise<UpdateState>; get:()=>Promise<UpdateState>; check:()=>Promise<UpdateState>; download:()=>Promise<UpdateState>; install:()=>Promise<UpdateState>; releases:()=>Promise<void>; onState:(cb:(state:UpdateState)=>void)=>()=>void };
export default function UpdatePanel({api,settings=false}:{api?:UpdateAPI;settings?:boolean}) {
 const [state,setState]=useState<UpdateState|null>(null);
 const [pending,setPending]=useState(false);
 const [password,setPassword]=useState('');
 const [loginError,setLoginError]=useState('');
 const [failure,setFailure]=useState('');
 useEffect(()=>{ if(!api)return; let live=true; const off=api.onState(v=>{if(live)setState(v)}); api.get().then(v=>{if(live)setState(v)}).catch(e=>{if(live)setFailure(String(e))}); return()=>{live=false;off()}; },[api]);
 async function act(action:'check'|'download'|'install'){if(!api||pending)return;setPending(true);setFailure('');try{setState(await api[action]())}catch(e){setFailure(String(e))}finally{setPending(false)}}
 async function changeMode(leave=false) {
   if(!api||pending) return;
   setPending(true);
   setLoginError('');
   setFailure('');
   setPassword('');
   try {
     if(leave) setState(await api.logout());
     else if(await api.login(password)) setState(await api.get());
     else setLoginError('Incorrect password.');
   } catch(e) {setLoginError(String(e))}
   finally {setPending(false)}
 }
 if(!api)return null;
 const phase=state?.phase||'idle';
 const locked=pending||['checking','downloading','installing'].includes(phase);
 const developer = state?.channel === 'dev';
 if(window.sentrix?.platform==='linux') return <section className="panel" aria-live="polite">
   <div className="kicker">ECLIPSE UPDATES · LINUX X64</div>
   <h3 style={{marginTop:12}}>Application updates {state?.version&&<small> · {state.version}</small>}</h3>
   <p>{failure||state?.message||'Loading…'}</p>
   <button className="secondary" disabled={!state||locked} onClick={()=>act('check')}>Check for updates</button>
   <button className={phase==='available'?'primary':'secondary'} onClick={()=>api.releases().catch(e=>setFailure(String(e)))}>Linux downloads ↗</button>
   <p>Install the newer .deb or replace your AppImage. Updates are manual on Linux.</p>
 </section>;
 return <>
 {settings && <section className="panel dev-panel">
   <h3>{developer?'Dev Mode unlocked':'Log into Dev Mode'}</h3>
   {developer ? <>
     <p>Developer updates are enabled for this session. Restarting Sentrix locks Dev Mode again.</p>
     <button className="secondary" disabled={locked} onClick={()=>changeMode(true)}>Log out of Dev Mode</button>
   </> : <>
     <p>Unlock developer update checks on this device for this session.</p>
     <form onSubmit={e=>{e.preventDefault();void changeMode()}} autoComplete="off">
       <input aria-label="Dev Mode password" placeholder="Password" required type="password" maxLength={256}
         autoComplete="off" disabled={locked} value={password} onChange={e=>setPassword(e.target.value)}/>
       <button className="primary" disabled={!state||!password||locked}>{pending?'Please wait…':'Log into Dev Mode'}</button>
     </form>
   </>}
   {loginError && <p role="alert">{loginError}</p>}
 </section>}
 <section className="panel" aria-live="polite">
 <div className="kicker">ECLIPSE UPDATES · {developer ? 'DEVELOPER' : state?.channel === 'locked' ? 'DEV MODE LOCKED' : 'STABLE'}</div>
 <h3 style={{marginTop:12}}>Application updates {state?.version&&<small> · {state.version}</small>}</h3>
 <p>{failure||state?.message||'Loading update service…'} {state?.nextVersion&&' · '+state.nextVersion}</p>
 {phase==='downloading'&&<><progress max={100} value={state?.percent||0} style={{width:'100%',accentColor:'var(--accent)'}}/><p>{Math.round(state?.percent||0)}%</p></>}
 {state?.notes&&['available','downloading','ready'].includes(phase)&&<details><summary>Release notes</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{state.notes}</p></details>}
 {!['locked','unsupported','ready','available'].includes(phase)&&<button className="secondary" disabled={locked||!state} onClick={()=>act('check')}>Check for updates</button>}
 {phase==='available'&&<button className="primary" disabled={locked} onClick={()=>act('download')}>Download update</button>}
 {phase==='ready'&&<button className="primary" disabled={locked} onClick={()=>act('install')}>Install and restart</button>}
 <button className="secondary" onClick={()=>api.releases().catch(e=>setFailure(String(e)))}>View GitHub releases</button>
 <p>Updates require your approval. Installed Windows builds only. SHA-512 integrity checks; no independent publisher signature yet.</p>
 </section></>;
}
