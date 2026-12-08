import { useEffect, useState } from 'react';
import Avatar from './Avatar';
import LeadChip from './LeadChip';
import { messageMediaUrl, fmtTime } from './chatMedia';
import { IconEdit, IconTrash } from './icons';

const WINDOW_MS = 60 * 60 * 1000;

// Render @mentions (e.g. "@Abhijeet Salgar") bold. Names may contain spaces, so
// we match "@" + 1–3 capitalised words. Everything else is plain text.
const MENTION_RE = /(@[A-Za-z][\w.'-]*(?:\s[A-Z][\w.'-]*){0,2})/g;
const IS_MENTION = /^@[A-Za-z]/;
function renderBody(body) {
  if (!body) return null;
  return body.split(MENTION_RE).map((part, i) =>
    IS_MENTION.test(part)
      ? <strong key={i} className="chat-mention-ref">{part}</strong>
      : <span key={i}>{part}</span>,
  );
}

// One message. `mine` toggles side + color. Shows sender name/avatar only when
// not grouped with the previous message. Edit/delete actions appear on hover,
// and ONLY while within the 1-hour window and for my own messages — the same
// rule the server enforces (so the UI never offers an action the server 403s).
// A deleted message renders as a neutral placeholder; nothing reveals the row
// still exists.
export default function MessageBubble({ msg, mine, grouped, showSender, onEdit, onDelete, onLeadNavigate, readOnly }) {
  const [mediaUrl, setMediaUrl] = useState(null);
  const [lightbox, setLightbox] = useState(false);

  useEffect(() => {
    let alive = true;
    // In the read-only peek the viewer isn't a conversation member, so the
    // members-only media endpoint would 403 — don't attempt it there.
    if (!readOnly && (msg.kind === 'image' || msg.kind === 'voice') && !msg.deleted) {
      messageMediaUrl(msg.id).then((u) => { if (alive) setMediaUrl(u); });
    }
    return () => { alive = false; };
  }, [msg.id, msg.kind, msg.deleted, readOnly]);

  const editable = !readOnly && mine && !msg.deleted && msg.kind === 'text'
    && (Date.now() - new Date(msg.created_at).getTime() <= WINDOW_MS);
  const deletable = !readOnly && mine && !msg.deleted
    && (Date.now() - new Date(msg.created_at).getTime() <= WINDOW_MS);

  const deleted = msg.deleted || msg.kind === 'deleted';

  return (
    <div className={`chat-msg ${mine ? 'mine' : ''} ${grouped ? 'grouped' : ''}`}>
      {!mine && (
        <div style={{ width: 28, flex: '0 0 auto' }}>
          {showSender && !grouped ? <Avatar name={msg.sender_name} r2Key={msg.sender_avatar_r2_key} size="sm" /> : null}
        </div>
      )}
      <div className="chat-msg-col">
        {showSender && !grouped && !mine && <div className="chat-msg-sender">{msg.sender_name}</div>}

        {deleted ? (
          <div className="chat-bubble is-deleted">This message was deleted</div>
        ) : (
          <div className={`chat-bubble ${msg.kind === 'text' ? '' : 'has-block'}`}>
            {msg.kind === 'text' && <span className="chat-text">{renderBody(msg.body)}</span>}
            {msg.kind === 'image' && (mediaUrl
              ? <img className="chat-img" src={mediaUrl} alt="shared" onClick={() => setLightbox(true)} />
              : <span style={{ opacity: .6 }}>{readOnly ? '📷 Photo' : 'Loading image…'}</span>)}
            {msg.kind === 'voice' && (
              <div className="chat-voice">
                {mediaUrl ? <audio controls src={mediaUrl} preload="metadata" /> : <span style={{ opacity: .6 }}>{readOnly ? '🎤 Voice message' : 'Loading voice…'}</span>}
              </div>
            )}
            {msg.kind === 'lead' && <LeadChip leadId={msg.shared_lead_id} onNavigate={onLeadNavigate} />}
            <span className="chat-bubble-meta">
              {msg.edited_at && <span className="chat-edited">edited</span>}
              <span>{fmtTime(msg.created_at)}</span>
            </span>
          </div>
        )}

        {/* "Seen by" avatars under my own messages */}
        {mine && !deleted && Array.isArray(msg.receipts) && msg.receipts.length > 0 && (
          <div className="chat-seen">
            <span className="chat-seen-label">Seen</span>
            {msg.receipts.slice(0, 5).map((r) => <Avatar key={r.user_id} name={r.name} r2Key={r.avatar_r2_key} size="sm" />)}
          </div>
        )}
      </div>

      {(editable || deletable) && (
        <div className="chat-msg-actions">
          {editable && <button type="button" className="chat-mini-btn" title="Edit" onClick={() => onEdit(msg)}><IconEdit /></button>}
          {deletable && <button type="button" className="chat-mini-btn" title="Delete" onClick={() => onDelete(msg)}><IconTrash /></button>}
        </div>
      )}

      {lightbox && mediaUrl && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,.8)', display: 'grid', placeItems: 'center' }} onClick={() => setLightbox(false)}>
          <img src={mediaUrl} alt="shared" style={{ maxWidth: '92vw', maxHeight: '92vh', borderRadius: 8 }} />
        </div>
      )}
    </div>
  );
}
