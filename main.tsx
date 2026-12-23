import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Room from './Room';
import './style.css';

function App() {
  const [code, setCode] = useState(location.hash.slice(1));
  const [name, setName] = useState(localStorage.getItem('name') || '');
  const [pass, setPass] = useState('');
  const [wait, setWait] = useState(false);
  const [join, setJoin] = useState('');
  const [inRoom, setInRoom] = useState(false);
  const [note, setNote] = useState('');
  const open = (c: string) => { location.hash = c; setCode(c); };
  const exit = (msg: string) => { setInRoom(false); open(''); setNote(msg); };

  async function create() {
    try {
      const r = await fetch('/api/meetings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostName: name, passcode: pass, waitingRoom: wait }),
      });
      const { meeting } = await r.json();
      localStorage.setItem('host:' + meeting.code, meeting.hostToken);
      open(meeting.code);
    } catch { setNote('Could not create the meeting. Check that the server is running.'); }
  }

  if (inRoom) return <Room code={code} name={name.trim()} passcode={pass} onExit={exit} />;
  return (
    <main className="home">
      <h1>Lingo</h1>
      <p>Video meetings in your browser.</p>
      {note && <p role="alert">{note}</p>}
      <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
      <input placeholder="Passcode (optional)" value={pass} onChange={(e) => setPass(e.target.value)} />
      {code ? (
        <>
          <p>Meeting code: <b>{code}</b></p>
          <button className="primary" disabled={!name.trim()} onClick={() => { localStorage.setItem('name', name); setNote(''); setInRoom(true); }}>Join now</button>
          <button onClick={() => open('')}>Back</button>
        </>
      ) : (
        <>
          <label><input type="checkbox" checked={wait} onChange={(e) => setWait(e.target.checked)} /> Ask me before people join</label>
          <button className="primary" disabled={!name.trim()} onClick={create}>New meeting</button>
          <input placeholder="Enter a code or link" value={join} onChange={(e) => setJoin(e.target.value)} />
          <button disabled={!join.trim()} onClick={() => open(join.trim().split('#').pop()!.toLowerCase())}>Join with code</button>
        </>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
