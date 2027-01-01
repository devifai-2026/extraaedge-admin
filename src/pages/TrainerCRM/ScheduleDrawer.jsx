// Schedule one class, or a repeating set. Also edits a class.
import { useState } from 'react';
import { Btn, Check, Drawer, Field, Input, Note, Seg, Select, Skeleton, Tag } from '../../components/TrainerKit';
import { fmtDate, fmtTime, istDay, istHM, isViewer, plural, plusDays, toInstant, useErrors, useAction, useLoad, weekdayOf } from '../../components/TrainerKit/util';
import { classesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { CAREFUL, warningOf } from './classText';
import { BatchPicker, BatchSelect, DayPicker } from './parts';

const addHour = (hm) => { const [h, m] = hm.split(':').map(Number); return h >= 23 ? '23:59' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

export default function ScheduleDrawer({ batchId: fixed, cls, at = {}, onClose, onDone }) {
  const list = useLoad(() => (fixed || cls ? Promise.resolve({ data: [] }) : crmApi.batches()), [fixed]);
  const [picked, setPicked] = useState(at.batch_id || '');
  const batchId = cls?.batch_id || fixed || picked;
  return (
    <Drawer title={cls ? 'Edit class' : 'Schedule'} width={560} onClose={onClose}>
      {!fixed && !cls && (
        <div style={{ marginBottom: 12 }}>
          <Field label="Batch"><BatchSelect value={picked} onChange={setPicked} loading={list.loading} rows={(list.data || []).filter((b) => b.status === 'active')} /></Field>
        </div>
      )}
      {batchId ? <Form key={batchId} batchId={batchId} cls={cls} at={at} onClose={onClose} onDone={onDone} /> : <div className="tk-mute">Pick a batch to continue.</div>}
    </Drawer>
  );
}

function Form({ batchId, cls, at, onClose, onDone }) {
  // The class is read again so its own link and latest times are the ones edited.
  const q = useLoad(() => Promise.all([crmApi.batch(batchId), crmApi.batchSyllabus(batchId), cls ? crmApi.klass(cls.id) : null])
    .then(([b, s, c]) => ({ data: { batch: b.data, modules: s.data.modules, cls: c?.data.class, planned: (c?.data.topics || []).filter((t) => t.planned) } })), [batchId, cls?.id]);
  if (q.error) return <Note tone="bad">{q.error}</Note>;
  if (!q.data) return <Skeleton />;
  return <Fields {...q.data} at={at} onClose={onClose} onDone={onDone} />;
}

const titleFrom = (topics) => topics.map((t) => t.title).join(', ').slice(0, 200);

function Fields({ batch, modules, cls, planned, at, onClose, onDone }) {
  const today = istDay();
  const start = cls ? istHM(cls.starts_at) : (at.start || batch.class_start || '10:00');
  const [many, setMany] = useState(!cls && isViewer());
  const [f, setF] = useState(() => {
    const day = cls ? istDay(cls.starts_at) : (at.day || today);
    return {
      day, start, end: cls ? istHM(cls.ends_at) : (at.start || !batch.class_end ? addHour(start) : batch.class_end),
      module_id: cls ? (cls.module_id || '') : (modules.find((m) => m.start_date && m.start_date <= day && day <= m.end_date && !m.completed_at)?.module_id || ''),
      // A title made from the topics keeps following them.
      title: cls && cls.title !== titleFrom(planned) ? cls.title : '', topics: planned.map((t) => t.id), trainer_id: cls ? (cls.trainer_id || '') : (at.trainer_id || batch.trainer_id || ''),
      mode: cls?.mode || 'online', link: cls?.own_link || batch.meeting_url || '',
      to: batch.end_date && batch.end_date > day ? batch.end_date : plusDays(day, 28), days: batch.class_days?.length ? batch.class_days : [weekdayOf(day)],
    };
  });
  const [also, setAlso] = useState(null); // null = not combined, else the other batches' ids
  const [clash, setClash] = useState(null); // { text, flag } the server wants confirmed
  const [allow, setAllow] = useState(CAREFUL);
  const calm = () => { setClash(null); setAllow(CAREFUL); };
  const [preview, setPreview] = useState(null);
  const [busy, run] = useAction();
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); calm(); setPreview(null); };
  const on = (k) => (e) => set(k, e.target.value);
  const module = modules.find((m) => m.module_id === f.module_id);
  const open = (module?.topics || []).filter((t) => !t.covered_on || planned.some((x) => x.id === t.id));
  const title = f.title.trim() || titleFrom(open.filter((t) => f.topics.includes(t.id))) || module?.name || '';
  const [show, check] = useErrors({
    day: !f.day && 'Pick a date.', start: !f.start && 'Enter a start time.', title: !many && !title && 'Enter a title, or pick a module.',
    end: !f.end ? 'Enter an end time.' : f.end <= f.start && 'The end time must be after the start time.',
    days: many && !f.days.length && 'Pick at least one day.', to: many && (!f.to ? 'Pick the last date.' : f.to < f.day && 'The last date must be after the first date.'),
  });
  const endError = show.end || (f.start && f.end && f.end <= f.start && 'The end time must be after the start time.');

  // The batch's own link is shown, but not saved on the class, so changing it in the batch still reaches this class.
  const link = f.link.trim();
  const others = also?.length ? { with_batches: also } : {};
  const saveOne = async (allowed) => {
    const body = {
      title, module_id: f.module_id || null, trainer_id: f.trainer_id || null, mode: f.mode, ...allowed,
      starts_at: toInstant(f.day, f.start), ends_at: toInstant(f.day, f.end), meeting_url: f.mode === 'online' && link && link !== (batch.meeting_url || '').trim() ? link : null,
    };
    try {
      const r = cls ? await classesApi.update(cls.id, body) : await classesApi.create({ ...body, ...others, program_id: batch.program_id, batch_id: batch.id });
      if (cls || f.topics.length) await crmApi.setTopics(cls?.id || r.data.id, f.topics);
      onDone?.(); onClose();
      return r;
    } catch (e) {
      const warn = warningOf(e);
      if (!warn) throw e;
      setAllow({ ...allowed, [warn.flag]: true }); setClash(warn); return undefined;
    }
  };
  const range = { from: f.day, to: f.to, days: f.days, start: f.start, end: f.end, trainer_id: f.trainer_id || null, mode: f.mode, ...others };
  const past = (preview?.classes || []).filter((c) => new Date(c.starts_at) < new Date()).length;
  const look = () => run(() => crmApi.previewSeries(batch.id, range)).then((r) => r && setPreview(r.data));
  const saveMany = (onClash) => run(() => crmApi.createSeries(batch.id, { ...range, on_clash: onClash }), (d) => `${plural(d.created, 'class', 'classes')} scheduled`)
    .then((r) => { if (r) { onDone?.(); onClose(); } });

  return (
    <div className="tk-form">
      <div className="tk-mute">{batch.name}, {batch.program_name}</div>
      {!cls && !isViewer() && <Seg label="How often" value={many ? 'many' : 'one'} onChange={(k) => { setMany(k === 'many'); setPreview(null); calm(); }} items={[{ key: 'one', label: 'One class' }, { key: 'many', label: 'Repeats weekly' }]} />}
      {many ? (
        <>
          <Field label="Days" need error={show.days}><DayPicker value={f.days} onChange={(d) => set('days', d)} /></Field>
          <div className="tk-2"><Field label="First date" need error={show.day}><Input type="date" value={f.day} onChange={on('day')} /></Field><Field label="Last date" need error={show.to}><Input type="date" value={f.to} min={f.day} onChange={on('to')} /></Field></div>
        </>
      ) : (
        <>
          <Field label="Module"><Select value={f.module_id} onChange={(e) => { set('module_id', e.target.value); set('topics', []); }} blank="No module" options={modules.filter((m) => !m.completed_at || m.module_id === cls?.module_id).map((m) => ({ value: m.module_id, label: m.end_date ? `${m.name} (until ${fmtDate(m.end_date)})` : m.name }))} /></Field>
          {open.length > 0 && (
            <div className="tk-field"><span>Topics for this class</span><div style={{ display: 'grid', gap: 6, maxHeight: 160, overflowY: 'auto', border: '1px solid var(--tk-line)', borderRadius: 7, padding: 9 }}>
              {open.map((t) => <Check key={t.id} label={t.title} checked={f.topics.includes(t.id)} onChange={() => set('topics', f.topics.includes(t.id) ? f.topics.filter((x) => x !== t.id) : [...f.topics, t.id])} />)}
            </div></div>
          )}
          <Field label="Title" need error={show.title} hint={!f.title && title ? 'Taken from the topics. Type to change it.' : undefined}><Input value={f.title} placeholder={title} onChange={on('title')} maxLength={200} /></Field>
          <Field label="Date" need error={show.day}><Input type="date" value={f.day} onChange={on('day')} /></Field>
        </>
      )}
      <div className="tk-2"><Field label="Starts" need error={show.start}><Input type="time" value={f.start} onChange={on('start')} /></Field><Field label="Ends" need error={endError}><Input type="time" value={f.end} onChange={on('end')} /></Field></div>
      <div className="tk-2">
        <Field label="Trainer"><Select value={f.trainer_id} onChange={on('trainer_id')} blank="Not decided" options={batch.trainers.map((t) => ({ value: t.id, label: t.name }))} /></Field>
        <Field label="Where"><Select value={f.mode} onChange={on('mode')} options={[{ value: 'online', label: 'Online' }, { value: 'offline', label: 'In person' }]} /></Field>
      </div>
      {f.mode === 'online' && !many && (
        <Field label="Meeting link" hint={!batch.meeting_url ? 'This batch has no link yet. Add it once in the batch and every class uses it.' : !link ? 'Empty, so the batch link is used.' : link === batch.meeting_url.trim() ? 'This is the batch link. Change it here for this class only.' : 'Only this class uses this link.'}><Input type="url" placeholder="https://" value={f.link} onChange={on('link')} /></Field>
      )}

      {!cls && !isViewer() && (
        <div className="tk-field">
          <Check label="Teach other batches in the same class" checked={!!also} onChange={(e) => { setAlso(e.target.checked ? [] : null); calm(); setPreview(null); }} />
          {also && <><BatchPicker not={[batch.id]} value={also} onChange={(v) => { setAlso(v); calm(); setPreview(null); }} />
            <span className="tk-mute tk-small">Any course. Everyone uses the same link. Each batch keeps its own attendance, and the module and topics with the same name are updated in its course.</span></>}
        </div>
      )}
      {cls?.combined_id && <Note>This class is shared with other batches. Time, trainer and link change for all of them.</Note>}

      {!many && clash && <Note tone="warn"><span className="tk-grow">{clash.text}</span><Btn size="sm" disabled={busy} onClick={() => run(() => saveOne(allow), (d) => d && 'Class saved')}>Save anyway</Btn></Note>}
      {!many && <Btn kind="primary" disabled={busy} onClick={check(() => run(() => saveOne(CAREFUL), (d) => d && 'Class saved'))}>{cls ? 'Save changes' : 'Schedule class'}</Btn>}

      {many && !preview && <Btn kind="primary" disabled={busy} onClick={check(look)}>Preview classes</Btn>}
      {many && preview && (
        <>
          <Note tone={preview.clash_count || past ? 'warn' : 'good'}>{plural(preview.classes.length, 'class', 'classes')} will be created.{preview.clash_count > 0 && ` ${preview.clash_count} overlap another class or leave.`}{past > 0 && ` ${past} ${past > 1 ? 'are' : 'is'} in the past.`}{preview.holidays.length > 0 && ` ${plural(preview.holidays.length, 'holiday')} skipped.`}</Note>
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
