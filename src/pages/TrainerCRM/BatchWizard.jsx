// New batch in one screen: the course's modules get dates and every class is
// put on the calendar.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Btn, Drawer, Field, Input, Note, Select } from '../../components/TrainerKit';
import { fmtDate, istDay, plural, plusDays, seatsWrong, useErrors, useAction, useLoad, weekdayOf } from '../../components/TrainerKit/util';
import { coursesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { DayPicker } from './parts';

const countDays = (from, to, days) => { let n = 0; for (let d = from, i = 0; d <= to && i < 800; d = plusDays(d, 1), i += 1) if (days.includes(weekdayOf(d))) n += 1; return n; };

export default function BatchWizard({ courseId, onClose, onDone }) {
  const navigate = useNavigate();
  const courses = useLoad(() => coursesApi.list());
  const [f, setF] = useState({ course: courseId || '', name: '', start_date: istDay(), end_date: '', days: [1, 2, 3, 4, 5], start: '10:00', end: '11:00', trainer_id: '', meeting_url: '', capacity: '' });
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
  const timedDays = f.days.length > 0;
  const [show, check] = useErrors({
    course: !f.course && 'Pick a course.', name: !f.name.trim() && 'Enter a name.', start_date: !f.start_date && 'Pick the first day.',
    start: timedDays && !f.start && 'Enter a start time.', end: timedDays && (!f.end ? 'Enter an end time.' : f.end <= f.start && 'The end time must be after the start time.'),
    capacity: seatsWrong(f.capacity),
    end_date: f.end_date && f.end_date < f.start_date ? 'The last day must be after the first day.' : f.course && timedDays && f.start_date && !end ? 'Pick the last day.' : classes > 200 && 'That is more than 200 classes. Pick an earlier last day.',
  });

  const save = (onClash) => run(async () => {
    try {
      return await crmApi.createBatch(f.course, {
        name: f.name.trim(), start_date: f.start_date, end_date: f.end_date || null, meeting_url: f.meeting_url.trim() || null, days: f.days,
        start: f.days.length ? f.start : null, end: f.days.length ? f.end : null, trainer_id: f.trainer_id || null, capacity: Number(f.capacity) || null, on_clash: onClash,
      });
    } catch (e) { if (e.data?.error?.details?.clash_count) { setClash(`${e.message} ${plural(e.data.error.details.clash_count, 'class', 'classes')} overlap in total.`); return null; } throw e; }
  }, (d) => (d ? `Batch created with ${plural(d.classes, 'class', 'classes')}` : '')).then((r) => { if (r?.data) { onDone?.(); onClose(); navigate(`/trainer/batches/${r.data.id}`); } });

  return (
    <Drawer title="New batch" sub="Dates and classes are created for you" width={640} onClose={onClose} busy={busy}
      footer={clash ? <><Btn disabled={busy} onClick={() => save('keep')}>Create all anyway</Btn><Btn kind="primary" disabled={busy} onClick={() => save('skip')}>Create, skip clashes</Btn></>
        : <Btn kind="primary" disabled={busy} onClick={check(() => save('stop'))}>{busy ? 'Creating' : 'Create batch'}</Btn>}>
      <div className="tk-form">
        <div className="tk-2">
          <Field label="Course" need error={show.course}><Select value={f.course} onChange={on('course')} blank="Pick a course" options={(courses.data || []).map((c) => ({ value: c.id, label: c.name }))} /></Field>
          <Field label="Batch name" need error={show.name}><Input value={f.name} onChange={on('name')} maxLength={120} placeholder="For example, August morning" /></Field>
        </div>
        <Field label="Class days"><DayPicker value={f.days} onChange={(d) => { setF((s) => ({ ...s, days: d })); setClash(''); }} /></Field>
        <div className="tk-2"><Field label="Starts" need={timedDays} error={show.start}><Input type="time" value={f.start} disabled={!f.days.length} onChange={on('start')} /></Field><Field label="Ends" need={timedDays} error={show.end}><Input type="time" value={f.end} disabled={!f.days.length} onChange={on('end')} /></Field></div>
        <div className="tk-2">
          <Field label="First day" need error={show.start_date}><Input type="date" value={f.start_date} onChange={on('start_date')} /></Field>
          <Field label="Last day" need={timedDays && !planned} error={show.end_date} hint={planned ? `Leave empty to end on ${fmtDate(planned, true)}, from the module lengths.` : 'Needed, because the modules have no length set.'}><Input type="date" min={f.start_date} value={f.end_date} onChange={on('end_date')} /></Field>
        </div>
        <div className="tk-2">
          <Field label="Trainer"><Select value={f.trainer_id} onChange={on('trainer_id')} blank="Not decided" options={(course.data?.trainers || []).map((t) => ({ value: t.user_id, label: t.user_name }))} /></Field>
          <Field label="Meeting link" hint="Paste your Teams, Meet or Zoom link once. Every class uses it."><Input type="url" value={f.meeting_url} onChange={on('meeting_url')} placeholder="https://" /></Field>
        </div>
        <Field label="Seats" hint="Used to suggest this batch for new students until it is full. Leave empty for no limit." error={show.capacity}><Input type="number" min={1} max={1000} value={f.capacity} onChange={on('capacity')} /></Field>
        {f.course && course.data && !mods.length && <Note tone="warn"><span className="tk-grow">This course has no modules yet, so topics cannot be planned.</span><Btn size="sm" onClick={() => navigate(`/trainer/courses/${f.course}?import=1`)}>Add syllabus</Btn></Note>}
        {mods.length > 0 && !clash && <Note>{plural(mods.length, 'module')} with {plural(topics, 'topic')}{classes > 0 && `, spread over about ${plural(classes, 'class', 'classes')} until ${fmtDate(end, true)}`}. Holidays are skipped.</Note>}
        {clash && <Note tone="warn">{clash}</Note>}
      </div>
    </Drawer>
  );
}
