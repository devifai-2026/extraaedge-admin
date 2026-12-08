import { ChatProvider } from './ChatProvider';
import ChatOverlay from './ChatOverlay';

// Single mount point for staff chat: the provider (unread + socket + UI state)
// wrapping the overlay (launcher + drawer/full-window/mobile surface). Dropped
// into the authenticated Layout so chat is available on every staff page.
export default function ChatRoot() {
  return (
    <ChatProvider>
      <ChatOverlay />
    </ChatProvider>
  );
}
