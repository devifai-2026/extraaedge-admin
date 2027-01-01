import { useEffect, useState } from 'react';
import Avatar from './Avatar';
import LeadChip from './LeadChip';
import RecordCard from './RecordCard';
import { messageMediaUrl, fmtTime } from './chatMedia';
import { REACTIONS, fmtSize, lineFor } from './kinds';
import { say } from '../../lib/ask';
import useEscape from '../../lib/useEscape';
import { IconEdit, IconTrash, IconReply, IconForward, IconFile, IconSmile, IconTick, IconTicks } from './icons';

const WINDOW_MS = 60 * 60 * 1000;
const TICK = { sent: ['Sent', IconTick], delivered: ['Delivered', IconTicks], read: ['Read', IconTicks] };
const isLate = (at) => Date.now() - new Date(at).getTime() > WINDOW_MS;
const LATE = 'You can do this for 1 hour after sending';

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
// the LAST bubble of a run (`tailEnd`). The actions appear on hover, on keyboard
// focus and on tap. Edit/delete are for my own messages and switch off after an
// hour — the same rule the server enforces — but stay in view, saying why. A deleted message renders as a neutral placeholder; nothing reveals
// the row still exists.
export default function MessageBubble({ msg, mine, grouped, tailEnd = true, showSender, onEdit, onDelete, onReply, onJumpTo, onLeadNavigate, onReact, onForward, myId, tick, readOnly }) {
  const [mediaUrl, setMediaUrl] = useState(null);
  const [lightbox, setLightbox] = useState(false);
  const [picking, setPicking] = useState(false);
  useEscape(() => setLightbox(false), lightbox);
  useEscape(() => setPicking(false), picking);

  useEffect(() => {
    let alive = true;
    // In the read-only peek the viewer isn't a conversation member, so the
    // members-only media endpoint would 403 — don't attempt it there.
    if (!readOnly && ['image', 'voice', 'video'].includes(msg.kind) && !msg.deleted) {
      messageMediaUrl(msg.id).then((u) => { if (alive) setMediaUrl(u); });
    }
    return () => { alive = false; };
  }, [msg.id, msg.kind, msg.deleted, readOnly]);

  const deleted = msg.deleted || msg.kind === 'deleted';
  const acts = !readOnly && !deleted && typeof onReply === 'function';
  const late = isLate(msg.created_at);
  const groups = [...new Set((msg.reactions ?? []).map((r) => r.emoji))].map((emoji) => ({ emoji, by: msg.reactions.filter((r) => r.emoji === emoji) }));
  const [tickLabel, TickIcon] = TICK[tick] ?? [];
  // Asked for on click: a link works for an hour only.
  const openFile = async () => {
    const url = await messageMediaUrl(msg.id);
    if (!url) { say('The file could not be opened. Try again.', true); return; }
    const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' });
    a.click();
  };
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
    <div className={rowClass} data-mid={msg.id} onMouseLeave={() => setPicking(false)}>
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
          <div className={`chat-bubble ${msg.kind === 'text' ? '' : 'has-block'} ${emojiOnly ? 'emoji-only' : ''}`} tabIndex={acts ? 0 : undefined}>
            {msg.forwarded && <span className="chat-forwarded"><IconForward />Forwarded</span>}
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
            {msg.kind === 'video' && (mediaUrl
              ? <video className="chat-img" controls preload="metadata" src={mediaUrl} aria-label={msg.media_meta?.name || 'Video'} />
              : <span style={{ opacity: .6 }}>{readOnly ? lineFor(msg) : 'Loading video…'}</span>)}
            {msg.kind === 'file' && (
              <button type="button" className="chat-file" onClick={openFile} disabled={readOnly} title={readOnly ? undefined : 'Open this file'}>
                <IconFile />
                <span><b>{msg.media_meta?.name || 'File'}</b><small>{[(msg.media_meta?.name || '').split('.').slice(1).pop()?.toUpperCase(), fmtSize(msg.media_meta?.size)].filter(Boolean).join(' · ')}</small></span>
              </button>
            )}
            {['student', 'batch', 'class'].includes(msg.kind) && <RecordCard msg={msg} readOnly={readOnly} />}
            {msg.kind === 'lead' && <LeadChip leadId={msg.shared_lead_id} onNavigate={onLeadNavigate} />}
            {!emojiOnly && (
              <span className="chat-bubble-meta">
                {msg.edited_at && <span className="chat-edited">edited ·</span>}
                <span>{fmtTime(msg.created_at)}</span>
                {TickIcon && <span className={`chat-tick is-${tick}`} role="img" aria-label={tickLabel} title={tickLabel}><TickIcon /></span>}
              </span>
            )}
          </div>
        )}

        {groups.length > 0 && (
          <div className="chat-reactions">
            {groups.map(({ emoji, by }) => (
              <button key={emoji} type="button" className={by.some((r) => r.user_id === myId) ? 'is-mine' : ''} disabled={!acts} title={by.map((r) => r.name).join(', ')}
                aria-label={`${emoji} ${by.map((r) => r.name).join(', ')}`} onClick={() => onReact(msg, emoji)}>{emoji}{by.length > 1 && <span>{by.length}</span>}</button>
            ))}
          </div>
        )}

        {acts && (
          <div className="chat-msg-actions">
            {picking ? REACTIONS.map((emoji) => <button key={emoji} type="button" className="chat-mini-btn" aria-label={`React ${emoji}`} onClick={() => { setPicking(false); onReact(msg, emoji); }}>{emoji}</button>) : (
              <>
                <button type="button" className="chat-mini-btn" title="React" aria-label="React" onClick={() => setPicking(true)}><IconSmile /></button>
                <button type="button" className="chat-mini-btn" title="Reply" aria-label="Reply" onClick={() => onReply(msg)}><IconReply /></button>
                <button type="button" className="chat-mini-btn" title="Forward" aria-label="Forward" onClick={() => onForward(msg)}><IconForward /></button>
                {mine && msg.kind === 'text' && <button type="button" className="chat-mini-btn" title={late ? LATE : 'Edit'} aria-label="Edit" aria-disabled={late} onClick={() => (isLate(msg.created_at) ? say(LATE, true) : onEdit(msg))}><IconEdit /></button>}
                {mine && <button type="button" className="chat-mini-btn" title={late ? LATE : 'Delete'} aria-label="Delete" aria-disabled={late} onClick={() => (isLate(msg.created_at) ? say(LATE, true) : onDelete(msg))}><IconTrash /></button>}
              </>
            )}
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
