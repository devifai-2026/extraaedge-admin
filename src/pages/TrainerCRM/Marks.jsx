import { useNavigate } from 'react-router-dom';
import { Btn, Empty, Loaded } from '../../components/TrainerKit';
import { fmtDate, useLoad } from '../../components/TrainerKit/util';
import { downloadCsv } from '../../lib/exportTable';
import { crmApi } from '../../lib/trainerCrmApi';

export default function Marks({ batchId, name }) {
  const navigate = useNavigate();
  const q = useLoad(() => crmApi.marks(batchId), [batchId]);
  return (
    <Loaded q={q}>{({ items, students, marks }) => {
      if (!items.length || !students.length) return <Empty title="No marks yet" text="Marks appear once this batch has students and assignments." />;
      const at = new Map(marks.map((m) => [`${m.item_id}${m.student_id}`, m]));
      const avg = (s) => { const l = items.map((i) => [at.get(i.id + s.id)?.marks, i.max_marks]).filter(([m, x]) => m != null && x > 0); return l.length ? Math.round((100 * l.reduce((n, [m, x]) => n + m / x, 0)) / l.length) : null; };
      const cell = (i, s) => { const m = at.get(i.id + s.id); return m ? (m.marks == null ? 'To mark' : m.marks) : (i.due_at && new Date(i.due_at) < new Date() ? 'Missing' : ''); };
      const save = () => downloadCsv(`${name} marks.csv`, [{ label: 'Student', get: (s) => s.name }, ...items.map((i) => ({ label: `${i.title} (${i.max_marks})`, get: (s) => cell(i, s) })), { label: 'Average %', get: avg }], students);
      return (
        <>
          <div className="tk-tools"><span className="tk-mute">Select an assignment to mark it.</span><span className="tk-grow" /><Btn size="sm" kind="quiet" onClick={save}>Export</Btn></div>
          <div className="tk-tablewrap"><table className="tk-table tk-sheet">
            <thead><tr><th>Student</th>{items.map((i) => <th key={i.id}><button type="button" onClick={() => navigate(`/trainer/assignments/${i.kind}/${i.id}`)}>{i.title}</button><div className="tk-faint">out of {i.max_marks}{i.due_at && `, ${fmtDate(i.due_at)}`}</div></th>)}<th>Average</th></tr></thead>
            <tbody>{students.map((s) => <tr key={s.id}><td className="tk-b">{s.name}</td>{items.map((i) => { const v = cell(i, s); return <td key={i.id} className="tk-num" style={{ color: v === 'Missing' ? '#b3261e' : v === 'To mark' ? '#87520a' : undefined }}>{v}</td>; })}<td className="tk-b tk-num">{avg(s) == null ? '' : `${avg(s)}%`}</td></tr>)}</tbody>
          </table></div>
        </>
      );
    }}</Loaded>
  );
}
