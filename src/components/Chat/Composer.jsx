import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import { uploadChatFile } from './upload';
import Avatar from './Avatar';
import useEscape from '../../lib/useEscape';
import { getDraft, setDraft } from './drafts';
import { ACCEPT, lineFor, readFile, sharesFor } from './kinds';
import { say } from '../../lib/ask';
import { IconSend, IconPaperclip, IconMic, IconLead, IconClose, IconEdit, IconSmile, IconReply } from './icons';

// Lazy so the (sizeable) emoji dataset is only fetched when the picker opens.
const EmojiPicker = lazy(() => import('emoji-picker-react'));

// Text + @mention autocomplete + files + voice record + share a lead or student.
// Edit mode reuses the same box (the parent passes `editing`). Enter sends;
// Shift+Enter is a newline. The parent keys this by conversation, so each chat
// gets its own box; unsent text is kept in ./drafts.
export default function Composer({ conversation, editing, replying, onCancelEdit, onCancelReply, onSent, onEdited, onShare }) {
  const [text, setText] = useState(() => getDraft(conversation.id));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState('');
  const shares = sharesFor();
  const [mention, setMention] = useState(null); // { query, options, index, start }
  const [recording, setRecording] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const taRef = useRef(null);
  const fileRef = useRef(null);
  const recRef = useRef(null);
  const chunksRef = useRef([]);

  // Every change by the user goes through here. Text being edited belongs to a
  // sent message, so it never becomes the draft.
  const write = (val) => { setText(val); if (!editing) setDraft(conversation.id, val); };

  useEffect(() => {
    if (editing) { setText(editing.body || ''); taRef.current?.focus(); } else setText(getDraft(conversation.id));
  }, [editing, conversation.id]);

  // Leaving the chat drops a recording in progress and frees the microphone.
  useEffect(() => () => {
    const mr = recRef.current;
    if (!mr || mr.state === 'inactive') return;
    mr.onstop = () => mr.stream.getTracks().forEach((t) => t.stop());
    mr.stop();
  }, []);

  useEffect(() => { if (replying) taRef.current?.focus(); }, [replying]);

  const resize = () => {
    const el = taRef.current; if (!el) return;
    el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  // @mention: detect "@word" immediately left of the caret, fetch people.
  const onChange = (e) => {
    const val = e.target.value;
    write(val);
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
    write(next);
    requestAnimationFrame(() => {
      if (el) { el.focus(); const pos = caret + emoji.length; el.setSelectionRange(pos, pos); }
      resize();
    });
  };

  useEscape(() => setShowEmoji(false), showEmoji);
  useEscape(() => setMention(null), !!mention?.options.length);
  useEscape(onCancelEdit, !!editing);

  // Close the emoji popover on outside click.
  useEffect(() => {
    if (!showEmoji) return undefined;
    const onDoc = (e) => { if (!e.target.closest?.('.chat-emoji-pop') && !e.target.closest?.('.chat-emoji-btn')) setShowEmoji(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [showEmoji]);

  const pickMention = (u) => {
    const before = text.slice(0, mention.start);
    const after = text.slice(taRef.current.selectionStart);
    const next = `${before}@${u.name} ${after}`;
    write(next);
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
        if (getDraft(conversation.id).trim() === body) setDraft(conversation.id, '');
        setText('');
        onSent(res?.data ?? res);
      }
      requestAnimationFrame(resize);
    } catch (e) { say(e.message || 'Not sent. Try again.', true); } finally { setBusy(false); }
  };

  const onKeyDown = (e) => {
    if (mention && mention.options.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMention((m) => ({ ...m, index: (m.index + 1) % m.options.length })); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMention((m) => ({ ...m, index: (m.index - 1 + m.options.length) % m.options.length })); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(mention.options[mention.index]); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const attach = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const read = readFile(file);
    if (read.error) { say(read.error, true); return; }
    setBusy(true);
    setUploading(file.name);
    try {
      const { r2_key, meta } = await uploadChatFile(read.file, 'chat_media');
      const res = await chatApi.send(conversation.id, { kind: read.kind, media_r2_key: r2_key, media_meta: meta });
      onSent(res?.data ?? res);
    } catch (err) { say(`${file.name} was not sent. ${err.message || 'Try again.'}`, true); } finally { setBusy(false); setUploading(''); }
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
        } catch { say('The voice message was not sent. Try again.', true); } finally { setBusy(false); }
      };
      recRef.current = mr; mr.start(); setRecording(true);
    } catch { say('The microphone is blocked. Allow it in your browser settings, then try again.', true); }
  };
  const stopRec = () => { recRef.current?.stop(); setRecording(false); };

  return (
    <div className="chat-composer">
      {editing && (
        <div className="chat-edit-banner">
          <IconEdit style={{ width: 14, height: 14 }} /> Editing message
          <button type="button" className="chat-mini-btn" onClick={onCancelEdit} style={{ marginLeft: 'auto' }}><IconClose /></button>
        </div>
      )}

      {replying && !editing && (
        <div className="chat-reply-banner">
          <IconReply style={{ width: 15, height: 15, flex: '0 0 auto', color: 'var(--c-accent)' }} />
          <div className="chat-reply-banner-body">
            <div className="chat-reply-who">Replying to {replying.sender_name || (replying.sender_id ? 'message' : 'you')}</div>
            <div className="chat-reply-snip">{lineFor(replying)}</div>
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

      {uploading && <div className="chat-uploading" role="status">Sending {uploading}…</div>}

      {recording ? (
        <div className="chat-composer-row">
          <div className="chat-recording"><span className="chat-rec-dot" /> Recording… tap stop to send</div>
          <button type="button" className="chat-send" onClick={stopRec} style={{ background: 'var(--error)' }} title="Stop & send"><IconSend /></button>
        </div>
      ) : (
        <div className="chat-composer-row">
          <button type="button" className="chat-icon-btn chat-attach" title="Photo, video or file (up to 25 MB)" aria-label="Attach a photo, video or file" disabled={busy} onClick={() => fileRef.current?.click()}><IconPaperclip /></button>
          {shares.length > 0 && <button type="button" className="chat-icon-btn chat-attach" title={shares[0] === 'leads' ? 'Share a lead' : 'Share a student'} aria-label={shares[0] === 'leads' ? 'Share a lead' : 'Share a student'} disabled={busy} onClick={onShare}><IconLead /></button>}
          <button type="button" className="chat-icon-btn chat-attach" title="Voice message" aria-label="Record a voice message" disabled={busy} onClick={startRec}><IconMic /></button>
          <button type="button" className={`chat-icon-btn chat-attach chat-emoji-btn ${showEmoji ? 'active' : ''}`} title="Emoji" aria-label="Emoji" disabled={busy} onClick={() => setShowEmoji((v) => !v)}><IconSmile /></button>
          <textarea
            ref={taRef}
            rows={1}
            aria-label="Message"
            placeholder={editing ? 'Edit your message…' : 'Type a message…'}
            value={text}
            onChange={onChange}
            onKeyDown={onKeyDown}
          />
          <button type="button" className="chat-send" disabled={busy || !text.trim()} onClick={send} title="Send" aria-label="Send"><IconSend /></button>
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

      <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={attach} />
    </div>
  );
}
