// Demo classes of leads: sales books them, trainers start and finish them.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DemoFields from '../../components/DemoFields/DemoFields';
import { Area, Btn, DataTable, Drawer, Empty, Field, Loaded, More, Page, Panel, Seg, Select, Tag } from '../../components/TrainerKit';
import { canStart, fmtDate, fmtDay, fmtTime, fmtWhen, istDay, isViewer, useAction, useLoad, useTick } from '../../components/TrainerKit/util';
import { hasTab } from '../../lib/rbac';
import { clashOf, demoBody, demoProblem, demoValues, demosApi } from '../../lib/demos';
import useConfirm from '../TrainerCRM/useConfirm';

const GROUPS = [['ahead', 'Upcoming'], ['mark', 'To update'], ['completed', 'Completed'], ['missed', 'Did not come'], ['book', 'To book']];
const groupOf = (d) => (d.status !== 'scheduled' ? d.status : new Date(d.ends_at) < new Date() ? 'mark' : 'ahead');
const EMPTY = {
  ahead: ['No demos coming up', 'A demo appears here when a lead is moved to the demo stage.'], mark: ['Nothing to update', 'Demos whose time has passed wait here until someone says how they went.'],
  completed: ['No completed demos yet'], missed: ['Nobody missed a demo'], book: ['Every demo lead has a demo booked'],
};

function BookDrawer({ demo, lead, onClose, onDone }) {
  const q = useLoad(() => demosApi.options({ lead_id: lead.lead_id }));
  const [v, setV] = useState(() => demoValues(demo));
  const [problem, setProblem] = useState('');
  const [busy, run] = useAction();
  const save = () => {
    const bad = demoProblem(v, demo); setProblem(bad);
    if (bad) return;
    run(async () => {
      try { return await (demo ? demosApi.update(demo.id, demoBody(v)) : demosApi.book(lead.lead_id, demoBody(v))); } catch (e) {
        if (!clashOf(e)) throw e;
        setV({ ...v, clash: clashOf(e) }); return null;
      }
    }, (d) => d && (demo ? 'Demo changed' : 'Demo booked')).then((r) => { if (r?.data) { onDone(); onClose(); } });
  };
  return (
    <Drawer title={demo ? 'Change the demo' : 'Book a demo'} sub={[lead.lead_name, lead.program_name].filter(Boolean).join(', ')} width={460} onClose={onClose} busy={busy} footer={<Btn kind="primary" disabled={busy} onClick={save}>{demo ? 'Save' : 'Book demo'}</Btn>}>
      <Loaded q={q} rows={4}>{(d) => <DemoFields value={v} onChange={setV} trainers={d.trainers} />}</Loaded>
      {problem && <div role="alert" style={{ color: '#b3261e', marginTop: 10 }}>{problem}</div>}
    </Drawer>
  );
}

function FinishDrawer({ demo, onClose, onDone }) {
  const over = demo.status !== 'scheduled';
  const [came, setCame] = useState(demo.status === 'missed' ? 'missed' : 'completed');
  const [text, setText] = useState(demo.feedback || '');
  const [busy, run] = useAction();
  const save = () => run(() => (over ? demosApi.feedback(demo.id, text) : demosApi.status(demo.id, came, text.trim())), 'Saved').then((r) => { if (r) { onDone(); onClose(); } });
  return (
    <Drawer title={over ? 'Feedback' : 'End the demo'} sub={demo.lead_name} width={420} onClose={onClose} busy={busy} footer={<Btn kind="primary" disabled={busy} onClick={save}>Save</Btn>}>
      <div className="tk-form">
        {!over && <Seg label="Did they come?" value={came} onChange={setCame} items={[{ key: 'completed', label: 'Completed' }, { key: 'missed', label: 'Did not come' }]} />}
        <Field label="Feedback (optional)"><Area rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
    </Drawer>
  );
}

// A demo can be started from one hour before its time.
const opensAt = (d) => new Date(+new Date(d.starts_at) - 3600000);
// Start, join, end, always in that order.
function Steps({ d, busy, onStart, onEnd }) {
  const soon = canStart(d);
  const passed = new Date(d.ends_at) < new Date();
  return (
    <>
      {!d.started_at && !passed && <Btn size="sm" kind="primary" disabled={busy || !soon} title={soon ? undefined : `You can start from ${fmtWhen(opensAt(d))}`} onClick={onStart}>Start now</Btn>}
      {!passed && d.meeting_url && <Btn size="sm" kind={d.started_at ? 'primary' : ''} href={d.meeting_url}>Join</Btn>}
      <Btn size="sm" disabled={busy || !(d.started_at || new Date(d.starts_at) < new Date())} title={d.started_at || passed ? undefined : 'You can end it once it has started'} onClick={onEnd}>End</Btn>
    </>
  );
}

