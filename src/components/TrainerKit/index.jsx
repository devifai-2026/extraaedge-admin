// Building blocks for the Trainer CRM pages. Kept apart from lib/lmsUi.jsx,
// which the student, HR, placement and payroll pages depend on.
import { cloneElement, isValidElement, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, Drawer as MuiDrawer, Menu as MuiMenu, MenuItem } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import ViewColumnIcon from '@mui/icons-material/ViewColumnOutlined';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import { downloadCsv } from '../../lib/exportTable';
import { matchesWords } from '../../lib/matchesWords';
import './kit.css';

export const Toasts = () => {
  const [t, setT] = useState(null);
  useEffect(() => {
    let timer;
    const on = (e) => { setT(e.detail); clearTimeout(timer); timer = setTimeout(() => setT(null), e.detail.bad ? 6500 : 3200); };
    window.addEventListener('tk:toast', on);
    return () => { window.removeEventListener('tk:toast', on); clearTimeout(timer); };
  }, []);
  return t && <div className={`tk-toasts ${t.bad ? 'bad' : ''}`} role={t.bad ? 'alert' : 'status'}>{t.text}</div>;
};

export const Btn = ({ kind = '', size = '', href, children, className = '', ...rest }) => {
  const cls = `tk-btn ${kind} ${size} ${className}`;
  return href
    ? <a className={cls} href={href} target="_blank" rel="noreferrer" {...rest}>{children}</a>
    : <button type="button" className={cls} {...rest}>{children}</button>;
};
export const IconBtn = ({ label, children, ...rest }) => <button type="button" className="tk-icon" aria-label={label} title={label} {...rest}>{children}</button>;
export const Tag = ({ tone = '', children, ...rest }) => <span className={`tk-tag ${tone}`} {...rest}>{children}</span>;
export const Avatar = ({ name, staff }) => (
  <span className={`tk-ava ${staff ? 'staff' : ''}`} aria-hidden="true">{String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
);
// value and mark are 0-100. The mark is where the plan says it should be.
export const Bar = ({ value = 0, mark, label }) => (
  <div className={`tk-bar ${mark != null && value < mark ? 'late' : ''}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}
    aria-label={label} title={mark != null ? `${value}% covered, ${mark}% planned by today` : `${value}%`}>
    <i style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    {mark > 0 && mark < 100 && <b style={{ left: `${mark}%` }} />}
  </div>
);

export const Skeleton = ({ rows = 5 }) => (
  <div className="tk-pad" style={{ display: 'grid', gap: 10 }} aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="tk-skel" style={{ height: 18, width: `${96 - ((i * 17) % 40)}%` }} />)}
  </div>
);
export const Empty = ({ title, text, action }) => <div className="tk-empty"><b>{title}</b>{text}{action && <div>{action}</div>}</div>;
export const Failed = ({ error, retry }) => (
  <div className="tk-empty" role="alert"><b>This could not be loaded</b>{error}{retry && <div><Btn onClick={retry}>Try again</Btn></div>}</div>
);
// Shows loading and errors, then the content. Keeps old data while reloading.
export const Loaded = ({ q, rows, children }) => {
  if (q.data) return children(q.data);
  return q.error ? <Failed error={q.error} retry={q.reload} /> : <Skeleton rows={rows} />;
};

export const Tabs = ({ items, value, onChange, label = 'Sections' }) => (
  <div className="tk-tabs" role="tablist" aria-label={label}>
    {items.map((t) => (
      <button key={t.key} type="button" role="tab" aria-selected={value === t.key} className="tk-tab" onClick={() => onChange(t.key)}>
        {t.label}{t.count > 0 && <> <span className={`tk-count ${t.hot ? 'hot' : ''}`}>{t.count}</span></>}
      </button>
    ))}
  </div>
);

export const Page = ({ title, sub, back, actions, tabs, children }) => {
  const navigate = useNavigate();
  return (
    <div className="tk">
      <header className="tk-head">
        {back && <button type="button" className="tk-crumb" onClick={() => navigate(back.to)}><ChevronLeftIcon sx={{ fontSize: 16 }} />{back.label}</button>}
        <div className="tk-head-row">
          <div style={{ minWidth: 0 }}><h1 className="tk-title">{title}</h1>{sub && <div className="tk-sub">{sub}</div>}</div>
          {actions && <div className="tk-actions">{actions}</div>}
        </div>
        {tabs}
      </header>
      <div className="tk-body">{children}</div>
      <Toasts />
    </div>
  );
};

export const Panel = ({ title, count, hot, end, pad, className = '', children }) => (
  <section className={`tk-panel ${className}`}>
    {title && <div className="tk-panel-h"><h2>{title}</h2>{count > 0 && <span className={`tk-count ${hot ? 'hot' : ''}`}>{count}</span>}{end && <div className="end">{end}</div>}</div>}
    {pad ? <div className="tk-pad">{children}</div> : children}
  </section>
);

export const Stats = ({ items }) => (
  <div className="tk-stats">
    {items.filter(Boolean).map((s) => {
      const C = s.onClick ? 'button' : 'div';
      return <C key={s.label} {...(s.onClick ? { type: 'button', onClick: s.onClick } : {})} className={`tk-stat ${s.bad ? 'bad' : ''}`}><strong>{s.value}</strong><span>{s.label}</span></C>;
    })}
  </div>
);

// `need` marks it as required, `error` is shown under the box in place of the hint.
export const Field = ({ label, hint, need, error, children }) => (
  <label className="tk-field"><span>{label}{need && <em aria-hidden="true"> *</em>}</span>
    {(need || error) && isValidElement(children) ? cloneElement(children, { 'aria-required': need || undefined, 'aria-invalid': error ? true : undefined }) : children}
    {error ? <small className="bad" role="alert">{error}</small> : hint && <small>{hint}</small>}
  </label>
);
export const Input = ({ className = '', ...p }) => <input className={`tk-in ${className}`} {...p} />;
export const Area = (p) => <textarea className="tk-in" rows={3} {...p} />;
export const Select = ({ options, blank, ...p }) => (
  <select className="tk-in" {...p}>
    {blank !== undefined && <option value="">{blank}</option>}
    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);
export const Check = ({ label, ...p }) => <label className="tk-check"><input type="checkbox" {...p} /><span>{label}</span></label>;
export const Seg = ({ items, value, onChange, label }) => (
  <div className="tk-seg" role="group" aria-label={label}>
    {items.map((i) => <button key={i.key} type="button" aria-pressed={value === i.key} className={i.tone} onClick={() => onChange(i.key)}>{i.label}</button>)}
  </div>
);
export const Note = ({ tone = '', children }) => <div className={`tk-note ${tone}`} role={tone === 'bad' ? 'alert' : undefined}>{children}</div>;

export const Drawer = ({ title, sub, onClose, footer, width = 480, busy, children }) => {
  const id = useId();
  return (
    <MuiDrawer anchor="right" open onClose={() => !busy && onClose()} slotProps={{ paper: { role: 'dialog', 'aria-labelledby': id } }}>
      <div className="tk-pop tk-drawer" style={{ '--w': `${width}px` }}>
        <div className="tk-drawer-h">
          <div className="tk-grow"><h2 id={id}>{title}</h2>{sub && <div className="tk-mute">{sub}</div>}</div>
          <IconBtn label="Close" onClick={onClose} disabled={busy}><CloseIcon /></IconBtn>
        </div>
        <div className="tk-drawer-b">{children}</div>
        {footer && <div className="tk-drawer-f">{footer}</div>}
      </div>
    </MuiDrawer>
  );
};

// ask = { title, text, yes, danger, reason: 'label', run(reason) }
// `ask.reason` asks for a text of 5 letters or more; `optional` lets it be empty,
// `match` wants exactly that word.
export const Confirm = ({ ask, onClose, top }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const id = useId();
  const ready = !ask.reason || ask.optional || (ask.match ? reason.trim() === ask.match : reason.trim().length >= 5);
  const go = async () => { setBusy(true); try { await ask.run(reason.trim()); } finally { setBusy(false); onClose(); } };
  return (
    <Dialog open onClose={() => !busy && onClose()} maxWidth="xs" fullWidth aria-labelledby={id} sx={top && { zIndex: top }}>
      <div className="tk-pop tk-dialog">
        <h2 id={id}>{ask.title}</h2>
        {ask.text && <div className="tk-mute">{ask.text}</div>}
        {ask.reason && <div style={{ marginTop: 12 }}><Field label={ask.reason}><Area value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus /></Field></div>}
        <div className="tk-row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn kind={ask.danger ? 'danger' : 'primary'} onClick={go} disabled={busy || !ready}>{ask.yes || 'Yes'}</Btn>
        </div>
      </div>
    </Dialog>
  );
};

export const More = ({ items, label = 'More actions' }) => {
  const [at, setAt] = useState(null);
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <>
      <IconBtn label={label} aria-haspopup="menu" onClick={(e) => { e.stopPropagation(); setAt(e.currentTarget); }}><MoreHorizIcon /></IconBtn>
      <MuiMenu anchorEl={at} open={!!at} onClose={() => setAt(null)} onClick={(e) => e.stopPropagation()}>
        {list.map((i) => <MenuItem key={i.label} dense sx={i.danger ? { color: '#b3261e' } : undefined} onClick={() => { setAt(null); i.onClick(); }}>{i.label}</MenuItem>)}
      </MuiMenu>
    </>
  );
};

const valueOf = (c, r) => (c.value ? c.value(r) : r[c.key]);
const compare = (a, b) => {
  if (a == null || a === '') return b == null || b === '' ? 0 : 1;
  if (b == null || b === '') return -1;
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en', { numeric: true });
};
// 1 … 4 [5] 6 … 12
const pageList = (at, pages) => {
  const near = new Set([0, pages - 1, at - 1, at, at + 1].filter((n) => n >= 0 && n < pages));
  return [...near].sort((a, b) => a - b).flatMap((n, i, l) => (i && n - l[i - 1] === 2 ? [n - 1, n] : i && n - l[i - 1] > 2 ? [`gap${n}`, n] : [n]));
};
// Columns a person has hidden, kept in this browser per table.
const useHidden = (name) => {
  const key = name && `tk-hidden:${name}`;
  const [hidden, setHidden] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } });
  return [hidden, (next) => { setHidden(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private window: lasts until reload */ } }];
};
const ColumnPicker = ({ columns, hidden, onChange }) => {
  const [at, setAt] = useState(null);
  return (
    <>
      <Btn kind="quiet" size="sm" aria-haspopup="menu" onClick={(e) => setAt(e.currentTarget)}><ViewColumnIcon />Columns{hidden.length > 0 && ` (${hidden.length} hidden)`}</Btn>
      <MuiMenu anchorEl={at} open={!!at} onClose={() => setAt(null)}>
        {columns.map((c) => { const on = !hidden.includes(c.key); return <MenuItem key={c.key} dense role="menuitemcheckbox" aria-checked={on} onClick={() => onChange(on ? [...hidden, c.key] : hidden.filter((x) => x !== c.key))}><input type="checkbox" checked={on} readOnly tabIndex={-1} aria-hidden="true" style={{ marginRight: 8 }} />{c.label}</MenuItem>; })}
      </MuiMenu>
    </>
  );
};
// columns: [{ key, label, value?(row) for sort/export, render?(row), align, width, plain }]
// `pin`: the column that stays in view when the table scrolls sideways (the first one).
// `name`: turns on the column chooser; a table with an export has it already.
export const DataTable = ({ columns: every, pin = every[0]?.key, rows, search, filters, tools, onRow, selected, onSelect, empty, exportName, name = exportName, pageSize = 25, sort: first, minWidth = 640, idOf = (r) => r.id }) => {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(first || null);
  const [page, setPage] = useState(0);
  const [off, setOff] = useHidden(name);
  const optional = every.filter((c) => c.label && c.key !== pin);
  const hidden = off.filter((key) => optional.some((c) => c.key === key));
  const columns = every.filter((c) => !hidden.includes(c.key));
  const shown = useMemo(() => {
    let out = q.trim() && search ? rows.filter((r) => matchesWords(search(r), q)) : rows;
    const c = sort && every.find((x) => x.key === sort.key);
    if (c) out = [...out].sort((a, b) => { const x = valueOf(c, a); const y = valueOf(c, b); const n = compare(x, y); return x == null || y == null || x === '' || y === '' ? n : n * (sort.desc ? -1 : 1); });
    return out;
  }, [rows, q, search, sort, every]);
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const at = Math.min(page, pages - 1);
  const view = shown.slice(at * pageSize, at * pageSize + pageSize);
  const ids = shown.map(idOf);
  const all = !!selected && ids.length > 0 && ids.every((i) => selected.has(i));
  const flip = (id) => { const n = new Set(selected); if (n.has(id)) n.delete(id); else n.add(id); onSelect(n); };
  const choose = name && optional.length > 3 && rows.length > 0;
  const bar = search || filters || tools || exportName || choose;
  return (
    <>
      {bar && (
        <div className="tk-tools">
          {search && <Input className="search" type="search" placeholder="Search" aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />}
          {filters}
          <span className="tk-grow" />
          {tools}
          {choose && <ColumnPicker columns={optional} hidden={hidden} onChange={setOff} />}
          {exportName && rows.length > 0 && (
            <Btn kind="quiet" size="sm" onClick={() => downloadCsv(`${exportName}.csv`, every.filter((c) => !c.plain).map((c) => ({ key: c.key, label: c.label, get: (r) => { const v = valueOf(c, r); return typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v; } })), shown)}><DownloadIcon />Export</Btn>
          )}
        </div>
      )}
      {!shown.length ? (rows.length && q ? <Empty title="Nothing matches" text="Try another word." /> : empty || <Empty title="Nothing here yet" />) : (
        <div className="tk-tablewrap">
          <table className="tk-table" style={{ minWidth }}>
            <thead><tr>
              {selected && <th style={{ width: 36 }}><input type="checkbox" aria-label="Select all" checked={all} onChange={() => onSelect(all ? new Set() : new Set(ids))} /></th>}
              {columns.map((c) => (
                <th key={c.key} className={`${c.align || ''} ${c.key === pin ? 'pin' : ''}`} style={{ width: c.width }} aria-sort={sort?.key === c.key ? (sort.desc ? 'descending' : 'ascending') : undefined}>
                  {c.plain ? c.label : (
                    <button type="button" onClick={() => setSort((s) => ({ key: c.key, desc: s?.key === c.key ? !s.desc : false }))}>
                      {c.label}{sort?.key === c.key && (sort.desc ? <ArrowDownwardIcon /> : <ArrowUpwardIcon />)}
                    </button>
                  )}
                </th>
              ))}
            </tr></thead>
            <tbody>
              {view.map((r) => {
                const id = idOf(r);
                return (
                  <tr key={id} className={`${onRow ? 'click' : ''} ${selected?.has(id) ? 'sel' : ''}`} onClick={onRow && !window.getSelection()?.toString() ? () => onRow(r) : undefined}>
                    {selected && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.name || 'row'}`} checked={selected.has(id)} onChange={() => flip(id)} /></td>}
                    {columns.map((c) => <td key={c.key} className={`${c.align || ''} ${c.key === pin ? 'pin' : ''}`}>{c.render ? c.render(r) : (r[c.key] ?? '—')}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > pageSize && (
        <div className="tk-foot">
          {at * pageSize + 1} to {Math.min(shown.length, (at + 1) * pageSize)} of {shown.length}<span className="tk-grow" />
          <IconBtn label="Previous page" disabled={!at} onClick={() => setPage(at - 1)}><ChevronLeftIcon /></IconBtn>
          {pageList(at, pages).map((n) => (typeof n === 'string' ? <span key={n} aria-hidden="true">…</span>
            : <button key={n} type="button" className="tk-page" aria-label={`Page ${n + 1}`} aria-current={n === at ? 'page' : undefined} onClick={() => setPage(n)}>{n + 1}</button>))}
          <IconBtn label="Next page" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}><ChevronRightIcon /></IconBtn>
        </div>
      )}
    </>
  );
};

export const FileDrop = ({ accept, onFile, busy, title, hint }) => {
  const [over, setOver] = useState(false);
  const ref = useRef(null);
  return (
    <>
      <button type="button" className={`tk-drop ${over ? 'over' : ''}`} disabled={busy} onClick={() => ref.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files[0] && !busy) onFile(e.dataTransfer.files[0]); }}>
        <b>{title}</b>{hint}
      </button>
      <input ref={ref} type="file" accept={accept} hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onFile(f); }} />
    </>
  );
};
