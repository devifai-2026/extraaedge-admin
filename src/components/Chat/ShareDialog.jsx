import { useEffect, useState } from 'react';
import { chatApi, leadsApi } from '../../lib/endpoints';
import { fmtWhen } from '../TrainerKit/util';
import useEscape from '../../lib/useEscape';
import { colorFor, initials } from './chatMedia';
import { sharesFor } from './kinds';
import { IconClose, IconSearch } from './icons';

const TABS = {
  leads: { label: 'Leads', one: 'lead', line: (r) => [r.stage_name, r.phone] },
  students: { label: 'Students', one: 'student', line: (r) => [r.program_name, r.batch_name || 'No batch', r.phone] },
  batches: { label: 'Batches', one: 'batch', line: (r) => [r.program_name, r.start_date && `starts ${r.start_date.split('-').reverse().join('-')}`] },
  classes: { label: 'Classes', one: 'class', line: (r) => [r.topics, r.batch_name, fmtWhen(r.starts_at)] },
};

// Pick a lead, student, batch or class to share. Which of them, and which rows,
// depend on what this person can already open.
export default function ShareDialog({ onClose, onShare }) {
  const tabs = sharesFor();
  const [tab, setTab] = useState(tabs[0]);
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null); // { key, rows } | { key, error }
  const [tries, setTries] = useState(0);
  useEscape(onClose);
  const text = q.trim();
  const source = tab === 'leads' ? 'leads' : 'training'; // one answer fills the three training tabs
  const key = `${source}:${text}:${tries}`;

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      (source === 'leads' ? leadsApi.list({ q: text || undefined, limit: 20 }) : chatApi.shareable(text))
        .then((r) => { if (live) setFound({ key, rows: source === 'leads' ? { leads: r?.data ?? [] } : r.data }); })
        .catch((e) => { if (live) setFound({ key, error: e.message }); });
    }, text ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [key, source, text]);

  const now = found?.key === key ? found : null;
  const rows = now?.rows?.[tab];
  const { one, line, label } = TABS[tab];
  return (
    <div className="chat-groupinfo" style={{ zIndex: 7 }} role="dialog" aria-label="Share">
      <div className="chat-head">
        <span className="chat-title">Share a {tabs.map((t) => TABS[t].one).join(', ').replace(/, ([^,]*)$/, ' or $1')}</span>
        <div className="chat-head-actions"><button type="button" className="chat-icon-btn" aria-label="Close" onClick={onClose}><IconClose /></button></div>
      </div>
      {tabs.length > 1 && (
        <div className="chat-tabs" role="tablist">
          {tabs.map((t) => <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{TABS[t].label}</button>)}
        </div>
      )}
      <div className="chat-search">
        <IconSearch style={{ width: 16, height: 16, color: 'var(--text-muted)', alignSelf: 'center' }} />
        <input placeholder={`Search ${label.toLowerCase()}`} aria-label={`Search ${label.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <div className="chat-list" style={{ flex: 1 }}>
        {!now && [0, 1, 2].map((i) => <div key={i} className="chat-skeleton" />)}
        {now?.error && <div className="chat-empty" style={{ minHeight: 120 }}><div>{now.error}<br /><button type="button" className="chat-text-btn" onClick={() => setTries(tries + 1)}>Try again</button></div></div>}
        {rows?.map((r) => (
          <button type="button" key={r.id} className="chat-list-item" onClick={() => onShare(tab === 'leads' ? { kind: 'lead', shared_lead_id: r.id } : { kind: one, shared_ref_id: r.id })}>
            <span className="chat-ava md" style={{ background: colorFor(r.name || '?') }} aria-hidden="true">{initials(r.name)}</span>
            <span className="chat-li-main">
              <span className="chat-li-name">{r.name}</span>
              <span className="chat-li-preview">{line(r).filter(Boolean).join(' · ')}</span>
            </span>
          </button>
        ))}
        {rows?.length === 0 && <div className="chat-empty" style={{ minHeight: 120 }}>{text ? `No ${label.toLowerCase()} match “${text}”.` : `You have no ${label.toLowerCase()} to share.`}</div>}
      </div>
    </div>
  );
}
