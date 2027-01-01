// One form for homework, tests and projects, with a due date per batch.
import { useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import { Area, Btn, Check, Drawer, Field, IconBtn, Input, Loaded, Note, Seg, Select } from '../../components/TrainerKit';
import { istDay, istHM, plural, plusDays, toInstant, useErrors, useAction, useLoad } from '../../components/TrainerKit/util';
import { coursesApi } from '../../lib/endpoints';
import { cleanOptions } from '../../lib/quizOptions';
import { crmApi } from '../../lib/trainerCrmApi';

const NAMES = { homework: 'Homework', test: 'Test', project: 'Project' };
const local = (iso) => (iso ? `${istDay(iso)}T${istHM(iso)}` : '');
const instant = (v) => (v ? toInstant(v.slice(0, 10), v.slice(11, 16)) : null);
const blankQ = () => ({ key: crypto.randomUUID(), q: '', options: ['', '', '', ''], correct_index: null, marks: 1 });

function Questions({ list, onChange }) {
  const put = (i, next) => onChange(list.map((q, j) => (j === i ? { ...q, ...next } : q)));
  const drop = (i, k) => { const q = list[i]; put(i, { options: q.options.filter((_, j) => j !== k), correct_index: q.correct_index === k || q.correct_index === null ? null : q.correct_index > k ? q.correct_index - 1 : q.correct_index }); };
  return (
    <div className="tk-stack">
      {list.map((q, i) => (
        <section key={q.key} className="tk-panel tk-pad" style={{ display: 'grid', gap: 7 }}>
          <div className="tk-row"><b>{i + 1}.</b><Input aria-label={`Question ${i + 1}`} placeholder="Question" value={q.q} maxLength={500} onChange={(e) => put(i, { q: e.target.value })} />
            <Input type="number" min={0} step="0.5" aria-label="Marks" title="Marks" style={{ width: 74, flex: 'none' }} value={q.marks} onChange={(e) => put(i, { marks: e.target.value })} />
            {list.length > 1 && <IconBtn label={`Remove question ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}><CloseIcon /></IconBtn>}</div>
          {q.options.map((o, k) => (
            <div key={k} className="tk-row"><input type="radio" name={q.key} aria-label={`Option ${k + 1} is correct`} title="Correct answer" checked={q.correct_index === k} onChange={() => put(i, { correct_index: k })} style={{ width: 16, height: 16, flex: 'none', accentColor: '#17693a' }} />
              <Input aria-label={`Option ${k + 1}`} placeholder={`Option ${k + 1}`} value={o} maxLength={300} onChange={(e) => put(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
              {q.options.length > 2 && <IconBtn label={`Remove option ${k + 1}`} onClick={() => drop(i, k)}><CloseIcon /></IconBtn>}</div>
          ))}
          {q.options.length < 6 && <div><Btn size="sm" kind="quiet" onClick={() => put(i, { options: [...q.options, ''] })}><AddIcon />Option</Btn></div>}
        </section>
      ))}
      <div><Btn onClick={() => onChange([...list, blankQ()])}><AddIcon />Question</Btn></div>
    </div>
  );
}

// item: the full assignment when editing.
export default function AssignmentForm({ item, batch, programId = '', kind: first = 'homework', onClose, onDone }) {
  const [kind, setKind] = useState(item?.kind || first);
  const [course, setCourse] = useState(item?.program_id || batch?.program_id || programId);
  const dues = (item?.batches || []).map((b) => local(b.due_at));
  const [f, setF] = useState({ title: item?.title || '', module_id: item?.module_id || '', brief: item?.brief || '', marking_scheme: item?.marking_scheme || '', max_marks: item?.max_marks ?? '', publish: item ? !!item.is_live : true });
  const [due, setDue] = useState(item ? dues[0] || '' : `${plusDays(istDay(), 7)}T23:59`);
  const [apart, setApart] = useState(new Set(dues).size > 1);
  const [picked, setPicked] = useState(() => (item ? Object.fromEntries(item.batches.map((b) => [b.batch_id, local(b.due_at)])) : batch ? { [batch.id]: '' } : {}));
  const [questions, setQuestions] = useState(() => (item?.questions?.length ? item.questions.map((q) => ({ ...q, key: crypto.randomUUID() })) : [blankQ()]));
  const [error, setError] = useState('');
  const [busy, run] = useAction();
  const courses = useLoad(() => coursesApi.list());
  const all = useLoad(() => crmApi.batches());
  const syllabus = useLoad(() => (course ? crmApi.syllabus(course) : Promise.resolve({ data: { modules: [] } })), [course]);
  const locked = !!item && item.submitted > 0;
  const wasEveryone = !!item && !item.batches.length;
  const chosen = Object.keys(picked);
  const rows = (all.data || []).filter((b) => b.program_id === course && (b.status === 'active' || picked[b.id] !== undefined));
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const flip = (id) => setPicked((p) => { const n = { ...p }; if (n[id] !== undefined) delete n[id]; else n[id] = due; return n; });
  const [show, check] = useErrors({ course: !course && 'Pick a course.', title: !f.title.trim() && 'Enter a title.' });
  const max = Number(f.max_marks) || (kind === 'project' ? 100 : 10);

  const save = () => {
    setError('');
    if (!chosen.length && !wasEveryone) { setError('Pick at least one batch.'); return; }
    let qs;
    if (kind === 'test' && !locked) {
      qs = questions.map((q) => ({ q: q.q.trim(), marks: Number(q.marks) || 0, ...cleanOptions(q.options, q.correct_index) }));
      const bad = qs.findIndex((q) => !q.q || q.options.length < 2 || q.correct_index === null);
      if (bad >= 0) { setError(`Question ${bad + 1} needs text, at least 2 options and a correct answer.`); return; }
    }
    const batches = chosen.length ? chosen.map((id) => ({ batch_id: id, due_at: instant(apart ? picked[id] : due) })) : undefined;
    const text = { title: f.title.trim(), ...(kind === 'test' ? { publish: f.publish, ...(qs ? { questions: qs } : {}) } : { brief: f.brief.trim() }) };
    run(() => (item ? crmApi.updateAssignment(kind, item.id, { ...text, batches })
      : crmApi.createAssignment({ ...text, kind, program_id: course, module_id: f.module_id || null, batches, ...(kind === 'test' ? {} : { max_marks: max }), ...(kind === 'project' && f.marking_scheme.trim() ? { marking_scheme: f.marking_scheme.trim() } : {}) })),
    item ? 'Saved' : kind === 'test' && !f.publish ? 'Draft saved' : 'Students have been told').then((r) => { if (r) { onDone?.(); onClose(); } });
  };
  return (
    <Drawer title={item ? `Edit ${NAMES[kind].toLowerCase()}` : 'New assignment'} sub={batch?.name || item?.program_name} width={kind === 'test' ? 680 : 520} onClose={onClose} busy={busy}
      footer={<>{error && <span role="alert" style={{ color: '#a9221a', marginRight: 'auto' }}>{error}</span>}<Btn kind="primary" disabled={busy} onClick={check(save)}>{item ? 'Save' : kind === 'test' && !f.publish ? 'Save draft' : 'Give to students'}</Btn></>}>
      <div className="tk-form">
        {!item && <Seg label="Type" value={kind} onChange={setKind} items={Object.entries(NAMES).map(([key, label]) => ({ key, label }))} />}
        {!item && !batch && !programId && <Field label="Course" need error={show.course}><Select value={course} onChange={(e) => { setCourse(e.target.value); setPicked({}); setF({ ...f, module_id: '' }); }} blank="Pick a course" options={(courses.data || []).map((c) => ({ value: c.id, label: c.name }))} /></Field>}
        <Field label="Title" need error={show.title}><Input value={f.title} onChange={on('title')} maxLength={200} autoFocus /></Field>
        {!item && <div className={kind === 'test' ? '' : 'tk-2'}><Field label="Module"><Select value={f.module_id} onChange={on('module_id')} blank="No module" options={(syllabus.data?.modules || []).map((m) => ({ value: m.id, label: m.name }))} /></Field>
          {kind !== 'test' && <Field label="Marks out of"><Input type="number" min={1} max={1000} placeholder={kind === 'project' ? '100' : '10'} value={f.max_marks} onChange={on('max_marks')} /></Field>}</div>}
        {kind !== 'test' && <Field label="Instructions"><Area rows={4} value={f.brief} onChange={on('brief')} maxLength={4000} /></Field>}
        {kind === 'project' && !item && <Field label="How it is marked"><Area rows={3} value={f.marking_scheme} onChange={on('marking_scheme')} maxLength={4000} placeholder="Example: design 30, code 50, demo 20" /></Field>}

        <div>
          <div className="tk-row wrap" style={{ marginBottom: 6 }}><b className="tk-grow">Batches{!wasEveryone && <em className="tk-need" aria-hidden="true"> *</em>}</b>{chosen.length > 1 && <Check label="Different due dates" checked={apart} onChange={(e) => { setApart(e.target.checked); setPicked((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v || due]))); }} />}</div>
          {wasEveryone && !chosen.length && <div style={{ marginBottom: 8 }}><Note>This reaches every batch of the course. Pick batches below only if you want to limit it or change the due date.</Note></div>}
          {!course ? <div className="tk-mute">Pick a course first.</div> : <Loaded q={all} rows={2}>{() => (rows.length ? (
            <div className="tk-panel"><ul className="tk-list">{rows.map((b) => (
              <li key={b.id}><span className="tk-grow"><Check label={`${b.name} (${plural(b.student_count, 'student')})`} checked={picked[b.id] !== undefined} onChange={() => flip(b.id)} /></span>
                {apart && picked[b.id] !== undefined && <Input type="datetime-local" aria-label={`Due for ${b.name}`} style={{ width: 200 }} value={picked[b.id]} onChange={(e) => setPicked({ ...picked, [b.id]: e.target.value })} />}</li>
            ))}</ul></div>
          ) : <Note tone="warn">This course has no active batch. Create one first.</Note>)}</Loaded>}
        </div>
        {!apart && (chosen.length > 0 || !wasEveryone) && <Field label="Due" hint="Leave empty for no due date."><Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></Field>}
        {kind === 'test' && <>
          {locked ? <Note>Students have taken this test, so its questions cannot change.</Note> : <><b>Questions <span className="tk-mute" style={{ fontWeight: 400 }}>Select the circle beside the correct answer.</span></b><Questions list={questions} onChange={setQuestions} /></>}
          <Check label="Students can take it now" checked={f.publish} onChange={(e) => setF({ ...f, publish: e.target.checked })} />
        </>}
      </div>
    </Drawer>
  );
}
