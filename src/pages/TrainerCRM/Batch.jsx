// One batch's workspace: what a Teams channel, calendar and class list did.
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Bar, Btn, DataTable, Drawer, Empty, Field, Input, Loaded, More, Note, Page, Panel, Seg, Select, Stats, Tabs, Tag } from '../../components/TrainerKit';
import { fmtDate, fmtDay, fmtTime, fmtWhen, isViewer, pct, plural, timetable, uploadFile, useErrors, useAction, useLoad } from '../../components/TrainerKit/util';
import { coursesApi } from '../../lib/endpoints';
import { joinBatch, leaveBatch, onSocketEvent } from '../../lib/socket';
import { crmApi, staffPostsApi } from '../../lib/trainerCrmApi';
import AssignmentsTable from './AssignmentsTable';
import BatchSyllabus from './BatchSyllabus';
import Files from './Files';
import Marks from './Marks';
import Posts from './Posts';
import ScheduleDrawer from './ScheduleDrawer';
import StudentsTable from './StudentsTable';
import { BatchSelect, ClassLine, ClassTag, DayPicker, RiskTags, StartButton } from './parts';
import { seatsWrong } from '../../components/TrainerKit/util';
import useConfirm from './useConfirm';

const put = (f, onPct) => uploadFile(f, 'material', { onPct });

function EditBatch({ batch: b, onClose, onDone }) {
  const [f, setF] = useState({ meeting_url: b.meeting_url || '', days: b.class_days || [], start: b.class_start || '', end: b.class_end || '', trainer_id: b.trainer_id || '', capacity: b.capacity || '' });
  const [busy, run] = useAction();
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [show, check] = useErrors({ capacity: seatsWrong(f.capacity), end: f.start && f.end && f.end <= f.start && 'The end time must be after the start time.' });
  const save = () => run(() => crmApi.updateBatch(b.id, b.can_manage ? { meeting_url: f.meeting_url.trim() || null, days: f.days, start: f.start || null, end: f.end || null, trainer_id: f.trainer_id || null, capacity: Number(f.capacity) || null } : { meeting_url: f.meeting_url.trim() || null }), 'Saved').then((r) => { if (r) { onDone(); onClose(); } });
  return (
    <Drawer title="Batch settings" sub={b.name} width={440} onClose={onClose} busy={busy} footer={<Btn kind="primary" disabled={busy} onClick={check(save)}>Save</Btn>}>
      <div className="tk-form">
        <Field label="Meeting link" hint="Every online class in this batch uses it."><Input type="url" placeholder="https://" value={f.meeting_url} onChange={on('meeting_url')} /></Field>
        {b.can_manage && <>
          <Field label="Main trainer"><Select value={f.trainer_id} onChange={on('trainer_id')} blank="Not decided" options={b.trainers.map((t) => ({ value: t.id, label: t.name }))} /></Field>
          <Field label="Usual days"><DayPicker value={f.days} onChange={(d) => setF({ ...f, days: d })} /></Field>
          <div className="tk-2"><Field label="Starts"><Input type="time" value={f.start} onChange={on('start')} /></Field><Field label="Ends" error={show.end}><Input type="time" value={f.end} onChange={on('end')} /></Field></div>
          <Field label="Seats" hint="Leave empty for no limit." error={show.capacity}><Input type="number" min={1} max={1000} value={f.capacity} onChange={on('capacity')} /></Field>
          <Note>These fill in new classes. Classes already on the calendar do not move.</Note>
        </>}
      </div>
    </Drawer>
  );
}

