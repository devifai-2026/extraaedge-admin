import { useChat } from './ChatProvider';
import { IconChat } from './icons';

// Always-on floating bubble, badged with the server-authoritative unread.
// Hidden while the chat overlay is open (the overlay has its own close).
export default function ChatLauncher() {
  const { enabled, open, openChat, unread } = useChat();
  if (!enabled || open) return null;
  const total = unread.total || 0;
  return (
    <button type="button" className="chat-launcher" title="Chat" onClick={() => openChat()}>
      <IconChat />
      {total > 0 && <span className="chat-badge">{total > 99 ? '99+' : total}</span>}
    </button>
  );
}
