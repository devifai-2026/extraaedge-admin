import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import { uploadChatFile } from './upload';
import Avatar from './Avatar';
import { IconSend, IconPaperclip, IconMic, IconLead, IconClose, IconEdit, IconSmile, IconReply } from './icons';

// Lazy so the (sizeable) emoji dataset is only fetched when the picker opens.
const EmojiPicker = lazy(() => import('emoji-picker-react'));

// Text + @mention autocomplete + photo attach + voice record + share-lead.
// Edit mode reuses the same box (the parent passes `editing`). Enter sends;
// Shift+Enter is a newline.
export default function Composer({ conversation, editing, replying, onCancelEdit, onCancelReply, onSent, onEdited, onShareLead }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [mention, setMention] = useState(null); // { query, options, index, start }
  const [recording, setRecording] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const taRef = useRef(null);
  const fileRef = useRef(null);
  const recRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    if (editing) { setText(editing.body || ''); taRef.current?.focus(); }
  }, [editing]);

  useEffect(() => { if (replying) taRef.current?.focus(); }, [replying]);

  // A one-line snippet for the reply banner / preview.
  const replySnippet = (m) => {
    if (!m) return '';
    if (m.kind === 'image') return '📷 Photo';
    if (m.kind === 'voice') return '🎤 Voice message';
    if (m.kind === 'lead') return '👤 Shared lead';
    return (m.body || '').slice(0, 120);
  };

  const resize = () => {
    const el = taRef.current; if (!el) return;
    el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  // @mention: detect "@word" immediately left of the caret, fetch people.
  const onChange = (e) => {
    const val = e.target.value;
    setText(val);
    resize();
    const caret = e.target.selectionStart;
    const upto = val.slice(0, caret);
    const m = upto.match(/@([\w .]*)$/);
    if (m && conversation.kind === 'group') {
      const query = m[1];
      chatApi.people({ q: query, limit: 8 }).then((res) => {
        setMention({ query, options: (res?.data ?? res ?? []), index: 0, start: caret - m[0].length });
      }).catch(() => {});
    } else {
      setMention(null);
    }
  };

  const insertEmoji = (emoji) => {
    const el = taRef.current;
    const caret = el ? el.selectionStart : text.length;
    const next = text.slice(0, caret) + emoji + text.slice(caret);
    setText(next);
    requestAnimationFrame(() => {
      if (el) { el.focus(); const pos = caret + emoji.length; el.setSelectionRange(pos, pos); }
      resize();
    });
  };

  // Close the emoji popover on outside click / Escape.
  useEffect(() => {
    if (!showEmoji) return undefined;
    const onDoc = (e) => { if (!e.target.closest?.('.chat-emoji-pop') && !e.target.closest?.('.chat-emoji-btn')) setShowEmoji(false); };
    const onEsc = (e) => { if (e.key === 'Escape') setShowEmoji(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onEsc);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onEsc); };
  }, [showEmoji]);

  const pickMention = (u) => {
    const before = text.slice(0, mention.start);
    const after = text.slice(taRef.current.selectionStart);
    const next = `${before}@${u.name} ${after}`;
    setText(next);
    setMention(null);
    requestAnimationFrame(() => { taRef.current?.focus(); resize(); });
  };

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      if (editing) {
        const res = await chatApi.editMessage(editing.id, body);
        onEdited(res?.data ?? res);
      } else {
        const payload = { kind: 'text', body };
        if (replying?.id) payload.reply_to_id = replying.id;
        const res = await chatApi.send(conversation.id, payload);
        onSent(res?.data ?? res);
      }
      setText(''); resize();
    } finally { setBusy(false); }
  };

  const onKeyDown = (e) => {
    if (mention && mention.options.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMention((m) => ({ ...m, index: (m.index + 1) % m.options.length })); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMention((m) => ({ ...m, index: (m.index - 1 + m.options.length) % m.options.length })); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(mention.options[mention.index]); return; }
      if (e.key === 'Escape') { setMention(null); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const attach = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { window.alert('Please choose an image'); return; }
    setBusy(true);
    try {
      const { r2_key, meta } = await uploadChatFile(file, 'chat_media');
      const res = await chatApi.send(conversation.id, { kind: 'image', media_r2_key: r2_key, media_meta: meta });
      onSent(res?.data ?? res);
    } catch { window.alert('Image upload failed'); } finally { setBusy(false); }
  };

  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => { if (ev.data.size) chunksRef.current.push(ev.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: blob.type });
        setBusy(true);
        try {
          const { r2_key, meta } = await uploadChatFile(file, 'chat_voice');
          const res = await chatApi.send(conversation.id, { kind: 'voice', media_r2_key: r2_key, media_meta: meta });
          onSent(res?.data ?? res);
        } catch { window.alert('Voice upload failed'); } finally { setBusy(false); }
      };
      recRef.current = mr; mr.start(); setRecording(true);
    } catch { window.alert('Microphone permission denied'); }
  };
  const stopRec = () => { recRef.current?.stop(); setRecording(false); };

  return (
    <div className="chat-composer">
      {editing && (
        <div className="chat-edit-banner">
          <IconEdit style={{ width: 14, height: 14 }} /> Editing message
          <button type="button" className="chat-mini-btn" onClick={() => { onCancelEdit(); setText(''); }} style={{ marginLeft: 'auto' }}><IconClose /></button>
        </div>
      )}

      {replying && !editing && (
        <div className="chat-reply-banner">
          <IconReply style={{ width: 15, height: 15, flex: '0 0 auto', color: 'var(--c-accent)' }} />
          <div className="chat-reply-banner-body">
            <div className="chat-reply-who">Replying to {replying.sender_name || (replying.sender_id ? 'message' : 'you')}</div>
            <div className="chat-reply-snip">{replySnippet(replying)}</div>
          </div>
          <button type="button" className="chat-mini-btn" onClick={onCancelReply} style={{ marginLeft: 'auto', flex: '0 0 auto' }}><IconClose /></button>
        </div>
      )}

      {mention && mention.options.length > 0 && (
        <div className="chat-mention-pop">
          {mention.options.map((u, i) => (
            <div key={u.id} className={`chat-mention-item ${i === mention.index ? 'active' : ''}`} onMouseDown={(e) => { e.preventDefault(); pickMention(u); }}>
              <Avatar name={u.name} r2Key={u.avatar_r2_key} size="sm" />
              <div style={{ minWidth: 0 }}>
                <div className="chat-li-name" style={{ fontSize: 13 }}>{u.name}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {recording ? (
        <div className="chat-composer-row">
          <div className="chat-recording"><span className="chat-rec-dot" /> Recording… tap stop to send</div>
          <button type="button" className="chat-send" onClick={stopRec} style={{ background: 'var(--error)' }} title="Stop & send"><IconSend /></button>
        </div>
      ) : (
        <div className="chat-composer-row">
          <button type="button" className="chat-icon-btn chat-attach" title="Photo" disabled={busy} onClick={() => fileRef.current?.click()}><IconPaperclip /></button>
          <button type="button" className="chat-icon-btn chat-attach" title="Share a lead" disabled={busy} onClick={onShareLead}><IconLead /></button>
          <button type="button" className="chat-icon-btn chat-attach" title="Voice message" disabled={busy} onClick={startRec}><IconMic /></button>
          <button type="button" className={`chat-icon-btn chat-attach chat-emoji-btn ${showEmoji ? 'active' : ''}`} title="Emoji" disabled={busy} onClick={() => setShowEmoji((v) => !v)}><IconSmile /></button>
          <textarea
            ref={taRef}
            rows={1}
            placeholder={editing ? 'Edit your message…' : 'Type a message…'}
            value={text}
            onChange={onChange}
            onKeyDown={onKeyDown}
          />
          <button type="button" className="chat-send" disabled={busy || !text.trim()} onClick={send} title="Send"><IconSend /></button>
        </div>
      )}

      {showEmoji && (
        <div className="chat-emoji-pop">
          <Suspense fallback={<div className="chat-emoji-loading">Loading…</div>}>
            <EmojiPicker
              onEmojiClick={(ev) => insertEmoji(ev.emoji)}
              lazyLoadEmojis
              searchDisabled={false}
              skinTonesDisabled
              previewConfig={{ showPreview: false }}
              width={320}
              height={380}
            />
          </Suspense>
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={attach} />
    </div>
  );
}