function Merge({ batch, onClose }) {
  const navigate = useNavigate();
  const q = useLoad(() => crmApi.batches());
  const [to, setTo] = useState('');
  const [busy, run] = useAction();
  const go = () => run(() => coursesApi.mergeBatches(batch.program_id, { source_batch_id: batch.id, target_batch_id: to }), 'Batches merged').then((r) => r && navigate(`/trainer/batches/${to}`));
  return (
    <Drawer title={`Merge ${batch.name}`} width={420} onClose={onClose} busy={busy} footer={<Btn kind="danger" disabled={!to || busy} onClick={go}>Merge</Btn>}>
      <div className="tk-form"><Note tone="warn">All {plural(batch.student_count, 'student')} move to the batch you pick, and {batch.name} is closed. This cannot be undone.</Note>
        <Field label="Move everyone to"><BatchSelect value={to} onChange={setTo} loading={q.loading} rows={(q.data || []).filter((b) => b.program_id === batch.program_id && b.id !== batch.id && b.status === 'active')} /></Field></div>
    </Drawer>
  );
}

const Overview = ({ b, students, go, reload }) => {
  const now = new Date();
  const next = b.classes.filter((c) => c.completion_status === 'pending' && !c.ended_at && new Date(c.ends_at) > now).slice(0, 5);
  const wrap = b.classes.filter((c) => c.completion_status === 'pending' && new Date(c.ends_at) <= now).slice(-5).reverse();
  const risk = (students.data || []).filter((s) => s.risk.length);
  const viewOnly = isViewer();
  const behind = b.topics_planned - b.topics_covered;
  return (
    <div className="tk-stack">
      <Stats items={[
        { label: 'Students', value: b.capacity ? `${b.student_count} of ${b.capacity}` : b.student_count, onClick: () => go('students') },
        { label: 'Classes held', value: `${b.classes_held} of ${b.classes_total}`, onClick: () => go('schedule') },
        { label: 'Attendance', value: b.attendance_pct == null ? 'None yet' : `${b.attendance_pct}%`, bad: b.attendance_pct != null && b.attendance_pct < 75 },
        { label: 'Topics covered', value: `${b.topics_covered} of ${b.topics_total}`, onClick: () => go('syllabus') },
        { label: 'Students at risk', value: risk.length, bad: risk.length > 0, onClick: () => go('students') },
        { label: 'Ends', value: fmtDate(b.end_date) },
      ]} />
      <div className="tk-grid">
        <div className="tk-stack c7">
          <Panel title="Next classes" end={<Btn kind="quiet" size="sm" onClick={() => go('schedule')}>Full schedule</Btn>}>
            {next.length ? <ul className="tk-list">{next.map((c) => <li key={c.id}><span className="tk-b tk-small" style={{ width: 86 }}>{fmtDay(c.starts_at)}</span><ClassLine cls={{ ...c, batch_name: c.module_name }} showTrainer end={<StartButton cls={c} size="sm" onDone={reload} />} /></li>)}</ul> : <Empty title="Nothing scheduled" text="Add the coming classes so students can see them." />}
          </Panel>
          {wrap.length > 0 && <Panel title="Waiting for wrap up" count={wrap.length} hot><ul className="tk-list">{wrap.map((c) => <li key={c.id}><span className="tk-b tk-small" style={{ width: 86 }}>{fmtDay(c.starts_at)}</span><ClassLine cls={{ ...c, batch_name: c.trainer_name }} end={<Btn size="sm" onClick={() => go(null, `/trainer/class/${c.id}${viewOnly ? '' : '?wrap=1'}`)}>{viewOnly ? 'Open' : 'Wrap up'}</Btn>} /></li>)}</ul></Panel>}
        </div>
        <div className="tk-stack c5">
          <Panel title="Syllabus pace" pad>
            {b.topics_total ? <div style={{ display: 'grid', gap: 8 }}><Bar label="Syllabus covered" value={pct(b.topics_covered, b.topics_total)} mark={pct(b.topics_planned, b.topics_total)} />
              <div>{b.overdue_modules ? `${plural(b.overdue_modules, 'module')} past the end date.` : behind > 0 ? `${plural(behind, 'topic')} behind the plan.` : 'On time.'} <span className="tk-mute">{pct(b.topics_covered, b.topics_total)}% covered, {pct(b.topics_planned, b.topics_total)}% planned by today.</span></div>
              <div><Btn size="sm" onClick={() => go('syllabus')}>Open syllabus</Btn></div></div> : <span className="tk-mute">This course has no topics yet.</span>}
          </Panel>
          <Panel title="Needs attention" count={risk.length} hot>
            {risk.length ? <ul className="tk-list tk-scroll">{risk.slice(0, 8).map((s) => <li key={s.id}><b className="tk-grow">{s.name}</b><RiskTags risk={s.risk} /></li>)}</ul> : <Empty title="Nobody at risk" text="Attendance, homework and marks are on track." />}
          </Panel>
        </div>
      </div>
    </div>
  );
};

