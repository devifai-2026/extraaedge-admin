// One class: start it, teach it, take the register, and wrap it up.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Btn, Check, DataTable, Drawer, Empty, Loaded, More, Note, Page, Panel, Seg, Tag } from '../../components/TrainerKit';
import { classState, fmtAgo, fmtDay, fmtTime, plural, toast, uploadFile, useAction, useLoad } from '../../components/TrainerKit/util';
import { auth } from '../../lib/api';
import { classesApi, communityApi } from '../../lib/endpoints';
import { joinBatch, leaveBatch, onSocketEvent } from '../../lib/socket';
import { crmApi } from '../../lib/trainerCrmApi';
import { Answers, AskQuestion, QuestionList } from './LiveQuestions';
import ScheduleDrawer from './ScheduleDrawer';
import WrapUp from './WrapUp';
import { StartButton } from './parts';
import useConfirm from './useConfirm';

function PickTopics({ data, onClose, onDone }) {
  const [on, setOn] = useState(() => new Set(data.topics.filter((t) => t.planned).map((t) => t.id)));
  const [busy, run] = useAction();
  const save = () => run(() => crmApi.setTopics(data.class.id, [...on]), 'Topics saved').then((r) => { if (r) { onDone(); onClose(); } });
  return (
    <Drawer title="Topics for this class" sub={data.class.module_name} width={440} onClose={onClose} busy={busy} footer={<Btn kind="primary" disabled={busy} onClick={save}>Save</Btn>}>
      <div className="tk-form">{data.topics.map((t) => <Check key={t.id} checked={on.has(t.id)} label={<>{t.title}{t.covered_on && <span className="tk-mute"> (covered)</span>}</>} onChange={() => { const n = new Set(on); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); setOn(n); }} />)}</div>
    </Drawer>
  );
}

function Recordings({ cls, rows, reload, mayAdd }) {
  const ref = useRef(null);
  const [pct, setPct] = useState(null);
  const [busy, run] = useAction();
  const add = (file) => run(async () => {
    setPct(0);
    try { const u = await uploadFile(file, 'recording', { onPct: setPct }); return await communityApi.addRecording(cls.id, { r2_key: u.r2_key, label: file.name.replace(/\.[^.]+$/, '').slice(0, 200) }); } finally { setPct(null); }
  }, 'Recording shared with students').then((r) => r && reload());
  const open = (id) => communityApi.recordingUrl(id).then((r) => window.open((r?.data ?? r).url, '_blank', 'noopener')).catch((e) => toast(e.message, true));
  return (
    <Panel title="Recording" end={mayAdd && <Btn size="sm" disabled={busy} onClick={() => ref.current.click()}>{pct == null ? 'Upload' : `Uploading ${pct}%`}</Btn>}>
      <input ref={ref} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) add(f); }} />
      {rows.length ? <ul className="tk-list">{rows.map((r) => <li key={r.id}><button type="button" className="tk-link tk-grow" onClick={() => open(r.id)}>{r.label || 'Recording'}</button><span className="tk-faint tk-small">{fmtAgo(r.created_at)}</span></li>)}</ul>
        : <div className="tk-pad tk-mute">No recording yet. Students are told when you add one.</div>}
    </Panel>
  );
}

