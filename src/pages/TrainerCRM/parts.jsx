// Pieces shared by several Trainer CRM pages.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Btn, Check, Drawer, Loaded, Area, Tag, Empty } from '../../components/TrainerKit';
import { canStart, classState, fmtAgo, fmtTime, isViewer, useAction, useLoad, WEEK, DAYS } from '../../components/TrainerKit/util';
import { classesApi, forumApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';

export const ClassTag = ({ cls }) => { const [tone, text] = classState(cls); return <Tag tone={tone}>{text}</Tag>; };

export const DayPicker = ({ value, onChange }) => (
  <div className="tk-days" role="group" aria-label="Class days">
    {WEEK.map((d) => (
      <button key={d} type="button" aria-pressed={value.includes(d)} onClick={() => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d])}>{DAYS[d]}</button>
    ))}
  </div>
);

// Batches of any course to teach together. `not` are already in the class.
export const BatchPicker = ({ not, value, onChange }) => {
  const q = useLoad(() => crmApi.batches());
  return (
    <Loaded q={q} rows={3}>{(rows) => {
      const list = rows.filter((b) => b.status === 'active' && !not.includes(b.id));
      if (!list.length) return <span className="tk-mute">No other active batch on your courses.</span>;
      return (
        <div style={{ display: 'grid', gap: 7, maxHeight: 190, overflowY: 'auto', border: '1px solid var(--tk-line)', borderRadius: 7, padding: 9 }}>
          {list.map((b) => <Check key={b.id} checked={value.includes(b.id)} label={<>{b.name} <span className="tk-mute">{b.program_name}</span></>} onChange={() => onChange(value.includes(b.id) ? value.filter((x) => x !== b.id) : [...value, b.id])} />)}
        </div>
      );
    }}</Loaded>
  );
};

export const RiskTags = ({ risk = [] }) => <span className="tk-row wrap" style={{ gap: 4 }}>{risk.map((r) => <Tag key={r.code} tone="bad">{r.text}</Tag>)}</span>;

// Start (marks the class live, then opens the meeting) or Join.
export const StartButton = ({ cls, onDone, kind = 'primary', size }) => {
  const [busy, run] = useAction();
  if (isViewer() || cls.ended_at || cls.completion_status !== 'pending') return null;
  if (cls.started_at) return cls.meeting_url ? <Btn kind={kind} size={size} href={cls.meeting_url}>Join class</Btn> : null;
  if (!canStart(cls)) return null;
  const start = () => {
    // Opened before the request, or the browser blocks it as a pop-up.
    const tab = cls.meeting_url ? window.open('about:blank', '_blank') : null;
    run(() => classesApi.lifecycle(cls.id, 'class_started'), 'Class started. Students can join now.').then((r) => {
      if (r && tab) { tab.opener = null; tab.location.href = cls.meeting_url; } else tab?.close();
      if (r) onDone?.();
    });
  };
  return <Btn kind={kind} size={size} disabled={busy} onClick={start}>Start class</Btn>;
};

export const ClassLine = ({ cls, end, showTrainer }) => (
  <>
    <span className="tk-time">{fmtTime(cls.starts_at)}</span>
    <div className="tk-grow">
      <Link className="tk-link tk-cut" style={{ display: 'block', textDecoration: 'none' }} to={`/trainer/class/${cls.id}`}>{cls.title}</Link>
      <div className="tk-mute tk-small tk-cut">{[cls.batch_name, showTrainer && (cls.trainer_name || 'No trainer'), cls.mode === 'offline' && 'In person'].filter(Boolean).join(' · ')}</div>
    </div>
    {end}
  </>
);

export const DoubtDrawer = ({ thread, onClose, onDone }) => {
  const q = useLoad(() => forumApi.replies(thread.id), [thread.id]);
  const [text, setText] = useState('');
  const [busy, run] = useAction();
  const send = () => run(() => forumApi.reply(thread.id, { body: text.trim() }), 'Reply sent').then((r) => { if (r) { setText(''); onDone?.(); onClose(); } });
  return (
    <Drawer title={thread.title} sub={`${thread.student_name}, ${fmtAgo(thread.created_at)}`} onClose={onClose} busy={busy}
      footer={!isViewer() && <Btn kind="primary" disabled={busy || !text.trim()} onClick={send}>Send reply</Btn>}>
      {thread.body && <p style={{ whiteSpace: 'pre-wrap', margin: '0 0 14px', fontSize: 14 }}>{thread.body}</p>}
      <Loaded q={q} rows={2}>{(list) => list.map((r) => (
        <div key={r.id} style={{ marginBottom: 10 }}><b>{r.author_name}</b> <span className="tk-faint tk-small">{fmtAgo(r.created_at)}</span><div style={{ whiteSpace: 'pre-wrap' }}>{r.body}</div></div>
      ))}</Loaded>
      {!isViewer() && <Area value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your answer" aria-label="Your answer" rows={5} maxLength={4000} />}
    </Drawer>
  );
};

export const DoubtsDrawer = ({ courses, onClose }) => {
  const [open, setOpen] = useState(null);
  const ids = courses.map((c) => c.id);
  const q = useLoad(() => Promise.all(courses.map((c) => forumApi.listThreads(c.id).then((r) => (r?.data || []).map((t) => ({ ...t, program_name: c.name })))))
    .then((l) => ({ data: l.flat().sort((a, b) => (a.status === 'answered') - (b.status === 'answered') || new Date(b.created_at) - new Date(a.created_at)) })), ids);
  if (open) return <DoubtDrawer thread={open} onClose={() => setOpen(null)} onDone={q.reload} />;
  return (
    <Drawer title="Student doubts" sub="Private questions from students" onClose={onClose}>
      <Loaded q={q}>{(list) => (list.length ? (
        <ul className="tk-list" style={{ margin: '-16px' }}>{list.map((t) => (
          <li key={t.id}><div className="tk-grow"><button type="button" className="tk-link" onClick={() => setOpen(t)}>{t.title}</button><div className="tk-mute tk-small">{t.student_name} · {t.program_name} · {fmtAgo(t.created_at)}</div></div><Tag tone={t.status === 'answered' ? 'good' : 'warn'}>{t.status === 'answered' ? 'Answered' : 'Waiting'}</Tag></li>
        ))}</ul>
      ) : <Empty title="No doubts yet" text="Questions students ask in private appear here." />)}</Loaded>
    </Drawer>
  );
};
