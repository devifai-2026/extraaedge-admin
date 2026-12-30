// The course workspace: syllabus on one screen, with files, assignments,
// trainers and the capstone beside it.
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import { Area, Btn, DataTable, Drawer, Empty, Field, IconBtn, Input, Loaded, More, Page, Panel, Select, Tabs, Tag } from '../../components/TrainerKit';
import { fmtDate, isViewer, plural, toast, useAction, useLoad } from '../../components/TrainerKit/util';
import { coursesApi, learningApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { CapstoneTab, TrainersTab } from '../Trainer/TrainerCourseDetail';
import AssignmentsTable from './AssignmentsTable';
import Files from './Files';
import SyllabusImport from './SyllabusImport';
import useConfirm from './useConfirm';

const notify = (kind, text) => toast(text, kind === 'error');
const Sort = ({ id, off, children }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: off });
  const grip = !off && <button type="button" ref={setActivatorNodeRef} className="tk-grip" aria-label="Drag to reorder" {...attributes} {...listeners}><DragIndicatorIcon /></button>;
  return <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.6 : 1, position: 'relative', zIndex: isDragging ? 5 : undefined, background: '#fff' }}>{children(grip)}</div>;
};
const Sorted = ({ ids, onMove, children }) => {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => { if (over && active.id !== over.id) onMove(ids.indexOf(active.id), ids.indexOf(over.id)); }}><SortableContext items={ids} strategy={verticalListSortingStrategy}>{children}</SortableContext></DndContext>;
};

function ModuleForm({ course, module, onClose, onDone }) {
  const [f, setF] = useState({ name: module?.name || '', days: module?.duration_days ?? '', description: module?.description || '', topics: '' });
  const [busy, run] = useAction();
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const days = Number(f.days);
  const save = () => run(() => (module ? coursesApi.updateModule(course.id, module.id, { name: f.name.trim(), duration_days: days, description: f.description.trim() })
    : crmApi.addModules(course.id, [{ name: f.name.trim(), duration_days: days, description: f.description.trim() || null, topics: f.topics.split('\n').map((t) => ({ title: t.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim() })).filter((t) => t.title) }])), module ? 'Module saved' : 'Module added').then((r) => { if (r) { onDone(); onClose(); } });
  return (
    <Drawer title={module ? 'Edit module' : 'Add module'} width={440} onClose={onClose} busy={busy} footer={<Btn kind="primary" disabled={busy || !f.name.trim() || !(days >= 1 && days <= 730)} onClick={save}>Save</Btn>}>
      <div className="tk-form">
        <Field label="Name"><Input value={f.name} onChange={on('name')} maxLength={160} autoFocus /></Field>
        <Field label="Length in days" hint="Used to plan the dates of each new batch."><Input type="number" min={1} max={730} value={f.days} onChange={on('days')} /></Field>
        {!module && <Field label="Topics" hint="One per line. You can paste a list."><Area rows={9} value={f.topics} onChange={on('topics')} /></Field>}
        <Field label="Description"><Area rows={2} value={f.description} onChange={on('description')} maxLength={2000} /></Field>
      </div>
    </Drawer>
  );
}

// Changes are kept here until Save, so a slip is never written straight away.
function Topics({ module: m, trainers, manage, onSaved }) {
  const first = useMemo(() => m.topics.map((t) => ({ ...t, key: t.id })), [m]);
  const [rows, setRows] = useState(first);
  const [add, setAdd] = useState('');
  const [busy, run] = useAction();
  const plain = (l) => JSON.stringify(l.map((t) => [t.id, t.title, t.hours ?? null, t.trainer_user_id ?? null]));
  const dirty = plain(rows) !== plain(first);
  const put = (key, next) => setRows((l) => l.map((t) => (t.key === key ? { ...t, ...next } : t)));
  const addLines = (text) => {
    const lines = text.split('\n').map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
    if (lines.length) setRows((l) => [...l, ...lines.map((title) => ({ key: crypto.randomUUID(), title: title.slice(0, 300), hours: null, trainer_user_id: null }))]);
    setAdd('');
  };
  const save = () => run(() => crmApi.saveTopics(m.id, rows.filter((t) => t.title.trim()).map(({ id, title, hours, trainer_user_id: who }) => ({ ...(id ? { id } : {}), title: title.trim(), hours: hours ?? null, trainer_user_id: who || null }))), 'Topics saved').then((r) => r && onSaved());
  const hours = rows.reduce((n, t) => n + (Number(t.hours) || 0), 0);
  return (
    <>
      {!rows.length && <Empty title="No topics in this module" text={manage ? 'Type below, or paste a whole list at once.' : 'The head trainer has not added topics yet.'} />}
      <Sorted ids={rows.map((t) => t.key)} onMove={(a, b) => setRows((l) => arrayMove(l, a, b))}>
        {rows.map((t, i) => (
          <Sort key={t.key} id={t.key} off={!manage}>{(grip) => (
            <div className="tk-topic">
              {grip}<span className="tk-faint tk-small tk-num" style={{ width: 20 }}>{i + 1}</span>
              {manage ? <>
                <input className="tk-ghost" aria-label={`Topic ${i + 1}`} value={t.title} maxLength={300} onChange={(e) => put(t.key, { title: e.target.value })} />
                <input className="tk-ghost" type="number" min={0} max={200} step="0.5" aria-label="Hours" placeholder="Hours" style={{ width: 64, flex: 'none', textAlign: 'right' }} value={t.hours == null ? '' : Number(t.hours)} onChange={(e) => put(t.key, { hours: e.target.value === '' ? null : Number(e.target.value) })} /><span className="tk-faint tk-small">hr</span>
                <span style={{ width: 150, flex: 'none' }}><Select aria-label="Trainer" value={t.trainer_user_id || ''} onChange={(e) => put(t.key, { trainer_user_id: e.target.value || null })} blank="Any trainer" options={trainers} /></span>
                <IconBtn label={`Remove ${t.title}`} onClick={() => setRows((l) => l.filter((x) => x.key !== t.key))}><CloseIcon /></IconBtn>
              </> : <><span className="t">{t.title}</span><span className="tk-mute tk-small">{[t.hours && `${Number(t.hours)} hr`, t.trainer_name].filter(Boolean).join(', ')}</span></>}
            </div>
          )}</Sort>
        ))}
      </Sorted>
      {manage && (
        <div className="tk-row wrap tk-pad" style={{ borderTop: '1px solid var(--tk-line)' }}>
          <Input style={{ flex: 1, minWidth: 200, width: 'auto' }} placeholder="Add a topic and press Enter, or paste a list" aria-label="Add topics" value={add} maxLength={300} onChange={(e) => setAdd(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLines(add); } }} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t.includes('\n')) { e.preventDefault(); addLines(add + t); } }} />
          <span className="tk-mute">{plural(rows.length, 'topic')}{hours > 0 && `, ${hours} hours`}</span>
          {dirty && <><Btn disabled={busy} onClick={() => setRows(first)}>Undo</Btn><Btn kind="primary" disabled={busy} onClick={save}>Save topics</Btn></>}
        </div>
      )}
    </>
  );
}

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
