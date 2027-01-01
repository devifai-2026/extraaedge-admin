import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bar, DataTable, Empty, Loaded, Page, Panel, Select, Stats, Tabs, Tag } from '../../components/TrainerKit';
import { fmtAgo, fmtDate, pct, plural, useCourse, useLoad } from '../../components/TrainerKit/util';
import { assessmentsApi, coursesApi, lmsFeedbackApi, trainerPerformanceApi } from '../../lib/endpoints';
import { hasTab } from '../../lib/rbac';
import { crmApi } from '../../lib/trainerCrmApi';
import LmsAnalytics from '../LMS/LmsAnalytics';

const STATUS = { on_time: ['good', 'On time'], late: ['warn', 'Finished late'], overdue: ['bad', 'Overdue'], running: ['info', 'Running'], coming: ['', 'Not started'], unscheduled: ['', 'No dates'] };
const share = (v, low) => (v == null ? <span className="tk-faint">None yet</span> : <Tag tone={v < low ? 'bad' : 'good'}>{v}%</Tag>);
const score = (key, label) => ({ key, label, align: 'r', value: (r) => (r[key] == null ? null : Math.round(Number(r[key]))), render: (r) => (r[key] == null ? '—' : Math.round(Number(r[key]))) });

const Trainers = ({ rows }) => (
  <DataTable rows={rows} idOf={(t) => t.trainer_id || 'none'} exportName="trainers" minWidth={860} empty={<Empty title="No modules yet" />} columns={[
    { key: 'trainer_name', label: 'Trainer', render: (t) => <b>{t.trainer_name}</b> },
    { key: 'modules', label: 'Modules', align: 'r' }, { key: 'on_time', label: 'On time', align: 'r' }, { key: 'late', label: 'Late', align: 'r' },
    { key: 'overdue', label: 'Overdue', align: 'r', render: (t) => (t.overdue ? <Tag tone="bad">{t.overdue}</Tag> : 0) }, { key: 'extensions', label: 'Extensions', align: 'r' },
    { key: 'on_time_pct', label: 'On-time rate', align: 'r', render: (t) => share(t.on_time_pct, 70) },
    { key: 'classes_completed', label: 'Classes held', align: 'r', render: (t) => `${t.classes_completed} of ${t.classes_planned}` },
    { key: 'attendance_pct', label: 'Attendance', align: 'r', render: (t) => share(t.attendance_pct, 75) },
    { key: 'avg_rating', label: 'Student rating', align: 'r', render: (t) => (t.avg_rating == null ? '—' : `${t.avg_rating} of 5`) },
  ]} />
);
const Modules = ({ rows }) => {
  const [show, setShow] = useState('');
  return (
    <DataTable rows={show ? rows.filter((r) => (show === 'ext' ? r.extension_count > 0 : r.status === show)) : rows} idOf={(r) => `${r.module_id}:${r.batch_id}:${r.trainer_id}`} search={(r) => `${r.module_name} ${r.course_name} ${r.batch_name || ''} ${r.trainer_name || ''}`} exportName="modules" minWidth={980}
      filters={<Select aria-label="Status" value={show} onChange={(e) => setShow(e.target.value)} blank="Every status" options={[...Object.entries(STATUS).map(([value, [, label]]) => ({ value, label })), { value: 'ext', label: 'Extended' }]} />}
      empty={<Empty title="No modules here" />} columns={[
        { key: 'module_name', label: 'Module', render: (r) => <><b>{r.module_name}</b><div className="tk-mute tk-small">{r.course_name}</div></> },
        { key: 'batch_name', label: 'Batch', render: (r) => r.batch_name || 'All batches' }, { key: 'trainer_name', label: 'Trainer', render: (r) => (r.trainer_name ? <>{r.trainer_name}{r.is_owner === false && <div className="tk-mute tk-small">Stand-in</div>}</> : <span className="tk-faint">None</span>) },
        { key: 'start_date', label: 'Start', render: (r) => fmtDate(r.start_date) }, { key: 'end_date', label: 'End', render: (r) => fmtDate(r.end_date) },
        { key: 'classes_completed', label: 'Classes', align: 'r', render: (r) => `${r.classes_completed} of ${r.classes_planned}` },
        { key: 'status', label: 'Status', value: (r) => STATUS[r.status][1], render: (r) => <><Tag tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</Tag>{r.days_late > 0 && <div className="tk-small" style={{ color: '#a9221a' }}>{plural(r.days_late, 'day')} late</div>}{r.ready_to_close && <div className="tk-mute tk-small">All classes held. Close this module in the batch syllabus.</div>}</> },
        { key: 'extension_count', label: 'Extended', value: (r) => (r.extension_count ? `${r.extension_count}: ${r.extension_reasons.join('; ')}` : ''), render: (r) => (r.extension_count ? <span className="tk-small">{plural(r.extension_count, 'time')}: {r.extension_reasons.join('; ')}</span> : '—') },
      ]} />
  );
};
const BatchRows = ({ rows }) => {
  const navigate = useNavigate();
  return <DataTable rows={rows} onRow={(b) => navigate(`/trainer/batches/${b.id}`)} search={(b) => `${b.name} ${b.program_name}`} exportName="batch report" minWidth={860} empty={<Empty title="No batches yet" />} columns={[
    { key: 'name', label: 'Batch', render: (b) => <><b>{b.name}</b><div className="tk-mute tk-small">{b.program_name}</div></> }, { key: 'trainer_name', label: 'Trainer' }, { key: 'student_count', label: 'Students', align: 'r' },
    { key: 'classes_held', label: 'Classes held', align: 'r', render: (b) => `${b.classes_held} of ${b.classes_total}` },
    { key: 'attendance_pct', label: 'Attendance', align: 'r', render: (b) => share(b.attendance_pct, 75) },
    { key: 'cov', label: 'Syllabus', width: 170, value: (b) => pct(b.topics_covered, b.topics_total), render: (b) => (b.topics_total ? <div className="tk-row"><span className="tk-grow"><Bar label="Syllabus" value={pct(b.topics_covered, b.topics_total)} mark={pct(b.topics_planned, b.topics_total)} /></span>{pct(b.topics_covered, b.topics_total)}%</div> : <span className="tk-faint">No topics</span>) },
    { key: 'overdue_modules', label: 'Late modules', align: 'r', render: (b) => (b.overdue_modules ? <Tag tone="bad">{b.overdue_modules}</Tag> : 0) }, { key: 'end_date', label: 'Ends', render: (b) => fmtDate(b.end_date) },
  ]} />;
};

