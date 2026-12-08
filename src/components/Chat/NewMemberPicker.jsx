import { useEffect, useState } from 'react';
import { chatApi } from '../../lib/endpoints';
import Avatar from './Avatar';
import { IconClose, IconSearch } from './icons';

// Pick a person to add to a group, excluding current members.
export default function NewMemberPicker({ existing, onClose, onAdd }) {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState([]);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      chatApi.people({ q, limit: 25 }).then((res) => {
        if (alive) setPeople((res?.data ?? res ?? []).filter((u) => !existing.includes(u.id)));
      }).catch(() => {});
    }, 180);
    return () => { alive = false; clearTimeout(t); };
  }, [q, existing]);

  return (
    <div className="chat-groupinfo" style={{ zIndex: 8 }}>
      <div className="chat-head">
        <span className="chat-title">Add member</span>
        <div className="chat-head-actions"><button type="button" className="chat-icon-btn" onClick={onClose}><IconClose /></button></div>
      </div>
      <div className="chat-search">
        <IconSearch style={{ width: 16, height: 16, color: 'var(--text-muted)', alignSelf: 'center' }} />
        <input placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <div className="chat-list" style={{ flex: 1 }}>
        {people.map((u) => (
          <div key={u.id} className="chat-list-item" onClick={() => onAdd(u.id)} role="button" tabIndex={0}>
            <Avatar name={u.name} r2Key={u.avatar_r2_key} size="md" />
            <div className="chat-li-main">
              <div className="chat-li-name">{u.name}</div>
              <div className="chat-li-preview">{u.role?.replace(/_/g, ' ')}</div>
            </div>
          </div>
        ))}
        {people.length === 0 && <div className="chat-empty" style={{ minHeight: 120 }}>No one to add</div>}
      </div>
    </div>
  );
}
