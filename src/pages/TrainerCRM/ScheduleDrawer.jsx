// Schedule one class, or a repeating set. Also edits a class.
import { useState } from 'react';
import { Btn, Check, Drawer, Field, Input, Note, Seg, Select, Skeleton, Tag } from '../../components/TrainerKit';
import { fmtDate, fmtTime, istDay, istHM, isViewer, plural, plusDays, toInstant, useAction, useLoad, weekdayOf } from '../../components/TrainerKit/util';
import { classesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { BatchPicker, DayPicker } from './parts';

const addHour = (hm) => { const [h, m] = hm.split(':').map(Number); return h >= 23 ? '23:59' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

export default function ScheduleDrawer({ batchId: fixed, cls, at = {}, onClose, onDone }) {
  const list = useLoad(() => (fixed || cls ? Promise.resolve({ data: [] }) : crmApi.batches()), [fixed]);
  const [picked, setPicked] = useState(at.batch_id || '');
  const batchId = cls?.batch_id || fixed || picked;
  return (
    <Drawer title={cls ? 'Edit class' : 'Schedule'} width={560} onClose={onClose}>
      {!fixed && !cls && (
        <div style={{ marginBottom: 12 }}>
          <Field label="Batch"><Select value={picked} onChange={(e) => setPicked(e.target.value)} blank="Pick a batch"
            options={(list.data || []).filter((b) => b.status === 'active').map((b) => ({ value: b.id, label: `${b.name}, ${b.program_name}` }))} /></Field>
        </div>
      )}
      {batchId ? <Form key={batchId} batchId={batchId} cls={cls} at={at} onClose={onClose} onDone={onDone} /> : <div className="tk-mute">Pick a batch to continue.</div>}
    </Drawer>
  );
}

function Form({ batchId, cls, at, onClose, onDone }) {
  // The class is read again so its own link and latest times are the ones edited.
  const q = useLoad(() => Promise.all([crmApi.batch(batchId), crmApi.batchSyllabus(batchId), cls ? crmApi.klass(cls.id) : null])
    .then(([b, s, c]) => ({ data: { batch: b.data, modules: s.data.modules, cls: c?.data.class } })), [batchId, cls?.id]);
  if (q.error) return <Note tone="bad">{q.error}</Note>;
  if (!q.data) return <Skeleton />;
  return <Fields {...q.data} at={at} onClose={onClose} onDone={onDone} />;
}

function Fields({ batch, modules, cls, at, onClose, onDone }) {
  const today = istDay();
  const start = cls ? istHM(cls.starts_at) : (at.start || batch.class_start || '10:00');
  const [many, setMany] = useState(!cls && isViewer());
  const [f, setF] = useState(() => {
    const day = cls ? istDay(cls.starts_at) : (at.day || today);
    return {
      day, start, end: cls ? istHM(cls.ends_at) : (at.start || !batch.class_end ? addHour(start) : batch.class_end),
      module_id: cls ? (cls.module_id || '') : (modules.find((m) => m.start_date && m.start_date <= day && day <= m.end_date && !m.completed_at)?.module_id || ''),
      title: cls?.title || '', topics: [], trainer_id: cls ? (cls.trainer_id || '') : (at.trainer_id || batch.trainer_id || ''),
      mode: cls?.mode || 'online', link: cls?.own_link || batch.meeting_url || '',
      to: batch.end_date && batch.end_date > day ? batch.end_date : plusDays(day, 28), days: batch.class_days?.length ? batch.class_days : [weekdayOf(day)],
    };
  });
  const [also, setAlso] = useState(null); // null = not combined, else the other batches' ids
  const [clash, setClash] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, run] = useAction();
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setClash(''); setPreview(null); };
  const on = (k) => (e) => set(k, e.target.value);
  const module = modules.find((m) => m.module_id === f.module_id);
  const open = (module?.topics || []).filter((t) => !t.covered_on);
  const title = f.title.trim() || open.filter((t) => f.topics.includes(t.id)).map((t) => t.title).join(', ').slice(0, 200) || module?.name || '';
  const bad = !f.day || !f.start || !f.end || f.end <= f.start;

  // The batch's own link is shown, but not saved on the class, so changing it in the batch still reaches this class.
  const link = f.link.trim();
  const others = also?.length ? { with_batches: also } : {};
  const saveOne = async (allow) => {
    const body = {
      title, module_id: f.module_id || null, trainer_id: f.trainer_id || null, mode: f.mode, allow_clash: allow,
      starts_at: toInstant(f.day, f.start), ends_at: toInstant(f.day, f.end), meeting_url: f.mode === 'online' && link && link !== (batch.meeting_url || '').trim() ? link : null,
    };
    try {
      const r = cls ? await classesApi.update(cls.id, body) : await classesApi.create({ ...body, ...others, program_id: batch.program_id, batch_id: batch.id });
      if (f.topics.length) await crmApi.setTopics(cls?.id || r.data.id, f.topics);
      onDone?.(); onClose();
      return r;
    } catch (e) {
      if (!e.data?.error?.details?.clashes) throw e;
      setClash(e.message); return undefined;
    }
  };
  const range = { from: f.day, to: f.to, days: f.days, start: f.start, end: f.end, trainer_id: f.trainer_id || null, mode: f.mode, ...others };
  const look = () => run(() => crmApi.previewSeries(batch.id, range)).then((r) => r && setPreview(r.data));
  const saveMany = (onClash) => run(() => crmApi.createSeries(batch.id, { ...range, on_clash: onClash }), (d) => `${plural(d.created, 'class', 'classes')} scheduled`)
    .then((r) => { if (r) { onDone?.(); onClose(); } });

  return (
    <div className="tk-form">
      <div className="tk-mute">{batch.name}, {batch.program_name}</div>
      {!cls && !isViewer() && <Seg label="How often" value={many ? 'many' : 'one'} onChange={(k) => { setMany(k === 'many'); setPreview(null); setClash(''); }} items={[{ key: 'one', label: 'One class' }, { key: 'many', label: 'Repeats weekly' }]} />}
      {many ? (
        <>
          <Field label="Days"><DayPicker value={f.days} onChange={(d) => set('days', d)} /></Field>
          <div className="tk-2"><Field label="First date"><Input type="date" value={f.day} onChange={on('day')} /></Field><Field label="Last date"><Input type="date" value={f.to} min={f.day} onChange={on('to')} /></Field></div>
        </>
      ) : (
        <>
          <Field label="Module"><Select value={f.module_id} onChange={(e) => { set('module_id', e.target.value); set('topics', []); }} blank="No module" options={modules.filter((m) => !m.completed_at || m.module_id === cls?.module_id).map((m) => ({ value: m.module_id, label: m.end_date ? `${m.name} (until ${fmtDate(m.end_date)})` : m.name }))} /></Field>
          {!cls && open.length > 0 && (
            <div className="tk-field"><span>Topics for this class</span><div style={{ display: 'grid', gap: 6, maxHeight: 160, overflowY: 'auto', border: '1px solid var(--tk-line)', borderRadius: 7, padding: 9 }}>
              {open.map((t) => <Check key={t.id} label={t.title} checked={f.topics.includes(t.id)} onChange={() => set('topics', f.topics.includes(t.id) ? f.topics.filter((x) => x !== t.id) : [...f.topics, t.id])} />)}
            </div></div>
          )}
          <Field label="Title" hint={!f.title && title ? 'Taken from the topics. Type to change it.' : undefined}><Input value={f.title} placeholder={title} onChange={on('title')} maxLength={200} /></Field>
          <Field label="Date"><Input type="date" value={f.day} onChange={on('day')} /></Field>
        </>
      )}
      <div className="tk-2"><Field label="Starts"><Input type="time" value={f.start} onChange={on('start')} /></Field><Field label="Ends"><Input type="time" value={f.end} onChange={on('end')} /></Field></div>
      {f.start && f.end && f.end <= f.start && <Note tone="bad">The end time must be after the start time.</Note>}
      <div className="tk-2">
        <Field label="Trainer"><Select value={f.trainer_id} onChange={on('trainer_id')} blank="Not decided" options={batch.trainers.map((t) => ({ value: t.id, label: t.name }))} /></Field>
        <Field label="Where"><Select value={f.mode} onChange={on('mode')} options={[{ value: 'online', label: 'Online' }, { value: 'offline', label: 'In person' }]} /></Field>
      </div>
      {f.mode === 'online' && !many && (
        <Field label="Meeting link" hint={!batch.meeting_url ? 'This batch has no link yet. Add it once in the batch and every class uses it.' : !link ? 'Empty, so the batch link is used.' : link === batch.meeting_url.trim() ? 'This is the batch link. Change it here for this class only.' : 'Only this class uses this link.'}><Input type="url" placeholder="https://" value={f.link} onChange={on('link')} /></Field>
      )}

      {!cls && !isViewer() && (
        <div className="tk-field">
          <Check label="Teach other batches in the same class" checked={!!also} onChange={(e) => { setAlso(e.target.checked ? [] : null); setClash(''); setPreview(null); }} />
          {also && <><BatchPicker not={[batch.id]} value={also} onChange={(v) => { setAlso(v); setClash(''); setPreview(null); }} />
            <span className="tk-mute tk-small">Any course. Everyone uses the same link. Each batch keeps its own attendance, and the module and topics with the same name are updated in its course.</span></>}
        </div>
      )}
      {cls?.combined_id && <Note>This class is shared with other batches. Time, trainer and link change for all of them.</Note>}

      {!many && clash && <Note tone="warn"><span className="tk-grow">{clash}</span><Btn size="sm" disabled={busy} onClick={() => run(() => saveOne(true), (d) => d && 'Class saved')}>Schedule anyway</Btn></Note>}
      {!many && <Btn kind="primary" disabled={busy || bad || !title} onClick={() => run(() => saveOne(false), (d) => d && 'Class saved')}>{cls ? 'Save changes' : 'Schedule class'}</Btn>}

      {many && !preview && <Btn kind="primary" disabled={busy || bad || !f.days.length || !f.to} onClick={look}>Preview classes</Btn>}
      {many && preview && (
        <>
          <Note tone={preview.clash_count ? 'warn' : 'good'}>{plural(preview.classes.length, 'class', 'classes')} will be created.{preview.clash_count > 0 && ` ${preview.clash_count} overlap another class or leave.`}{preview.holidays.length > 0 && ` ${plural(preview.holidays.length, 'holiday')} skipped.`}</Note>
          <ul className="tk-list tk-scroll" style={{ border: '1px solid var(--tk-line)', borderRadius: 8, maxHeight: 280 }}>
            {preview.classes.map((c) => <li key={c.starts_at}><span style={{ width: 118 }} className="tk-small tk-b">{fmtDate(c.date)}, {fmtTime(c.starts_at)}</span><span className="tk-grow tk-cut">{c.title}</span>{c.clashes.length > 0 && <Tag tone="warn">{c.clashes[0].kind === 'leave' ? 'On leave' : `Clash: ${c.clashes[0].batch_name || c.clashes[0].title}`}</Tag>}</li>)}
          </ul>
          <div className="tk-row wrap">
            {preview.clash_count > 0 && preview.clash_count < preview.classes.length && <Btn kind="primary" disabled={busy} onClick={() => saveMany('skip')}>Create {preview.classes.length - preview.clash_count}, skip clashes</Btn>}
            <Btn kind={preview.clash_count ? '' : 'primary'} disabled={busy} onClick={() => saveMany(preview.clash_count ? 'keep' : 'stop')}>Create all {preview.classes.length}</Btn>
          </div>
        </>
      )}
    </div>
  );
}
