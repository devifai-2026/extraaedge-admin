// Homework, tests and projects in one table: everywhere, one course, or one batch.
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Btn, DataTable, Empty, Loaded, More, Select, Seg, Tag } from '../../components/TrainerKit';
import { fmtWhen, useAction, useCourse, useLoad } from '../../components/TrainerKit/util';
import { auth } from '../../lib/api';
import { crmApi } from '../../lib/trainerCrmApi';
import AssignmentForm from './AssignmentForm';
import useConfirm from './useConfirm';

const KIND = { homework: 'Homework', test: 'Test', project: 'Project' };

export default function AssignmentsTable({ batch, programId }) {
  const navigate = useNavigate();
  const q = useLoad(() => crmApi.assignments(batch ? { batch_id: batch.id } : programId ? { program_id: programId } : undefined), [batch?.id, programId]);
  const [kind, setKind] = useState('all');
  const courses = batch || programId ? [] : [...new Map((q.data || []).map((a) => [a.program_id, { value: a.program_id, label: a.program_name }])).values()];
  const [course, setCourse] = useCourse(courses);
  const [params, setParams] = useSearchParams();
  const [own, setOwn] = useState(null);
  // ?new=1: opened from the Create menu.
  const form = own || (params.get('new') === '1' ? {} : null);
  const setForm = (f) => { setOwn(f); if (!f && params.has('new')) setParams((p) => { p.delete('new'); return p; }, { replace: true }); };
  const [confirm, ask] = useConfirm();
  const [, run] = useAction();
  const mayEdit = auth.getUser()?.role !== 'branch_manager';
  const edit = (a) => run(() => crmApi.assignment(a.kind, a.id)).then((r) => r && setForm({ item: r.data }));
  const remove = (a) => ask({ title: `Delete ${a.title}?`, text: a.submitted ? 'Students lose sight of it, and their submissions and marks leave the reports.' : 'Students can no longer see it.', yes: 'Delete', danger: true, run: () => run(() => crmApi.deleteAssignment(a.kind, a.id), 'Deleted').then(q.reload) });
  return (
    <>
      <Loaded q={q} rows={8}>{(all) => {
        const rows = all.filter((a) => (kind === 'all' || (kind === 'mark' ? a.to_mark > 0 : a.kind === kind)) && (!course || a.program_id === course));
        const waiting = all.filter((a) => a.to_mark > 0).length;
        return (
          <DataTable rows={rows} idOf={(a) => a.id} search={(a) => `${a.title} ${a.module_name || ''} ${a.batches.map((b) => b.name).join(' ')}`} onRow={(a) => navigate(`/trainer/assignments/${a.kind}/${a.id}`)} minWidth={900} exportName="assignments"
            filters={<><Seg label="Show" value={kind} onChange={setKind} items={[{ key: 'all', label: 'All' }, { key: 'mark', label: waiting ? `To mark (${waiting})` : 'To mark' }, { key: 'homework', label: 'Homework' }, { key: 'test', label: 'Tests' }, { key: 'project', label: 'Projects' }]} />
              {courses.length > 1 && <Select aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)} blank="All courses" options={courses} />}</>}
            tools={mayEdit && <Btn size="sm" kind="primary" onClick={() => setForm({})}>New assignment</Btn>}
            empty={<Empty title={kind === 'mark' ? 'Nothing to mark' : all.length ? 'Nothing here' : 'No assignments yet'} text={kind === 'mark' ? 'You are up to date.' : 'Give homework, a test or a project to one or more batches.'} action={mayEdit && !all.length && <Btn kind="primary" onClick={() => setForm({})}>New assignment</Btn>} />}
            columns={[
              { key: 'title', label: 'Title', render: (a) => <><div className="tk-b">{a.title}</div><div className="tk-mute tk-small">{[!batch && !programId && a.program_name, a.module_name].filter(Boolean).join(', ')}</div></> },
              { key: 'kind', label: 'Type', render: (a) => <>{KIND[a.kind]} {!a.is_live && <Tag tone="warn">Draft</Tag>}</> },
              { key: 'batches', label: 'Batches', value: (a) => (a.batches.length ? a.batches.map((b) => b.name).join(', ') : 'Whole course'), render: (a) => (a.batches.length ? <span title={a.batches.map((b) => b.name).join(', ')}>{a.batches[0].name}{a.batches.length > 1 && ` and ${a.batches.length - 1} more`}</span> : 'Whole course') },
              { key: 'due_at', label: 'Due', value: (a) => (batch && a.batches.find((b) => b.batch_id === batch.id)?.due_at) || a.due_at, render: (a) => { const d = (batch && a.batches.find((b) => b.batch_id === batch.id)?.due_at) || a.due_at; return d ? fmtWhen(d) : <span className="tk-faint">No date</span>; } },
              { key: 'submitted', label: 'Handed in', align: 'r', render: (a) => `${a.submitted} of ${Math.max(a.audience, a.submitted)}` },
              { key: 'to_mark', label: 'To mark', align: 'r', render: (a) => (a.kind === 'test' ? <span className="tk-faint">Automatic</span> : a.to_mark ? <Tag tone="bad">{a.to_mark}</Tag> : '0') },
              { key: 'max_marks', label: 'Marks', align: 'r' },
              { key: 'x', label: '', plain: true, align: 'r', render: (a) => mayEdit && <span onClick={(e) => e.stopPropagation()}><More items={[{ label: 'Edit', onClick: () => edit(a) }, { label: 'Delete', danger: true, onClick: () => remove(a) }]} /></span> },
            ]} />
        );
      }}</Loaded>
      {form && <AssignmentForm item={form.item} batch={form.item ? undefined : batch} programId={programId} onClose={() => setForm(null)} onDone={q.reload} />}
      {confirm}
    </>
  );
}
