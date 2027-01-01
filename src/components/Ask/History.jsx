import { useEffect, useRef, useState } from 'react';
import { ask, say } from '../../lib/ask';
import { loadList, openChat, removeChat, renameChat, useAsk } from './store';

const day = (d) => {
  const at = new Date(d);
  const today = new Date();
  if (at.toDateString() === today.toDateString()) return at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(at.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
};

function Row({ c, current, fixed }) {
  const [title, setTitle] = useState(null); // text while renaming
  const save = async () => {
    const next = title?.trim();
    setTitle(null);
    if (!next || next === c.title) return;
    try { await renameChat(c.id, next); } catch (err) { say(err.message, true); }
  };
  const remove = async () => {
    if (!await ask({ title: 'Delete this chat?', text: 'It leaves your list. Your admin and CloseFlow can still read it.', yes: 'Delete', danger: true })) return;
    try { await removeChat(c.id); } catch (err) { say(err.message, true); }
  };
  if (title !== null) {
    return (
      <li><input autoFocus value={title} maxLength={80} aria-label="Chat name" onChange={(e) => setTitle(e.target.value)} onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { e.preventDefault(); setTitle(null); } }} /></li>
    );
  }
  return (
    <li className={current ? 'is-current' : ''}>
      <button type="button" className="ask-row" onClick={() => openChat(c.id)}><span>{c.title}</span><small>{day(c.updated_at)}</small></button>
      {!fixed && <button type="button" className="ask-icon" title="Rename" aria-label={`Rename ${c.title}`} onClick={() => setTitle(c.title)}><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg></button>}
      {!fixed && <button type="button" className="ask-icon" title="Delete" aria-label={`Delete ${c.title}`} onClick={remove}><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg></button>}
    </li>
  );
}

export default function History() {
  const { list, chat, config } = useAsk();
  const [q, setQ] = useState('');
  const first = useRef(true);
  useEffect(() => {
    const t = setTimeout(() => loadList(q.trim()), first.current ? 0 : 300);
    first.current = false;
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="ask-history">
      <input type="search" placeholder="Search your chats" aria-label="Search your chats" value={q} onChange={(e) => setQ(e.target.value)} />
      {list === null && <p className="ask-small">Loading…</p>}
      {list?.length === 0 && <p className="ask-small">{q ? 'No chat found.' : 'Your chats will show here.'}</p>}
      <ul>{list?.map((c) => <Row key={c.id} c={c} current={c.id === chat?.id} fixed={config?.questions_only} />)}</ul>
    </div>
  );
}