const Schedule = ({ b }) => {
  const navigate = useNavigate();
  const [now] = useState(() => Date.now());
  const coming = b.classes.filter((c) => c.completion_status === 'pending' && new Date(c.ends_at) > now);
  const past = b.classes.filter((c) => !coming.includes(c));
  const [show, setShow] = useState(coming.length || !past.length ? 'coming' : 'past');
  return (
    <DataTable key={show} rows={show === 'coming' ? coming : past} filters={<Seg label="Classes" value={show} onChange={setShow} items={[{ key: 'coming', label: `Coming up ${coming.length}` }, { key: 'past', label: `Past ${past.length}` }]} />} onRow={(c) => navigate(`/trainer/class/${c.id}`)} search={(c) => `${c.title} ${c.module_name || ''}`} exportName={`${b.name} classes`} minWidth={760} sort={{ key: 'starts_at', desc: show === 'past' }}
      empty={<Empty title={show === 'coming' ? 'Nothing coming up' : 'No past classes'} text={show === 'coming' ? 'Use Schedule to add one, or a whole repeating set.' : 'Finished classes appear here.'} />} columns={[
        { key: 'starts_at', label: 'When', render: (c) => <><b>{fmtDay(c.starts_at)}</b><div className="tk-mute tk-small">{fmtTime(c.starts_at)} to {fmtTime(c.ends_at)}</div></> },
        { key: 'title', label: 'Class', render: (c) => <><div className="tk-b">{c.title}</div><div className="tk-mute tk-small">{[c.module_name, c.combined_id && `shared: ${c.batch_names}`].filter(Boolean).join(', ')}</div></> },
        { key: 'trainer_name', label: 'Trainer' },
        { key: 'present_count', label: 'Present', align: 'r', render: (c) => (c.register_taken ? `${c.present_count} of ${b.student_count}` : <span className="tk-faint">—</span>) },
        { key: 'recording_count', label: 'Recording', render: (c) => (c.recording_count ? <Tag tone="info">Yes</Tag> : c.completion_status === 'completed' ? <Tag tone="warn">Missing</Tag> : '—') },
        { key: 'completion_status', label: 'Status', render: (c) => <ClassTag cls={c} /> },
      ]} />
  );
};

