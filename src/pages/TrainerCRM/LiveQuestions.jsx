// Ask the class a question now, and see who answered what.
import { useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import { Btn, Drawer, Empty, Field, IconBtn, Input, Note, Seg, Select, Tag } from '../../components/TrainerKit';
import { fmtTime, plural, useAction, useLoad } from '../../components/TrainerKit/util';
import { classesApi } from '../../lib/endpoints';
import { cleanOptions } from '../../lib/quizOptions';

const TYPES = [{ key: 'mcq', label: 'Options' }, { key: 'true_false', label: 'True or false' }, { key: 'long_text', label: 'Written' }];
const blank = { question: '', type: 'mcq', options: ['', '', '', ''], correct: null, minutes: 5 };

export function AskQuestion({ cls, onClose, onDone }) {
  const [f, setF] = useState(blank);
  const [error, setError] = useState('');
  const [keep, setKeep] = useState(false);
  const [busy, run] = useAction();
  const bank = useLoad(() => (cls.module_id ? classesApi.listBank(cls.module_id, cls.program_id) : Promise.resolve({ data: [] })), [cls.module_id]);
  const set = (next) => { setF({ ...f, ...next }); setError(''); };
  const setType = (type) => set({ type, options: type === 'mcq' ? ['', '', '', ''] : type === 'true_false' ? ['True', 'False'] : [], correct: null });
  const drop = (i) => set({ options: f.options.filter((_, j) => j !== i), correct: f.correct === i || f.correct === null ? null : f.correct > i ? f.correct - 1 : f.correct });
  const send = () => {
    const c = cleanOptions(f.options, f.correct);
    if (f.type === 'mcq' && c.options.length < 2) { setError('Write at least 2 options.'); return; }
    if (f.type !== 'long_text' && c.correct_index === null) { setError('Select the correct answer.'); return; }
    const body = { question: f.question.trim(), question_type: f.type, ...(f.type === 'mcq' ? { options: c.options } : {}), ...(f.type === 'long_text' ? {} : { correct_index: c.correct_index }) };
    run(async () => {
      const r = await classesApi.fireQuestion(cls.id, { ...body, visible_minutes: Math.min(120, Math.max(1, Number(f.minutes) || 5)), source: 'adhoc' });
      if (keep && cls.module_id) await classesApi.addBankQuestion(cls.module_id, cls.program_id, { ...body, ...(f.type === 'true_false' ? { options: ['True', 'False'] } : {}) }).catch(() => {});
      return r;
    }, 'Question sent to the class').then((r) => { if (r) { onDone(); onClose(); } });
  };
  return (
    <Drawer title="Ask the class" sub={cls.batch_name} width={500} onClose={onClose} busy={busy}
      footer={<>{error && <span role="alert" style={{ color: '#a9221a', marginRight: 'auto' }}>{error}</span>}<Btn kind="primary" disabled={busy || !f.question.trim()} onClick={send}>Send now</Btn></>}>
      <div className="tk-form">
        {(bank.data || []).length > 0 && <Field label="Use a saved question"><Select value="" blank="Pick one" options={bank.data.map((b) => ({ value: b.id, label: b.question }))} onChange={(e) => { const b = bank.data.find((x) => x.id === e.target.value); if (b) set({ question: b.question, type: b.question_type || 'mcq', options: b.options?.length ? b.options : b.question_type === 'true_false' ? ['True', 'False'] : [], correct: b.correct_index }); }} /></Field>}
        <Seg label="Answer type" value={f.type} onChange={setType} items={TYPES} />
        <Field label="Question"><Input value={f.question} maxLength={500} onChange={(e) => set({ question: e.target.value })} autoFocus /></Field>
        {f.type !== 'long_text' ? (
          <div className="tk-form" style={{ gap: 7 }}>
            <span className="tk-mute">Select the circle beside the correct answer.</span>
            {f.options.map((o, i) => (
              <div key={i} className="tk-row"><input type="radio" name="correct" aria-label={`Option ${i + 1} is correct`} checked={f.correct === i} onChange={() => set({ correct: i })} style={{ width: 16, height: 16, flex: 'none', accentColor: '#17693a' }} />
                {f.type === 'true_false' ? <span>{o}</span> : <Input aria-label={`Option ${i + 1}`} placeholder={`Option ${i + 1}`} value={o} maxLength={200} onChange={(e) => set({ options: f.options.map((x, j) => (j === i ? e.target.value : x)) })} />}
                {f.type === 'mcq' && f.options.length > 2 && <IconBtn label={`Remove option ${i + 1}`} onClick={() => drop(i)}><CloseIcon /></IconBtn>}</div>
            ))}
            {f.type === 'mcq' && f.options.length < 6 && <div><Btn size="sm" kind="quiet" onClick={() => set({ options: [...f.options, ''] })}><AddIcon />Option</Btn></div>}
          </div>
        ) : <Note>Students write an answer. You mark each one right or wrong.</Note>}
        <Field label="Open for (minutes)" hint="Answering marks a student present, even if the answer is wrong."><Input type="number" min={1} max={120} value={f.minutes} onChange={(e) => set({ minutes: e.target.value })} style={{ width: 110 }} /></Field>
        {cls.module_id && <label className="tk-check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /><span>Save it for other batches</span></label>}
      </div>
    </Drawer>
  );
}

export function Answers({ cls, q: r, onDone, onClose }) {
  const [busy, run] = useAction();
  const written = r.question_type === 'long_text';
  const grade = (a, ok) => run(() => classesApi.gradeAnswer(cls.id, { answer_id: a.answer_id, is_correct: ok })).then((x) => x && onDone());
  return (
    <Drawer title={r.question} sub={`Asked at ${fmtTime(r.fired_at)}`} width={520} onClose={onClose}>
      {!written && <div style={{ marginBottom: 12 }}>{(r.options || []).map((o, i) => { const n = r.answers.filter((a) => a.option_index === i).length; return <div key={i} className="tk-row" style={{ padding: '3px 0' }}><span className="tk-grow" style={i === r.correct_index ? { color: '#17693a', fontWeight: 650 } : undefined}>{o}{i === r.correct_index && ' (correct)'}</span><span className="tk-num">{n}</span></div>; })}</div>}
      <ul className="tk-list" style={{ margin: '0 -16px' }}>
        {r.answers.map((a) => (
          <li key={a.answer_id}><div className="tk-grow"><b>{a.name}</b><div style={{ whiteSpace: 'pre-wrap' }}>{written ? a.answer_text || 'Empty answer' : r.options?.[a.option_index]}</div></div>
            {a.verdict !== 'ungraded' && <Tag tone={a.verdict === 'correct' ? 'good' : 'bad'}>{a.verdict === 'correct' ? 'Right' : 'Wrong'}</Tag>}
            {written && <><IconBtn label={`${a.name} is right`} disabled={busy} onClick={() => grade(a, true)}><CheckIcon /></IconBtn><IconBtn label={`${a.name} is wrong`} disabled={busy} onClick={() => grade(a, false)}><CloseIcon /></IconBtn></>}</li>
        ))}
        {r.no_answer.map((n) => <li key={n.student_id}><span className="tk-grow tk-mute">{n.name}</span><span className="tk-faint">No answer</span></li>)}
      </ul>
    </Drawer>
  );
}

export function QuestionList({ rows, onOpen }) {
  if (!rows.length) return <Empty title="No questions asked" text="Ask one during class. Everyone who answers is marked present." />;
  return <ul className="tk-list">{rows.map((r) => (
    <li key={r.id}><div className="tk-grow"><button type="button" className="tk-link" onClick={() => onOpen(r.id)}>{r.question}</button><div className="tk-mute tk-small">{fmtTime(r.fired_at)}, {plural(r.answers.length, 'answer')}, {r.no_answer.length} did not answer</div></div>
      {r.summary?.ungraded > 0 ? <Tag tone="warn">{r.summary.ungraded} to check</Tag> : r.answers.length > 0 && <Tag tone="good">{r.answers.filter((a) => a.verdict === 'correct').length} right</Tag>}</li>
  ))}</ul>;
}
