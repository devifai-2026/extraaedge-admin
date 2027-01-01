import { useEffect, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import Avatar from '../../components/Chat/Avatar';
import MessageBubble from '../../components/Chat/MessageBubble';
import { fmtListTime, fmtDay } from '../../components/Chat/chatMedia';
import { Seg } from '../../components/TrainerKit';
import AskPeek from './AskPeek';
import '../../components/Chat/Chat.css';

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// Tenant super_admin chat oversight: a READ-ONLY browser over every
// conversation in the tenant. No composer, no receipts written (the server
// peek endpoints never write), so the peeked users see nothing. The server
// audits every open to chat_peek_audit. A thin ribbon marks the page read-only
// to the reviewer; it does NOT signal anything to the peeked users.
function StaffChats() {
  const [list, setList] = useState(null);
  const [active, setActive] = useState(null);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    chatApi.peekList({ limit: 200 }).then((res) => setList(res?.data ?? res ?? [])).catch(() => setList([]));
  }, []);

  const open = (id) => {
    setActive(id); setDetail(null);
    chatApi.peekOpen(id, { limit: 100 }).then((res) => setDetail(res?.data ?? res)).catch(() => setDetail({ messages: [] }));
  };

  const rows = [];
  (detail?.messages || []).forEach((m, i) => {
    const prev = detail.messages[i - 1];
    if (!prev || !sameDay(prev.created_at, m.created_at)) rows.push({ type: 'day', id: `d-${m.id}`, at: m.created_at });
    rows.push({ type: 'msg', id: m.id, m });
  });

  return (
    <div className="chat-root">
      <p style={{ color: 'var(--text-muted)', marginTop: 0, fontSize: 13 }}>
        Read-only view of your tenant&apos;s conversations. Opening a chat is recorded in the audit log.
      </p>
      <div style={{ display: 'flex', gap: 16, height: '72vh', border: '1px solid var(--border-grey)', borderRadius: 14, overflow: 'hidden', background: '#fff' }}>
        <div style={{ width: 320, borderRight: '1px solid var(--border-grey)', overflowY: 'auto' }}>
          {list === null && [0, 1, 2, 3].map((i) => <div key={i} className="chat-skeleton" />)}
          {(list || []).map((c) => (
            <div key={c.id} className={`chat-list-item ${c.id === active ? 'active' : ''}`} onClick={() => open(c.id)} role="button" tabIndex={0}>
              <Avatar name={c.name || (c.kind === 'dm' ? 'Direct message' : 'Group')} size="md" />
              <div className="chat-li-main">
                <div className="chat-li-name">{c.name || (c.kind === 'dm' ? 'Direct message' : 'Group')}</div>
                <div className="chat-li-preview">{c.member_count} members · {fmtListTime(c.last_message_at || c.updated_at)}</div>
              </div>
            </div>
          ))}
          {list !== null && list.length === 0 && <div className="chat-empty" style={{ minHeight: 160 }}>No conversations</div>}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div className="chat-peek-ribbon">READ-ONLY OVERSIGHT</div>
          {detail ? (
            <>
              <div className="chat-head">
                <span className="chat-title">{detail.conversation?.name || (detail.conversation?.kind === 'dm' ? 'Direct message' : 'Group')}</span>
                <span className="chat-sub" style={{ marginLeft: 8 }}>{detail.members?.map((m) => m.name).join(', ')}</span>
              </div>
              <div className="chat-messages">
                {rows.map((r) => {
                  if (r.type === 'day') return <div key={r.id} className="chat-day">{fmtDay(r.at)}</div>;
                  // Oversight shows the TRUE content, deleted messages included,
                  // flagged — unlike the member view which hides deletions.
                  const flagged = r.m.deleted_at
                    ? { ...r.m, deleted: false, body: r.m.body ? `(deleted) ${r.m.body}` : '(deleted message)' }
                    : r.m;
                  return (
                    <MessageBubble key={r.id} msg={flagged} mine={false} grouped={false} showSender readOnly />
                  );
                })}
                {detail.messages?.length === 0 && <div className="chat-empty">No messages</div>}
              </div>
            </>
          ) : (
            <div className="chat-empty">{active ? 'Loading…' : 'Select a conversation to review.'}</div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ChatPeek() {
  const [tab, setTab] = useState('staff');
  return (
    <div style={{ padding: 16 }}>
      <h2 style={{ margin: '0 0 10px' }}>Chat oversight</h2>
      <div className="tk" style={{ minHeight: 0, alignItems: 'flex-start' }}><Seg value={tab} onChange={setTab} label="Which chats" items={[{ key: 'staff', label: 'Staff chats' }, { key: 'ask', label: 'Ask CloseFlow' }]} /></div>
      <div style={{ marginTop: 12 }}>{tab === 'ask' ? <AskPeek /> : <StaffChats />}</div>
    </div>
  );
}
