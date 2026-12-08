import { useEffect, useState } from 'react';
import Avatar from './Avatar';
import LeadChip from './LeadChip';
import { messageMediaUrl, fmtTime } from './chatMedia';
import { IconEdit, IconTrash, IconReply } from './icons';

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

// A short all-emoji message gets a jumbo, bubble-less treatment (like iMessage).
const EMOJI_ONLY = /^(\s*(\p{Extended_Pictographic}|\p{Emoji_Presentation}|️|‍){1,8}\s*)$/u;
const isEmojiOnly = (b) => {
  if (!b) return false;
  try { return EMOJI_ONLY.test(b.trim()); } catch { return false; }
};

// One message. `mine` toggles side + color. In a group, the sender's avatar sits
// in the left gutter and the name shows once per run (on the first bubble). The
// tail (rounded-corner notch), trailing time and "Seen by" row appear only on
// the LAST bubble of a run (`tailEnd`). Edit/delete appear on hover, and ONLY
// within the 1-hour window for my own messages — the same rule the server
// enforces. A deleted message renders as a neutral placeholder; nothing reveals
// the row still exists.
export default function MessageBubble({ msg, mine, grouped, tailEnd = true, showSender, onEdit, onDelete, onReply, onJumpTo, onLeadNavigate, readOnly }) {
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
  const replyable = !readOnly && !deleted && typeof onReply === 'function';
  const emojiOnly = !deleted && msg.kind === 'text' && isEmojiOnly(msg.body) && !msg.reply_to;
  // Name shows only in groups (a DM's sender is obvious from the header).
  const showName = showSender && !mine && !grouped;
  // Avatar renders for every received message (DMs included) once per run — on
  // the last bubble, aligned to the tail — so you always see who sent it.
  const showAvatar = !mine && tailEnd;

  const rowClass = [
    'chat-msg',
    mine ? 'mine' : '',
    grouped ? 'grouped' : '',
    tailEnd ? 'tail-end' : 'grouped-end',
  ].filter(Boolean).join(' ');

  return (
    <div className={rowClass} data-mid={msg.id}>
      {!mine && (
        <div className="chat-msg-gutter">
          {showAvatar ? <Avatar name={msg.sender_name} r2Key={msg.sender_avatar_r2_key} size="sm" /> : null}
        </div>
      )}
      <div className="chat-msg-col">
        {showName && <div className="chat-msg-sender">{msg.sender_name}</div>}

        {deleted ? (
          <div className="chat-bubble is-deleted">This message was deleted</div>
        ) : (
          <div className={`chat-bubble ${msg.kind === 'text' ? '' : 'has-block'} ${emojiOnly ? 'emoji-only' : ''}`}>
            {msg.reply_to && (
              <button
                type="button"
                className="chat-reply-ref"
                onClick={() => onJumpTo?.(msg.reply_to.id)}
                title="Go to message"
              >
                <span className="chat-reply-who">{msg.reply_to.sender_name || 'Message'}</span>
                <span className="chat-reply-snip">{msg.reply_to.snippet || ''}</span>
              </button>
            )}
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
            {!emojiOnly && (
              <span className="chat-bubble-meta">
                {msg.edited_at && <span className="chat-edited">edited ·</span>}
                <span>{fmtTime(msg.created_at)}</span>
              </span>
            )}
          </div>
        )}

        {(replyable || editable || deletable) && (
          <div className="chat-msg-actions">
            {replyable && <button type="button" className="chat-mini-btn" title="Reply" onClick={() => onReply(msg)}><IconReply /></button>}
            {editable && <button type="button" className="chat-mini-btn" title="Edit" onClick={() => onEdit(msg)}><IconEdit /></button>}
            {deletable && <button type="button" className="chat-mini-btn" title="Delete" onClick={() => onDelete(msg)}><IconTrash /></button>}
          </div>
        )}

        {/* "Seen by" avatars under the last of my messages in a run */}
        {mine && tailEnd && !deleted && Array.isArray(msg.receipts) && msg.receipts.length > 0 && (
          <div className="chat-seen">
            <span className="chat-seen-label">Seen</span>
            {msg.receipts.slice(0, 5).map((r) => <Avatar key={r.user_id} name={r.name} r2Key={r.avatar_r2_key} size="sm" />)}
          </div>
        )}
      </div>

      {lightbox && mediaUrl && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,.82)', display: 'grid', placeItems: 'center' }} onClick={() => setLightbox(false)}>
          <img src={mediaUrl} alt="shared" style={{ maxWidth: '92vw', maxHeight: '92vh', borderRadius: 10 }} />
        </div>
      )}
    </div>
  );
}
