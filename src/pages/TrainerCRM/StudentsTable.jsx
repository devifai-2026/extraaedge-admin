// The student list, used on the Students page and inside a batch.
import { useMemo, useState } from 'react';
import { Avatar, Btn, Check, DataTable, Drawer, Empty, Field, Note, Seg, Select, Tag } from '../../components/TrainerKit';
import { fmtDate, plural, useCourse, useAction, useLoad } from '../../components/TrainerKit/util';
import { coursesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { seatsLeft, seatText, suggestBatch } from '../../lib/suggestBatch';
import { BatchSelect, RiskTags } from './parts';
import StudentDrawer from './StudentDrawer';

const MoveDrawer = ({ people, onClose, onDone }) => {
  const batches = useLoad(() => crmApi.batches());
  const programs = [...new Set(people.map((p) => p.program_id))];
  const [to, setTo] = useState('');
  const [share, setShare] = useState(true);
  const [busy, run] = useAction();
  const from = [...new Set(people.map((p) => p.batch_name).filter(Boolean))];
  const options = (batches.data || []).filter((b) => b.program_id === programs[0] && b.status === 'active' && !(people.length === 1 && b.id === people[0].batch_id));
  const best = suggestBatch(options.filter((b) => !people.some((x) => x.batch_id === b.id)), people.length);
  const chosen = options.find((b) => b.id === to);
  const short = chosen && seatsLeft(chosen) !== null && seatsLeft(chosen) < people.length;
  const go = () => run(() => coursesApi.placeStudent(programs[0], { batch_id: to, student_ids: people.map((p) => p.id), share_recordings: share }), `${plural(people.length, 'student')} moved`).then((r) => { if (r) { onDone(); onClose(); } });
  return (
    <Drawer title={people.length === 1 ? people[0].name : `Move ${plural(people.length, 'student')}`} sub={people.length === 1 ? people[0].program_name : undefined} width={420} onClose={onClose} busy={busy} footer={<Btn kind="primary" disabled={!to || busy} onClick={go}>Move</Btn>}>
      {programs.length > 1 ? <Note tone="warn">These students are on different courses. Pick students from one course at a time.</Note> : (
        <div className="tk-form">
          <Field label="To batch"><BatchSelect value={to} onChange={setTo} loading={batches.loading} rows={options} /></Field>
          {best && !to && <Note><span className="tk-grow">Suggested: <b>{best.name}</b>, {[best.start_date && `starts ${fmtDate(best.start_date)}`, seatText(best), plural(best.student_count, 'student')].filter(Boolean).join(', ')}</span><Btn size="sm" onClick={() => setTo(best.id)}>Use it</Btn></Note>}
          {short && <Note tone="warn">{chosen.name} has {chosen.capacity} seats and {plural(chosen.student_count, 'student')} already. You can still add them.</Note>}
          {batches.data && !options.length && <Note tone="warn">This course has no other active batch. Create one from Batches first.</Note>}
          {from.length > 0 && options.length > 0 && <Note tone="warn">They leave {from.join(', ')}. A student is in one batch at a time.</Note>}
          <Check label="Give them the batch's earlier recordings" checked={share} onChange={(e) => setShare(e.target.checked)} />
        </div>
      )}
    </Drawer>
  );
};

export default function StudentsTable({ rows, reload, inBatch, first = 'all', linked, mayMove = true, openId, onClosed }) {
  const [show, setShow] = useState(first);
  const [batch, setBatch] = useState('');
  const [picked, setPicked] = useState(new Set());
  const [clicked, setOpen] = useState(null);
  // `openId`: a student opened from the search box.
  const open = clicked || rows.find((r) => r.id === openId) || null;
  const close = () => { setOpen(null); if (openId) onClosed?.(); };
  const [moving, setMoving] = useState(null);
  const pick = (key, name) => [...new Map(rows.filter((r) => r[key]).map((r) => [r[key], { value: r[key], label: r[name] }])).values()].sort((a, b) => a.label.localeCompare(b.label));
  const courses = inBatch ? [] : pick('program_id', 'program_name');
  // Opened from a count (at risk, no batch) or for one student: all courses, so the list matches.
  const [course, setCourse] = useCourse(courses, { linked, fresh: first !== 'all' || !!openId });
  const list = useMemo(() => rows.filter((r) => (show === 'all' || (show === 'risk' ? r.risk.length > 0 && r.batch_id : show === 'none' ? !r.batch_id && r.status === 'active' : r.status !== 'active')) && (!course || r.program_id === course) && (!batch || r.batch_id === batch)), [rows, show, course, batch]);
  const inCourse = useMemo(() => {
    const out = new Map();
    for (const r of rows) if (r.batch_id && (!course || r.program_id === course)) { const b = out.get(r.batch_id) || { id: r.batch_id, name: r.batch_name, program_name: r.program_name, student_count: 0 }; b.student_count += 1; out.set(b.id, b); }
    return [...out.values()];
  }, [rows, course]);
  const filter = (fn) => (v) => { fn(v); setPicked(new Set()); };
  const n = (f) => rows.filter(f).length;
  return (
    <>
      <DataTable rows={list} selected={mayMove ? picked : undefined} onSelect={setPicked} search={(r) => `${r.name} ${r.email || ''} ${r.phone || ''}`} onRow={setOpen} exportName="students" minWidth={inBatch ? 760 : 940} sort={{ key: 'name' }}
        filters={(
          <>
            <Seg label="Show" value={show} onChange={filter(setShow)} items={[{ key: 'all', label: `All ${rows.length}` }, { key: 'risk', label: `At risk ${n((r) => r.risk.length > 0 && r.batch_id)}` }, ...(inBatch ? [] : [{ key: 'none', label: `No batch ${n((r) => !r.batch_id && r.status === 'active')}` }]), { key: 'left', label: `Not active ${n((r) => r.status !== 'active')}` }]} />
            {!inBatch && <Select aria-label="Course" value={course} blank="All courses" options={courses} onChange={(e) => { filter(setCourse)(e.target.value); setBatch(''); }} />}
            {!inBatch && <span style={{ width: 220 }}><BatchSelect label="Batch" value={batch} blank="All batches" rows={inCourse} onChange={filter(setBatch)} /></span>}
          </>
        )}
        tools={picked.size > 0 && <Btn size="sm" kind="primary" onClick={() => setMoving(rows.filter((r) => picked.has(r.id)))}>Move {picked.size} to a batch</Btn>}
        empty={<Empty title={show === 'risk' ? 'Nobody at risk' : 'No students here'} text={show === 'risk' ? 'Attendance, homework and marks are on track.' : 'Students appear once accounts confirm them on the course.'} />}
        columns={[
          { key: 'name', label: 'Student', render: (r) => <span className="tk-row"><Avatar name={r.name} /><span><b>{r.name}</b><div className="tk-mute tk-small">{r.phone || r.email}</div></span></span> },
          ...(inBatch ? [] : [{ key: 'program_name', label: 'Course' }, { key: 'batch_name', label: 'Batch', render: (r) => r.batch_name || <Tag tone="warn">No batch</Tag> }]),
          { key: 'attendance_pct', label: 'Attendance', align: 'r', render: (r) => (r.attendance_pct == null ? <span className="tk-faint">None yet</span> : <><b className="tk-num">{r.attendance_pct}%</b><div className="tk-mute tk-small">{r.classes_present} of {r.classes_held}</div></>) },
          { key: 'average_pct', label: 'Average', align: 'r', render: (r) => (r.average_pct == null ? <span className="tk-faint">None yet</span> : <b className="tk-num">{r.average_pct}%</b>) },
          { key: 'pending_count', label: 'To hand in', align: 'r' },
          { key: 'risk', label: 'Needs attention', value: (r) => r.risk.map((x) => x.text).join(', '), render: (r) => (r.status !== 'active' ? <Tag>{String(r.status).replace(/_/g, ' ')}</Tag> : r.risk.length && r.batch_id ? <RiskTags risk={r.risk} /> : <span className="tk-faint">On track</span>) },
        ]} />
      {open && <StudentDrawer student={open} onClose={close} onMove={mayMove && open.status === 'active' ? () => { setMoving([open]); close(); } : undefined} />}
      {moving && <MoveDrawer people={moving} onClose={() => setMoving(null)} onDone={() => { setPicked(new Set()); reload(); }} />}
    </>
  );
}
