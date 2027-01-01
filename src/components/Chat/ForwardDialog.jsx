import { useEffect, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import { say } from '../../lib/ask';
import useEscape from '../../lib/useEscape';
import Avatar from './Avatar';
import { lineFor } from './kinds';
import { IconCheck, IconClose, IconSearch } from './icons';

const MOST = 10;

export default function ForwardDialog({ msg, onClose }) {
  const [chats, setChats] = useState(null);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  useEscape(onClose);
  useEffect(() => {
    let live = true;
    chatApi.conversations().then((r) => { if (live) setChats(r?.data ?? []); }).catch((e) => { if (live) { setChats([]); say(e.message, true); } });
    return () => { live = false; };
  }, []);

  const shown = (chats || []).filter((c) => (c.title || '').toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < MOST ? [...p, id] : p));
  const send = async () => {
    setBusy(true);
    try {
      await chatApi.forward(msg.id, picked);
      say(`Forwarded to ${picked.length} chat${picked.length > 1 ? 's' : ''}`);
      onClose();
    } catch (e) { say(e.message, true); setBusy(false); }
  };
  return (
    <div className="chat-groupinfo" style={{ zIndex: 7 }} role="dialog" aria-label="Forward message">
      <div className="chat-head">
        <div style={{ minWidth: 0 }}><div className="chat-title">Forward to…</div><div className="chat-sub">{lineFor(msg)}</div></div>
        <div className="chat-head-actions"><button type="button" className="chat-icon-btn" aria-label="Close" onClick={onClose}><IconClose /></button></div>
      </div>
      <div className="chat-search">
        <IconSearch style={{ width: 16, height: 16, color: 'var(--text-muted)', alignSelf: 'center' }} />
        <input placeholder="Search chats" aria-label="Search chats" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <div className="chat-list" style={{ flex: 1 }}>
        {chats === null && [0, 1, 2].map((i) => <div key={i} className="chat-skeleton" />)}
        {shown.map((c) => {
          const on = picked.includes(c.id);
          return (
            <button type="button" key={c.id} className={`chat-list-item ${on ? 'active' : ''}`} aria-pressed={on} onClick={() => toggle(c.id)}>
              <Avatar name={c.title} r2Key={c.avatar_r2_key} size="md" />
              <span className="chat-li-main"><span className="chat-li-name">{c.title}</span><span className="chat-li-preview">{c.kind === 'group' ? `${c.members.length} members` : 'Direct message'}</span></span>
              {on && <IconCheck style={{ width: 18, height: 18, color: 'var(--c-accent)' }} />}
            </button>
          );
        })}
        {chats !== null && !shown.length && <div className="chat-empty" style={{ minHeight: 120 }}>No chats found</div>}
      </div>
      <div className="chat-gi-section" style={{ borderBottom: 0 }}>
        <button type="button" className="chat-primary-btn" disabled={!picked.length || busy} onClick={send}>{busy ? 'Sending…' : picked.length ? `Forward to ${picked.length} chat${picked.length > 1 ? 's' : ''}` : 'Pick a chat'}</button>
      </div>
    </div>
  );
}
