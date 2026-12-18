import { useEffect, useRef, useState } from 'react';
import './terminal.css';
import OnlineTerminal from './OnlineTerminal';

const evidence = {
  timeline: '18:02  Received FramePlus.jar in a chat\n18:05  Game started with the new mod\n18:06  CPU usage jumped to 94%',
  processes: 'PID   CPU   NAME             PARENT\n1240   2%   launcher.exe     desktop\n2032  12%   javaw.exe        launcher.exe\n3816  80%   framecache.exe   javaw.exe',
  connections: 'PID   DESTINATION           ACTIVITY\n2032  game.example          Game session\n3816  pool.example          Repeated compute jobs since 18:06',
};
const commands = [...Object.keys(evidence), 'help', 'clear', 'reset'];
const intro = 'Find the process behind the CPU spike. Review all three logs, then type isolate followed by its PID.';
const help = 'timeline      Replay events\nprocesses     Compare CPU use and parent processes\nconnections   Match destinations to PIDs\nisolate PID   Contain a simulated process\nclear         Clear output only\nreset         Restart the case\n↑ / ↓         Recall commands';

export default function AttackerTerminal() {
  const [online,setOnline] = useState(false);
  const [lines, setLines] = useState([intro]);
  const [seen, setSeen] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [value, setValue] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [lines]);

  function run(raw: string) {
    const cmd = raw.trim().toLowerCase().replace(/\s+/g, ' ');
    input.current?.focus();
    setValue('');
    if (!cmd) return;
    setCursor(0);
    if (cmd === 'reset') {
      setHistory([]);
      setSeen([]);
      setSolved(false);
      setLines([intro]);
      return;
    }
    setHistory([cmd, ...history].slice(0, 40));
    if (cmd === 'clear') {
      setLines([]);
      return;
    }
    let reply = 'Unknown command. Type help for available commands.';
    if (Object.hasOwn(evidence, cmd)) {
      reply = evidence[cmd as keyof typeof evidence];
      if (!seen.includes(cmd)) setSeen([...seen, cmd]);
    } else if (cmd === 'help') reply = help;
    else if (/^isolate [0-9]+$/.test(cmd)) {
      if (solved) reply = 'Already contained. Type reset to replay.';
      else if (seen.length < 3) reply = 'Review the remaining logs first.';
      else if (cmd === 'isolate 3816') {
        setSolved(true);
        reply = 'Contained in simulation. The game launched framecache.exe, which used 80% CPU and received compute jobs. Together these clues suggest a hidden miner. Logs show the original incident.';
      } else reply = 'No change. Look for a PID with both heavy CPU use and compute jobs.';
    } else if (cmd.startsWith('isolate')) reply = 'Usage: isolate PID (use a number from processes)';
    setLines([...lines, '> ' + cmd, reply].slice(-100));
  }

  return <section className="lab">
    <div className="kicker">{online ? 'ONLINE TOOLS' : 'OFFLINE SIMULATION / CASE 01'}</div>
    <h2>Attacker Terminal</h2>
    <div className="lab-tools lab-switch">
      <button aria-pressed={!online} onClick={()=>setOnline(false)}>Practice</button>
      <button aria-pressed={online} onClick={()=>setOnline(true)}>Online</button>
    </div>
    {online ? <OnlineTerminal/> : <>
    <p>Suspicious Minecraft mod · Fictional logs only. Commands cannot affect your PC.</p>
    <div className="lab-console">
      <div className="lab-bar"><strong>FramePlus.jar</strong>
        <span role="status">{solved ? 'Contained' : seen.length + '/3 logs reviewed'}</span>
      </div>
      <div className="lab-log" role="log" aria-label="Case transcript" tabIndex={0} ref={log}>
        {lines.map((line, i) => <div key={i} className={line.startsWith('> ') ? 'lab-command' : ''}>{line}</div>)}
      </div>
      <form onSubmit={event => {event.preventDefault(); run(value)}}>
        <label htmlFor="lab-entry">lab &gt;</label>
        <input id="lab-entry" ref={input} autoFocus autoComplete="off" spellCheck={false}
          aria-label="Simulation command" placeholder="Type help or select a command below"
          maxLength={100} value={value} onChange={event => {setValue(event.target.value); setCursor(0)}}
          onKeyDown={event => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            const next = Math.max(0, Math.min(history.length, cursor + (event.key === 'ArrowUp' ? 1 : -1)));
            setCursor(next);
            setValue(history[next - 1] ?? '');
          }}/>
        <button type="submit">Run ↵</button>
      </form>
    </div>
    <div className="lab-tools">{commands.map(cmd =>
      <button key={cmd} onClick={() => run(cmd)}>{seen.includes(cmd) && '✓ '}{cmd}</button>)}</div>
    </>}
  </section>;
}