export default function DemoClasses() {
  const navigate = useNavigate();
  const q = useLoad(() => demosApi.list());
  const [show, setShow] = useState('ahead');
  const [trainer, setTrainer] = useState('');
  const [open, setOpen] = useState(null);
  const [confirm, ask] = useConfirm();
  const [busy, run] = useAction();
  const mayAct = !isViewer();
  useTick();
  const status = (d, to, said) => run(() => demosApi.status(d.id, to), said).then((r) => { if (r) q.reload(); return r; });
  const start = (d) => {
    // Opened before the request, or the browser blocks it as a pop-up.
    const tab = d.meeting_url ? window.open('about:blank', '_blank') : null;
    status(d, 'started', 'Demo started').then((r) => { if (r && tab) { tab.opener = null; tab.location.href = d.meeting_url; } else tab?.close(); });
  };
  const cancel = (d) => ask({ title: 'Cancel this demo?', text: `${d.lead_name}, ${fmtWhen(d.starts_at)}. The trainer is told, and the lead goes back to "To book".`, yes: 'Cancel demo', danger: true, run: () => status(d, 'cancelled', 'Demo cancelled') });

  return (
    <Page title="Demo Classes" sub={q.data ? `Everything ahead and the last ${q.data.days_back} days` : undefined}>
      <Panel><Loaded q={q} rows={8}>{(data) => {
        const rows = [...data.demos.map((d) => ({ ...d, group: groupOf(d) })), ...data.to_book.map((d) => ({ ...d, id: d.lead_id, group: 'book' }))];
        const trainers = [...new Map(data.demos.filter((d) => d.trainer_id).map((d) => [d.trainer_id, { value: d.trainer_id, label: d.trainer_name }])).values()].sort((a, b) => a.label.localeCompare(b.label));
        const mine = rows.filter((r) => !trainer || r.group === 'book' || r.trainer_id === trainer);
        const list = mine.filter((r) => r.group === show);
        const book = show === 'book';
        const student = { key: 'lead_name', label: 'Student', render: (d) => <><b>{d.lead_name}</b>{d.owner_name && <div className="tk-mute tk-small">Lead of {d.owner_name}</div>}</> };
        const course = { key: 'program_name', label: 'Course interested', render: (d) => d.program_name || <span className="tk-faint">Not set</span> };
        return (
          <DataTable key={show} rows={list} search={(d) => `${d.lead_name} ${d.program_name || ''} ${d.trainer_name || ''} ${d.owner_name || ''}`} exportName="demo-classes" minWidth={book ? 640 : 1040} sort={book ? undefined : { key: 'starts_at', desc: show !== 'ahead' }}
            onRow={hasTab('leads') ? (d) => navigate(`/leadlist?focus=${d.lead_id}`) : undefined}
            filters={(
              <>
                <Seg label="Show" value={show} onChange={setShow} items={GROUPS.filter(([k]) => k !== 'book' || data.can_book || data.to_book.length).map(([key, label]) => ({ key, label: `${label} ${mine.filter((r) => r.group === key).length}` }))} />
                {trainers.length > 1 && !book && <Select aria-label="Trainer" value={trainer} blank="All trainers" options={trainers} onChange={(e) => setTrainer(e.target.value)} />}
              </>
            )}
            empty={<Empty title={EMPTY[show][0]} text={EMPTY[show][1]} />}
            columns={book ? [
              student, course, { key: 'stage_name', label: 'Stage' }, { key: 'last_activity_at', label: 'Last activity', render: (d) => fmtDate(d.last_activity_at) },
              { key: 'act', label: '', plain: true, align: 'r', render: (d) => data.can_book && <Btn size="sm" kind="primary" onClick={(e) => { e.stopPropagation(); setOpen({ book: d }); }}>Book demo</Btn> },
            ] : [
              student, course,
              { key: 'starts_at', label: 'Date and time', render: (d) => <><b>{fmtDay(d.starts_at)}</b><div className="tk-mute tk-small">{fmtTime(d.starts_at)} to {fmtTime(d.ends_at)}</div></> },
              { key: 'trainer_name', label: 'Trainer', render: (d) => d.trainer_name || 'No trainer' },
              { key: 'started_at', label: 'Started', render: (d) => (d.started_at ? <Tag tone="info">{d.group === 'ahead' && <i className="tk-live" />}{fmtTime(d.started_at)}</Tag> : <span className="tk-faint">Not yet</span>) },
              { key: 'completed_at', label: 'Completed', render: (d) => (d.status === 'missed' ? <Tag tone="bad">Did not come</Tag> : d.completed_at ? <Tag tone="good">{fmtTime(d.completed_at)}</Tag> : <span className="tk-faint">Not yet</span>) },
              { key: 'feedback', label: 'Feedback', render: (d) => (d.feedback ? <span className="tk-cut" title={d.feedback} style={{ maxWidth: 200, display: 'inline-block' }}>{d.feedback}</span> : <span className="tk-faint">None</span>) },
              { key: 'act', label: '', plain: true, align: 'r', render: (d) => mayAct && (
                <div onClick={(e) => e.stopPropagation()}><span className="tk-row" style={{ justifyContent: 'flex-end' }}>
                  {d.status === 'scheduled' && <Steps d={d} busy={busy} onStart={() => start(d)} onEnd={() => setOpen({ finish: d })} />}
                  <More label={`More for ${d.lead_name}`} items={[
                    d.status === 'scheduled' && data.can_book && { label: 'Change trainer, time or link', onClick: () => setOpen({ edit: d }) },
                    d.status === 'scheduled' && data.can_book && { label: 'Cancel demo', danger: true, onClick: () => cancel(d) },
                    d.status !== 'scheduled' && { label: d.feedback ? 'Edit feedback' : 'Add feedback', onClick: () => setOpen({ finish: d }) },
                    d.status !== 'scheduled' && { label: 'Mark as not done yet', onClick: () => status(d, 'scheduled', 'Saved') },
                  ]} />
                </span>{d.group === 'ahead' && !d.started_at && !canStart(d) && istDay(opensAt(d)) === istDay() && <div className="tk-mute tk-small">Start opens at {fmtTime(opensAt(d))}</div>}</div>
              ) },
            ]} />
        );
      }}</Loaded></Panel>
      {open?.book && <BookDrawer lead={open.book} onClose={() => setOpen(null)} onDone={q.reload} />}
      {open?.edit && <BookDrawer demo={open.edit} lead={open.edit} onClose={() => setOpen(null)} onDone={q.reload} />}
      {open?.finish && <FinishDrawer demo={open.finish} onClose={() => setOpen(null)} onDone={q.reload} />}
      {confirm}
    </Page>
  );
}
