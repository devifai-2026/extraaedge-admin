// Editing a course's modules and topics. Used on the course page and in a batch.
import { useMemo, useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import CloseIcon from '@mui/icons-material/Close';
import { Area, Btn, Drawer, Empty, Field, IconBtn, Input, Select } from '../../components/TrainerKit';
import { plural, useErrors, useAction } from '../../components/TrainerKit/util';
import { coursesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';

export const Sort = ({ id, off, children }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: off });
  const grip = !off && <button type="button" ref={setActivatorNodeRef} className="tk-grip" aria-label="Drag to reorder" {...attributes} {...listeners}><DragIndicatorIcon /></button>;
  return <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.6 : 1, position: 'relative', zIndex: isDragging ? 5 : undefined, background: '#fff' }}>{children(grip)}</div>;
};
export const Sorted = ({ ids, onMove, children }) => {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => { if (over && active.id !== over.id) onMove(ids.indexOf(active.id), ids.indexOf(over.id)); }}><SortableContext items={ids} strategy={verticalListSortingStrategy}>{children}</SortableContext></DndContext>;
};

export function ModuleForm({ course, module, onClose, onDone }) {
  const [f, setF] = useState({ name: module?.name || '', days: module?.duration_days ?? '', description: module?.description || '', topics: '' });
  const [busy, run] = useAction();
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const days = Number(f.days);
  const [show, check] = useErrors({ name: !f.name.trim() && 'Enter a name.', days: !(Number.isInteger(days) && days >= 1 && days <= 730) && 'Enter a whole number from 1 to 730.' });
  const save = () => run(() => (module ? coursesApi.updateModule(course.id, module.id, { name: f.name.trim(), duration_days: days, description: f.description.trim() })
    : crmApi.addModules(course.id, [{ name: f.name.trim(), duration_days: days, description: f.description.trim() || null, topics: f.topics.split('\n').map((t) => ({ title: t.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim() })).filter((t) => t.title) }])), module ? 'Module saved' : 'Module added').then((r) => { if (r) { onDone(); onClose(); } });
  return (
    <Drawer title={module ? 'Edit module' : 'Add module'} width={440} onClose={onClose} busy={busy} footer={<Btn kind="primary" disabled={busy} onClick={check(save)}>Save</Btn>}>
      <div className="tk-form">
        <Field label="Name" need error={show.name}><Input value={f.name} onChange={on('name')} maxLength={160} autoFocus /></Field>
        <Field label="Length in days" need error={show.days} hint="Used to plan the dates of each new batch."><Input type="number" min={1} max={730} value={f.days} onChange={on('days')} /></Field>
        {!module && <Field label="Topics" hint="One per line. You can paste a list."><Area rows={9} value={f.topics} onChange={on('topics')} /></Field>}
        <Field label="Description"><Area rows={2} value={f.description} onChange={on('description')} maxLength={2000} /></Field>
      </div>
    </Drawer>
  );
}

// Changes are kept here until Save, so a slip is never written straight away.
export function Topics({ module: m, trainers, manage, onSaved }) {
  const first = useMemo(() => m.topics.map((t) => ({ ...t, key: t.id })), [m]);
  const [rows, setRows] = useState(first);
  const [add, setAdd] = useState('');
  const [busy, run] = useAction();
  const plain = (l) => JSON.stringify(l.map((t) => [t.id, t.title, t.hours ?? null, t.trainer_user_id ?? null]));
  const dirty = plain(rows) !== plain(first);
  const put = (key, next) => setRows((l) => l.map((t) => (t.key === key ? { ...t, ...next } : t)));
  const addLines = (text) => {
    const lines = text.split('\n').map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
    if (lines.length) setRows((l) => [...l, ...lines.map((title) => ({ key: crypto.randomUUID(), title: title.slice(0, 300), hours: null, trainer_user_id: null }))]);
    setAdd('');
  };
  const save = () => run(() => crmApi.saveTopics(m.id, rows.filter((t) => t.title.trim()).map(({ id, title, hours, trainer_user_id: who }) => ({ ...(id ? { id } : {}), title: title.trim(), hours: hours ?? null, trainer_user_id: who || null }))), 'Topics saved').then((r) => r && onSaved());
  const hours = rows.reduce((n, t) => n + (Number(t.hours) || 0), 0);
  return (
    <>
      {!rows.length && <Empty title="No topics in this module" text={manage ? 'Type below, or paste a whole list at once.' : 'The head trainer has not added topics yet.'} />}
      <Sorted ids={rows.map((t) => t.key)} onMove={(a, b) => setRows((l) => arrayMove(l, a, b))}>
        {rows.map((t, i) => (
          <Sort key={t.key} id={t.key} off={!manage}>{(grip) => (
            <div className="tk-topic">
              {grip}<span className="tk-faint tk-small tk-num" style={{ width: 20 }}>{i + 1}</span>
              {manage ? <>
                <input className="tk-ghost" aria-label={`Topic ${i + 1}`} value={t.title} maxLength={300} onChange={(e) => put(t.key, { title: e.target.value })} />
                <input className="tk-ghost" type="number" min={0} max={200} step="0.5" aria-label="Hours" placeholder="Hours" style={{ width: 64, flex: 'none', textAlign: 'right' }} value={t.hours == null ? '' : Number(t.hours)} onChange={(e) => put(t.key, { hours: e.target.value === '' ? null : Number(e.target.value) })} /><span className="tk-faint tk-small">hr</span>
                <span style={{ width: 150, flex: 'none' }}><Select aria-label="Trainer" value={t.trainer_user_id || ''} onChange={(e) => put(t.key, { trainer_user_id: e.target.value || null })} blank="Any trainer" options={trainers} /></span>
                <IconBtn label={`Remove ${t.title}`} onClick={() => setRows((l) => l.filter((x) => x.key !== t.key))}><CloseIcon /></IconBtn>
              </> : <><span className="t">{t.title}</span><span className="tk-mute tk-small">{[t.hours && `${Number(t.hours)} hr`, t.trainer_name].filter(Boolean).join(', ')}</span></>}
            </div>
          )}</Sort>
        ))}
      </Sorted>
      {manage && (
        <div className="tk-row wrap tk-pad" style={{ borderTop: '1px solid var(--tk-line)' }}>
          <Input style={{ flex: 1, minWidth: 200, width: 'auto' }} placeholder="Add a topic and press Enter, or paste a list" aria-label="Add topics" value={add} maxLength={300} onChange={(e) => setAdd(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLines(add); } }} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t.includes('\n')) { e.preventDefault(); addLines(add + t); } }} />
          <span className="tk-mute">{plural(rows.length, 'topic')}{hours > 0 && `, ${hours} hours`}</span>
          {dirty && <><Btn disabled={busy} onClick={() => setRows(first)}>Undo</Btn><Btn kind="primary" disabled={busy} onClick={save}>Save topics</Btn></>}
        </div>
      )}
    </>
  );
}
