// The course workspace: syllabus on one screen, with files, assignments,
// trainers and the capstone beside it.
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { arrayMove } from '@dnd-kit/sortable';
import AddIcon from '@mui/icons-material/Add';
import { Btn, DataTable, Empty, Loaded, More, Page, Panel, Tabs, Tag } from '../../components/TrainerKit';
import { fmtDate, isViewer, plural, toast, useAction, useLoad } from '../../components/TrainerKit/util';
import { coursesApi, learningApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { CapstoneTab, TrainersTab } from '../Trainer/TrainerCourseDetail';
import AssignmentsTable from './AssignmentsTable';
import Files from './Files';
import { ModuleForm, Sort, Sorted, Topics } from './SyllabusEdit';
import SyllabusImport from './SyllabusImport';
import useConfirm from './useConfirm';

const notify = (kind, text) => toast(text, kind === 'error');
function Syllabus({ course, q, manage, onImport }) {
  const mods = q.data.modules;
  const trainers = useLoad(() => coursesApi.listTrainers(course.id), [course.id]);
  const people = [...new Map((trainers.data || []).map((t) => [t.user_id, { value: t.user_id, label: t.user_name }])).values()];
  const [at, setAt] = useState(null);
  const [form, setForm] = useState(null);
  const [confirm, ask] = useConfirm();
  const [, run] = useAction();
  const m = mods.find((x) => x.id === at) || mods[0];
  const move = (a, b) => run(() => crmApi.orderModules(course.id, arrayMove(mods, a, b).map((x) => x.id)), 'Order saved').then(q.reload);
  const remove = () => ask({ title: `Delete ${m.name}?`, text: 'It is removed from the course with its topics.', yes: 'Delete', danger: true, run: () => run(() => coursesApi.deleteModule(course.id, m.id), 'Module deleted').then(q.reload) });
  const dialog = form && <ModuleForm course={course} module={form.module} onClose={() => setForm(null)} onDone={q.reload} />;
  if (!mods.length) return <Panel><Empty title="No syllabus yet" text="Upload your Excel, paste a list, or copy another course. It takes a minute." action={manage && <span className="tk-row" style={{ justifyContent: 'center' }}><Btn kind="primary" onClick={onImport}>Add syllabus</Btn><Btn onClick={() => setForm({})}>Add one module</Btn></span>} />{dialog}</Panel>;
  return (
    <div className="tk-grid">
      <Panel className="c4" title="Modules" count={mods.length} end={manage && <Btn size="sm" kind="quiet" onClick={() => setForm({})}><AddIcon />Module</Btn>}>
        <div className="tk-side"><Sorted ids={mods.map((x) => x.id)} onMove={move}>
          {mods.map((x, i) => (
            <Sort key={x.id} id={x.id} off={!manage}>{(grip) => (
              <div className={`tk-side-i ${x.id === m.id ? 'on' : ''}`}>{grip}
                <button type="button" className="tk-link tk-grow" style={{ textDecoration: 'none' }} aria-current={x.id === m.id} onClick={() => setAt(x.id)}>{i + 1}. {x.name}<div className="tk-mute tk-small" style={{ fontWeight: 400 }}>{plural(x.topics.length, 'topic')}{x.duration_days ? `, ${plural(x.duration_days, 'day')}` : ''}</div></button>
                {!x.duration_days && <Tag tone="warn">No length</Tag>}
              </div>
            )}</Sort>
          ))}
        </Sorted></div>
      </Panel>
      <Panel className="c8" title={m.name} end={<><span className="tk-mute">{[m.duration_days && plural(m.duration_days, 'day'), m.trainer_name, m.file_count > 0 && plural(m.file_count, 'file'), m.assignment_count > 0 && plural(m.assignment_count, 'assignment')].filter(Boolean).join(', ')}</span>{manage && <More items={[{ label: 'Edit name or length', onClick: () => setForm({ module: m }) }, { label: 'Delete module', danger: true, onClick: remove }]} />}</>}>
        {m.description && <div className="tk-pad tk-mute" style={{ paddingBottom: 6 }}>{m.description}</div>}
        <Topics key={`${m.id}${JSON.stringify(m.topics)}`} module={m} trainers={people} manage={manage} onSaved={q.reload} />
      </Panel>
      {dialog}{confirm}
    </div>
  );
}

export default function Course() {
  const { programId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const info = useLoad(() => coursesApi.get(programId), [programId]);
  const q = useLoad(() => crmApi.syllabus(programId), [programId]);
  const files = useLoad(() => learningApi.listMaterials(programId), [programId]);
  const batches = useLoad(() => crmApi.batches(), []);
  const [importing, setImporting] = useState(params.get('import') === '1');
  const asked = params.get('tab');
  const tab = ['syllabus', 'batches', 'files', 'assignments', 'trainers', 'capstone'].includes(asked) ? asked : 'syllabus';
  const course = { id: programId, name: info.data?.name || 'Course' };
  const canManage = !!q.data?.can_manage;
  const manage = canManage && !isViewer();
  const mine = (batches.data || []).filter((b) => b.program_id === programId);
  return (
    <Page back={{ to: '/trainer/courses', label: 'Courses' }} title={course.name} sub={q.data && `${plural(q.data.modules.length, 'module')}, ${plural(q.data.modules.reduce((n, m) => n + m.topics.length, 0), 'topic')}`}
      actions={canManage && <>{manage && <Btn onClick={() => setImporting(true)}>Add syllabus</Btn>}<Btn kind="primary" onClick={() => navigate(`/trainer/batches?new=1&course=${programId}`)}>New batch</Btn></>}
      tabs={<Tabs value={tab} onChange={(t) => setParams(t === 'syllabus' ? {} : { tab: t })} label="Course sections" items={[{ key: 'syllabus', label: 'Syllabus' }, { key: 'batches', label: 'Batches', count: mine.length }, { key: 'files', label: 'Files', count: files.data?.length }, { key: 'assignments', label: 'Assignments' }, { key: 'trainers', label: 'Trainers' }, { key: 'capstone', label: 'Capstone' }]} />}>
      {!q.data ? <Panel><Loaded q={q}>{() => null}</Loaded></Panel> : (
        <>
          {tab === 'syllabus' && <Syllabus course={course} q={q} manage={manage} onImport={() => setImporting(true)} />}
          {tab === 'batches' && <Panel><DataTable rows={mine} onRow={(b) => navigate(`/trainer/batches/${b.id}`)} empty={<Empty title="No batches yet" />} columns={[{ key: 'name', label: 'Batch', render: (b) => <b>{b.name}</b> }, { key: 'trainer_name', label: 'Trainer' }, { key: 'student_count', label: 'Students', align: 'r' }, { key: 'start_date', label: 'Starts', render: (b) => fmtDate(b.start_date, true) }, { key: 'end_date', label: 'Ends', render: (b) => fmtDate(b.end_date, true) }, { key: 'status', label: 'Status', render: (b) => <Tag tone={b.status === 'active' ? 'good' : ''}>{b.status === 'active' ? 'Active' : 'Finished'}</Tag> }]} /></Panel>}
          {tab === 'files' && <Panel><Loaded q={files}>{(rows) => <Files materials={rows} programId={programId} modules={q.data.modules} reload={files.reload} />}</Loaded></Panel>}
          {tab === 'assignments' && <Panel><AssignmentsTable programId={programId} /></Panel>}
          {tab === 'trainers' && <TrainersTab programId={programId} notify={notify} canManage={manage} />}
          {tab === 'capstone' && <CapstoneTab programId={programId} notify={notify} canManage={manage} />}
        </>
      )}
      {importing && q.data && <SyllabusImport course={course} existing={q.data.modules} onClose={() => { setImporting(false); if (params.get('import')) setParams({}); }} onDone={q.reload} />}
    </Page>
  );
}
