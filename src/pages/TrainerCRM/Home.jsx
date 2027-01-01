import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Bar, Btn, DataTable, Empty, Loaded, Page, Panel, Stats, Tag, Avatar } from '../../components/TrainerKit';
import { fmtAgo, fmtDate, fmtDay, fmtTime, fmtWhen, isViewer, pct, plural, useLoad } from '../../components/TrainerKit/util';
import { auth } from '../../lib/api';
import { coursesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { ExtendDialog } from '../Trainer/BatchPlan';
import { ClassLine, ClassTag, DoubtDrawer, DoubtsDrawer, RiskTags, StartButton } from './parts';
import ScheduleDrawer from './ScheduleDrawer';
import StudentDrawer from './StudentDrawer';

// Back from a class opened here returns here.
const HOME = { back: { to: '/trainer/home', label: 'Home' } };

const NextClass = ({ c, reload, onSchedule }) => (!c ? (
  <div className="tk-next"><div className="tk-grow"><h2>No upcoming class</h2><div className="m">Schedule one, or create a batch to fill the calendar.</div></div><Btn kind="primary" onClick={onSchedule}>Schedule class</Btn></div>
) : (
  <div className="tk-next">
    <div className="tk-grow" style={{ minWidth: 220 }}>
      <div className="m">{c.started_at ? 'Live now' : `Next class: ${fmtDay(c.starts_at)}, ${fmtTime(c.starts_at)} to ${fmtTime(c.ends_at)}`}</div>
      <h2>{c.title}</h2>
      <div className="m">{[c.batch_name, c.program_name, plural(c.student_count, 'student'), c.trainer_name || 'No trainer'].join(' · ')}</div>
    </div>
    {c.mode === 'online' && !c.meeting_url && <Link to={`/trainer/batches/${c.batch_id}?edit=1`} className="m">Add the meeting link</Link>}
    <Link className="tk-btn" to={`/trainer/class/${c.id}`} state={HOME}>Open class</Link>
    <StartButton cls={c} onDone={reload} />
  </div>
));

const Todo = ({ d, onDoubt, onExtend, navigate }) => {
  const n = d.wrap_up.length + d.marking.length + d.overdue_modules.length + d.doubts.length;
  const view = isViewer();
  const Item = ({ title, sub, action, onClick }) => <li><div className="tk-grow"><div className="tk-b tk-cut" title={title}>{title}</div><div className="tk-mute tk-small tk-cut">{sub}</div></div><Btn size="sm" onClick={onClick}>{action}</Btn></li>;
  return (
    <Panel title="To do" count={n} hot>
      {!n ? <Empty title="All caught up" text="Nothing is waiting for you." /> : (
        <ul className="tk-list tk-scroll">
          {d.wrap_up.map((c) => <Item key={c.id} title={c.title} sub={`${c.batch_name}, ${fmtWhen(c.starts_at)}`} action={view ? 'Open' : 'Wrap up'} onClick={() => navigate(`/trainer/class/${c.id}${view ? '' : '?wrap=1'}`, { state: HOME })} />)}
          {d.overdue_modules.map((m) => <Item key={`${m.batch_id}${m.module_id}`} title={`${m.module_name || m.name} is ${plural(m.days_late, 'day')} late`} sub={`${m.batch_name}, was due ${fmtDate(m.end_date)}`} action="Extend" onClick={() => onExtend(m)} />)}
          {d.marking.map((m) => <Item key={m.id} title={m.title} sub={`${m.to_mark} to mark, waiting since ${fmtAgo(m.waiting_since)}`} action={view ? 'Open' : 'Mark'} onClick={() => navigate(`/trainer/assignments/${m.kind}/${m.id}`)} />)}
          {d.doubts.map((t) => <Item key={t.id} title={t.title} sub={`Doubt from ${t.student_name}, ${fmtAgo(t.created_at)}`} action={view ? 'Open' : 'Reply'} onClick={() => onDoubt(t)} />)}
        </ul>
      )}
    </Panel>
  );
};

export default function Home() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = useLoad(() => crmApi.home());
  const courses = useLoad(() => coursesApi.list());
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const name = auth.getUser()?.name?.split(' ')[0];
  const showDoubts = params.get('doubts') === '1' && courses.data;
  // Beside the to-do list for a head trainer; under the batches for a trainer, who has no team table there.
  const risk = (d) => (
    <Panel title="Students at risk" count={d.totals.at_risk} hot end={d.totals.at_risk > d.at_risk.length && <Btn kind="quiet" size="sm" onClick={() => navigate('/trainer/students?show=risk')}>See all</Btn>}>
      {d.at_risk.length ? <ul className="tk-list tk-scroll">{d.at_risk.map((s) => <li key={s.id}><Avatar name={s.name} /><div className="tk-grow"><button type="button" className="tk-link" onClick={() => setOpen({ student: s })}>{s.name}</button> <span className="tk-mute tk-small">{s.batch_name}</span><div style={{ marginTop: 2 }}><RiskTags risk={s.risk} /></div></div></li>)}</ul> : <Empty title="Nobody at risk" text="Attendance and marks are on track." />}
    </Panel>
  );
  return (
    <Page title={name ? `Hello, ${name}` : 'Home'} sub={fmtDate(new Date(), true)} actions={<><Btn onClick={() => setParams({ doubts: '1' })}>Student doubts</Btn><Btn onClick={() => setOpen({ schedule: true })}>Schedule class</Btn></>}>
      <Loaded q={q} rows={9}>{(d) => (
        <div className="tk-stack">
          <NextClass c={d.next_class} reload={q.reload} onSchedule={() => setOpen({ schedule: true })} />
          <Stats items={[
            { label: 'Active batches', value: d.totals.batches, onClick: () => navigate('/trainer/batches') },
            { label: 'Active students', value: d.totals.students, onClick: () => navigate('/trainer/students') },
            { label: 'Classes to wrap up', value: d.totals.wrap_up, bad: d.totals.wrap_up > 0 },
            { label: 'Submissions to mark', value: d.totals.to_mark, bad: d.totals.to_mark > 0, onClick: () => navigate('/trainer/assignments') },
            { label: 'Students at risk', value: d.totals.at_risk, bad: d.totals.at_risk > 0, onClick: () => navigate('/trainer/students?show=risk') },
            d.totals.unassigned > 0 && { label: 'Without a batch', value: d.totals.unassigned, bad: true, onClick: () => navigate('/trainer/students?show=none') },
          ]} />
          <div className="tk-grid">
            <div className="tk-stack c8">
              <Panel title="Today" count={d.today.length} end={<Btn kind="quiet" size="sm" onClick={() => navigate('/trainer/calendar')}>Open calendar</Btn>}>
                {d.today.length ? <ul className="tk-list tk-scroll">{d.today.map((c) => <li key={c.id} className={c.started_at && !c.ended_at ? 'tk-now' : ''}><ClassLine cls={c} showTrainer={d.is_team_view} end={<><ClassTag cls={c} />{c.mine && <StartButton cls={c} size="sm" kind="" onDone={q.reload} />}</>} /></li>)}</ul>
                  : <Empty title="No classes today" text={d.next_class ? `The next one is ${fmtWhen(d.next_class.starts_at)}.` : 'The calendar is empty.'} />}
              </Panel>
              <Panel title="Batches" count={d.batches.length} end={<Btn kind="quiet" size="sm" onClick={() => navigate('/trainer/batches')}>See all</Btn>}>
                <DataTable rows={d.batches} pageSize={8} onRow={(b) => navigate(`/trainer/batches/${b.id}`)} minWidth={620} empty={<Empty title="No active batch" text="Create a batch to start teaching." action={<Btn onClick={() => navigate('/trainer/batches?new=1')}>New batch</Btn>} />} columns={[
                  { key: 'name', label: 'Batch', render: (b) => <><div className="tk-b">{b.name}</div><div className="tk-mute tk-small">{b.program_name}</div></> },
                  { key: 'cov', label: 'Syllabus covered', width: 210, value: (b) => pct(b.topics_covered, b.topics_total), render: (b) => (b.topics_total ? <div className="tk-row"><div className="tk-grow"><Bar label={`${b.name} syllabus`} value={pct(b.topics_covered, b.topics_total)} mark={pct(b.topics_planned, b.topics_total)} /></div><span className="tk-num tk-small">{b.topics_covered}/{b.topics_total}</span></div> : <span className="tk-faint">No topics</span>) },
                  { key: 'overdue_modules', label: 'Pace', render: (b) => (b.overdue_modules ? <Tag tone="bad">{plural(b.overdue_modules, 'module')} late</Tag> : b.topics_planned > b.topics_covered ? <Tag tone="warn">{plural(b.topics_planned - b.topics_covered, 'topic')} behind</Tag> : <Tag tone="good">On time</Tag>) },
                  { key: 'next_class_at', label: 'Next class', render: (b) => (b.next_class_at ? fmtWhen(b.next_class_at) : <span className="tk-faint">None planned</span>) },
                ]} />
              </Panel>
              {d.team.length > 0 && (
                <Panel title="Trainers this week">
                  <DataTable rows={d.team} pageSize={10} minWidth={560} columns={[
                    { key: 'name', label: 'Trainer', render: (t) => <span className="tk-row"><Avatar name={t.name} staff /><b>{t.name}</b>{t.on_leave && <Tag tone="warn">On leave today</Tag>}</span> },
                    { key: 'week_classes', label: 'Classes', align: 'r' }, { key: 'week_hours', label: 'Hours', align: 'r', render: (t) => t.week_hours ?? 0 },
                    { key: 'to_wrap_up', label: 'Not wrapped up', align: 'r', render: (t) => (t.to_wrap_up ? <Tag tone="bad">{t.to_wrap_up}</Tag> : 0) },
                    { key: 'go', label: '', plain: true, align: 'r', render: (t) => <Btn size="sm" kind="quiet" onClick={() => navigate(`/trainer/calendar?trainer=${t.id}`)}>Calendar</Btn> },
                  ]} />
                </Panel>
              )}
              {!d.is_team_view && risk(d)}
            </div>
            <div className="tk-stack c4">
              <Todo d={d} navigate={navigate} onDoubt={(t) => setOpen({ doubt: t })} onExtend={(m) => setOpen({ extend: { ...m, name: m.module_name || m.name } })} />
              {d.is_team_view && risk(d)}
            </div>
          </div>
        </div>
      )}</Loaded>
      {open?.schedule && <ScheduleDrawer onClose={close} onDone={q.reload} />}
      {open?.doubt && <DoubtDrawer thread={open.doubt} onClose={close} onDone={q.reload} />}
      {open?.extend && <ExtendDialog item={open.extend} onClose={close} onDone={() => { close(); q.reload(); }} />}
      {open?.student && <StudentDrawer student={open.student} onClose={close} />}
      {showDoubts && <DoubtsDrawer courses={courses.data} onClose={() => { setParams({}); q.reload(); }} />}
    </Page>
  );
}