function Ranking() {
  const courses = useLoad(() => coursesApi.list());
  const options = (courses.data || []).map((c) => ({ value: c.id, label: c.name }));
  const [pick, setPick] = useCourse(options);
  const id = pick || courses.data?.[0]?.id || '';
  const q = useLoad(() => (id ? assessmentsApi.leaderboard(id) : Promise.resolve({ data: courses.data ? [] : null })), [id, !!courses.data]);
  return (
    <>
      <div className="tk-tools"><Select aria-label="Course" value={id} onChange={(e) => setPick(e.target.value)} options={options} /><span className="tk-mute">Scores are out of 100</span></div>
      <Loaded q={q}>{(rows) => <DataTable rows={rows.map((r, i) => ({ ...r, rank: i + 1 }))} idOf={(r) => r.student_id} exportName={rows.length ? 'leaderboard' : undefined} name="leaderboard" pin="name" minWidth={720} empty={<Empty title="No scores yet" text="Scores appear once students attend, take tests and hand in projects." />} columns={[
        { key: 'rank', label: 'Rank', width: 70 }, { key: 'name', label: 'Student', render: (r) => <b>{r.name}</b> }, score('total', 'Total'), score('test_score', 'Tests'), score('project_score', 'Projects'), score('capstone_score', 'Capstone'), score('interview_score', 'Interview'), score('attendance_pct', 'Attendance'),
      ]} />}</Loaded>
    </>
  );
}

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const summary = useLoad(() => trainerPerformanceApi.summary());
  const report = useLoad(() => trainerPerformanceApi.report());
  const batches = useLoad(() => crmApi.batches());
  const marking = useLoad(() => crmApi.markingReport());
  const feedback = useLoad(() => lmsFeedbackApi.staffList({}));
  const analytics = hasTab('lms.analytics');
  const tab = params.get('tab') || 'batches';
  // One module can have a row per trainer: count it once in the totals.
  const modules = [...new Map((report.data?.rows || []).filter((r) => r.is_owner !== false).map((r) => [`${r.module_id}:${r.batch_id}`, r.status])).values()];
  const have = (s) => modules.filter((x) => x === s).length;
  const judged = have('on_time') + have('late') + have('overdue');
  const m = marking.data || []; const marked = m.reduce((n, x) => n + x.marked, 0);
  const wait = m.reduce((n, x) => n + x.waiting, 0);
  const ratings = (feedback.data?.rows || []).filter((r) => r.rating);
  const go = (k) => setParams(k === 'batches' ? {} : { tab: k });
  return (
    <Page title="Reports" sub="How batches, trainers and marking are doing"
      tabs={<Tabs value={tab} onChange={go} items={[{ key: 'batches', label: 'Batches' }, { key: 'trainers', label: 'Trainers' }, { key: 'modules', label: 'Modules' }, { key: 'marking', label: 'Marking' }, { key: 'feedback', label: 'Student feedback', count: feedback.data?.rows?.length }, { key: 'ranking', label: 'Leaderboard' }, ...(analytics ? [{ key: 'analytics', label: 'Analytics' }] : [])]} />}>
      {tab === 'analytics' && analytics ? <LmsAnalytics embedded /> : <div className="tk-stack">
        <Stats items={[
          { label: 'Modules on time', value: judged ? `${pct(have('on_time'), judged)}%` : 'None yet', bad: judged > 0 && pct(have('on_time'), judged) < 70, onClick: () => go('modules') },
          { label: 'Modules overdue', value: have('overdue'), bad: have('overdue') > 0, onClick: () => go('modules') },
          { label: 'Classes held', value: (batches.data || []).reduce((n, b) => n + b.classes_held, 0), onClick: () => go('batches') },
          { label: 'Waiting for marks', value: wait, bad: wait > 0, onClick: () => go('marking') },
          { label: 'Average days to mark', value: marked ? Math.round((10 * m.reduce((n, x) => n + (x.avg_days || 0) * x.marked, 0)) / marked) / 10 : 'None yet', onClick: () => go('marking') },
          { label: 'Student rating', value: ratings.length ? `${Math.round((10 * ratings.reduce((n, r) => n + Number(r.rating), 0)) / ratings.length) / 10} of 5` : 'None yet', onClick: () => go('feedback') },
        ]} />
        <Panel>
          {tab === 'batches' && <Loaded q={batches}>{(rows) => <BatchRows rows={rows} />}</Loaded>}
          {tab === 'trainers' && <Loaded q={summary}>{(rows) => <Trainers rows={rows} />}</Loaded>}
          {tab === 'modules' && <Loaded q={report}>{(d) => <Modules rows={d.rows || []} />}</Loaded>}
          {tab === 'marking' && <Loaded q={marking}>{(rows) => <DataTable rows={rows} exportName="marking" minWidth={560} empty={<Empty title="Nothing handed in yet" />} columns={[
            { key: 'name', label: 'Course', render: (r) => <b>{r.name}</b> }, { key: 'waiting', label: 'Waiting', align: 'r', render: (r) => (r.waiting ? <Tag tone="bad">{r.waiting}</Tag> : 0) },
            { key: 'oldest', label: 'Oldest waiting', render: (r) => (r.oldest ? fmtAgo(r.oldest) : '—') }, { key: 'marked', label: 'Marked in 90 days', align: 'r' }, { key: 'avg_days', label: 'Average days to mark', align: 'r' },
          ]} />}</Loaded>}
          {tab === 'feedback' && <Loaded q={feedback}>{(d) => <DataTable rows={d.rows || []} search={(r) => `${r.student_name} ${r.trainer_name || ''} ${r.comment || ''}`} exportName="feedback" minWidth={820} empty={<Empty title="No feedback yet" text="Students are asked after classes and modules." />} columns={[
            { key: 'student_name', label: 'Student', render: (r) => <b>{r.student_name}</b> }, { key: 'about', label: 'About', value: (r) => (r.scope === 'class' ? r.class_title : r.module_name), render: (r) => (r.scope === 'class' ? r.class_title : r.module_name) || '—' }, { key: 'trainer_name', label: 'Trainer' },
            { key: 'rating', label: 'Rating', align: 'r', render: (r) => <Tag tone={r.rating <= 2 ? 'bad' : r.rating >= 4 ? 'good' : ''}>{r.rating} of 5</Tag> }, { key: 'comment', label: 'Comment', render: (r) => <span style={{ whiteSpace: 'pre-wrap' }}>{r.comment || '—'}</span> }, { key: 'submitted_at', label: 'When', render: (r) => fmtAgo(r.submitted_at) },
          ]} />}</Loaded>}
          {tab === 'ranking' && <Ranking />}
        </Panel>
      </div>}
    </Page>
  );
}
