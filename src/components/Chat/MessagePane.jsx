import { useEffect, useRef, useState, useCallback } from 'react';
import { chatApi } from '../../lib/endpoints';
import { onSocketEvent } from '../../lib/socket';
import { useChat } from './ChatProvider';
import MessageBubble from './MessageBubble';
import Composer from './Composer';
import ChatSearch from './ChatSearch';
import ForwardDialog from './ForwardDialog';
import { tickFor } from './kinds';
import { ask, say } from '../../lib/ask';
import { fmtDay } from './chatMedia';

const PAGE = 50;
const later = (a, b) => (!a || (b && new Date(b) > new Date(a)) ? b : a);
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// The open conversation: history + live updates + the composer. Owns the
// read-receipt trigger — when this pane is mounted (conversation open) AND the
// tab is visible, it marks everything read up to the newest message, which makes
// the server recompute + emit the exact unread (handled in ChatProvider). No
// local count math happens here.
export default function MessagePane({ conversation, readOnly = false, onShare, searching = false, onSearchClose }) {
  const { me } = useChat();
  const convId = conversation.id;
  const [messages, setMessages] = useState(null);
  const [editing, setEditing] = useState(null); // message being edited
  const [replying, setReplying] = useState(null); // message being replied to
  const [forwarding, setForwarding] = useState(null);
  const [more, setMore] = useState(false); // older messages are still on the server
  const [loadingOlder, setLoadingOlder] = useState(false);
  // What each member has received and read since this chat was opened.
  const [marks, setMarks] = useState({});
  const members = conversation.members.map((m) => ({
    ...m, delivered_at: later(m.delivered_at, marks[m.user_id]?.delivered_at), last_read_at: later(m.last_read_at, marks[m.user_id]?.last_read_at),
  }));
  const membersRef = useRef(members);
  useEffect(() => { membersRef.current = members; });
  const scrollRef = useRef(null);
  const atBottomRef = useRef(true);

  // Scroll to a message by id and flash it (used by the quoted-reply header).
  const flash = (id) => {
    const el = scrollRef.current?.querySelector(`[data-mid="${id}"]`);
    if (!el) return false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('chat-msg-flash');
    setTimeout(() => el.classList.remove('chat-msg-flash'), 1400);
    return true;
  };
  // Older pages are fetched until the message is there, or there are none left.
  const jumpTo = async (id) => {
    if (flash(id)) return;
    setLoadingOlder(true);
    try {
      let all = messages;
      for (let left = more; left && !all.some((m) => m.id === id);) {
        const page = (await chatApi.messages(convId, { before: all[0].created_at, limit: 100 })).data;
        all = [...page, ...all];
        left = page.length === 100;
        setMore(left);
      }
      setMessages((prev) => [...all, ...prev.filter((m) => !all.some((x) => x.id === m.id))]);
      requestAnimationFrame(() => { if (!flash(id)) say('That message is no longer available.', true); });
    } catch (e) { say(e.message, true); } finally { setLoadingOlder(false); }
  };
  const showOlder = async () => {
    setLoadingOlder(true);
    try {
      const page = (await chatApi.messages(convId, { before: messages[0].created_at, limit: PAGE })).data;
      const el = scrollRef.current;
      const fromBottom = el.scrollHeight - el.scrollTop;
      setMore(page.length === PAGE);
      setMessages((prev) => [...page, ...prev]);
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - fromBottom; }); // stay on the same message
    } catch (e) { say(e.message, true); } finally { setLoadingOlder(false); }
  };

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
    chatApi.messages(convId, { limit: PAGE }).then((res) => {
      if (!alive) return;
      setMessages(res?.data ?? res ?? []);
      setMore(res?.data?.length === PAGE);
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
      // They have read everything up to read_at, so my messages by then are seen.
      const who = membersRef.current.find((m) => m.user_id === p.user_id);
      setMarks((all) => ({ ...all, [p.user_id]: { ...all[p.user_id], last_read_at: p.read_at } }));
      if (!who) return;
      setMessages((prev) => prev?.map((m) => (m.sender_id !== me?.id || m.deleted || new Date(m.created_at) > new Date(p.read_at) || m.receipts?.some((r) => r.user_id === p.user_id) ? m
        : { ...m, receipts: [...(m.receipts ?? []), { user_id: who.user_id, name: who.name, avatar_r2_key: who.avatar_r2_key, read_at: p.read_at }] })) ?? prev);
    });
    const offDelivered = onSocketEvent('chat:delivered', (p) => {
      if (p.conversation_id === convId) setMarks((all) => ({ ...all, [p.user_id]: { ...all[p.user_id], delivered_at: p.delivered_at } }));
    });
    const offReact = onSocketEvent('chat:reaction', (p) => {
      if (p.conversation_id === convId) setMessages((prev) => prev?.map((x) => (x.id === p.message_id ? { ...x, reactions: p.reactions } : x)) ?? prev);
    });
    const onVis = () => { if (document.visibilityState === 'visible') markReadNow(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { offMsg(); offEdit(); offDel(); offRcpt(); offDelivered(); offReact(); document.removeEventListener('visibilitychange', onVis); };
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
  const doReact = (m, emoji) => {
    const mine = m.reactions?.find((r) => r.user_id === me?.id)?.emoji;
    chatApi.react(m.id, mine === emoji ? null : emoji)
      .then((r) => setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, reactions: r.data } : x)) ?? prev))
      .catch((e) => say(e.message, true));
  };
  const doDelete = async (m) => {
    if (!await ask({ title: 'Delete this message?', text: 'It is removed for everyone in this chat. This cannot be undone.', yes: 'Delete', danger: true })) return;
    chatApi.deleteMessage(m.id).then(() => {
      setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, kind: 'deleted', deleted: true, body: null } : x)) ?? prev);
    }).catch((e) => say(e.message, true));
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
      && ![a.kind, b.kind].some((k) => ['lead', 'student', 'batch', 'class'].includes(k));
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
        {more && <button type="button" className="chat-older" disabled={loadingOlder} onClick={showOlder}>{loadingOlder ? 'Loading…' : 'Show older messages'}</button>}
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
              onReact={doReact}
              onForward={setForwarding}
              myId={me?.id}
              tick={r.m.sender_id === me?.id && !r.m.deleted ? tickFor(r.m, members, me?.id) : null}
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
          onShare={onShare}
        />
      )}
      {searching && <ChatSearch conversation={conversation} onClose={onSearchClose} onPick={(id) => { onSearchClose(); jumpTo(id); }} />}
      {forwarding && <ForwardDialog msg={forwarding} onClose={() => setForwarding(null)} />}
    </>
  );
}
