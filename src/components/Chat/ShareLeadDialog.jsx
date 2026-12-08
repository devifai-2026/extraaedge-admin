import { useEffect, useState } from 'react';
import { leadsApi } from '../../lib/endpoints';
import { colorFor, initials } from './chatMedia';
import { IconClose, IconSearch } from './icons';

// Pick one of your leads to share into the conversation. Searches the same
// /leads list the user already has access to (server-scoped to their leads).
export default function ShareLeadDialog({ onClose, onShare }) {
  const [q, setQ] = useState('');
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      leadsApi.list({ q: q.trim() || undefined, limit: 20 })
        .then((res) => { if (alive) setLeads((res?.data ?? res ?? [])); })
        .catch(() => {})
        .finally(() => { if (alive) setLoading(false); });
    }, 200);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);

  return (
    <div className="chat-groupinfo" style={{ zIndex: 7 }}>
      <div className="chat-head">
        <span className="chat-title">Share a lead</span>
        <div className="chat-head-actions">
          <button type="button" className="chat-icon-btn" onClick={onClose}><IconClose /></button>
        </div>
      </div>
      <div className="chat-search">
        <IconSearch style={{ width: 16, height: 16, color: 'var(--text-muted)', alignSelf: 'center' }} />
        <input placeholder="Search your leads" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <div className="chat-list" style={{ flex: 1 }}>
        {loading && leads.length === 0 && [0, 1, 2].map((i) => <div key={i} className="chat-skeleton" />)}
        {leads.map((l) => (
          <div key={l.id} className="chat-list-item" onClick={() => onShare(l.id)} role="button" tabIndex={0}>
            <span className="chat-ava md" style={{ background: colorFor(l.name || '?') }}>{initials(l.name)}</span>
            <div className="chat-li-main">
              <div className="chat-li-name">{l.name}</div>
              <div className="chat-li-preview">{[l.stage_name, l.phone].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
        ))}
        {!loading && leads.length === 0 && <div className="chat-empty" style={{ minHeight: 120 }}>No leads found</div>}
      </div>
    </div>
  );
}
