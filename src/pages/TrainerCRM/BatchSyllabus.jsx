// One batch's syllabus: planned dates beside what has really been covered.
import { useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import { Bar, Btn, Empty, Loaded, More, Note, Tag } from '../../components/TrainerKit';
import { fmtDate, pct, plural, useAction, useLoad } from '../../components/TrainerKit/util';
import { isRole } from '../../lib/rbac';
import { batchPlanApi, coursesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { CompleteDialog, DatesDialog, ExtendDialog } from '../Trainer/BatchPlan';
import { ModuleForm, Topics } from './SyllabusEdit';
import useConfirm from './useConfirm';

const STATUS = { completed: ['good', 'Completed'], completed_late: ['warn', 'Completed late'], overdue: ['bad', 'Late'], running: ['info', 'Running'], upcoming: ['', 'Not started'], unscheduled: ['', 'No dates'] };

export default function BatchSyllabus({ batch, onChanged }) {
  const q = useLoad(() => crmApi.batchSyllabus(batch.id), [batch.id]);
  const [act, setAct] = useState(null);
  const [confirm, ask] = useConfirm();
  const [busy, run] = useAction();
  const viewer = isRole('branch_manager');
  const [editing, setEditing] = useState(null);
  const mayEdit = !!q.data?.can_manage && !viewer;
  const trainers = useLoad(() => (mayEdit ? coursesApi.listTrainers(q.data.program_id) : Promise.resolve({ data: [] })), [mayEdit, q.data?.program_id]);
  const people = [...new Map((trainers.data || []).map((t) => [t.user_id, { value: t.user_id, label: t.user_name }])).values()];
  const refresh = () => { setAct(null); q.reload(); onChanged?.(); };
  const go = (fn, text) => run(fn, text).then((r) => { if (r) refresh(); });
  // A module added here joins this batch too, unless older ones are still waiting for a decision.
  const added = () => { if (q.data.missing > 0) refresh(); else go(() => batchPlanApi.copy(q.data.program_id, batch.id, {})); };
  return (
    <Loaded q={q}>{(d) => (
      <>
        {mayEdit && <div className="tk-row wrap tk-pad"><span className="tk-mute tk-grow">Modules and topics belong to the course, so changes here show in all its batches.</span><Btn size="sm" onClick={() => setAct({ kind: 'module' })}><AddIcon />Module</Btn></div>}
        {d.missing > 0 && d.can_manage && <div className="tk-pad"><Note><span className="tk-grow">{plural(d.missing, 'course module')} not in this batch yet.</span><Btn size="sm" disabled={busy} onClick={() => go(() => batchPlanApi.copy(d.program_id, batch.id, {}), 'Modules added')}>Add to this batch</Btn></Note></div>}
        {!d.modules.length && <Empty title="No syllabus yet" text={mayEdit ? 'Add the first module above.' : 'The head trainer has not added modules yet.'} />}
        {d.modules.map((m, i) => {
          const done = m.topics.filter((t) => t.covered_on).length;
          const item = { ...m, program_id: d.program_id, batch_id: batch.id, batch_name: batch.name };
          const [tone, label] = STATUS[m.status] || STATUS.unscheduled;
          const open = m.in_plan && !m.completed_at;
          return (
            <section key={m.module_id} className="tk-mod">
              <div className="tk-mod-h">
                <div className="tk-grow" style={{ minWidth: 200 }}><b>{i + 1}. {m.name}</b> {m.in_plan ? <Tag tone={tone}>{label}</Tag> : <Tag>Not in this batch</Tag>}
                  <div className="tk-mute tk-small">{m.end_date ? `${fmtDate(m.start_date)} to ${fmtDate(m.end_date)}` : 'Dates not set'}{m.trainer_name && `, ${m.trainer_name}`}{m.classes_planned > 0 && `, ${m.classes_completed} of ${m.classes_planned} classes done`}</div></div>
                {m.topics.length > 0 && <div className="tk-row" style={{ width: 170 }}><div className="tk-grow"><Bar label={`${m.name} covered`} value={pct(done, m.topics.length)} /></div><span className="tk-num tk-small">{done}/{m.topics.length}</span></div>}
                {open && m.can_teach && m.end_date && <Btn size="sm" onClick={() => setAct({ kind: 'extend', item })}>Extend</Btn>}
                {open && m.can_teach && !viewer && <Btn size="sm" onClick={() => setAct({ kind: 'complete', item })}>Complete</Btn>}
                {mayEdit && editing !== m.module_id && <Btn size="sm" onClick={() => setEditing(m.module_id)}>{m.topics.length ? 'Edit topics' : 'Add topics'}</Btn>}
                {editing === m.module_id && <Btn size="sm" onClick={() => setEditing(null)}>Close</Btn>}
                <More label={`More for ${m.name}`} items={[
                  mayEdit && { label: 'Edit name or length', onClick: () => setAct({ kind: 'module', module: { id: m.module_id, name: m.name, duration_days: m.duration_days, description: m.description } }) },
                  open && d.can_manage && { label: m.end_date ? 'Change dates' : 'Set dates', onClick: () => setAct({ kind: 'dates', item }) },
                  m.completed_at && d.can_manage && !viewer && { label: 'Reopen module', onClick: () => go(() => batchPlanApi.complete(d.program_id, batch.id, m.module_id, { reopen: true }), 'Module reopened') },
                  open && d.can_manage && !viewer && !m.classes_planned && !m.extensions.length && { label: 'Remove from this batch', danger: true, onClick: () => ask({ title: `Remove ${m.name}?`, text: 'Only this batch loses it. The course keeps it.', yes: 'Remove', danger: true, run: () => go(() => batchPlanApi.remove(d.program_id, batch.id, m.module_id), 'Removed') }) },
                  mayEdit && { label: 'Delete from course', danger: true, onClick: () => ask({ title: `Delete ${m.name}?`, text: `It is removed with its topics from the course, so every batch of ${batch.program_name} loses it. Classes already scheduled stay on the calendar.`, yes: 'Delete', danger: true, run: () => go(() => coursesApi.deleteModule(d.program_id, m.module_id), 'Module deleted') }) },
                ]} />
              </div>
              {m.extensions.map((x) => <div key={x.at} className="tk-pad" style={{ padding: '0 14px 8px' }}><Note tone="warn">Extended from {fmtDate(x.old_end_date)} to {fmtDate(x.new_end_date)} by {x.by || 'a former user'}: {x.reason}</Note></div>)}
              {m.completion_note && <div className="tk-mute tk-small" style={{ padding: '0 14px 8px' }}>Note: {m.completion_note}</div>}
              {editing === m.module_id ? <Topics key={JSON.stringify(m.topics.map((t) => t.id))} module={{ ...m, id: m.module_id }} trainers={people} manage onSaved={() => { setEditing(null); refresh(); }} /> : m.topics.map((t) => (
                <label key={t.id} className={`tk-topic ${t.covered_on ? 'done' : ''}`}>
                  <input type="checkbox" checked={!!t.covered_on} disabled={busy || viewer} onChange={(e) => go(() => crmApi.markTopic(batch.id, t.id, e.target.checked))} />
                  <span className="t">{t.title}</span>
                  <span className="tk-mute tk-small">{t.covered_on ? `Covered ${fmtDate(t.covered_on)}${t.covered_by ? ` by ${t.covered_by}` : ''}` : t.planned_at ? `Planned ${fmtDate(t.planned_at)}` : t.hours ? `${Number(t.hours)} hr` : ''}</span>
                </label>
              ))}
              {!m.topics.length && editing !== m.module_id && <div className="tk-topic tk-faint">No topics in this module.</div>}
            </section>
          );
        })}
        {act?.kind === 'module' && <ModuleForm course={{ id: d.program_id }} module={act.module} onClose={() => setAct(null)} onDone={act.module ? refresh : added} />}
        {act?.kind === 'extend' && <ExtendDialog item={act.item} onClose={() => setAct(null)} onDone={refresh} />}
        {act?.kind === 'complete' && <CompleteDialog item={act.item} onClose={() => setAct(null)} onDone={refresh} />}
        {act?.kind === 'dates' && <DatesDialog item={act.item} onClose={() => setAct(null)} onDone={refresh} />}
        {confirm}
      </>
    )}</Loaded>
  );
}
