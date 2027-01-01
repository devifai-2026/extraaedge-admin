import { useEffect, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import useEscape from '../../lib/useEscape';
import { fmtDay, fmtTime } from './chatMedia';
import { lineFor } from './kinds';
import { IconClose, IconSearch } from './icons';

// Find a message in the open chat; picking one scrolls to it.
export default function ChatSearch({ conversation, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const text = q.trim();
  useEscape(onClose);
  useEffect(() => {
    if (text.length < 2) return undefined;
    let live = true;
    const t = setTimeout(() => {
      chatApi.searchIn(conversation.id, text)
        .then((r) => { if (live) setFound({ text, rows: r.data }); })
        .catch((e) => { if (live) setFound({ text, error: e.message }); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [conversation.id, text]);
  const now = found?.text === text ? found : null;
  return (
    <div className="chat-groupinfo" style={{ zIndex: 7 }} role="dialog" aria-label="Search this chat">
      <div className="chat-head">
        <span className="chat-title">Search in {conversation.title}</span>
        <div className="chat-head-actions"><button type="button" className="chat-icon-btn" aria-label="Close" onClick={onClose}><IconClose /></button></div>
      </div>
      <div className="chat-search">
        <IconSearch style={{ width: 16, height: 16, color: 'var(--text-muted)', alignSelf: 'center' }} />
        <input placeholder="Search messages and file names" aria-label="Search messages and file names" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <div className="chat-list" style={{ flex: 1 }}>
        {text.length < 2 && <div className="chat-empty" style={{ minHeight: 120 }}>Type at least 2 letters.</div>}
        {text.length > 1 && !now && [0, 1, 2].map((i) => <div key={i} className="chat-skeleton" />)}
        {now?.error && <div className="chat-empty" style={{ minHeight: 120 }}>{now.error}</div>}
        {now?.rows?.length === 0 && <div className="chat-empty" style={{ minHeight: 120 }}>No message matches “{text}”.</div>}
        {now?.rows?.map((m) => (
          <button type="button" key={m.id} className="chat-list-item" onClick={() => onPick(m.id)}>
            <span className="chat-li-main">
              <span className="chat-li-top"><span className="chat-li-name">{m.sender_name}</span><span className="chat-li-time">{fmtDay(m.created_at)}, {fmtTime(m.created_at)}</span></span>
              <span className="chat-li-preview is-long">{lineFor(m)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
