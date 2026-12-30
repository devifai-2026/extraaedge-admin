// Marking: students on the left, their work in the middle, marks on the right.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Area, Btn, Empty, Field, Input, Loaded, Note, Page, Panel, Seg, Tag } from '../../components/TrainerKit';
import { fmtDate, fmtWhen, plural, useAction, useLoad } from '../../components/TrainerKit/util';
import { auth } from '../../lib/api';
import { assessmentsApi, homeworkApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import AssignmentForm from './AssignmentForm';

const PIC = ['png', 'jpg', 'jpeg', 'gif', 'webp'];
const safe = (u) => (/^https?:\/\//i.test(u || '') ? u : null);
const waiting = (s) => s.submission_id && s.marks == null;

function Work({ s, item }) {
  if (!s.submission_id) return <Empty title="Nothing handed in" text={item.due_at ? `Due ${fmtWhen(item.due_at)}.` : ''} />;
  if (item.kind === 'test') {
    return <div className="tk-stack tk-pad">{(item.questions || []).map((q, i) => {
      const got = s.answers?.[i];
      return <div key={i}><b>{i + 1}. {q.q}</b>{q.options.map((o, k) => <div key={k} style={{ padding: '2px 0 2px 16px', color: k === q.correct_index ? '#17693a' : got === k ? '#a9221a' : undefined, fontWeight: k === q.correct_index || got === k ? 650 : 400 }}>{o}{k === q.correct_index && ' (correct)'}{got === k && ' (their answer)'}</div>)}{got == null && <div className="tk-mute" style={{ paddingLeft: 16 }}>No answer</div>}</div>;
    })}</div>;
  }
  const links = [['Live link', safe(s.live_url)], ['Code', safe(s.github_url)]].filter((l) => l[1]);
  return (
    <>
      {(s.notes || links.length > 0) && <div className="tk-pad" style={{ display: 'grid', gap: 8 }}>{s.notes && <div style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{s.notes}</div>}{links.length > 0 && <div className="tk-row wrap">{links.map(([t, u]) => <Btn key={t} href={u}>{t}</Btn>)}</div>}</div>}
      {s.file_url && (s.file_type === 'pdf' ? <iframe title={`Work by ${s.name}`} src={s.file_url} /> : PIC.includes(s.file_type) ? <img src={s.file_url} alt={`Work by ${s.name}`} />
        : <Empty title={`${(s.file_type || 'Attached').toUpperCase()} file`} text="This kind of file opens outside the page." action={<Btn kind="primary" href={s.file_url}>Open file</Btn>} />)}
      {!s.notes && !links.length && !s.file_url && <Empty title="Handed in without a file or note" />}
    </>
  );
}

function Sheet({ s, item, draft, onDraft, busy, onSave, next }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const n = Number(draft.marks);
  const bad = draft.marks !== '' && (Number.isNaN(n) || n < 0 || n > item.max_marks);
  return (
    <form className="tk-form tk-pad" onSubmit={(e) => { e.preventDefault(); if (draft.marks !== '' && !bad && !busy) onSave(n); }}>
      <Field label={`Marks out of ${item.max_marks}`}><input ref={ref} className="tk-in" style={{ fontSize: 20, fontWeight: 700 }} type="number" min={0} max={item.max_marks} step="0.5" value={draft.marks} onChange={(e) => onDraft({ ...draft, marks: e.target.value })} aria-invalid={bad} /></Field>
      {bad && <Note tone="bad">Enter 0 to {item.max_marks}.</Note>}
      <Field label="Feedback" hint="The student sees this."><Area rows={6} value={draft.feedback} maxLength={2000} onChange={(e) => onDraft({ ...draft, feedback: e.target.value })} /></Field>
      <Btn kind="primary" type="submit" disabled={busy || draft.marks === '' || bad}>{next ? 'Save, next student' : 'Save'}</Btn>
      {s.late && <Tag tone="warn">Handed in late</Tag>}
      {item.marking_scheme && <div><b>How it is marked</b><div className="tk-mute" style={{ whiteSpace: 'pre-wrap' }}>{item.marking_scheme}</div></div>}
    </form>
  );
}

export default function Marking() {
  const { kind, id } = useParams();
  const navigate = useNavigate();
  const q = useLoad(() => crmApi.assignment(kind, id), [kind, id]);
  const [at, setAt] = useState(null);
  const [show, setShow] = useState('all');
  const [find, setFind] = useState('');
  const [drafts, setDrafts] = useState({});
  const [editing, setEditing] = useState(false);
  const [busy, run] = useAction();
  const viewer = auth.getUser()?.role === 'branch_manager';
  const item = q.data;
  const back = { to: '/trainer/assignments', label: 'Assignments' };
  if (!item) return <Page title="Assignment" back={back}><Panel><Loaded q={q} rows={10}>{() => null}</Loaded></Panel></Page>;
  const all = item.students;
  const s = all.find((x) => x.student_id === at) || all[0];
  const words = find.trim().toLowerCase();
  const list = all.filter((x) => (show === 'all' || (show === 'mark' ? waiting(x) : show === 'none' ? !x.submission_id : x.marks != null)) && x.name.toLowerCase().includes(words));
  // The next one still to mark after this student, going round the list once.
  const i = all.indexOf(s);
  const next = [...all.slice(i + 1), ...all.slice(0, Math.max(i, 0))].find(waiting);
  const done = all.filter((x) => x.marks != null);
  const mean = done.length ? Math.round((10 * done.reduce((n, x) => n + x.marks, 0)) / done.length) / 10 : null;
  const draft = s && (drafts[s.student_id] || { marks: s.marks ?? '', feedback: s.feedback || '' });
  const save = (marks) => run(() => (kind === 'project' ? assessmentsApi : homeworkApi).grade(id, { submission_id: s.submission_id, marks, feedback: draft.feedback.trim() }), 'Marks saved')
    .then((r) => { if (r) { setDrafts((d) => { const n = { ...d }; delete n[s.student_id]; return n; }); if (next) setAt(next.student_id); q.reload(); } });
  return (
    <Page back={back} title={<>{item.title} {!item.is_live && <Tag tone="warn">Draft</Tag>}</>}
      sub={[item.program_name, item.batches.length ? item.batches.map((b) => `${b.name}${b.due_at ? `, due ${fmtDate(b.due_at)}` : ''}`).join('; ') : 'Whole course', `${all.filter((x) => x.submission_id).length} of ${all.length} handed in`, mean != null && `average ${mean} of ${item.max_marks}`].filter(Boolean).join(' · ')}
      actions={!viewer && <Btn onClick={() => setEditing(true)}>Edit</Btn>}>
      <div className="tk-stack">
      {!s ? <Panel><Empty title="No students yet" text="Students appear when they join the batches you gave this to." action={<Btn onClick={() => navigate('/trainer/batches')}>Open batches</Btn>} /></Panel> : (
        <div className="tk-mark">
          <Panel title="Students" count={all.length}>
            <div className="tk-tools"><Seg label="Show" value={show} onChange={setShow} items={[{ key: 'all', label: 'All' }, ...(kind === 'test' ? [] : [{ key: 'mark', label: 'To mark' }]), { key: 'none', label: 'Missing' }]} />{all.length > 12 && <Input type="search" placeholder="Search" aria-label="Search students" style={{ width: '100%' }} value={find} onChange={(e) => setFind(e.target.value)} />}</div>
            <div className="tk-side tk-scroll">
              {list.map((x) => <button key={x.student_id} type="button" className={`tk-side-i ${x === s ? 'on' : ''}`} aria-current={x === s} onClick={() => setAt(x.student_id)}><span className="tk-grow tk-cut">{x.name}</span>{x.marks != null ? <b className="tk-num">{x.marks}</b> : waiting(x) ? <Tag tone="bad">To mark</Tag> : <span className="tk-faint tk-small">Missing</span>}</button>)}
              {!list.length && <div className="tk-mute tk-pad">Nobody here.</div>}
            </div>
          </Panel>
          <Panel className="tk-work" title={s.name} end={<><span className="tk-mute">{[s.batch_name, s.submitted_at && `handed in ${fmtWhen(s.submitted_at)}`].filter(Boolean).join(', ')}</span>{s.file_url && <Btn size="sm" href={s.file_url}>Open in new tab</Btn>}</>}>
            <Work s={s} item={item} />
          </Panel>
          <Panel title={kind === 'test' ? 'Score' : 'Marks'} end={kind !== 'test' && <span className="tk-mute">{plural(all.filter(waiting).length, 'student')} to mark</span>}>
            {!s.submission_id ? <div className="tk-pad tk-mute">There is nothing to mark for this student.</div>
              : kind === 'test' ? <div className="tk-pad"><b style={{ fontSize: 24 }}>{s.marks} of {item.max_marks}</b><div className="tk-mute">Marked automatically</div></div>
                : viewer ? <div className="tk-pad"><b style={{ fontSize: 20 }}>{s.marks == null ? 'Not marked' : `${s.marks} of ${item.max_marks}`}</b><div style={{ whiteSpace: 'pre-wrap' }}>{s.feedback}</div></div>
                  : <Sheet key={s.student_id} s={s} item={item} draft={draft} busy={busy} next={next} onDraft={(d) => setDrafts({ ...drafts, [s.student_id]: d })} onSave={save} />}
          </Panel>
        </div>
      )}
      {item.brief && <Panel title="Instructions" pad><div style={{ whiteSpace: 'pre-wrap' }}>{item.brief}</div></Panel>}
      </div>
      {editing && <AssignmentForm item={item} onClose={() => setEditing(false)} onDone={q.reload} />}
    </Page>
  );
}
