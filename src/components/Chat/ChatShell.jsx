import { useEffect, useRef, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import { onSocketEvent } from '../../lib/socket';
import { useChat } from './ChatProvider';
import ConversationList from './ConversationList';
import MessagePane from './MessagePane';
import GroupInfoDrawer from './GroupInfoDrawer';
import ShareDialog from './ShareDialog';
import { say } from '../../lib/ask';
import { fmtAgo } from '../TrainerKit/util';
import Avatar from './Avatar';
import { IconClose, IconExpand, IconCollapse, IconBack, IconInfo, IconChat, IconSearch } from './icons';

// Orchestrates the panes inside whichever shell wraps it. `twoPane` = the
// expanded/desktop layout shows list + conversation side by side; otherwise
// (drawer / mobile) one pane at a time with a back button.
export default function ChatShell({ twoPane }) {
  const { me, activeId, setActiveId, closeChat, expanded, setExpanded, seen } = useChat();
  const [searching, setSearching] = useState(false);
  const [conversation, setConversation] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showShare, setShowShare] = useState(false);

  // Only the newest request may set the open conversation. A slow answer for the
  // previous chat would otherwise put the wrong person above the message box.
  const latest = useRef(null);
  const loadConversation = (id) => {
    latest.current = id;
    if (!id) { setConversation(null); return; }
    chatApi.conversation(id)
      .then((res) => { if (latest.current === id) setConversation(res?.data ?? res); })
      .catch(() => { if (latest.current === id) setConversation(null); });
  };

  useEffect(() => {
    // Nothing opened for one chat stays open over the next.
    setShowShare(false);
    setSearching(false);
    setShowInfo(false);
    setConversation(null);
    loadConversation(activeId);
  }, [activeId]);

  // Keep the open conversation's header/members live on group changes.
  useEffect(() => {
    const off = onSocketEvent('chat:conversation', (p) => {
      if (!activeId) return;
      if (p.conversation_id === activeId || p.conversation?.id === activeId) {
        if (p.action === 'disbanded' || p.action === 'removed' || p.action === 'left') {
          setActiveId(null); setConversation(null); setShowInfo(false);
        } else {
          loadConversation(activeId);
        }
      }
    });
    return off;
  }, [activeId, setActiveId]);

  const pick = (id) => setActiveId(id);
  const back = () => { setActiveId(null); setShowInfo(false); };

  const listPane = (
    <div className={twoPane ? 'chat-list-pane' : 'chat-pane'}>
      {twoPane && (
        <div className="chat-head">
          <IconChat style={{ width: 20, height: 20, color: 'var(--c-accent)' }} />
          <span className="chat-title">Chats</span>
          <div className="chat-head-actions">
            <button type="button" className="chat-icon-btn" title="Collapse" onClick={() => setExpanded(false)}><IconCollapse /></button>
            <button type="button" className="chat-icon-btn" title="Close" onClick={closeChat}><IconClose /></button>
          </div>
        </div>
      )}
      {!twoPane && (
        <div className="chat-head">
          <IconChat style={{ width: 20, height: 20, color: 'var(--c-accent)' }} />
          <span className="chat-title">Chats</span>
          <div className="chat-head-actions">
            <button type="button" className="chat-icon-btn" title="Open in full window" onClick={() => setExpanded(true)}><IconExpand /></button>
            <button type="button" className="chat-icon-btn" title="Close" onClick={closeChat}><IconClose /></button>
          </div>
        </div>
      )}
      <ConversationList onPick={pick} />
    </div>
  );

  const other = conversation?.kind === 'dm' ? seen(conversation.members.find((m) => m.user_id !== me?.id)) : null;
  const status = other?.online ? 'Online' : other?.last_seen_at ? `Last seen ${fmtAgo(other.last_seen_at)}` : '';

  const convoHeader = conversation && (
    <div className="chat-head">
      {!twoPane && <button type="button" className="chat-icon-btn" onClick={back} title="Back" aria-label="Back to chats"><IconBack /></button>}
      <Avatar name={conversation.title} r2Key={conversation.avatar_r2_key} size="sm" online={!!other?.online} />
      <div style={{ minWidth: 0 }}>
        <div className="chat-title">{conversation.title}</div>
        {conversation.kind === 'group' && <div className="chat-sub">{conversation.members.length} members</div>}
        {status && <div className="chat-sub">{status}</div>}
      </div>
      <div className="chat-head-actions">
        <button type="button" className="chat-icon-btn" title="Search in this chat" aria-label="Search in this chat" onClick={() => setSearching(true)}><IconSearch /></button>
        {conversation.kind === 'group' && <button type="button" className="chat-icon-btn" title="Group info" onClick={() => setShowInfo(true)}><IconInfo /></button>}
        {!twoPane && <button type="button" className="chat-icon-btn" title="Open in full window" onClick={() => setExpanded(true)}><IconExpand /></button>}
        {twoPane && !expanded && <button type="button" className="chat-icon-btn" title="Close" onClick={closeChat}><IconClose /></button>}
        {twoPane && expanded && <button type="button" className="chat-icon-btn" title="Collapse" onClick={() => setExpanded(false)}><IconCollapse /></button>}
      </div>
    </div>
  );

  const convoPane = (
    <div className={twoPane ? 'chat-convo-pane' : 'chat-pane'} style={{ position: 'relative' }}>
      {conversation ? (
        <>
          {convoHeader}
          <MessagePane key={conversation.id} conversation={conversation} onShare={() => setShowShare(true)} searching={searching} onSearchClose={() => setSearching(false)} />
          {showInfo && conversation.kind === 'group' && (
            <GroupInfoDrawer
              conversation={conversation}
              onClose={() => setShowInfo(false)}
              onChanged={() => loadConversation(activeId)}
              onGone={() => { setShowInfo(false); setActiveId(null); setConversation(null); }}
            />
          )}
          {showShare && (
            <ShareDialog
              onClose={() => setShowShare(false)}
              onShare={(message) => {
                setShowShare(false);
                chatApi.send(conversation.id, message).catch((e) => say(e.message, true));
              }}
            />
          )}
        </>
      ) : (
        <div className="chat-empty"><div><IconChat /><div>Select a conversation to start messaging.</div></div></div>
      )}
    </div>
  );

  // two-pane: both side by side. single-pane: list OR convo.
  if (twoPane) return <>{listPane}{convoPane}</>;
  return activeId ? convoPane : listPane;
}
