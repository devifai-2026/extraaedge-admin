// Day, week, month and list. In the day view each trainer is a column, so
// dragging a class sideways gives it to someone else.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { Btn, DataTable, Drawer, Failed, IconBtn, Page, Panel, Seg, Select, Skeleton, Empty } from '../../components/TrainerKit';
import { DAYS, fmtDate, fmtDay, fmtTime, huesFor, plural, istDay, istMinutes, plusDays, toInstant, useAction, useLoad, useTick, weekdayOf } from '../../components/TrainerKit/util';
import { auth } from '../../lib/api';
import { classesApi } from '../../lib/endpoints';
import { crmApi } from '../../lib/trainerCrmApi';
import { CAREFUL, topicOf, warningOf } from './classText';
import { BatchSelect, ClassTag, StartButton } from './parts';
import useConfirm from './useConfirm';
import ScheduleDrawer from './ScheduleDrawer';

// Tall enough for a half-hour class to show its topic and batch on two lines.
const HOUR = 72;
const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const monday = (d) => plusDays(d, -((weekdayOf(d) + 6) % 7));
const rangeOf = (view, day) => {
  if (view === 'day') return [day, plusDays(day, 1)];
  if (view === 'week') return [monday(day), plusDays(monday(day), 7)];
  const first = `${day.slice(0, 7)}-01`;
  if (view === 'month') return [monday(first), plusDays(monday(first), 42)];
  return [day, plusDays(day, 30)];
};
// Leads booked on the same trainer and time are one block.
const demoBlocks = (demos) => {
  const out = new Map();
  for (const d of demos) { const k = `${d.trainer_id}|${d.starts_at}`; out.set(k, [...(out.get(k) || []), d]); }
  return [...out.values()].map((l) => ({
    ...l[0], id: `demo-${l[0].id}`, leads: l, hue: '#6d28d9', mode: 'online',
    title: l.length > 1 ? `Demo: ${plural(l.length, 'student')}` : `Demo: ${l[0].lead_name}`,
    batch_name: [...new Set(l.map((d) => d.program_name).filter(Boolean))].join(', ') || 'Demo class',
    started_at: l.find((d) => d.started_at)?.started_at || null,
    completion_status: l.some((d) => d.status === 'scheduled') ? 'pending' : l.some((d) => d.status === 'completed') ? 'completed' : 'not_conducted',
  }));
};
const isOff = (c) => c.completion_status === 'not_conducted';
// Demos stand out until they are over; one going on now more so.
const demoClass = (c) => (!c.leads ? '' : c.completion_status !== 'pending' || new Date(c.ends_at) < new Date() ? 'demo' : c.started_at ? 'demo on live' : 'demo on');
const canMove = (c) => !c.leads && !c.started_at && c.completion_status === 'pending' && new Date(c.starts_at) > new Date();

// Side-by-side lanes for classes that overlap in one column.
const lanes = (list) => {
  const out = []; let group = []; let until = 0;
  const flush = () => { const n = Math.max(1, ...group.map((g) => g.lane + 1)); group.forEach((g) => out.push({ ...g, of: n })); group = []; };
  for (const c of [...list].sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))) {
    const s = +new Date(c.starts_at); const e = +new Date(c.ends_at);
    if (s >= until) flush();
    const used = group.filter((g) => +new Date(g.c.ends_at) > s).map((g) => g.lane);
    let lane = 0; while (used.includes(lane)) lane += 1;
    group.push({ c, lane }); until = Math.max(until, e);
  }
  flush();
  return out;
};

function Event({ c, lane, of, from, movable, onOpen }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: c.id, disabled: !movable });
  const top = ((istMinutes(c.starts_at) - from * 60) / 60) * HOUR;
  const h = Math.max(22, ((new Date(c.ends_at) - new Date(c.starts_at)) / 3600000) * HOUR - 2);
  const topic = topicOf(c);
  const time = `${fmtTime(c.starts_at)} to ${fmtTime(c.ends_at)}`;
  return (
    <button ref={setNodeRef} type="button" {...listeners} {...attributes} title={`${[topic, c.title !== topic && c.title, c.batch_name, time, c.trainer_name || 'No trainer'].filter(Boolean).join('\n')}${c.has_clash ? '\nOverlaps another class' : ''}`}
      className={`tk-ev ${h < 32 ? 'short' : h > 100 ? 'tall' : h > 48 ? 'mid' : ''} ${demoClass(c)} ${isOff(c) ? 'off' : ''} ${c.has_clash && !isOff(c) ? 'clash' : ''} ${isDragging ? 'drag' : ''}`} onClick={(e) => { e.stopPropagation(); onOpen(c); }}
      style={{ '--ev': c.hue, top, height: h, left: `calc(${(100 * lane) / of}% + 2px)`, width: `calc(${100 / of}% - 5px)`, transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined, cursor: movable ? 'grab' : 'pointer' }}>
      <b>{topic}</b><span className="batch">{c.batch_name}</span>{h > 48 && <span>{fmtTime(c.starts_at)} · {c.trainer_name || 'No trainer'}</span>}
    </button>
  );
}

