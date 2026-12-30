// The batch channel. Staff and students use this same screen; `api` differs.
import { useEffect, useRef, useState } from 'react';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFileOutlined';
import { Avatar, Btn, Empty, IconBtn, Loaded, More, Tag } from '../../components/TrainerKit';
import { fmtAgo, toast, uploadFile, useAction, useLoad } from '../../components/TrainerKit/util';
import useConfirm from './useConfirm';

const MAX = 25 * 1024 * 1024;

// Names typed with @ are kept by id, so a renamed or repeated name still works.
function Composer({ members, placeholder, onSend, upload, auto }) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [named, setNamed] = useState([]);
  const [find, setFind] = useState(null);
  const [pct, setPct] = useState(null);
  const [busy, run] = useAction();
  const file = useRef(null); const box = useRef(null);
  const match = find === null ? [] : members.filter((m) => m.name.toLowerCase().includes(find.toLowerCase())).slice(0, 7);
  const change = (e) => {
    setText(e.target.value);
    const m = e.target.value.slice(0, e.target.selectionStart).match(/(?:^|\s)@([^\s@]{0,30})$/);
    setFind(m ? m[1] : null);
  };
  const pick = (m) => {
    const at = box.current.selectionStart; const before = text.slice(0, at).replace(/@[^\s@]*$/, `@${m.name} `);
    setText(before + text.slice(at)); setNamed((n) => [...n, m]); setFind(null); box.current.focus();
  };
  const attach = (list) => run(async () => {
    for (const f of list) {
      if (f.size > MAX) throw new Error(`${f.name} is larger than 25 MB`);
      setPct(0);
      const done = await upload(f, setPct);
      setFiles((s) => [...s, done]);
    }
  }).finally(() => setPct(null));
  const send = () => run(() => onSend({ body: text.trim(), attachments: files, mentions: [...new Set(named.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id))] }))
    .then((r) => { if (r) { setText(''); setFiles([]); setNamed([]); } });
  return (
    <div style={{ position: 'relative' }}>
      <textarea ref={box} className="tk-in" rows={auto ? 1 : 2} value={text} placeholder={placeholder} aria-label={placeholder} maxLength={8000} onChange={change}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setFind(null);
          if (e.key === 'Enter' && match.length) { e.preventDefault(); pick(match[0]); } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && (text.trim() || files.length)) send();
        }} />
      {match.length > 0 && <div className="tk-menu">{match.map((m, i) => <button key={m.id} type="button" className={i ? '' : 'on'} onMouseDown={(e) => { e.preventDefault(); pick(m); }}><b>{m.name}</b><span className="tk-mute">{m.kind === 'staff' ? 'Trainer' : 'Student'}</span></button>)}</div>}
      <div className="tk-row wrap" style={{ marginTop: 6 }}>
        <IconBtn label="Attach files" disabled={busy} onClick={() => file.current.click()}><AttachFileIcon /></IconBtn>
        <input ref={file} type="file" multiple hidden onChange={(e) => { const l = [...e.target.files]; e.target.value = ''; attach(l); }} />
        {files.map((f) => <button key={f.r2_key} type="button" className="tk-file" title="Remove" onClick={() => setFiles((s) => s.filter((x) => x !== f))}><span className="tk-cut">{f.name}</span> ×</button>)}
        {pct !== null && <span className="tk-mute tk-small">Uploading {pct}%</span>}
        <span className="tk-grow" />
        <Btn kind="primary" size="sm" disabled={busy || (!text.trim() && !files.length)} onClick={send}>{auto ? 'Reply' : 'Post'}</Btn>
      </div>
    </div>
  );
}

