// Study files and recordings: for one batch, one module, or the whole course.
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Btn, DataTable, Drawer, Empty, Field, FileDrop, Input, More, Seg, Select, Tag } from '../../components/TrainerKit';
import { fmtAgo, isViewer, toast, uploadFile, useErrors, useAction } from '../../components/TrainerKit/util';
import { communityApi, learningApi } from '../../lib/endpoints';
import useConfirm from './useConfirm';

const openUrl = (call) => call.then((r) => window.open((r?.data ?? r).url, '_blank', 'noopener')).catch((e) => toast(e.message, true));
const size = (n) => (!n ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function AddFile({ programId, batch, modules, moduleId = '', onClose, onDone }) {
  const [kind, setKind] = useState('file');
  const [f, setF] = useState({ title: '', url: '', module_id: moduleId, scope: batch ? 'batch' : 'course' });
  const [pct, setPct] = useState(null);
  const [busy, run] = useAction();
  const typed = useRef(false);
  const [show, check] = useErrors({ title: kind === 'link' && !f.title.trim() && 'Enter a title.', url: kind === 'link' && !/^https?:\/\/\S+$/i.test(f.url.trim()) && 'Enter a full link, starting with https://' });
  const base = () => ({ program_id: programId, module_id: f.module_id || null, batch_id: f.scope === 'batch' ? batch.id : null });
  const save = (fn, text) => run(fn, text).then((r) => { setPct(null); if (r) { onDone(); onClose(); } });
  const file = (x) => save(async () => {
    setPct(0);
    const u = await uploadFile(x, 'material', { onPct: setPct });
    return learningApi.createMaterial({ ...base(), kind: 'file', title: (typed.current && f.title.trim()) || x.name.replace(/\.[^.]+$/, '').slice(0, 200), r2_key: u.r2_key, file_name: x.name, content_type: x.type || null, size_bytes: x.size });
  }, 'File shared');
  return (
    <Drawer title="Share a file" width={440} onClose={onClose} busy={busy} footer={kind === 'link' && <Btn kind="primary" disabled={busy} onClick={check(() => save(() => learningApi.createMaterial({ ...base(), kind: 'link', title: f.title.trim(), url: f.url.trim() }), 'Link shared'))}>Share link</Btn>}>
      <div className="tk-form">
        <Seg label="Kind" value={kind} onChange={setKind} items={[{ key: 'file', label: 'File' }, { key: 'link', label: 'Link' }]} />
        <Field label="Title" need={kind === 'link'} error={show.title} hint={kind === 'file' ? 'Leave empty to use the file name.' : undefined}><Input value={f.title} maxLength={200} onChange={(e) => { typed.current = true; setF({ ...f, title: e.target.value }); }} /></Field>
        <Field label="Module"><Select value={f.module_id} blank="No module" options={modules.map((m) => ({ value: m.id, label: m.name }))} onChange={(e) => setF({ ...f, module_id: e.target.value })} /></Field>
        {batch && <Field label="Who can see it"><Select value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })} options={[{ value: 'batch', label: `Only ${batch.name}` }, { value: 'course', label: 'Every batch of this course' }]} /></Field>}
        {kind === 'link' ? <Field label="Link" need error={show.url}><Input type="url" placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></Field>
          : <FileDrop busy={busy} onFile={file} title={pct === null ? 'Choose a file' : `Uploading ${pct}%`} hint="or drop it here" />}
      </div>
    </Drawer>
  );
}

export default function Files({ materials, recordings = [], programId, batch, modules, reload }) {
  const navigate = useNavigate();
  const [show, setShow] = useState('all');
  const [adding, setAdding] = useState(false);
  const [confirm, ask] = useConfirm();
  const [, run] = useAction();
  const rows = [
    ...materials.map((m) => ({ ...m, type: m.kind === 'link' ? 'Link' : 'File', open: () => (m.kind === 'link' && m.url ? window.open(m.url, '_blank', 'noopener') : openUrl(learningApi.materialUrl(m.id))) })),
    ...recordings.map((r) => ({ ...r, id: `r${r.id}`, title: r.label || r.class_title, type: 'Recording', class_id: r.class_id, open: () => openUrl(communityApi.recordingUrl(r.id)) })),
  ];
  return (
    <>
      <DataTable rows={show === 'all' ? rows : rows.filter((r) => (show === 'rec') === (r.type === 'Recording'))} sort={{ key: 'created_at', desc: true }} search={(r) => `${r.title} ${r.module_name || ''}`} onRow={(r) => r.open()} minWidth={680}
        filters={recordings.length > 0 && <Seg label="Show" value={show} onChange={setShow} items={[{ key: 'all', label: 'All' }, { key: 'files', label: 'Files' }, { key: 'rec', label: 'Recordings' }]} />}
        tools={!isViewer() && <Btn size="sm" kind="primary" onClick={() => setAdding(true)}>Share a file</Btn>}
        empty={<Empty title="Nothing shared yet" text="Slides, notes and class recordings appear here." />}
        columns={[
          { key: 'title', label: 'Name', render: (r) => <><div className="tk-b">{r.title}</div>{r.file_name && <div className="tk-mute tk-small">{[r.file_name, size(r.size_bytes)].filter(Boolean).join(', ')}</div>}</> },
          { key: 'type', label: 'Kind', render: (r) => <Tag tone={r.type === 'Recording' ? 'info' : ''}>{r.type}</Tag> },
          { key: 'module_name', label: 'Module', render: (r) => r.module_name || r.class_title || '—' },
          ...(batch ? [{ key: 'scope', label: 'Shared with', value: (r) => (r.batch_id || r.class_id ? 'This batch' : 'Whole course') , render: (r) => (r.batch_id || r.class_id ? 'This batch' : 'Whole course') }] : [{ key: 'batch_id', label: 'Shared with', render: (r) => (r.batch_id ? 'One batch' : 'Whole course') }]),
          { key: 'created_at', label: 'Added', render: (r) => <>{fmtAgo(r.created_at)}<div className="tk-mute tk-small">{r.uploaded_by || r.uploaded_by_name}</div></> },
          { key: 'x', label: '', plain: true, align: 'r', render: (r) => <span onClick={(e) => e.stopPropagation()}><More items={[r.class_id && { label: 'Open the class', onClick: () => navigate(`/trainer/class/${r.class_id}`) }, r.type !== 'Recording' && !isViewer() && { label: 'Remove', danger: true, onClick: () => ask({ title: `Remove ${r.title}?`, text: 'Students can no longer open it.', yes: 'Remove', danger: true, run: () => run(() => learningApi.deleteMaterial(r.id), 'Removed').then(reload) }) }]} /></span> },
        ]} />
      {adding && <AddFile programId={programId} batch={batch} modules={modules} onClose={() => setAdding(false)} onDone={reload} />}
      {confirm}
    </>
  );
}