function Column({ col, from, to, items, now, onSlot, movable, onOpen }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.key, data: col });
  return (
    <div ref={setNodeRef} className={`tk-col ${isOver ? 'over' : ''}`} style={{ height: (to - from) * HOUR, '--hr': `${HOUR}px` }}
      onClick={(e) => { const y = e.clientY - e.currentTarget.getBoundingClientRect().top; onSlot(col, hm(Math.min(23 * 60, from * 60 + Math.floor((y / HOUR) * 2) * 30))); }}>
      {now != null && now >= from * 60 && now <= to * 60 && <div className="tk-nowline" style={{ top: ((now - from * 60) / 60) * HOUR }} />}
      {lanes(items).map((x) => <Event key={x.c.id} {...x} from={from} movable={movable && canMove(x.c)} onOpen={onOpen} />)}
    </div>
  );
}

function TimeGrid({ cols, classes, onSlot, onOpen, onDrop, canDrag }) {
  const today = istDay();
  const starts = classes.map((c) => Math.floor(istMinutes(c.starts_at) / 60));
  const ends = classes.map((c) => { const m = istMinutes(c.ends_at); return m === 0 || istDay(c.ends_at) !== istDay(c.starts_at) ? 24 : Math.ceil(m / 60); });
  const from = Math.min(8, ...starts); const to = Math.max(20, ...ends);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const box = useRef(null);
  const now = istMinutes(new Date());
  useEffect(() => { if (box.current) box.current.scrollTop = Math.max(0, ((now / 60) - from - 2) * HOUR); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const end = ({ active, over, delta }) => {
    const c = classes.find((x) => x.id === active.id);
    if (!c || !over) return;
    const len = Math.round((new Date(c.ends_at) - new Date(c.starts_at)) / 60000);
    const start = Math.min(24 * 60 - len - 1, Math.max(0, istMinutes(c.starts_at) + Math.round((delta.y / HOUR) * 4) * 15));
    onDrop(c, over.data.current, hm(start), hm(start + len));
  };
  return (
    <DndContext sensors={sensors} onDragEnd={end}>
      <div className="tk-cal" ref={box} style={{ gridTemplateColumns: `58px repeat(${cols.length}, minmax(${cols.length > 7 ? 150 : 118}px, 1fr))` }}>
        <div className="tk-cal-h" style={{ left: 0, zIndex: 7, borderLeft: 0 }} />
        {cols.map((c) => <div key={c.key} className={`tk-cal-h ${c.today ? 'today' : ''}`}>{c.label}{c.note && <small>{c.note}</small>}</div>)}
        <div className="tk-cal-axis" style={{ height: (to - from) * HOUR }}>{Array.from({ length: to - from - 1 }, (_, i) => <span key={i} style={{ top: (i + 1) * HOUR }}>{fmtTime(toInstant('2000-01-01', hm((from + i + 1) * 60))).replace(':00', '')}</span>)}</div>
        {cols.map((c) => <Column key={c.key} col={c} from={from} to={to} now={c.day === today ? now : null} movable={canDrag} onSlot={onSlot} onOpen={onOpen} items={classes.filter((x) => istDay(x.starts_at) === c.day && (c.trainer === undefined || (x.trainer_id || '') === c.trainer))} />)}
      </div>
    </DndContext>
  );
}

const Month = ({ from, day, classes, holidays, onDay, onOpen }) => (
  <div className="tk-month">
    {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="dh">{DAYS[d]}</div>)}
    {Array.from({ length: 42 }, (_, i) => plusDays(from, i)).map((d) => {
      const list = classes.filter((c) => istDay(c.starts_at) === d);
      const off = holidays.find((h) => h.date === d);
      return (
        <div key={d} className={`d ${d.slice(0, 7) !== day.slice(0, 7) ? 'out' : ''}`}>
          <button type="button" className={`n ${d === istDay() ? 'today' : ''}`} onClick={() => onDay(d)} aria-label={`Open ${fmtDate(d)}`}>{Number(d.slice(8))}</button>{off && <span className="tk-small" style={{ color: '#87520a' }}> {off.name}</span>}
          {list.slice(0, 3).map((c) => <button key={c.id} type="button" className={`e ${demoClass(c)}`} style={{ '--ev': c.hue }} title={`${fmtTime(c.starts_at)}\n${topicOf(c)}\n${c.batch_name}`} onClick={() => onOpen(c)}><b>{fmtTime(c.starts_at)} {topicOf(c)}</b><span>{c.batch_name}</span></button>)}
          {list.length > 3 && <button type="button" className="tk-link tk-small tk-mute" onClick={() => onDay(d)}>{list.length - 3} more</button>}
        </div>
      );
    })}
  </div>
);

export default function Calendar() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // The view and date live in the address, so Back from a class returns here.
  const asked = params.get('view');
  const view = ['day', 'week', 'month', 'list'].includes(asked) ? asked : (window.innerWidth < 768 ? 'list' : 'week');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get('day') || '') ? params.get('day') : istDay();
  const show = (next) => setParams((p) => { Object.entries(next).forEach(([k, v]) => p.set(k, v)); return p; }, { replace: true });
  const setDay = (d) => show({ day: d });
  const setView = (v) => show({ view: v });
  const openClass = (c) => navigate(c.leads ? '/demo-classes' : `/trainer/class/${c.id}`, { state: { back: { to: `/trainer/calendar?view=${view}&day=${day}`, label: 'Calendar' } } });
  const [batch, setBatch] = useState('');
  const [trainer, setTrainer] = useState(() => params.get('trainer') || (auth.getUser()?.role === 'trainer' ? auth.getUser().id : ''));
  const [shown, setOpen] = useState(null);
  // ?new=1: opened from the Create menu.
  const open = shown || (params.get('new') === '1' ? { add: {} } : null);
  const [confirm, ask] = useConfirm();
  useTick();
  const [busy, run] = useAction();
  const mayChange = auth.getUser()?.role !== 'branch_manager';
  const [from, to] = rangeOf(view, day);
  const q = useLoad(() => crmApi.calendar(toInstant(from, '00:00'), toInstant(to, '00:00')), [from, to]);
  const d = q.data;
  const all = useLoad(() => crmApi.batches());
  // Running batches, and any other with a class in these dates.
  const batches = useMemo(() => { const here = new Set((d?.classes || []).map((c) => c.batch_id)); return (all.data || []).filter((b) => b.status === 'active' || here.has(b.id)); }, [d, all.data]);
  const hues = useMemo(() => huesFor((d?.classes || []).map((c) => c.batch_id)), [d]);
  const classes = (d?.classes || []).map((c) => ({ ...c, hue: hues.get(c.batch_id) })).filter((c) => (!batch || c.batch_id === batch) && (!trainer || (trainer === 'none' ? !c.trainer_id : c.trainer_id === trainer)))
    // A class shared by several batches is one block, named after all of them.
    .filter((c, i, l) => !c.combined_id || l.findIndex((x) => x.combined_id === c.combined_id) === i).map((c) => ({ ...c, batch_name: c.batch_names || c.batch_name }))
    .concat(batch ? [] : demoBlocks((d?.demos || []).filter((x) => !trainer || (trainer === 'none' ? !x.trainer_id : x.trainer_id === trainer))))
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  // A demo can be given to a trainer who is on no course yet.
  const people = [...new Map([...(d?.trainers || []), ...(d?.demos || []).filter((x) => x.trainer_id).map((x) => ({ id: x.trainer_id, name: x.trainer_name }))].map((t) => [t.id, t])).values()];
  const away = (t, on) => d?.leaves.find((l) => l.user_id === t && l.from_date <= on && on <= l.to_date);
  const step = (n) => setDay(view === 'month' ? (() => { const x = new Date(`${day.slice(0, 7)}-15T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() + n); return `${x.toISOString().slice(0, 7)}-01`; })() : plusDays(day, n * (view === 'day' ? 1 : view === 'week' ? 7 : 30)));

  const cols = (() => {
    if (!d) return [];
    if (view === 'week') {
      return Array.from({ length: 7 }, (_, i) => plusDays(from, i)).map((x) => ({
        key: x, day: x, today: x === istDay(), label: `${DAYS[weekdayOf(x)]} ${Number(x.slice(8))}`,
        note: d.holidays.find((h) => h.date === x)?.name || (trainer && away(trainer, x) ? 'On leave' : ''),
      }));
    }
    const shown = people.filter((t) => !trainer || t.id === trainer);
    const none = classes.some((c) => !c.trainer_id) || !shown.length;
    return [...shown.map((t) => ({ key: t.id, day, trainer: t.id, label: t.name, note: away(t.id, day) ? 'On leave' : '' })), ...(none ? [{ key: 'none', day, trainer: '', label: 'No trainer' }] : [])];
  })();

  const save = (c, body, allow = CAREFUL) => run(async () => {
    try { return await classesApi.update(c.id, { ...body, ...allow }); } catch (e) {
      const warn = warningOf(e);
      if (!warn) throw e;
      ask({ title: warn.flag === 'allow_clash' ? 'This overlaps' : 'Check the date', text: warn.text, yes: 'Move anyway', run: () => save(c, body, { ...allow, [warn.flag]: true }) });
      return null;
    }
  }, (r) => r && 'Class moved. Students were told.').then(() => q.reload());
  const drop = (c, col, start, end) => {
    const body = { starts_at: toInstant(col.day, start), ends_at: toInstant(col.day, end) };
    const changedTrainer = col.trainer !== undefined && col.trainer !== (c.trainer_id || '');
    if (changedTrainer) body.trainer_id = col.trainer || null;
    if (new Date(body.starts_at).getTime() === new Date(c.starts_at).getTime() && !changedTrainer) return;
    ask({ title: 'Move this class?', text: `${topicOf(c)}, ${c.batch_name}: ${fmtDay(body.starts_at)}, ${fmtTime(body.starts_at)}${changedTrainer ? `, with ${col.label}` : ''}`, yes: 'Move', run: () => save(c, body) });
  };
  const remove = (c, all) => ask({
    title: all ? 'Cancel this and all later classes?' : 'Cancel this class?', text: `${c.combined_id ? `It is cancelled for ${c.batch_name}. ` : ''}Students are told the reason. This cannot be undone.`, reason: 'Reason', yes: all ? 'Cancel classes' : 'Cancel class', danger: true,
    run: (reason) => run(() => (all ? crmApi.cancelSeries(c.series_id, c.id, reason) : classesApi.cancel(c.id, reason)), 'Cancelled').then(() => { setOpen(null); q.reload(); }),
  });
  const label = view === 'day' ? fmtDate(day, true) : view === 'month' ? new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : `${fmtDate(from)} to ${fmtDate(plusDays(to, -1), true)}`;

  return (
    <Page title="Calendar" sub={label} actions={(
      <>
        <Btn onClick={() => setDay(istDay())}>Today</Btn>
        <span className="tk-row" style={{ gap: 0 }}><IconBtn label="Earlier" onClick={() => step(-1)}><ChevronLeftIcon /></IconBtn><IconBtn label="Later" onClick={() => step(1)}><ChevronRightIcon /></IconBtn></span>
        <Seg label="View" value={view} onChange={setView} items={[{ key: 'day', label: 'Day' }, { key: 'week', label: 'Week' }, { key: 'month', label: 'Month' }, { key: 'list', label: 'List' }]} />
        <span style={{ width: 220 }}><BatchSelect label="Batch" value={batch} onChange={setBatch} blank="All batches" loading={all.loading} rows={batches} /></span>
        <span style={{ width: 160 }}><Select aria-label="Trainer" value={trainer} onChange={(e) => setTrainer(e.target.value)} blank="All trainers" options={[...people.map((t) => ({ value: t.id, label: t.name })), { value: 'none', label: 'No trainer' }]} /></span>
        <Btn kind="primary" onClick={() => setOpen({ add: {} })}>Schedule</Btn>
      </>
    )}>
      {!d ? <Panel>{q.error ? <Failed error={q.error} retry={q.reload} /> : <Skeleton rows={10} />}</Panel> : (
        <>
          {(view === 'week' || view === 'day') && <TimeGrid key={view} cols={cols} classes={classes} canDrag={d.is_team_view && mayChange && !busy} onDrop={drop} onOpen={(c) => setOpen({ cls: c })} onSlot={(col, start) => setOpen({ add: { day: col.day, start, trainer_id: col.trainer || (trainer !== 'none' ? trainer : ''), batch_id: batch } })} />}
          {view === 'month' && <Month from={from} day={day} classes={classes} holidays={d.holidays} onDay={(x) => show({ day: x, view: 'day' })} onOpen={(c) => setOpen({ cls: c })} />}
          {view === 'list' && (
            <Panel><DataTable rows={classes} search={(c) => `${topicOf(c)} ${c.title} ${c.batch_name} ${c.trainer_name || ''}`} onRow={openClass} exportName="classes" minWidth={720}
              empty={<Empty title="No classes in these dates" action={<Btn onClick={() => setOpen({ add: {} })}>Schedule class</Btn>} />} columns={[
                { key: 'starts_at', label: 'When', render: (c) => <><b>{fmtDay(c.starts_at)}</b><div className="tk-mute tk-small">{fmtTime(c.starts_at)} to {fmtTime(c.ends_at)}</div></> },
                { key: 'title', label: 'Topic', value: topicOf, render: (c) => <><div className="tk-b">{topicOf(c)}</div><div className="tk-mute tk-small">{[c.title !== topicOf(c) && c.title, c.module_name].filter(Boolean).join(' · ')}</div></> },
                { key: 'batch_name', label: 'Batch' }, { key: 'trainer_name', label: 'Trainer' }, { key: 'completion_status', label: 'Status', render: (c) => <ClassTag cls={c} /> },
              ]} /></Panel>
          )}
        </>
      )}
      {open?.add && <ScheduleDrawer at={open.add} onClose={() => { setOpen(null); if (params.has('new')) setParams((p) => { p.delete('new'); return p; }, { replace: true }); }} onDone={q.reload} />}
      {open?.edit && <ScheduleDrawer cls={open.edit} onClose={() => setOpen(null)} onDone={q.reload} />}
      {open?.cls?.leads && (
        <Drawer title={open.cls.title} sub={`${fmtDay(open.cls.starts_at)}, ${fmtTime(open.cls.starts_at)} to ${fmtTime(open.cls.ends_at)}`} width={400} onClose={() => setOpen(null)}
          footer={<>{open.cls.meeting_url && <Btn href={open.cls.meeting_url}>Open meeting</Btn>}<Btn kind="primary" onClick={() => navigate('/demo-classes')}>Demo Classes</Btn></>}>
          <div className="tk-form">
            <div><ClassTag cls={open.cls} /></div>
            <div className="tk-row"><span className="tk-mute" style={{ width: 70 }}>Trainer</span><b>{open.cls.trainer_name || 'Not decided'}</b></div>
            <ul className="tk-list" style={{ border: '1px solid var(--tk-line)', borderRadius: 8 }}>{open.cls.leads.map((x) => <li key={x.id}><div className="tk-grow"><div className="tk-b">{x.lead_name}</div><div className="tk-mute tk-small">{x.program_name || 'Course not set'}</div></div></li>)}</ul>
          </div>
        </Drawer>
      )}
      {open?.cls && !open.cls.leads && (
        <Drawer title={open.cls.title} sub={`${fmtDay(open.cls.starts_at)}, ${fmtTime(open.cls.starts_at)} to ${fmtTime(open.cls.ends_at)}`} width={400} onClose={() => setOpen(null)}
          footer={<><StartButton cls={open.cls} kind="" onDone={q.reload} /><Btn kind="primary" onClick={() => openClass(open.cls)}>Open class</Btn></>}>
          <div className="tk-form">
            <div><ClassTag cls={open.cls} /></div>
            {[['Topic', open.cls.topics?.join(', ') || 'Not picked'], ['Batch', open.cls.batch_name], ['Course', open.cls.program_name], ['Module', open.cls.module_name], ['Trainer', open.cls.trainer_name || 'Not decided'], ['Where', open.cls.mode === 'offline' ? 'In person' : open.cls.meeting_url ? 'Online' : 'Online, no link yet']].filter(([, v]) => v).map(([k, v]) => <div key={k} className="tk-row"><span className="tk-mute" style={{ width: 70 }}>{k}</span><b className="tk-grow">{v}</b></div>)}
            {mayChange && canMove(open.cls) && <div className="tk-row wrap"><Btn size="sm" onClick={() => setOpen({ edit: open.cls })}>Edit or move</Btn><Btn size="sm" kind="danger" onClick={() => remove(open.cls)}>Cancel class</Btn>{open.cls.series_id && <Btn size="sm" kind="danger" onClick={() => remove(open.cls, true)}>Cancel all later ones</Btn>}</div>}
          </div>
        </Drawer>
      )}
      {confirm}
    </Page>
  );
}
