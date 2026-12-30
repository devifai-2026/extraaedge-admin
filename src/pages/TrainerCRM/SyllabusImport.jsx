// Add a syllabus from a file, pasted text, or another course. Always reviewed
// on screen before it is saved.
import { useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import { Area, Btn, Drawer, Field, FileDrop, IconBtn, Input, Note, Seg, Select } from '../../components/TrainerKit';
import { plural, useAction, useLoad } from '../../components/TrainerKit/util';
import { coursesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { useTrainerCrm } from '../../lib/useTrainerCrm';

export default function SyllabusImport({ course, existing, onClose, onDone }) {
  const { ai_import: ai } = useTrainerCrm();
  const courses = useLoad(() => coursesApi.list());
  const [how, setHow] = useState('file');
  const [text, setText] = useState('');
  const [from, setFrom] = useState('');
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState('');
  const [busy, run] = useAction();
  const read = (input, name) => { setError(''); setReading(name); run(async () => { try { const r = await crmApi.readSyllabus(course.id, input); setDraft(r.data); } catch (e) { setError(e.data?.error?.details ? Object.values(e.data.error.details).find((v) => typeof v === 'string') || e.message : e.message); } finally { setReading(''); } }); };
  const finish = (d) => { onDone(d); onClose(); };
  const save = () => run(() => crmApi.saveImport(draft.id, draft.modules.map((m) => ({ ...m, name: m.name.trim(), topics: m.topics.filter((t) => t.title.trim()) })).filter((m) => m.name)), (d) => `${plural(d.modules_added, 'module')} and ${plural(d.topics_added, 'topic')} added`).then((r) => r && finish());
  const copy = () => run(() => crmApi.copyCourse(course.id, from), (d) => `${plural(d.modules_added, 'module')} and ${plural(d.topics_added, 'topic')} copied`).then((r) => r && finish());

  if (draft) {
    const mods = draft.modules;
    const put = (i, next) => setDraft({ ...draft, modules: next ? mods.map((m, j) => (j === i ? { ...m, ...next } : m)) : mods.filter((_, j) => j !== i) });
    const topic = (i, k, next) => put(i, { topics: next ? mods[i].topics.map((t, j) => (j === k ? { ...t, ...next } : t)) : mods[i].topics.filter((_, j) => j !== k) });
    const total = mods.reduce((n, m) => n + m.topics.length, 0);
    const noDays = mods.filter((m) => !m.duration_days).length;
    const names = new Set(existing.map((m) => m.name.trim().toLowerCase()));
    return (
      <Drawer title="Check before saving" sub={`${plural(mods.length, 'module')}, ${plural(total, 'topic')}${draft.file_name ? `, from ${draft.file_name}` : ''}`} width={720} onClose={onClose} busy={busy}
        footer={<><Btn disabled={busy} onClick={() => setDraft(null)}>Back</Btn><Btn kind="primary" disabled={busy || !mods.length || mods.some((m) => !m.name.trim())} onClick={save}>Save to {course.name}</Btn></>}>
        <div className="tk-form">
          {['pdf', 'word'].includes(draft.source) && <Note>Read by AI. Compare it with your document and fix anything it missed.</Note>}
          {noDays > 0 && <Note tone="warn">{plural(noDays, 'module')} without a length. Fill in the days so new batches can plan their dates.</Note>}
          {mods.map((m, i) => (
            <section key={i} className="tk-panel">
              <div className="tk-panel-h"><span className="tk-mute">{i + 1}.</span><Input className="tk-grow" style={{ flex: 1, width: 'auto' }} aria-label={`Module ${i + 1} name`} value={m.name} maxLength={160} onChange={(e) => put(i, { name: e.target.value })} />
                <Input type="number" min={1} max={730} aria-label={`${m.name} days`} placeholder="Days" style={{ width: 82 }} value={m.duration_days ?? ''} onChange={(e) => put(i, { duration_days: e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : null })} /><span className="tk-faint tk-small">days</span>
                <IconBtn label={`Remove ${m.name}`} onClick={() => put(i, null)}><CloseIcon /></IconBtn></div>
              {names.has(m.name.trim().toLowerCase()) && <div className="tk-mute tk-small" style={{ padding: '6px 14px 0' }}>This module exists. Only new topics are added to it.</div>}
              {m.topics.map((t, k) => (
                <div key={k} className="tk-topic"><input className="tk-ghost" aria-label={`Topic ${k + 1}`} value={t.title} maxLength={300} onChange={(e) => topic(i, k, { title: e.target.value })} />
                  <input className="tk-ghost" type="number" min={0} step="0.5" aria-label="Hours" placeholder="Hours" style={{ width: 74 }} value={t.hours ?? ''} onChange={(e) => topic(i, k, { hours: e.target.value === '' ? null : Math.min(200, Number(e.target.value)) })} /><span className="tk-faint tk-small">hr</span>
                  <IconBtn label="Remove topic" onClick={() => topic(i, k, null)}><CloseIcon /></IconBtn></div>
              ))}
              <div style={{ padding: 8 }}><Btn size="sm" kind="quiet" onClick={() => put(i, { topics: [...m.topics, { title: '', hours: null }] })}><AddIcon />Topic</Btn></div>
            </section>
          ))}
        </div>
      </Drawer>
    );
  }
  return (
    <Drawer title="Add syllabus" sub={course.name} width={560} onClose={onClose} busy={busy}
      footer={how === 'text' ? <Btn kind="primary" disabled={busy || !text.trim()} onClick={() => read({ text }, 'text')}>Read topics</Btn> : how === 'copy' && <Btn kind="primary" disabled={busy || !from} onClick={copy}>Copy syllabus</Btn>}>
      <div className="tk-form">
        <Seg label="Source" value={how} onChange={(k) => { setHow(k); setError(''); }} items={[{ key: 'file', label: 'Upload a file' }, { key: 'text', label: 'Paste a list' }, { key: 'copy', label: 'Copy a course' }]} />
        {how === 'file' && <>
          <FileDrop busy={busy} accept={ai ? '.xlsx,.csv,.pdf,.docx' : '.xlsx,.csv'} onFile={(file) => read({ file }, file.name)} title={reading ? `Reading ${reading}` : 'Choose a file'} hint={reading ? 'A long PDF can take a minute.' : ai ? 'Excel, CSV, PDF or Word, up to 15 MB' : 'Excel or CSV, up to 15 MB'} />
          <div className="tk-mute">For Excel, use columns named Module, Topic, Hours and Days. {!ai && 'Reading PDF and Word needs an AI key on the server. Until then, copy the text and use Paste a list.'}</div>
        </>}
        {how === 'text' && <Field label="Modules and topics" hint="Put each module on its own line, with its topics below it as bullets, numbers or indented lines."><Area rows={14} value={text} onChange={(e) => setText(e.target.value)} maxLength={100000} placeholder={'HTML (5 days)\n- Tags and elements, 2 hours\n- Forms\n\nCSS (7 days)\n- Box model\n- Flexbox'} /></Field>}
        {how === 'copy' && <Field label="Copy from" hint="Modules and topics are copied. Files and assignments are not."><Select value={from} onChange={(e) => setFrom(e.target.value)} blank="Pick a course" options={(courses.data || []).filter((c) => c.id !== course.id && c.module_count > 0).map((c) => ({ value: c.id, label: `${c.name} (${plural(Number(c.module_count), 'module')})` }))} /></Field>}
        {error && <Note tone="bad">{error}</Note>}
      </div>
    </Drawer>
  );
}