export default function ClassPage() {
  const { classId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = useLoad(() => crmApi.klass(classId), [classId]);
  const asked = useLoad(() => classesApi.questionAnalytics(classId), [classId]);
  const [open, setOpen] = useState(params.get('wrap') === '1' ? 'wrap' : null);
  const [answer, setAnswer] = useState(null);
  const [confirm, ask] = useConfirm();
  const [busy, run] = useAction();
  const batchId = q.data?.class.batch_id;
  const { reload } = q; const { reload: reloadAsked } = asked;
  useEffect(() => {
    if (!batchId) return undefined;
    joinBatch(batchId);
    const off = ['lms:attendance-updated', 'lms:class-state'].map((n) => onSocketEvent(n, (e) => { if (e?.class_id === classId) { reload(); reloadAsked(); } }));
    return () => { off.forEach((f) => f()); leaveBatch(batchId); };
  }, [batchId, classId, reload, reloadAsked]);
  const role = auth.getUser()?.role;
  const viewer = role === 'branch_manager';
  if (!q.data) return <Page title="Class" back={{ to: '/trainer/calendar', label: 'Calendar' }}><Panel><Loaded q={q} rows={9}>{() => null}</Loaded></Panel></Page>;
  const d = q.data; const c = d.class;
  const [tone, state] = classState(c);
  const pending = c.completion_status === 'pending';
  const begun = c.started_at || new Date(c.starts_at) <= new Date();
  const live = pending && c.started_at && !c.ended_at;
  const planned = d.topics.filter((t) => t.planned || t.covered_here);
  const here = d.attendance.filter((s) => s.status === 'present').length;
  const mark = (s, status) => run(() => classesApi.editAttendance(c.id, { student_id: s.student_id, status })).then((r) => r && reload());
  const mayChange = pending || ['super_admin', 'head_trainer'].includes(role);
  const cancel = () => ask({ title: `Cancel ${c.title}?`, text: 'Students are told and it leaves the calendar.', yes: 'Cancel class', danger: true, run: () => run(() => classesApi.remove(c.id), 'Class cancelled').then((r) => r && navigate(`/trainer/batches/${c.batch_id}?tab=schedule`)) });
  const close = () => { setOpen(null); if (params.get('wrap')) setParams({}, { replace: true }); };
  const cols = [
    { key: 'name', label: 'Student', render: (s) => <><b>{s.name}</b>{s.reason && <div className="tk-mute tk-small">{s.reason}</div>}</> },
    { key: 'joined', label: 'Joined', value: (s) => s.join_mode || '', render: (s) => (s.join_mode ? (s.join_mode === 'online' ? 'Online' : 'In person') : <span className="tk-faint">No</span>) },
    { key: 'answered', label: 'Answers', align: 'r' },
    { key: 'status', label: 'Attendance', align: 'r', render: (s) => (viewer || !begun ? <Tag tone={s.status === 'present' ? 'good' : s.status === 'absent' ? 'bad' : ''}>{s.status === 'present' ? 'Present' : s.status === 'absent' ? 'Absent' : 'Not marked'}</Tag>
      : <Seg label={s.name} value={s.status} onChange={(v) => !busy && v !== s.status && mark(s, v)} items={[{ key: 'present', label: 'Present', tone: 'good' }, { key: 'absent', label: 'Absent', tone: 'bad' }]} />) },
  ];
  const shown = answer && (asked.data || []).find((x) => x.id === answer);
  return (
    <Page back={{ to: `/trainer/batches/${c.batch_id}`, label: c.batch_name }} title={<>{c.title} <Tag tone={tone}>{state}</Tag></>}
      sub={[`${fmtDay(c.starts_at)}, ${fmtTime(c.starts_at)} to ${fmtTime(c.ends_at)}`, c.program_name, c.module_name, c.trainer_name || 'No trainer', c.mode === 'offline' ? 'In person' : 'Online'].filter(Boolean).join(' · ')}
      actions={(
        <>
          {!viewer && live && <Btn onClick={() => setOpen('ask')}>Ask a question</Btn>}
          {!viewer && <StartButton cls={c} kind={begun && !live ? '' : 'primary'} onDone={reload} />}
          {!viewer && begun && mayChange && <Btn kind={pending ? 'primary' : ''} onClick={() => setOpen('wrap')}>{pending ? 'Wrap up' : 'Change wrap up'}</Btn>}
          <More items={[pending && !viewer && !c.started_at && { label: 'Edit or move', onClick: () => setOpen('edit') }, pending && !viewer && !c.started_at && { label: 'Cancel class', danger: true, onClick: cancel }]} />
        </>
      )}>
      <div className="tk-stack">
        {c.mode === 'online' && pending && !c.meeting_url && <Note tone="warn"><span className="tk-grow">No meeting link, so students cannot join.</span><Btn size="sm" onClick={() => navigate(`/trainer/batches/${c.batch_id}?edit=1`)}>Add link</Btn></Note>}
        {c.completion_status === 'not_conducted' && <Note tone="bad">Did not happen{c.completion_note ? `: ${c.completion_note}` : ''}{c.auto_marked_at ? ' (closed automatically because nobody wrapped it up)' : ''}</Note>}
        <div className="tk-grid">
          <Panel className="c8" title="Register" end={<span className="tk-mute">{d.register_taken || here ? `${here} of ${d.attendance.length} present` : begun ? 'Not taken yet' : plural(d.attendance.length, 'student')}</span>}>
            <DataTable rows={d.attendance} idOf={(s) => s.student_id} columns={cols} pageSize={50} minWidth={520} search={d.attendance.length > 12 ? (s) => s.name : undefined} exportName={d.register_taken ? `${c.title} register` : undefined}
              empty={<Empty title="No students in this batch" text="Add students to the batch and they appear here." />} />
          </Panel>
          <div className="tk-stack c4">
            <Panel title="Topics" count={planned.length} end={!viewer && pending && d.topics.length > 0 && <Btn size="sm" onClick={() => setOpen('topics')}>Choose</Btn>}>
              {planned.length ? <ul className="tk-list">{planned.map((t) => <li key={t.id}><span className="tk-grow">{t.title}</span>{t.covered_on && <Tag tone="good">Covered</Tag>}</li>)}</ul> : <div className="tk-pad tk-mute">{d.topics.length ? 'No topic picked for this class.' : 'This course has no topics yet.'}</div>}
            </Panel>
            <Panel title="Questions" count={asked.data?.length}>{asked.data ? <QuestionList rows={asked.data} onOpen={setAnswer} /> : <Loaded q={asked} rows={2}>{() => null}</Loaded>}</Panel>
            <Recordings cls={c} rows={d.recordings} reload={reload} mayAdd={!viewer} />
            {d.homework.length > 0 && <Panel title="Homework"><ul className="tk-list">{d.homework.map((h) => <li key={h.id}><button type="button" className="tk-link" onClick={() => navigate(`/trainer/assignments/homework/${h.id}`)}>{h.title}</button></li>)}</ul></Panel>}
          </div>
        </div>
      </div>
      {open === 'wrap' && !viewer && <WrapUp data={d} onClose={close} onDone={reload} />}
      {open === 'ask' && <AskQuestion cls={c} onClose={() => setOpen(null)} onDone={reloadAsked} />}
      {open === 'topics' && <PickTopics data={d} onClose={() => setOpen(null)} onDone={reload} />}
      {open === 'edit' && <ScheduleDrawer cls={c} onClose={() => setOpen(null)} onDone={reload} />}
      {shown && <Answers cls={c} q={shown} onClose={() => setAnswer(null)} onDone={reloadAsked} />}
      {confirm}
    </Page>
  );
}
