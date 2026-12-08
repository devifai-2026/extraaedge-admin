import { useEffect, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import Avatar from './Avatar';
import { IconClose, IconSearch, IconUsers, IconCheck } from './icons';

// Start a DM (pick one person) or create a group (name + pick several). Mounts
// as a small centered modal over the shell's backdrop.
export default function NewChatDialog({ onClose, onCreated }) {
  const [mode, setMode] = useState('dm'); // 'dm' | 'group'
  const [q, setQ] = useState('');
  const [people, setPeople] = useState([]);
  const [picked, setPicked] = useState([]); // group selections
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      chatApi.people({ q, limit: 25 }).then((res) => { if (alive) setPeople(res?.data ?? res ?? []); }).catch(() => {});
    }, 180);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);

  const toggle = (u) => setPicked((p) => (p.find((x) => x.id === u.id) ? p.filter((x) => x.id !== u.id) : [...p, u]));

  const startDm = async (u) => {
    setBusy(true);
    try {
      const res = await chatApi.start({ kind: 'dm', user_id: u.id });
      onCreated((res?.data ?? res).id);
    } finally { setBusy(false); }
  };

  const createGroup = async () => {
    if (!name.trim() || picked.length === 0) return;
    setBusy(true);
    try {
      const res = await chatApi.start({ kind: 'group', name: name.trim(), description: desc.trim() || undefined, member_ids: picked.map((p) => p.id) });
      onCreated((res?.data ?? res).id);
    } finally { setBusy(false); }
  };

  return (
    <div className="chat-groupinfo" style={{ zIndex: 7 }}>
      <div className="chat-head">
        <span className="chat-title">{mode === 'dm' ? 'New chat' : 'New group'}</span>
        <div className="chat-head-actions">
          <button type="button" className="chat-icon-btn" onClick={onClose}><IconClose /></button>
        </div>
      </div>

      <div className="chat-gi-section" style={{ display: 'flex', gap: 8 }}>
        <button type="button" className={`chat-text-btn ${mode === 'dm' ? '' : 'chat-muted'}`} style={{ opacity: mode === 'dm' ? 1 : 0.5 }} onClick={() => setMode('dm')}>Direct message</button>
        <button type="button" className={`chat-text-btn ${mode === 'group' ? '' : ''}`} style={{ opacity: mode === 'group' ? 1 : 0.5 }} onClick={() => setMode('group')}><IconUsers style={{ width: 14, height: 14, verticalAlign: '-2px', marginRight: 4 }} />Group</button>
      </div>

      {mode === 'group' && (
        <div className="chat-gi-section">
          <input className="chat-gi-input" placeholder="Group name" value={name} onChange={(e) => setName(e.target.value)}
            style={{ width: '100%', height: 38, borderRadius: 10, border: '1px solid var(--border-grey)', padding: '0 12px', marginBottom: 8 }} />
          <input className="chat-gi-input" placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)}
            style={{ width: '100%', height: 38, borderRadius: 10, border: '1px solid var(--border-grey)', padding: '0 12px' }} />
          {picked.length > 0 && <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>{picked.length} selected</div>}
        </div>
      )}

      <div className="chat-search">
        <IconSearch style={{ width: 16, height: 16, color: 'var(--text-muted)', alignSelf: 'center' }} />
        <input placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="chat-list" style={{ flex: 1 }}>
        {people.map((u) => {
          const sel = picked.find((x) => x.id === u.id);
          return (
            <div key={u.id} className="chat-list-item" onClick={() => (mode === 'dm' ? startDm(u) : toggle(u))} role="button" tabIndex={0} aria-disabled={busy}>
              <Avatar name={u.name} r2Key={u.avatar_r2_key} size="md" />
              <div className="chat-li-main">
                <div className="chat-li-name">{u.name}</div>
                <div className="chat-li-preview">{u.role?.replace(/_/g, ' ')}</div>
              </div>
              {mode === 'group' && sel && <span className="chat-li-unread" style={{ background: 'var(--c-accent)' }}><IconCheck style={{ width: 12, height: 12 }} /></span>}
            </div>
          );
        })}
        {people.length === 0 && <div className="chat-empty" style={{ minHeight: 120 }}>No people found</div>}
      </div>

      {mode === 'group' && (
        <div className="chat-composer">
          <button type="button" className="chat-new-btn" style={{ width: '100%', borderRadius: 12, height: 42, fontWeight: 700 }}
            disabled={busy || !name.trim() || picked.length === 0} onClick={createGroup}>
            Create group
          </button>
        </div>
      )}
    </div>
  );
}
