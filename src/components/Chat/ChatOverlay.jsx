import { useEffect, useState } from 'react';
import { useChat } from './ChatProvider';
import ChatShell from './ChatShell';
import ChatLauncher from './ChatLauncher';
import './Chat.css';

const useIsMobile = () => {
  const [m, setM] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 640 : false));
  useEffect(() => {
    const on = () => setM(window.innerWidth <= 640);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return m;
};

// The chat surface. Mounted once at app-shell level (Layout) via ChatRoot.
//   • mobile  → full-screen (single pane; list ↔ conversation swap)
//   • web drawer (default) → right-hand slide-over, single pane
//   • web expanded ("open in full window") → centered modal, blurred backdrop,
//     two-pane (list + conversation)
// Esc closes; clicking the dimmed backdrop (expanded/web) closes too.
export default function ChatOverlay() {
  const { enabled, open, expanded, closeChat } = useChat();
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') closeChat(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeChat]);

  if (!enabled) return null;

  return (
    <div className="chat-root">
      <ChatLauncher />
      {open && (
        <div
          className={`chat-backdrop ${expanded && !isMobile ? 'is-expanded' : ''}`}
          onMouseDown={(e) => { if (e.target === e.currentTarget) closeChat(); }}
        >
          <div
            className={`chat-shell ${isMobile ? 'is-mobile is-single' : expanded ? 'is-expanded' : 'is-drawer is-single'}`}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <ChatShell twoPane={expanded && !isMobile} />
          </div>
        </div>
      )}
    </div>
  );
}
