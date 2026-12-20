import { useState } from 'react';
import { Blocks, FileText, FolderOpen, Search, ShieldCheck } from 'lucide-react';
import './minecraft.css';

const guides = {
  java: ['Java version mismatch', 'Check the Java version required by your Minecraft version and mod loader. Select that runtime in the launcher profile.'],
  memory: ['Java memory issue', 'Close other apps and check your launcher’s memory allocation. Leave enough RAM for your system and test with fewer mods.'],
  mods: ['Missing or incompatible mods', 'Check the required dependencies in the launcher. Match each mod to your game version and loader.'],
  mixin: ['Mod injection conflict', 'Check the mod named near this line. Try a copy of the profile with recently added mods disabled, one at a time.'],
  class: ['A Java class could not load', 'Look near this line for a missing library or a mod for a different loader. This can also be a secondary warning.'],
  graphics: ['Graphics initialization failed', 'Check the GPU driver and try the same profile with shaders disabled.'],
  corrupt: ['Unreadable archive', 'Check the JAR or resource pack named in the log. If damaged, get a fresh copy from its original publisher.'],
  port: ['Server port unavailable', 'Check whether another instance of your server is already running on the same port.']
} as const;
export type LogResult = {
  lines:number; truncated:boolean;
  findings:{id:keyof typeof guides; line:number}[];
};
export type LogRequest = (source:'latest'|'choose')=>Promise<LogResult|null>;
export type Target = 'downloads'|'mods';
type Props = {
  read?:LogRequest; scanning:boolean;
  scanMods:()=>void; chooseFolder:()=>void;
};

export default function Minecraft({read,scanning,scanMods,chooseFolder}:Props) {
  const [report,setReport]=useState<LogResult|null>(null);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  async function check(source:'latest'|'choose') {
    if (!read || pending) return;
    setError('');
    setPending(true);
    try {
      const result = await read(source);
      if (result) setReport(result);
    } catch (e) {
      setReport(null);
      setError(e instanceof Error ? e.message.replace(/^.*?Error: /,'') : 'Unable to open log.');
    } finally {setPending(false);}
  }
  return <section className="minecraft">
    <div className="heading">
      <span className="kicker">JAVA EDITION · LOCAL TOOLS</span>
      <h1>Minecraft <em>Toolkit</em></h1>
    </div>
    <div className="mc-grid">
      <section className="panel">
        <Blocks aria-hidden="true"/>
        <h3>Mod &amp; plugin scan</h3>
        <p>Scan the default .minecraft/mods folder, including libraries packed inside JARs. For another launcher or a server, choose its mods or plugins folder.</p>
        <div>
          <button className="primary" disabled={!read||scanning} onClick={scanMods}>Scan mods</button>
          <button className="secondary" disabled={!read||scanning} onClick={chooseFolder}><FolderOpen size={15}/> Choose folder</button>
        </div>
      </section>
      <section className="panel">
        <FileText aria-hidden="true"/>
        <h3>Crash log analyzer</h3>
        <p>Check the default latest.log or choose a .log or .txt crash report. Sentrix reads the last 2 MiB locally and keeps the text out of scan history.</p>
        <div>
          <button className="primary" disabled={!read||pending} onClick={()=>check('latest')}>Analyze latest.log</button>
          <button className="secondary" disabled={!read||pending} onClick={()=>check('choose')}>Choose log</button>
        </div>
      </section>
    </div>
    <div className="panel mc-report" aria-live="polite">
      <div className="kicker"><Search size={16}/> LOG FINDINGS</div>
      {pending ? <p>Reading log…</p> : error ? <p role="alert">{error}</p> : report ? <>
        <h3>{report.findings.length} possible {report.findings.length===1?'issue':'issues'} · {report.lines.toLocaleString()} lines checked</h3>
        {report.truncated && <p className="warning">Large log. Line numbers start at the beginning of the last 2 MiB.</p>}
        {report.findings.map(({id,line})=><article key={id}>
          <div>Line {line.toLocaleString()}</div>
          <div><strong>{guides[id][0]}</strong><p>{guides[id][1]}</p></div>
        </article>)}
        <p>{report.findings.length ? 'These clues can have more than one cause. Check the surrounding lines before changing your setup.' : 'No familiar crash patterns found. Check the first error in the original log for more clues.'}</p>
      </> : <p>Analyze a log to see possible causes, matching line numbers and next steps.</p>}
    </div>
    <p className="mc-note"><ShieldCheck size={17}/> Mod checks use static indicators. Log findings help diagnose crashes. Neither can prove a file is safe.</p>
  </section>;
}
