import { useEffect, useRef, useState } from 'react';
import { Menu, MenuItem } from '@mui/material';
import { say } from '../../lib/ask';
import { chatApi } from '../../lib/endpoints';
import { useChat } from './ChatProvider';
import Avatar from './Avatar';
import { fmtListTime } from './chatMedia';
import { lineFor } from './kinds';
import { IconArchive, IconMore, IconMute, IconPin, IconPlus, IconSearch } from './icons';
import NewChatDialog from './NewChatDialog';
import { useDraft } from './drafts';

const previewText = (last) => (last ? lineFor(last) : 'No messages yet');

// What was typed but not sent, or else the last message.
function Preview({ conversation, active }) {
  const draft = useDraft(conversation.id).trim();
  if (draft && !active) return <span className="chat-li-preview"><b className="chat-li-draft">Draft:</b> {draft}</span>;
  return <span className="chat-li-preview">{previewText(conversation.last_message)}</span>;
}

// The conversation list pane. Self-fetches, and re-fetches whenever the
// provider bumps listVersion (a socket conversation/message delta) so it stays
// live without each item subscribing. Unread per item comes from the provider's
// server-authoritative snapshot — never counted here.
export default function ConversationList({ onPick }) {
  const { me, activeId, listVersion, unread, seen } = useChat();
  const [showArchived, setShowArchived] = useState(false);
  const [menu, setMenu] = useState(null); // { at, c }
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

  // A search looks through every chat; otherwise archived ones are kept apart.
  const archived = (items || []).filter((c) => c.archived);
  const inArchive = showArchived && archived.length > 0 && !q.trim();
  const filtered = q.trim()
    ? (items || []).filter((c) => (c.title || '').toLowerCase().includes(q.trim().toLowerCase()))
    : (items || []).filter((c) => !!c.archived === inArchive);

  const change = (c, body, done) => {
    setMenu(null);
    chatApi.mine(c.id, body).then(() => { say(done); load(); }).catch((e) => say(e.message, true));
  };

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
          <div className="chat-empty" style={{ minHeight: 200 }}>
            {q.trim()
              ? <div>No chats match “{q.trim()}”.<br />Use the + button to start a new one.</div>
              : <div>No conversations yet.<br />Start one with the + button.</div>}
          </div>
        )}
        {archived.length > 0 && !q.trim() && (
          <button type="button" className="chat-archived" aria-expanded={inArchive} onClick={() => setShowArchived(!inArchive)}>
            <IconArchive />{inArchive ? 'Back to chats' : `Archived (${archived.length})`}
          </button>
        )}
        {filtered.map((c) => {
          const u = unread.perConversation?.[c.id] || 0;
          return (
            <div
              key={c.id}
              className={`chat-list-item ${c.id === activeId ? 'active' : ''}`}
              onClick={() => onPick(c.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onPick(c.id); }}
              role="button"
              tabIndex={0}
            >
              <Avatar name={c.title} r2Key={c.avatar_r2_key} size="md" online={c.kind === 'dm' && !!seen(c.members.find((m) => m.user_id !== me?.id)).online} />
              <div className="chat-li-main">
                <div className="chat-li-top">
                  <span className="chat-li-name">{c.title}</span>
                  <span className="chat-li-time">{fmtListTime(c.last_message?.created_at || c.updated_at)}</span>
                </div>
                <div className="chat-li-top">
                  <Preview conversation={c} active={c.id === activeId} />
                  {c.muted && <IconMute className="chat-li-flag" role="img" aria-label="Muted" />}
                  {c.pinned && <IconPin className="chat-li-flag" role="img" aria-label="Pinned" />}
                  {u > 0 && <span className={`chat-li-unread ${c.muted ? 'is-muted' : ''}`}>{u > 99 ? '99+' : u}</span>}
                </div>
              </div>
              <button type="button" className="chat-mini-btn chat-li-more" aria-label={`Options for ${c.title}`} aria-haspopup="menu" onClick={(e) => { e.stopPropagation(); setMenu({ at: e.currentTarget, c }); }}><IconMore /></button>
            </div>
          );
        })}
      </div>
      <Menu anchorEl={menu?.at} open={!!menu} onClose={() => setMenu(null)}>
        {menu && [
          <MenuItem key="pin" dense onClick={() => change(menu.c, { pinned: !menu.c.pinned }, menu.c.pinned ? 'Unpinned' : 'Pinned to the top')}>{menu.c.pinned ? 'Unpin' : 'Pin to the top'}</MenuItem>,
          <MenuItem key="mute" dense onClick={() => change(menu.c, { muted: !menu.c.muted }, menu.c.muted ? 'Notifications are on' : 'Muted. You are told only when someone @mentions you.')}>{menu.c.muted ? 'Unmute' : 'Mute'}</MenuItem>,
          <MenuItem key="archive" dense onClick={() => change(menu.c, { archived: !menu.c.archived }, menu.c.archived ? 'Moved back to chats' : menu.c.muted ? 'Archived' : 'Archived. A new message brings it back.')}>{menu.c.archived ? 'Unarchive' : 'Archive'}</MenuItem>,
        ]}
      </Menu>
      {showNew && <NewChatDialog onClose={() => setShowNew(false)} onCreated={(id) => { setShowNew(false); load(); onPick(id); }} />}
    </>
  );
}
