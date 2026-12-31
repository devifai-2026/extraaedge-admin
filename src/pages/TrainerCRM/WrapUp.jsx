// One form that closes a class: attendance, topics, homework, done.
import { useState } from 'react';
import { Area, Btn, Check, Drawer, Field, Input, Note, Seg } from '../../components/TrainerKit';
import { fmtWhen, istDay, plural, plusDays, toInstant, useAction } from '../../components/TrainerKit/util';
import { crmApi } from '../../lib/trainerCrmApi';

export default function WrapUp({ data: d, onClose, onDone }) {
  const { class: c } = d;
  const others = (d.batches || []).slice(1).map((b) => b.batch_name).join(' and ');
  const [held, setHeld] = useState(c.completion_status === 'not_conducted' ? 'no' : 'yes');
  const [marks, setMarks] = useState(() => Object.fromEntries(d.attendance.map((s) => [s.student_id, ['present', 'absent'].includes(s.status) ? s.status : ''])));
  const [topics, setTopics] = useState(() => new Set(d.topics.filter((t) => t.covered_here || (t.planned && !t.covered_on && c.completion_status === 'pending')).map((t) => t.id)));
  const [hw, setHw] = useState({ on: false, title: '', brief: '', due: `${plusDays(istDay(), 2)}T23:59`, max: 10 });
  const [note, setNote] = useState(c.completion_note || '');
  const [find, setFind] = useState('');
  const [busy, run] = useAction();
  const open = d.attendance.filter((s) => !marks[s.student_id]);
  const here = d.attendance.filter((s) => marks[s.student_id] === 'present').length;
  const all = (status, onlyOpen) => setMarks((m) => Object.fromEntries(d.attendance.map((s) => [s.student_id, onlyOpen ? m[s.student_id] || status : status])));
  const save = () => run(() => crmApi.wrapUp(c.id, held === 'no' ? { status: 'not_conducted', note: note.trim() } : {
    status: 'completed', note: note.trim() || undefined,
    attendance: d.attendance.map((s) => ({ student_id: s.student_id, status: marks[s.student_id] })),
    topic_ids: [...topics],
    homework: hw.on ? { title: hw.title.trim(), brief: hw.brief.trim() || undefined, due_at: hw.due ? toInstant(hw.due.slice(0, 10), hw.due.slice(11, 16)) : null, max_marks: Number(hw.max) || 10 } : null,
  }), (r) => (held === 'no' ? 'Saved. Marked as did not happen.' : r?.module_completed ? 'Class done. That also finished the module.' : 'Class done')).then((r) => { if (r) { onDone(); onClose(); } });
  const problem = held === 'no' ? (note.trim().length < 5 ? 'Say why in a few words.' : '') : open.length ? `${plural(open.length, 'student')} not marked.` : hw.on && !hw.title.trim() ? 'Give the homework a title.' : '';
  const list = d.attendance.filter((s) => s.name.toLowerCase().includes(find.trim().toLowerCase()));
  const byModule = Object.entries(Object.groupBy ? Object.groupBy(d.topics, (t) => t.module_name) : d.topics.reduce((m, t) => ({ ...m, [t.module_name]: [...(m[t.module_name] || []), t] }), {}));
  return (
    <Drawer title="Wrap up" sub={`${c.title}, ${fmtWhen(c.starts_at)}`} width={640} onClose={onClose} busy={busy}
      footer={<><span className="tk-mute" style={{ marginRight: 'auto' }} role="status">{problem}</span><Btn kind="primary" disabled={busy || !!problem} onClick={save}>{held === 'no' ? 'Save' : 'Finish class'}</Btn></>}>
      <div className="tk-form" style={{ gap: 18 }}>
        <Seg label="Did the class happen?" value={held} onChange={setHeld} items={[{ key: 'yes', label: 'Class happened' }, { key: 'no', label: 'Did not happen' }]} />
        {held === 'no' ? <Field label="Why?" hint="Your head trainer sees this."><Area value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} autoFocus /></Field> : (
          <>
            <section>
              <div className="tk-row wrap" style={{ marginBottom: 8 }}><b className="tk-grow">Attendance <span className="tk-mute" style={{ fontWeight: 400 }}>{here} of {d.attendance.length} present</span></b>
                {d.attendance.length > 0 && <><Btn size="sm" onClick={() => all('present')}>Everyone present</Btn>{open.length > 0 && open.length < d.attendance.length && <Btn size="sm" onClick={() => all('absent', true)}>Rest absent</Btn>}</>}</div>
              {d.attendance.length > 12 && <Input type="search" placeholder="Find a student" aria-label="Find a student" value={find} onChange={(e) => setFind(e.target.value)} style={{ marginBottom: 8 }} />}
              {d.attendance.length ? <div className="tk-panel"><ul className="tk-list tk-scroll" style={{ maxHeight: 330 }}>{list.map((s) => (
                <li key={s.student_id}><div className="tk-grow"><b>{s.name}</b>{(others || s.reason || s.join_mode || s.answered > 0) && <div className="tk-mute tk-small">{[others && s.batch_name, s.reason, s.join_mode && (s.join_mode === 'online' ? 'joined online' : 'said in person'), s.answered > 0 && plural(s.answered, 'answer')].filter(Boolean).join(', ')}</div>}</div>
                  <Seg label={s.name} value={marks[s.student_id]} onChange={(v) => setMarks({ ...marks, [s.student_id]: v })} items={[{ key: 'present', label: 'Present', tone: 'good' }, { key: 'absent', label: 'Absent', tone: 'bad' }]} /></li>
              ))}</ul></div> : <Note>This batch has no students yet.</Note>}
            </section>
            <section>
              <b>Topics covered</b>
              {d.topics.length ? byModule.map(([name, items]) => (
                <div key={name} style={{ marginTop: 8 }}>{byModule.length > 1 && <div className="tk-mute tk-small">{name}</div>}<div style={{ display: 'grid', gap: 7, marginTop: 4 }}>
                  {items.map((t) => { const before = t.covered_on && !t.covered_here; return <Check key={t.id} disabled={!!before} checked={!!before || topics.has(t.id)} label={<>{t.title}{before && <span className="tk-mute"> (already covered)</span>}</>} onChange={() => { const n = new Set(topics); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); setTopics(n); }} />; })}
                </div></div>
              )) : <div className="tk-mute">This module has no topics.</div>}
              {others && d.topics.length > 0 && <div className="tk-mute tk-small" style={{ marginTop: 8 }}>Topics with the same name are ticked for {others} too. Tick the rest in that batch's Syllabus tab.</div>}
            </section>
            <section className="tk-form">
              <Check label={<b>Give homework</b>} checked={hw.on} onChange={(e) => setHw({ ...hw, on: e.target.checked })} />
              {hw.on && others && <span className="tk-mute tk-small">{others} get their own copy, so you mark each course separately.</span>}
              {hw.on && <><Field label="Title"><Input value={hw.title} maxLength={200} autoFocus onChange={(e) => setHw({ ...hw, title: e.target.value })} /></Field>
                <Field label="Instructions"><Area rows={2} value={hw.brief} maxLength={4000} onChange={(e) => setHw({ ...hw, brief: e.target.value })} /></Field>
                <div className="tk-2"><Field label="Due"><Input type="datetime-local" value={hw.due} onChange={(e) => setHw({ ...hw, due: e.target.value })} /></Field><Field label="Marks out of"><Input type="number" min={1} max={1000} value={hw.max} onChange={(e) => setHw({ ...hw, max: e.target.value })} /></Field></div></>}
            </section>
            <Field label="Note (optional)"><Area rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></Field>
            <Note>You can add the recording on the class page once it is ready.</Note>
          </>
        )}
      </div>
    </Drawer>
  );
}
