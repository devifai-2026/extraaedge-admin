import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bar, Btn, DataTable, Empty, Loaded, Page, Panel, Select, Seg, Tag } from '../../components/TrainerKit';
import { fmtDate, fmtWhen, pct, timetable, useCourse, useLoad } from '../../components/TrainerKit/util';
import { crmApi } from '../../lib/trainerCrmApi';
import { auth } from '../../lib/api';
import BatchWizard from './BatchWizard';

export default function Batches() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = useLoad(() => crmApi.batches());
  const [show, setShow] = useState(params.get('course') && params.get('new') !== '1' ? 'all' : 'active');
  const courses = [...new Map((q.data || []).map((b) => [b.program_id, { value: b.program_id, label: b.program_name }])).values()];
  const linked = params.get('course');
  const [course, setCourse] = useCourse(courses, { linked });
  const mayCreate = auth.getUser()?.role !== 'trainer';
  const adding = params.get('new') === '1';
  const add = () => setParams({ new: '1' });
  return (
    <Page title="Batches" sub="Every batch, its pace and its next class" actions={mayCreate && <Btn kind="primary" onClick={add}>New batch</Btn>}>
      <Panel><Loaded q={q} rows={8}>{(all) => {
        const rows = all.filter((b) => (show === 'all' || (show === 'active') === (b.status === 'active')) && (!course || b.program_id === course));
        return (
          <DataTable rows={rows} search={(b) => `${b.name} ${b.program_name} ${b.trainer_name || ''}`} onRow={(b) => navigate(`/trainer/batches/${b.id}`)} exportName="batches" minWidth={980}
            filters={<><Seg label="Status" value={show} onChange={setShow} items={[{ key: 'active', label: 'Active' }, { key: 'past', label: 'Finished' }, { key: 'all', label: 'All' }]} />{courses.length > 1 && <Select aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)} blank="All courses" options={courses} />}</>}
            empty={<Empty title={all.length ? 'No batch here' : 'No batches yet'} text={mayCreate ? 'Create one: pick the days and time, and the whole calendar is filled for you.' : 'Your head trainer has not created a batch yet.'} action={mayCreate && <Btn kind="primary" onClick={add}>New batch</Btn>} />}
            columns={[
              { key: 'name', label: 'Batch', render: (b) => <><div className="tk-b">{b.name}</div><div className="tk-mute tk-small">{b.program_name}</div></> },
              { key: 'trainer_name', label: 'Trainer', render: (b) => b.trainer_name || <span className="tk-faint">Not decided</span> },
              { key: 'student_count', label: 'Students', align: 'r' },
              { key: 'time', label: 'Timetable', value: timetable, render: (b) => <span className="tk-small">{timetable(b) || <span className="tk-faint">Not set</span>}</span> },
              { key: 'next_class_at', label: 'Next class', render: (b) => (b.next_class_at ? <span className="tk-line">{fmtWhen(b.next_class_at)}</span> : <span className="tk-faint">None</span>) },
              { key: 'cov', label: 'Syllabus', width: 150, value: (b) => pct(b.topics_covered, b.topics_total), render: (b) => (b.topics_total ? <div className="tk-row"><div className="tk-grow"><Bar label={`${b.name} syllabus`} value={pct(b.topics_covered, b.topics_total)} mark={pct(b.topics_planned, b.topics_total)} /></div><span className="tk-num tk-small">{pct(b.topics_covered, b.topics_total)}%</span></div> : <span className="tk-faint">No topics</span>) },
              { key: 'attendance_pct', label: 'Attendance', align: 'r', render: (b) => (b.attendance_pct == null ? <span className="tk-faint">None yet</span> : <Tag tone={b.attendance_pct < 75 ? 'bad' : 'good'}>{b.attendance_pct}%</Tag>) },
              { key: 'end_date', label: 'Ends', render: (b) => <span className="tk-line">{fmtDate(b.end_date)}</span> },
              { key: 'overdue_modules', label: 'Status', render: (b) => (b.status !== 'active' ? <Tag>Finished</Tag> : b.overdue_modules ? <Tag tone="bad">Late</Tag> : <Tag tone="good">On time</Tag>) },
            ]} />
        );
      }}</Loaded></Panel>
      {adding && mayCreate && <BatchWizard courseId={linked || course} onClose={() => setParams({})} onDone={q.reload} />}
    </Page>
  );
}