export default function Batch() {
  const { batchId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = useLoad(() => crmApi.batch(batchId), [batchId]);
  const students = useLoad(() => crmApi.students({ batch_id: batchId }), [batchId]);
  const files = useLoad(() => crmApi.batchFiles(batchId), [batchId]);
  const mods = useLoad(() => crmApi.batchSyllabus(batchId), [batchId]);
  const [open, setOpen] = useState(params.get('edit') === '1' ? 'edit' : null);
  const [confirm, ask] = useConfirm();
  const [, run] = useAction();
  const tab = params.get('tab') || 'overview';
  const viewer = isViewer();
  const go = (t, path) => (path ? navigate(path) : setParams(t === 'overview' ? {} : { tab: t }));
  useEffect(() => { joinBatch(batchId); return () => leaveBatch(batchId); }, [batchId]);
  const reload = () => { q.reload(); students.reload(); mods.reload(); };
  const b = q.data;
  if (!b) return <Page title="Batch" back={{ to: '/trainer/batches', label: 'Batches' }}><Panel><Loaded q={q}>{() => null}</Loaded></Panel></Page>;
  const live = b.classes.find((c) => c.started_at && !c.ended_at && c.completion_status === 'pending') || b.classes.find((c) => c.id === b.next_class_id);
  const finish = () => ask({ title: `Finish ${b.name}?`, text: 'It moves to finished batches. Students keep their files and marks.', yes: 'Finish batch', run: () => run(() => coursesApi.completeBatch(b.program_id, b.id), 'Batch finished').then(reload) });
  const remove = () => ask({ title: `Delete ${b.name}?`, text: 'Nothing is in this batch yet. This cannot be undone.', yes: 'Delete', danger: true, run: () => run(() => coursesApi.deleteBatch(b.program_id, b.id), 'Batch deleted').then((r) => r && navigate('/trainer/batches')) });
  return (
    <Page back={{ to: '/trainer/batches', label: 'Batches' }} title={<>{b.name} {b.status !== 'active' && <Tag>Finished</Tag>}</>}
      sub={[b.program_name, b.trainer_name || 'No main trainer', timetable(b), b.next_class_at && `next ${fmtWhen(b.next_class_at)}`].filter(Boolean).join(' · ')}
      actions={(
        <>
          {!b.meeting_url && <Btn onClick={() => setOpen('edit')}>Add meeting link</Btn>}
          {b.meeting_url && !live?.started_at && <Btn href={b.meeting_url}>Open meeting</Btn>}
          <Btn onClick={() => setOpen('schedule')}>Schedule</Btn>
          {live && <StartButton cls={live} onDone={reload} />}
          <More items={[{ label: 'Batch settings', onClick: () => setOpen('edit') }, b.can_manage && b.status === 'active' && { label: 'Merge into another batch', onClick: () => setOpen('merge') }, b.can_manage && b.status === 'active' && { label: 'Finish batch', onClick: finish }, b.can_manage && b.can_delete && { label: 'Delete batch', danger: true, onClick: remove }]} />
        </>
      )}
      tabs={<Tabs value={tab} onChange={go} label="Batch sections" items={[{ key: 'overview', label: 'Overview' }, { key: 'posts', label: 'Posts' }, { key: 'schedule', label: 'Schedule' }, { key: 'syllabus', label: 'Syllabus' }, { key: 'files', label: 'Files' }, { key: 'assignments', label: 'Assignments' }, { key: 'marks', label: 'Marks' }, { key: 'students', label: 'Students', count: b.student_count }]} />}>
      {tab === 'overview' ? <Overview b={b} students={students} go={go} reload={reload} /> : (
        <Panel>
          {tab === 'posts' && <Posts batchId={batchId} api={staffPostsApi} staff readOnly={viewer} onSocketEvent={onSocketEvent} upload={put} />}
          {tab === 'schedule' && <Schedule b={b} />}
          {tab === 'syllabus' && <BatchSyllabus batch={b} onChanged={q.reload} />}
          {tab === 'files' && <Loaded q={files}>{(d) => <Files {...d} programId={b.program_id} batch={b} modules={(mods.data?.modules || []).map((m) => ({ id: m.module_id, name: m.name }))} reload={files.reload} />}</Loaded>}
          {tab === 'assignments' && <AssignmentsTable batch={b} />}
          {tab === 'marks' && <Marks batchId={batchId} name={b.name} />}
          {tab === 'students' && <Loaded q={students}>{(rows) => <StudentsTable rows={rows} inBatch reload={reload} />}</Loaded>}
        </Panel>
      )}
      {open === 'edit' && <EditBatch batch={b} onClose={() => setOpen(null)} onDone={q.reload} />}
      {open === 'merge' && <Merge batch={b} onClose={() => setOpen(null)} />}
      {open === 'schedule' && <ScheduleDrawer batchId={batchId} onClose={() => setOpen(null)} onDone={reload} />}
      {confirm}
    </Page>
  );
}
