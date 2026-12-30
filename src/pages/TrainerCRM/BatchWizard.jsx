// New batch in one screen: the course's modules get dates and every class is
// put on the calendar.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Btn, Drawer, Field, Input, Note, Select } from '../../components/TrainerKit';
import { fmtDate, istDay, plural, plusDays, useAction, useLoad, weekdayOf } from '../../components/TrainerKit/util';
import { coursesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { DayPicker } from './parts';

const countDays = (from, to, days) => { let n = 0; for (let d = from, i = 0; d <= to && i < 800; d = plusDays(d, 1), i += 1) if (days.includes(weekdayOf(d))) n += 1; return n; };

export default function BatchWizard({ courseId, onClose, onDone }) {
  const navigate = useNavigate();
  const courses = useLoad(() => coursesApi.list());
  const [f, setF] = useState({ course: courseId || '', name: '', start_date: istDay(), end_date: '', days: [1, 2, 3, 4, 5], start: '10:00', end: '11:00', trainer_id: '', meeting_url: '' });
  const [clash, setClash] = useState('');
  const [busy, run] = useAction();
  const course = useLoad(() => (f.course ? Promise.all([crmApi.syllabus(f.course), coursesApi.listTrainers(f.course)]).then(([s, t]) => ({ data: { modules: s.data.modules, trainers: [...new Map(t.data.map((x) => [x.user_id, x])).values()] } })) : Promise.resolve({ data: null })), [f.course]);
  const on = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setClash(''); };
  const mods = course.data?.modules || [];
  const timed = mods.length > 0 && mods.every((m) => m.duration_days > 0);
  const planned = timed && f.start_date ? plusDays(f.start_date, mods.reduce((n, m) => n + m.duration_days, 0) - 1) : '';
  const end = f.end_date || planned;
  const classes = f.days.length && f.start_date && end ? countDays(f.start_date, end, f.days) : 0;
  const topics = mods.reduce((n, m) => n + m.topics.length, 0);
  const bad = !f.course || !f.name.trim() || !f.start_date || (f.days.length > 0 && (!f.start || !f.end || f.end <= f.start || !end)) || (f.end_date && f.end_date < f.start_date) || classes > 200;

  const save = (onClash) => run(async () => {
    try {
      return await crmApi.createBatch(f.course, {
        name: f.name.trim(), start_date: f.start_date, end_date: f.end_date || null, meeting_url: f.meeting_url.trim() || null, days: f.days,
        start: f.days.length ? f.start : null, end: f.days.length ? f.end : null, trainer_id: f.trainer_id || null, on_clash: onClash,
      });
    } catch (e) { if (e.data?.error?.details?.clash_count) { setClash(`${e.message} ${plural(e.data.error.details.clash_count, 'class', 'classes')} overlap in total.`); return null; } throw e; }
  }, (d) => (d ? `Batch created with ${plural(d.classes, 'class', 'classes')}` : '')).then((r) => { if (r?.data) { onDone?.(); onClose(); navigate(`/trainer/batches/${r.data.id}`); } });

  return (
    <Drawer title="New batch" sub="Dates and classes are created for you" width={640} onClose={onClose} busy={busy}
      footer={clash ? <><Btn disabled={busy} onClick={() => save('keep')}>Create all anyway</Btn><Btn kind="primary" disabled={busy} onClick={() => save('skip')}>Create, skip clashes</Btn></>
        : <Btn kind="primary" disabled={busy || bad} onClick={() => save('stop')}>{busy ? 'Creating' : 'Create batch'}</Btn>}>
      <div className="tk-form">
        <div className="tk-2">
          <Field label="Course"><Select value={f.course} onChange={on('course')} blank="Pick a course" options={(courses.data || []).map((c) => ({ value: c.id, label: c.name }))} /></Field>
          <Field label="Batch name"><Input value={f.name} onChange={on('name')} maxLength={120} placeholder="For example, August morning" /></Field>
        </div>
        <Field label="Class days"><DayPicker value={f.days} onChange={(d) => { setF((s) => ({ ...s, days: d })); setClash(''); }} /></Field>
        <div className="tk-2"><Field label="Starts"><Input type="time" value={f.start} disabled={!f.days.length} onChange={on('start')} /></Field><Field label="Ends"><Input type="time" value={f.end} disabled={!f.days.length} onChange={on('end')} /></Field></div>
        <div className="tk-2">
          <Field label="First day"><Input type="date" value={f.start_date} onChange={on('start_date')} /></Field>
          <Field label="Last day" hint={planned ? `Leave empty to end on ${fmtDate(planned, true)}, from the module lengths.` : 'Needed, because the modules have no length set.'}><Input type="date" min={f.start_date} value={f.end_date} onChange={on('end_date')} /></Field>
        </div>
        <div className="tk-2">
          <Field label="Trainer"><Select value={f.trainer_id} onChange={on('trainer_id')} blank="Not decided" options={(course.data?.trainers || []).map((t) => ({ value: t.user_id, label: t.user_name }))} /></Field>
          <Field label="Meeting link" hint="Paste your Teams, Meet or Zoom link once. Every class uses it."><Input type="url" value={f.meeting_url} onChange={on('meeting_url')} placeholder="https://" /></Field>
        </div>
        {f.course && course.data && !mods.length && <Note tone="warn"><span className="tk-grow">This course has no modules yet, so topics cannot be planned.</span><Btn size="sm" onClick={() => navigate(`/trainer/courses/${f.course}?import=1`)}>Add syllabus</Btn></Note>}
        {mods.length > 0 && !clash && <Note>{plural(mods.length, 'module')} with {plural(topics, 'topic')}{classes > 0 && `, spread over about ${plural(classes, 'class', 'classes')} until ${fmtDate(end, true)}`}. Holidays are skipped.</Note>}
        {classes > 200 && <Note tone="bad">That is more than 200 classes. Pick an earlier last day.</Note>}
        {clash && <Note tone="warn">{clash}</Note>}
      </div>
    </Drawer>
  );
}