// Only names of people in this batch are highlighted.
const Body = ({ text, members }) => {
  const names = members.map((m) => m.name).filter(Boolean).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(https?://[^\\s<]+${names.length ? `|@(?:${names.join('|')})` : ''})`, 'g');
  return <p>{text.split(re).map((s, i) => (i % 2 === 0 ? s : s[0] === '@' ? <span key={i} className="tk-at">{s}</span> : <a key={i} href={s} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>{s}</a>))}</p>;
};

function Message({ p, members, api, actions, staff }) {
  const open = (n) => api.file(p.id, n).then((r) => window.open((r?.data ?? r).url, '_blank', 'noopener')).catch((e) => toast(e.message, true));
  return (
    <div className="tk-row" style={{ alignItems: 'flex-start' }}>
      <Avatar name={p.author_name} staff={p.is_staff} />
      <div className="tk-grow">
        <div className="tk-row wrap"><b>{p.author_name}</b>{p.is_staff && <Tag>Trainer</Tag>}<span className="tk-faint tk-small">{fmtAgo(p.created_at)}{p.updated_at && new Date(p.updated_at) - new Date(p.created_at) > 60000 && !p.pinned_at ? ', edited' : ''}</span>{p.pinned_at && <Tag tone="info">Pinned</Tag>}</div>
        {p.body && <Body text={p.body} members={members} />}
        {p.attachments?.length > 0 && <div className="tk-row wrap" style={{ marginTop: 6 }}>{p.attachments.map((f) => <button key={f.n} type="button" className="tk-file" onClick={() => open(f.n)}><InsertDriveFileIcon /><span className="tk-cut">{f.name}</span></button>)}</div>}
      </div>
      {actions && <More label={staff ? 'Message actions' : 'Your message'} items={actions} />}
    </div>
  );
}

export default function Posts({ batchId, api, staff, readOnly, onSocketEvent, upload }) {
  const q = useLoad(() => api.list(batchId), [batchId]);
  const members = useLoad(() => api.members(batchId), [batchId]);
  const [older, setOlder] = useState([]);
  const [next, setNext] = useState(undefined);
  const [edit, setEdit] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [confirm, ask] = useConfirm();
  const [busy, run] = useAction();
  const people = members.data || [];
  const { reload } = q;
  useEffect(() => onSocketEvent?.('lms:batch-post', (e) => { if (e.batch_id === batchId) reload(); }), [batchId, onSocketEvent, reload]);
  const refresh = () => { setOlder([]); setNext(undefined); reload(); };
  const more = (before) => run(() => api.list(batchId, before)).then((r) => { if (r) { setOlder((s) => [...s, ...r.data.posts]); setNext(r.data.next); } });
  const send = (parent) => (body) => api.create(batchId, { ...body, ...(parent ? { parent_id: parent } : {}) }).then((r) => { refresh(); return r; });
  const put = upload || ((f, onPct) => uploadFile(f, 'material', { onPct }));
  const actionsFor = (p) => {
    const list = [
      staff && !p.parent_id && { label: p.pinned_at ? 'Unpin' : 'Pin to top', onClick: () => run(() => api.pin(p.id, !p.pinned_at)).then(refresh) },
      p.mine && { label: 'Edit', onClick: () => setEdit({ id: p.id, body: p.body }) },
      (p.mine || (staff && !p.is_staff)) && { label: 'Delete', danger: true, onClick: () => ask({ title: 'Delete this message?', text: p.parent_id ? '' : 'Its replies are deleted too.', yes: 'Delete', danger: true, run: () => run(() => api.remove(p.id), 'Deleted').then(refresh) }) },
    ].filter(Boolean);
    return list.length && !readOnly ? list : null;
  };
  const show = (p) => (edit?.id === p.id ? (
    <div><textarea className="tk-in" rows={3} aria-label="Edit message" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
      <div className="tk-row" style={{ marginTop: 6, justifyContent: 'flex-end' }}><Btn size="sm" onClick={() => setEdit(null)}>Cancel</Btn><Btn size="sm" kind="primary" disabled={busy || !edit.body.trim()} onClick={() => run(() => api.edit(p.id, edit.body)).then((r) => { if (r) { setEdit(null); refresh(); } })}>Save</Btn></div></div>
  ) : <Message p={p} members={people} api={api} actions={actionsFor(p)} staff={staff} />);
  return (
    <>
      {!readOnly && <div className="tk-pad" style={{ borderBottom: '1px solid var(--tk-line)' }}><Composer members={people} upload={put} placeholder={staff ? 'Write to the whole batch. Use @ to name someone' : 'Ask or share with your batch. Use @ to name someone'} onSend={send()} /></div>}
      <Loaded q={q}>{(d) => {
        const seen = new Set(d.posts.map((p) => p.id));
        const all = [...d.posts, ...older.filter((p) => !seen.has(p.id))];
        const before = next === undefined ? d.next : next;
        if (!all.length) return <Empty title="No posts yet" text={staff ? 'Your first post reaches every student in this batch.' : 'Posts from your trainer and batch appear here.'} />;
        return (
          <>
            {all.map((p) => (
              <article key={p.id} className="tk-post">
                {show(p)}
                <div className="tk-replies" style={{ marginLeft: 36 }}>
                  {p.replies.map((r) => <div key={r.id}>{show(r)}</div>)}
                  {replyTo === p.id ? <Composer auto members={people} upload={put} placeholder="Write a reply" onSend={send(p.id)} />
                    : !readOnly && <div><button type="button" className="tk-link tk-mute tk-small" onClick={() => setReplyTo(p.id)}>Reply</button></div>}
                </div>
              </article>
            ))}
            {before && <div className="tk-pad" style={{ textAlign: 'center' }}><Btn disabled={busy} onClick={() => more(before)}>Show older posts</Btn></div>}
          </>
        );
      }}</Loaded>
      {confirm}
    </>
  );
}
