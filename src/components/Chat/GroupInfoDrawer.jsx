import { useState } from 'react';
import { ask } from '../../lib/ask';
import { chatApi } from '../../lib/endpoints';
import { useChat } from './ChatProvider';
import Avatar from './Avatar';
import NewMemberPicker from './NewMemberPicker';
import { IconClose, IconPlus } from './icons';

// Group settings: edit name/description (admins), member list with admin
// badges, add/promote/remove (admins), leave (anyone), and "leave & exit"
// (disband — admins). Slides over the conversation pane.
export default function GroupInfoDrawer({ conversation, onClose, onChanged, onGone }) {
  const { me } = useChat();
  const iAmAdmin = conversation.my_role === 'admin';
  const [name, setName] = useState(conversation.title || '');
  const [desc, setDesc] = useState(conversation.description || '');
  const [editingMeta, setEditingMeta] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);

  const saveMeta = async () => {
    setBusy(true);
    try { await chatApi.update(conversation.id, { name: name.trim(), description: desc.trim() }); setEditingMeta(false); onChanged(); }
    finally { setBusy(false); }
  };
  const promote = async (uid) => { await chatApi.promote(conversation.id, uid); onChanged(); };
  const remove = async (uid) => { if (await ask({ title: 'Remove this member?', yes: 'Remove', danger: true })) { await chatApi.removeMember(conversation.id, uid); onChanged(); } };
  const leave = async () => { if (await ask({ title: 'Leave this group?', yes: 'Leave', danger: true })) { await chatApi.leave(conversation.id); onGone(); } };
  const disband = async () => {
    if (await ask({ title: 'Close this group for everyone?', text: 'All members are removed and the group ends.', yes: 'Close group', danger: true })) {
      await chatApi.disband(conversation.id); onGone();
    }
  };

  return (
    <div className="chat-groupinfo">
      <div className="chat-head">
        <span className="chat-title">Group info</span>
        <div className="chat-head-actions"><button type="button" className="chat-icon-btn" onClick={onClose}><IconClose /></button></div>
      </div>

      <div className="chat-gi-section" style={{ textAlign: 'center' }}>
        <Avatar name={conversation.title} r2Key={conversation.avatar_r2_key} size="lg" />
        {editingMeta ? (
          <div style={{ marginTop: 10 }}>
            <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%', height: 36, borderRadius: 9, border: '1px solid var(--border-grey)', padding: '0 10px', marginBottom: 6 }} />
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} placeholder="Description" style={{ width: '100%', borderRadius: 9, border: '1px solid var(--border-grey)', padding: 10 }} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 6 }}>
              <button type="button" className="chat-text-btn" onClick={() => setEditingMeta(false)}>Cancel</button>
              <button type="button" className="chat-text-btn" disabled={busy || !name.trim()} onClick={saveMeta}>Save</button>
            </div>
          </div>
        ) : (
          <>
            <div style={{ fontWeight: 700, fontSize: 16, marginTop: 8 }}>{conversation.title}</div>
            {conversation.description && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{conversation.description}</div>}
            {iAmAdmin && <button type="button" className="chat-text-btn" onClick={() => setEditingMeta(true)}>Edit name & description</button>}
          </>
        )}
      </div>

      <div className="chat-gi-section" style={{ flex: 1, overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
          <strong style={{ fontSize: 13 }}>{conversation.members.length} members</strong>
          {iAmAdmin && <button type="button" className="chat-new-btn" style={{ marginLeft: 'auto', width: 30, height: 30 }} onClick={() => setShowAdd(true)} title="Add member"><IconPlus /></button>}
        </div>
        {conversation.members.map((m) => (
          <div key={m.user_id} className="chat-gi-member">
            <Avatar name={m.name} r2Key={m.avatar_r2_key} size="md" />
            <div className="chat-gi-id">
              <div className="chat-li-name">{m.name}{m.user_id === me?.id ? ' (you)' : ''}</div>
              <div className="chat-li-preview">{m.email}</div>
            </div>
            <div className="chat-gi-actions">
              {m.role === 'admin' && <span className="chat-pill-admin">Admin</span>}
              {iAmAdmin && m.user_id !== me?.id && m.role !== 'admin' && <button type="button" className="chat-chip-btn" onClick={() => promote(m.user_id)}>Make admin</button>}
              {iAmAdmin && m.user_id !== me?.id && <button type="button" className="chat-chip-btn is-danger" onClick={() => remove(m.user_id)}>Remove</button>}
            </div>
          </div>
        ))}
      </div>

      <div className="chat-gi-section" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <button type="button" className="chat-text-btn chat-danger-btn" onClick={leave}>Leave group</button>
        {iAmAdmin && <button type="button" className="chat-text-btn chat-danger-btn" onClick={disband}>Leave &amp; exit (disband group)</button>}
      </div>

      {showAdd && <NewMemberPicker existing={conversation.members.map((m) => m.user_id)} onClose={() => setShowAdd(false)} onAdd={async (uid) => { await chatApi.addMember(conversation.id, uid); setShowAdd(false); onChanged(); }} />}
    </div>
  );
}
