// The top bar for trainers: find a student, batch or class, and start the things
// a trainer creates. The sales search, Quick Add and calls are not for them.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, MenuItem } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import { auth } from '../../lib/api';
import { crmApi } from '../../lib/trainerCrmApi';
import { fmtWhen } from '../TrainerKit/util';

const GROUPS = [
  ['students', 'Students', (r) => [r.program_name, r.batch_name || 'No batch', r.phone].filter(Boolean).join(' · '), (r) => `/trainer/students?student=${r.id}`],
  ['batches', 'Batches', (r) => [r.program_name, r.start_date && `starts ${r.start_date.split('-').reverse().join('-')}`, r.status !== 'active' && 'finished'].filter(Boolean).join(' · '), (r) => `/trainer/batches/${r.id}`],
  ['classes', 'Classes', (r) => [r.topics || null, r.batch_name, fmtWhen(r.starts_at)].filter(Boolean).join(' · '), (r) => `/trainer/class/${r.id}`],
];

export function TrainingSearch() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState(null); // { q, data } or { q, error }
  const [at, setAt] = useState(0);
  const box = useRef(null);
  const q = text.trim();

  useEffect(() => {
    if (q.length < 2) return undefined;
    let live = true;
    const t = setTimeout(() => {
      crmApi.search(q)
        .then((r) => { if (live) { setFound({ q, data: r.data }); setAt(0); } })
        .catch((e) => { if (live) setFound({ q, error: e.message }); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  useEffect(() => {
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);

  const now = found?.q === q ? found : null;
  const hits = now?.data ? GROUPS.flatMap(([key, , , to]) => now.data[key].map((r) => ({ key, r, to: to(r) }))) : [];
  const go = (hit) => { setOpen(false); setText(''); navigate(hit.to); };
  const onKey = (e) => {
    if (e.key === 'Escape') setOpen(false);
    if (!hits.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((at + 1) % hits.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt((at - 1 + hits.length) % hits.length); }
    if (e.key === 'Enter') go(hits[at]);
  };

  return (
    <div className="header-search-wrapper" ref={box} style={{ position: 'relative' }}>
      <div className="search-input-wrapper-header">
        <input type="search" className="search-input" role="combobox" aria-label="Search students, batches and classes" aria-expanded={open && q.length > 1} aria-controls="training-search"
          placeholder="Search students, batches and classes" value={text} onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
        <SearchIcon className="search-icon" sx={{ fontSize: 20 }} />
      </div>
      {open && q.length > 1 && (
        <div className="ts-pop" id="training-search" role="listbox" aria-label="Search results">
          {!now && <div className="ts-note">Searching…</div>}
          {now?.error && <div className="ts-note">{now.error}</div>}
          {now?.data && !hits.length && <div className="ts-note">No student, batch or class matches “{q}”.</div>}
          {now?.data && GROUPS.map(([key, label, line]) => now.data[key].length > 0 && (
            <div key={key}>
              <div className="ts-head">{label}</div>
              {now.data[key].map((r) => {
                const i = hits.findIndex((h) => h.key === key && h.r === r);
                return (
                  <button type="button" key={r.id} role="option" aria-selected={i === at} className={`ts-row ${i === at ? 'on' : ''}`} onMouseEnter={() => setAt(i)} onClick={() => go(hits[i])}>
                    <b>{r.name}</b><small>{line(r)}</small>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function TrainingCreate() {
  const navigate = useNavigate();
  const [at, setAt] = useState(null);
  const items = [
    ['Schedule a class', '/trainer/calendar?new=1'],
    ...(auth.getUser()?.role === 'trainer' ? [] : [['New batch', '/trainer/batches?new=1']]),
    ['New homework, test or project', '/trainer/assignments?new=1'],
  ];
  return (
    <>
      <button type="button" className="header-btn ts-create" aria-label="Create" aria-haspopup="menu" onClick={(e) => setAt(e.currentTarget)}><AddIcon sx={{ fontSize: 20 }} /><span>Create</span></button>
      <Menu anchorEl={at} open={!!at} onClose={() => setAt(null)}>
        {items.map(([label, to]) => <MenuItem key={to} dense onClick={() => { setAt(null); navigate(to); }}>{label}</MenuItem>)}
      </Menu>
    </>
  );
}
