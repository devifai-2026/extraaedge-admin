// The one owner of chat's cross-cutting state: the SERVER-AUTHORITATIVE unread
// count (both badges read it), the open/closed + expanded UI state, and the
// socket subscriptions that keep the conversation list and unread live.
//
// Unread rule (no drift, no hallucination): the badge is ONLY ever the number
// the server sends. We load GET /chat/unread on mount + on every reconnect,
// and we replace the count wholesale when the server emits 'chat:unread'. A
// 'chat:message' for a conversation that isn't currently open+visible triggers
// a re-fetch of the authoritative snapshot — never a local +1. When a
// conversation is open AND the tab is visible, the open view calls markRead and
// the server emits the new (lower) count back.
import { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { chatApi } from '../../lib/endpoints';
import { onSocketEvent, getSocket } from '../../lib/socket';
import { auth } from '../../lib/api';

const ChatCtx = createContext(null);
export const useChat = () => useContext(ChatCtx);

export function ChatProvider({ children }) {
  const me = auth.getUser?.() || null;
  const enabled = !!me?.id && me?.role !== 'student';

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false); // full-window modal (web)
  const [activeId, setActiveId] = useState(null);   // open conversation
  const [unread, setUnreadState] = useState({ total: 0, perConversation: {} });
  // Publish the authoritative total to the window so the Sidebar "Chat" tab
  // badge (rendered outside this provider's tree) reflects the same number,
  // without a second source of truth.
  const setUnread = useCallback((snap) => {
    setUnreadState(snap);
    try {
      window.__eeChatUnread = snap?.total || 0;
      window.dispatchEvent(new CustomEvent('ee:chat-unread', { detail: snap?.total || 0 }));
    } catch { /* no-op */ }
  }, []);
  // A monotonically-bumped token every time the conversation list should
  // refresh (new/updated/removed conversation). Consumers watch it.
  const [listVersion, setListVersion] = useState(0);
  const bumpList = useCallback(() => setListVersion((v) => v + 1), []);

  // Who is online, as told since this page opened; before that, a member's own
  // `online` and `last_seen_at` from the server say it.
  const [presence, setPresence] = useState({});
  const seen = useCallback((m) => (m ? presence[m.user_id] ?? m : {}), [presence]);

  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  // Pull the authoritative unread snapshot from the server.
  const refreshUnread = useCallback(() => {
    if (!enabled) return;
    chatApi.unread().then((res) => {
      const snap = res?.data ?? res;
      if (snap && typeof snap.total === 'number') setUnread(snap);
    }).catch(() => {});
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    getSocket(); // ensure the shared socket is connected
    refreshUnread();

    const offUnread = onSocketEvent('chat:unread', (snap) => {
      if (snap && typeof snap.total === 'number') setUnread(snap);
    });
    // A new message anywhere: if it's not the conversation the user is actively
    // looking at, re-pull the server's exact count. If it IS the active one and
    // visible, the open view will markRead and the server will emit the drop.
    const offMsg = onSocketEvent('chat:message', (msg) => {
      bumpList();
      const isActiveVisible = msg.conversation_id === activeIdRef.current
        && document.visibilityState === 'visible'
        && openRef.current;
      if (!isActiveVisible) refreshUnread();
    });
    const offConv = onSocketEvent('chat:conversation', () => { bumpList(); refreshUnread(); });
    const offDeleted = onSocketEvent('chat:deleted', () => { bumpList(); refreshUnread(); });
    const offEdited = onSocketEvent('chat:edited', bumpList);

    // On reconnect the server truth may have moved while we were away.
    const s = getSocket();
    const onReconnect = () => { setPresence({}); bumpList(); refreshUnread(); };
    const offPresence = onSocketEvent('chat:presence', (p) => setPresence((all) => ({ ...all, [p.user_id]: p })));
    s?.on('connect', onReconnect);

    return () => {
      offUnread(); offMsg(); offConv(); offDeleted(); offEdited(); offPresence();
      s?.off('connect', onReconnect);
    };
  }, [enabled, refreshUnread, bumpList]);

  const openRef = useRef(open);
  openRef.current = open;

  // The Sidebar "Chat" tab lives outside this tree; it opens chat by firing a
  // window event (expanded, so the tab opens the full two-pane view on web).
  useEffect(() => {
    if (!enabled) return undefined;
    const onOpen = () => { setOpen(true); setExpanded(true); };
    window.addEventListener('ee:chat-open', onOpen);
    return () => window.removeEventListener('ee:chat-open', onOpen);
  }, [enabled]);

  const openChat = useCallback((conversationId = null) => {
    setOpen(true);
    if (conversationId) setActiveId(conversationId);
  }, []);
  const closeChat = useCallback(() => { setOpen(false); setExpanded(false); }, []);


  const value = {
    enabled, me,
    open, openChat, closeChat,
    expanded, setExpanded,
    activeId, setActiveId,
    unread, refreshUnread,
    listVersion, bumpList, seen,
  };
  return <ChatCtx.Provider value={value}>{children}</ChatCtx.Provider>;
}
