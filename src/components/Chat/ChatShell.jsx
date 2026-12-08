import { useEffect, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import { onSocketEvent } from '../../lib/socket';
import { useChat } from './ChatProvider';
import ConversationList from './ConversationList';
import MessagePane from './MessagePane';
import GroupInfoDrawer from './GroupInfoDrawer';
import ShareLeadDialog from './ShareLeadDialog';
import Avatar from './Avatar';
import { IconClose, IconExpand, IconCollapse, IconBack, IconInfo, IconChat } from './icons';

// Orchestrates the panes inside whichever shell wraps it. `twoPane` = the
// expanded/desktop layout shows list + conversation side by side; otherwise
// (drawer / mobile) one pane at a time with a back button.
export default function ChatShell({ twoPane }) {
  const { activeId, setActiveId, closeChat, expanded, setExpanded } = useChat();
  const [conversation, setConversation] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showShare, setShowShare] = useState(false);

  const loadConversation = (id) => {
    if (!id) { setConversation(null); return; }
    chatApi.conversation(id).then((res) => setConversation(res?.data ?? res)).catch(() => setConversation(null));
  };

  useEffect(() => { loadConversation(activeId); }, [activeId]);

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

  const convoHeader = conversation && (
    <div className="chat-head">
      {!twoPane && <button type="button" className="chat-icon-btn" onClick={back} title="Back"><IconBack /></button>}
      <Avatar name={conversation.title} r2Key={conversation.avatar_r2_key} size="sm" />
      <div style={{ minWidth: 0 }}>
        <div className="chat-title">{conversation.title}</div>
        {conversation.kind === 'group' && <div className="chat-sub">{conversation.members.length} members</div>}
      </div>
      <div className="chat-head-actions">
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
          <MessagePane conversation={conversation} onShareLead={() => setShowShare(true)} />
          {showInfo && conversation.kind === 'group' && (
            <GroupInfoDrawer
              conversation={conversation}
              onClose={() => setShowInfo(false)}
              onChanged={() => loadConversation(activeId)}
              onGone={() => { setShowInfo(false); setActiveId(null); setConversation(null); }}
            />
          )}
          {showShare && (
            <ShareLeadDialog
              onClose={() => setShowShare(false)}
              onShare={(leadId) => {
                setShowShare(false);
                chatApi.send(conversation.id, { kind: 'lead', shared_lead_id: leadId }).catch(() => {});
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
