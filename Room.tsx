import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Video, VideoOff, MonitorUp, Hand, Smile, Captions, MessageSquare, Users, Link, PhoneOff } from 'lucide-react';
import type { ChatMessage, ParticipantState, RoomSettings, WaitingGuest } from './types/meeting';

function Tile({ p, stream, self }: { p: ParticipantState; stream?: MediaStream; self: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current && stream) ref.current.srcObject = stream; }, [stream]);
  const hidden = p.isCameraOff && !p.isScreenSharing;
  return (
    <div className={p.isScreenSharing ? 'tile sharing' : 'tile'}>
      <video ref={ref} autoPlay playsInline muted={self} className={self && !p.isScreenSharing ? 'mirror' : ''} />
      {hidden && <div className="avatar" style={{ background: p.avatarColor }}>{p.name[0]?.toUpperCase()}</div>}
      <span>{p.isMuted && <MicOff size={14} />} {p.name}{self ? ' (you)' : ''} {p.handRaisedAt ? '✋' : ''}</span>
    </div>
  );
}

export default function Room({ code, name, passcode, onExit }: { code: string; name: string; passcode: string; onExit: (m: string) => void }) {
  const [people, setPeople] = useState<ParticipantState[]>([]);
  const [myId, setMyId] = useState('');
  const [streams, setStreams] = useState<Record<string, MediaStream>>({});
  const [local, setLocal] = useState<MediaStream>();
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [waiting, setWaiting] = useState<WaitingGuest[]>([]);
  const [settings, setSettings] = useState<RoomSettings>();
  const [panel, setPanel] = useState<'' | 'chat' | 'people'>('');
  const [text, setText] = useState('');
  const [status, setStatus] = useState('Connecting…');
  const [caption, setCaption] = useState('');
  const [cc, setCc] = useState(false);
  const [emojis, setEmojis] = useState<{ id: string; emoji: string; senderName: string; xPercent: number }[]>([]);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [sharing, setSharing] = useState<MediaStream>();

  const ws = useRef<WebSocket>(null);
  const media = useRef(new MediaStream());
  const screen = useRef<MediaStreamTrack>(null);
  const pcs = useRef(new Map<string, RTCPeerConnection>());
  const send = (m: object) => { if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(m)); };
  const track = (kind: string) => media.current.getTracks().find((t) => t.kind === kind);
  const outgoing = (kind: string) => (kind === 'video' && screen.current) || track(kind) || null;

  function drop(id: string) {
    pcs.current.get(id)?.close();
    pcs.current.delete(id);
    setStreams(({ [id]: _, ...rest }) => rest);
  }

  function connect(id: string, ice: RTCConfiguration) {
    const pc = new RTCPeerConnection(ice);
    const remote = new MediaStream();
    pcs.current.set(id, pc);
    pc.onicecandidate = (e) => e.candidate && send({ type: 'rtc:ice', targetId: id, candidate: e.candidate });
    pc.ontrack = (e) => { remote.addTrack(e.track); setStreams((s) => ({ ...s, [id]: new MediaStream(remote.getTracks()) })); };
    return pc;
  }

  useEffect(() => {
    let dead = false;
    let chain = Promise.resolve();
    let ice: RTCConfiguration = {};

    async function handle(m: any) {
      if (m.type === 'room:welcome') {
        setStatus(''); setMyId(m.peerId); setPeople(m.participants); setChat(m.messages); setSettings(m.settings); setWaiting(m.waiting);
        if (m.hostToken) localStorage.setItem('host:' + code, m.hostToken);
        const me = m.participants.find((p: ParticipantState) => p.id === m.peerId);
        const mic = track('audio');
        if (me.isMuted && mic) { mic.enabled = false; setMuted(true); }
        send({ type: 'peer:media', isMuted: !mic?.enabled, isCameraOff: !track('video')?.enabled });
        for (const id of m.existingPeers) {
          const pc = connect(id, ice);
          for (const kind of ['audio', 'video']) pc.addTransceiver(outgoing(kind) || kind, { direction: 'sendrecv' });
          await pc.setLocalDescription();
          send({ type: 'rtc:offer', targetId: id, sdp: pc.localDescription });
        }
      } else if (m.type === 'rtc:offer') {
        const pc = connect(m.fromId, ice);
        await pc.setRemoteDescription(m.sdp);
        for (const t of pc.getTransceivers()) { t.direction = 'sendrecv'; await t.sender.replaceTrack(outgoing(t.receiver.track.kind)); }
        await pc.setLocalDescription();
        send({ type: 'rtc:answer', targetId: m.fromId, sdp: pc.localDescription });
      } else if (m.type === 'rtc:answer') await pcs.current.get(m.fromId)?.setRemoteDescription(m.sdp);
      else if (m.type === 'rtc:ice') await pcs.current.get(m.fromId)?.addIceCandidate(m.candidate);
      else if (m.type === 'peer:joined') setPeople((l) => [...l, m.participant]);
      else if (m.type === 'peer:updated') setPeople((l) => l.map((p) => (p.id === m.participant.id ? m.participant : p)));
      else if (m.type === 'peer:left') { drop(m.peerId); setPeople((l) => l.filter((p) => p.id !== m.peerId)); }
      else if (m.type === 'chat:message') setChat((l) => [...l, m.message]);
      else if (m.type === 'waiting:update') setWaiting(m.waiting);
      else if (m.type === 'room:settings') setSettings(m.settings);
      else if (m.type === 'waiting:pending') setStatus(m.message);
      else if (m.type === 'caption:entry') setCaption(`${m.entry.senderName}: ${m.entry.text}`);
      else if (m.type === 'reaction:event') { setEmojis((l) => [...l, m]); setTimeout(() => setEmojis((l) => l.filter((x) => x.id !== m.id)), 3000); }
      else if (m.type === 'host:forceMute') { const t = track('audio'); if (t) t.enabled = false; setMuted(true); }
      else if (m.type === 'notice') alert(m.message);
      else if (['room:ended', 'room:rejected', 'waiting:denied'].includes(m.type)) onExit(m.reason);
      else if (m.type === 'error') onExit(m.message);
    }

    (async () => {
      for (const kind of ['audio', 'video']) {
        try { (await navigator.mediaDevices.getUserMedia({ [kind]: true })).getTracks().forEach((t) => media.current.addTrack(t)); }
        catch { (kind === 'audio' ? setMuted : setCamOff)(true); }
      }
      if (dead) return media.current.getTracks().forEach((t) => t.stop());
      setLocal(media.current);
      ice = await (await fetch('/api/ice-config')).json();
      const s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      ws.current = s;
      s.onopen = () => send({ type: 'room:join', code, name, passcode, hostToken: localStorage.getItem('host:' + code) || undefined });
      s.onmessage = (e) => { chain = chain.then(() => handle(JSON.parse(e.data))).catch(console.error); };
      s.onclose = () => { if (!dead) onExit('Connection closed. Join again to continue.'); };
    })();

    return () => {
      dead = true;
      ws.current?.close();
      pcs.current.forEach((pc) => pc.close());
      media.current.getTracks().forEach((t) => t.stop());
      screen.current?.stop();
    };
  }, []);

  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!cc || muted) return;
    if (!SR) { alert('Live captions need Chrome or Edge.'); setCc(false); return; }
    const rec = new SR();
    let on = true;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e: any) => { const r = e.results[e.results.length - 1]; send({ type: 'caption:send', text: r[0].transcript, isFinal: r.isFinal }); };
    rec.onerror = (e: any) => { if (e.error === 'not-allowed') on = false; };
    rec.onend = () => { if (on) rec.start(); };
    rec.start();
    return () => { on = false; rec.stop(); };
  }, [cc, muted]);

  function toggle(kind: 'audio' | 'video') {
    const t = track(kind);
    if (!t) return alert(`Allow ${kind === 'audio' ? 'microphone' : 'camera'} access in your browser, then rejoin.`);
    t.enabled = !t.enabled;
    if (kind === 'audio') { setMuted(!t.enabled); send({ type: 'peer:media', isMuted: !t.enabled }); }
    else { setCamOff(!t.enabled); send({ type: 'peer:media', isCameraOff: !t.enabled }); }
  }

  function setVideo(t: MediaStreamTrack | null) {
    screen.current = t;
    setSharing(t ? new MediaStream([t]) : undefined);
    pcs.current.forEach((pc) => pc.getTransceivers().find((x) => x.receiver.track.kind === 'video')?.sender.replaceTrack(outgoing('video')));
    send({ type: 'peer:media', isScreenSharing: !!t });
  }

  async function share() {
    if (screen.current) { screen.current.stop(); return setVideo(null); }
    if (!settings?.allowScreenShare && !me?.isHost) return alert('Screen sharing is paused by the host.');
    try {
      const t = (await navigator.mediaDevices.getDisplayMedia({ video: true })).getVideoTracks()[0];
      t.onended = () => setVideo(null);
      setVideo(t);
    } catch { /* picker cancelled */ }
  }

  const me = people.find((p) => p.id === myId);
  const hands = people.filter((p) => p.handRaisedAt).length;

  if (status) return <main className="home"><p>{status}</p><button onClick={() => onExit('')}>Cancel</button></main>;
  return (
    <div className="room">
      {waiting.map((w) => (
        <div className="ask" key={w.id}>{w.name} wants to join
          <button onClick={() => send({ type: 'host:admit', waiterId: w.id })}>Admit</button>
          <button onClick={() => send({ type: 'host:deny', waiterId: w.id })}>Deny</button>
        </div>
      ))}
      <div className="body">
        <div className="grid">
          {people.map((p) => <Tile key={p.id} p={p} self={p.id === myId} stream={p.id === myId ? sharing || local : streams[p.id]} />)}
        </div>
        {panel && (
          <aside>
            {panel === 'chat' ? (
              <>
                <div className="list">{chat.map((c) => <p key={c.id}><b>{c.senderName}</b><br />{c.text}</p>)}</div>
                <input placeholder="Send a message, then press Enter" value={text} onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { send({ type: 'chat:send', text }); setText(''); } }} />
              </>
            ) : (
              <div className="list">
                {people.map((p) => (
                  <p key={p.id}>{p.name} {p.isHost && '(host)'} {p.handRaisedAt && '✋'}
                    {me?.isHost && p.id !== myId && <><button onClick={() => send({ type: 'host:mute', targetId: p.id })}>Mute</button><button onClick={() => send({ type: 'host:remove', targetId: p.id })}>Remove</button></>}
                  </p>
                ))}
                {me?.isHost && <>
                  <button onClick={() => send({ type: 'host:muteAll' })}>Mute everyone</button>
                  <button onClick={() => send({ type: 'host:settings', locked: !settings?.locked })}>{settings?.locked ? 'Unlock meeting' : 'Lock meeting'}</button>
                  <button onClick={() => send({ type: 'host:endForAll' })}>End for everyone</button>
                </>}
              </div>
            )}
          </aside>
        )}
      </div>
      {emojis.map((e) => <div className="float" key={e.id} style={{ left: `${e.xPercent}%` }}>{e.emoji}<small>{e.senderName}</small></div>)}
      {cc && caption && <div className="caption">{caption}</div>}
      <nav>
        <b>{code}</b>
        <button title="Microphone" className={muted ? 'off' : ''} onClick={() => toggle('audio')}>{muted ? <MicOff /> : <Mic />}</button>
        <button title="Camera" className={camOff ? 'off' : ''} onClick={() => toggle('video')}>{camOff ? <VideoOff /> : <Video />}</button>
        <button title="Share screen" className={sharing ? 'on' : ''} onClick={share}><MonitorUp /></button>
        <button title="Raise hand" className={me?.handRaisedAt ? 'on' : ''} onClick={() => send({ type: 'peer:hand', raised: !me?.handRaisedAt })}><Hand /></button>
        <button title="Send reaction" onClick={() => send({ type: 'reaction:send', emoji: '👍' })}><Smile /></button>
        <button title="Captions" className={cc ? 'on' : ''} onClick={() => setCc(!cc)}><Captions /></button>
        <button title="Chat" onClick={() => setPanel(panel === 'chat' ? '' : 'chat')}><MessageSquare /></button>
        <button title="People" onClick={() => setPanel(panel === 'people' ? '' : 'people')}><Users />{people.length}{hands > 0 && ' ✋'}</button>
        <button title="Copy meeting link" onClick={() => navigator.clipboard.writeText(location.href)}><Link /></button>
        <button title="Leave" className="off" onClick={() => onExit('You left the meeting.')}><PhoneOff /></button>
      </nav>
    </div>
  );
}
