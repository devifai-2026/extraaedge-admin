import { useEffect, useRef, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import { useChat } from './ChatProvider';
import Avatar from './Avatar';
import { fmtListTime } from './chatMedia';
import { IconSearch, IconPlus } from './icons';
import NewChatDialog from './NewChatDialog';

const previewText = (last) => {
  if (!last) return 'No messages yet';
  if (last.kind === 'deleted') return 'Message deleted';
  if (last.kind === 'image') return '📷 Photo';
  if (last.kind === 'voice') return '🎤 Voice message';
  if (last.kind === 'lead') return '👤 Shared a lead';
  return last.body || '';
};

// The conversation list pane. Self-fetches, and re-fetches whenever the
// provider bumps listVersion (a socket conversation/message delta) so it stays
// live without each item subscribing. Unread per item comes from the provider's
// server-authoritative snapshot — never counted here.
export default function ConversationList({ onPick }) {
  const { activeId, listVersion, unread } = useChat();
  const [items, setItems] = useState(null);
  const [q, setQ] = useState('');
  const [showNew, setShowNew] = useState(false);
  const mounted = useRef(true);

  const load = () => {
    chatApi.conversations().then((res) => {
      if (!mounted.current) return;
      setItems(res?.data ?? res ?? []);
    }).catch(() => { if (mounted.current) setItems([]); });
  };

  useEffect(() => { mounted.current = true; load(); return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (items !== null) load(); /* eslint-disable-next-line */ }, [listVersion]);

  const filtered = (items || []).filter((c) =>
    !q.trim() || (c.title || '').toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <div className="chat-search">
        <IconSearch style={{ width: 16, height: 16, color: 'var(--text-muted)', alignSelf: 'center' }} />
        <input placeholder="Search chats" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="chat-new-btn" title="New chat" onClick={() => setShowNew(true)}><IconPlus /></button>
      </div>
      <div className="chat-list">
        {items === null && [0, 1, 2, 3].map((i) => <div key={i} className="chat-skeleton" />)}
        {items !== null && filtered.length === 0 && (
          <div className="chat-empty" style={{ minHeight: 200 }}><div>No conversations yet.<br />Start one with the + button.</div></div>
        )}
        {filtered.map((c) => {
          const u = unread.perConversation?.[c.id] || 0;
          return (
            <div
              key={c.id}
              className={`chat-list-item ${c.id === activeId ? 'active' : ''}`}
              onClick={() => onPick(c.id)}
              role="button"
              tabIndex={0}
            >
              <Avatar name={c.title} r2Key={c.avatar_r2_key} size="md" />
              <div className="chat-li-main">
                <div className="chat-li-top">
                  <span className="chat-li-name">{c.title}</span>
                  <span className="chat-li-time">{fmtListTime(c.last_message?.created_at || c.updated_at)}</span>
                </div>
                <div className="chat-li-top">
                  <span className="chat-li-preview">{previewText(c.last_message)}</span>
                  {u > 0 && <span className="chat-li-unread">{u > 99 ? '99+' : u}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {showNew && <NewChatDialog onClose={() => setShowNew(false)} onCreated={(id) => { setShowNew(false); load(); onPick(id); }} />}
    </>
  );
}
