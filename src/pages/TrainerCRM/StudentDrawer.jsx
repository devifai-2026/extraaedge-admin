import { useState } from 'react';
import { Btn, Drawer, Loaded, Note, Stats, Empty, Tag } from '../../components/TrainerKit';
import { fmtDate, toast, useAction, useLoad } from '../../components/TrainerKit/util';
import StudentProfileDialog from '../../components/StudentProfileDialog/StudentProfileDialog';
import { auth } from '../../lib/api';
import { studentAuth } from '../../lib/studentApi';
import { coursesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { RiskTags } from './parts';
import useConfirm from './useConfirm';

const KINDS = { homework: 'Homework', test: 'Test', project: 'Project' };

export default function StudentDrawer({ student: s, onClose, onMove }) {
  const marks = useLoad(() => (s.batch_id ? crmApi.marks(s.batch_id) : Promise.resolve({ data: { items: [], marks: [] } })), [s.batch_id]);
  const [profile, setProfile] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, ask] = useConfirm();
  const [busy, run] = useAction();
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast(text); } };
  const reset = () => ask({ title: 'Reset the password?', text: `The old one stops working. You get a new one to give to ${s.name}, who is told that it changed.`, yes: 'Reset', run: () => run(() => coursesApi.resetStudentPassword(s.id)).then((r) => r && setPassword(r.data.password)) });
  const openPortal = () => run(() => coursesApi.sudoStudent(s.id)).then((r) => {
    if (!r) return;
    studentAuth.setSession({ access_token: r.data.access_token, student: r.data.student, tenantSlug: r.data.tenantSlug });
    window.open('/student/home', '_blank');
  });
  return (
    <Drawer title={s.name} sub={[s.program_name, s.batch_name || 'No batch'].filter(Boolean).join(', ')} width={520} onClose={onClose} footer={<>{onMove && <Btn onClick={onMove}>{s.batch_id ? 'Change batch' : 'Add to batch'}</Btn>}{auth.getUser()?.role !== 'trainer' && <Btn disabled={busy} onClick={openPortal}>Open as student</Btn>}{['super_admin', 'head_trainer'].includes(auth.getUser()?.role) && <Btn disabled={busy} onClick={reset}>Reset password</Btn>}<Btn kind="primary" onClick={() => setProfile(true)}>Full profile</Btn></>}>
      <div className="tk-form">
        {password && <Note tone="good"><span className="tk-grow">New password: <b>{password}</b><br />It is shown only once.</span><Btn size="sm" onClick={() => copy(password)}>Copy</Btn></Note>}
        {s.risk?.length > 0 && <RiskTags risk={s.risk} />}
        <Stats items={[{ label: `Attendance, ${s.classes_present} of ${s.classes_held}`, value: s.attendance_pct == null ? 'None yet' : `${s.attendance_pct}%` }, { label: 'Average marks', value: s.average_pct == null ? 'None yet' : `${s.average_pct}%` }, { label: 'Overdue', value: s.overdue_count, bad: s.overdue_count > 0 }]} />
        <div className="tk-row wrap">
          {s.phone && <><Btn size="sm" onClick={() => copy(s.phone)}>{s.phone}</Btn><Btn size="sm" href={`tel:${s.phone}`} target={undefined}>Call</Btn></>}
          {s.email && <Btn size="sm" onClick={() => copy(s.email)}>{s.email}</Btn>}
        </div>
        <div>
          <b>Assignments</b>
          <Loaded q={marks} rows={3}>{(d) => (d.items.length ? (
            <ul className="tk-list" style={{ border: '1px solid var(--tk-line)', borderRadius: 8, marginTop: 6 }}>{d.items.map((i) => {
              const m = d.marks.find((x) => x.item_id === i.id && x.student_id === s.id);
              return <li key={i.id}><div className="tk-grow"><div className="tk-b">{i.title}</div><div className="tk-mute tk-small">{KINDS[i.kind]}{i.due_at && `, due ${fmtDate(i.due_at)}`}</div></div>{!m ? <Tag tone={i.due_at && new Date(i.due_at) < new Date() ? 'bad' : ''}>{i.due_at && new Date(i.due_at) < new Date() ? 'Overdue' : 'Not handed in'}</Tag> : m.marks == null ? <Tag tone="warn">To mark</Tag> : <b className="tk-num">{m.marks}/{i.max_marks}</b>}</li>;
            })}</ul>
          ) : <Empty title="No assignments yet" />)}</Loaded>
        </div>
      </div>
      {profile && <StudentProfileDialog studentId={s.id} onClose={() => setProfile(false)} />}
      {confirm}
    </Drawer>
  );
}
