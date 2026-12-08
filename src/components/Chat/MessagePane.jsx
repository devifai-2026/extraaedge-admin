import { useEffect, useRef, useState, useCallback } from 'react';
import { chatApi } from '../../lib/endpoints';
import { onSocketEvent } from '../../lib/socket';
import { useChat } from './ChatProvider';
import MessageBubble from './MessageBubble';
import Composer from './Composer';
import { fmtDay } from './chatMedia';

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// The open conversation: history + live updates + the composer. Owns the
// read-receipt trigger — when this pane is mounted (conversation open) AND the
// tab is visible, it marks everything read up to the newest message, which makes
// the server recompute + emit the exact unread (handled in ChatProvider). No
// local count math happens here.
export default function MessagePane({ conversation, readOnly = false, onShareLead }) {
  const { me } = useChat();
  const convId = conversation.id;
  const [messages, setMessages] = useState(null);
  const [editing, setEditing] = useState(null); // message being edited
  const [replying, setReplying] = useState(null); // message being replied to
  const scrollRef = useRef(null);
  const atBottomRef = useRef(true);

  // Scroll to a message by id and flash it (used by the quoted-reply header).
  const jumpTo = useCallback((id) => {
    const el = scrollRef.current?.querySelector(`[data-mid="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('chat-msg-flash');
    setTimeout(() => el.classList.remove('chat-msg-flash'), 1400);
  }, []);

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const markReadNow = useCallback(() => {
    if (readOnly) return;
    if (document.visibilityState !== 'visible') return;
    chatApi.markRead(convId).catch(() => {});
  }, [convId, readOnly]);

  // Load history on conversation change.
  useEffect(() => {
    let alive = true;
    setMessages(null);
    chatApi.messages(convId, { limit: 50 }).then((res) => {
      if (!alive) return;
      setMessages(res?.data ?? res ?? []);
      requestAnimationFrame(scrollToBottom);
      markReadNow();
    }).catch(() => { if (alive) setMessages([]); });
    return () => { alive = false; };
  }, [convId, markReadNow]);

  // Realtime: new/edited/deleted/receipt for THIS conversation only.
  useEffect(() => {
    const offMsg = onSocketEvent('chat:message', (m) => {
      if (m.conversation_id !== convId) return;
      setMessages((prev) => (prev ? [...prev.filter((x) => x.id !== m.id), m] : [m]));
      if (atBottomRef.current) requestAnimationFrame(scrollToBottom);
      markReadNow(); // a message arrived while I'm looking → read immediately
    });
    const offEdit = onSocketEvent('chat:edited', (m) => {
      if (m.conversation_id !== convId) return;
      setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, ...m } : x)) ?? prev);
    });
    const offDel = onSocketEvent('chat:deleted', (p) => {
      if (p.conversation_id !== convId) return;
      setMessages((prev) => prev?.map((x) => (x.id === p.id ? { ...x, kind: 'deleted', deleted: true, body: null } : x)) ?? prev);
    });
    const offRcpt = onSocketEvent('chat:receipt', (p) => {
      if (p.conversation_id !== convId || p.user_id === me?.id) return;
      // Someone read; refresh my own messages' receipts lazily by re-pulling the
      // tail. Cheap + exact (never a guess).
      chatApi.messages(convId, { limit: 50 }).then((res) => {
        setMessages((res?.data ?? res) || []);
      }).catch(() => {});
    });
    const onVis = () => { if (document.visibilityState === 'visible') markReadNow(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { offMsg(); offEdit(); offDel(); offRcpt(); document.removeEventListener('visibilitychange', onVis); };
  }, [convId, me?.id, markReadNow]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const handleSent = (msg) => {
    // Optimistic append; the socket echo will reconcile by id.
    setMessages((prev) => (prev ? [...prev.filter((x) => x.id !== msg.id), msg] : [msg]));
    requestAnimationFrame(scrollToBottom);
  };

  const doEdit = (m) => setEditing(m);
  const doDelete = (m) => {
    if (!window.confirm('Delete this message? This cannot be undone.')) return;
    chatApi.deleteMessage(m.id).then(() => {
      setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, kind: 'deleted', deleted: true, body: null } : x)) ?? prev);
    }).catch(() => {});
  };

  const rows = [];
  (messages || []).forEach((m, i) => {
    const prev = messages[i - 1];
    if (!prev || !sameDay(prev.created_at, m.created_at)) {
      rows.push({ type: 'day', id: `d-${m.id}`, at: m.created_at });
    }
    const next = messages[i + 1];
    const runs = (a, b) => a && b && a.sender_id === b.sender_id && sameDay(a.created_at, b.created_at)
      && Math.abs(new Date(b.created_at) - new Date(a.created_at)) < 4 * 60 * 1000
      && a.kind !== 'lead' && b.kind !== 'lead';
    const grouped = runs(prev, m); // continues a run started above
    const tailEnd = !runs(m, next); // last bubble of its run → carries tail + seen
    rows.push({ type: 'msg', id: m.id, m, grouped, tailEnd });
  });

  return (
    <>
      <div className="chat-messages" ref={scrollRef} onScroll={onScroll}>
        {messages === null && [0, 1, 2].map((i) => <div key={i} className="chat-skeleton" style={{ width: '60%', alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />)}
        {messages !== null && messages.length === 0 && (
          <div className="chat-empty">{readOnly ? 'No messages in this conversation.' : 'No messages yet. Say hi 👋'}</div>
        )}
        {rows.map((r) => (r.type === 'day'
          ? <div key={r.id} className="chat-day">{fmtDay(r.at)}</div>
          : (
            <MessageBubble
              key={r.id}
              msg={r.m}
              mine={r.m.sender_id === me?.id}
              grouped={r.grouped}
              tailEnd={r.tailEnd}
              showSender={conversation.kind === 'group'}
              onEdit={doEdit}
              onDelete={doDelete}
              onReply={setReplying}
              onJumpTo={jumpTo}
              readOnly={readOnly}
            />
          )))}
      </div>
      {!readOnly && (
        <Composer
          conversation={conversation}
          editing={editing}
          replying={replying}
          onCancelEdit={() => setEditing(null)}
          onCancelReply={() => setReplying(null)}
          onSent={(m) => { setReplying(null); handleSent(m); }}
          onEdited={(m) => { setEditing(null); setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, ...m } : x)) ?? prev); }}
          onShareLead={onShareLead}
        />
      )}
    </>
  );
}
