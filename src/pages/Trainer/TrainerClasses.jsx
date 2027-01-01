// Trainer Classes — schedule classes for a course's batch, and open the live
// console (start/end, fire attendance MCQs, watch present/absent update live).
import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, TextField, MenuItem, Alert, Snackbar, CircularProgress,
  Table, TableHead, TableRow, TableCell, TableBody, Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import { PageHeader, Card, EmptyState, Badge, Btn, TableWrap, TH, TD, TR, RowActions } from '../../lib/lmsUi';
import { coursesApi, classesApi } from '../../lib/endpoints';
import { useCourseScope, CoursePicker } from './CourseScope';
import { fmtDate } from '../Accounts/utils';
import TrainerClassConsole from './TrainerClassConsole';

export default function TrainerClasses() {
  const navigate = useNavigate();
  // Course now comes from the shared scope, so it survives navigation and is
  // deep-linkable. This page needs a CONCRETE course (it loads that course's
  // batches and modules to schedule into), so it falls back to the first
  // course rather than offering "All".
  const { programId: scopedId, courses } = useCourseScope();
  const programId = scopedId || courses[0]?.id || '';
  const [batches, setBatches] = useState([]);
  const [modules, setModules] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [rescheduleClass, setRescheduleClass] = useState(null);
  const [consoleClass, setConsoleClass] = useState(null);
  const [view, setView] = useState('list'); // 'list' | 'calendar'


  const loadCourse = useCallback((pid) => {
    if (!pid) return;
    setLoading(true);
    Promise.all([classesApi.list({ programId: pid }), coursesApi.listBatches(pid), coursesApi.listModules(pid), coursesApi.listTrainers(pid).catch(() => ({ data: [] }))])
      .then(([c, b, m, t]) => { setClasses(c?.data || []); setBatches((b?.data || []).filter((x) => x.status !== 'merged')); setModules(m?.data || []); setTrainers(t?.data || []); })
      .catch((e) => setToast({ severity: 'error', text: e.message }))
      .finally(() => setLoading(false));
  }, []);

  // Deferred a tick: loadCourse calls setLoading synchronously, and with
  // programId now derived from shared scope that lands inside the same commit
  // as the parent's render, which React flags as a cascading update.
  useEffect(() => {
    if (!programId) return undefined;
    const t = setTimeout(() => loadCourse(programId), 0);
    return () => clearTimeout(t);
  }, [programId, loadCourse]);

  return (
    <Box sx={{ p: 3, maxWidth: 1000, mx: 'auto' }}>
      <PageHeader title="Classes" subtitle="Schedule classes for your batches and run live attendance." icon={CalendarMonthOutlinedIcon} />

      <Box sx={{ display: 'flex', gap: 1, mb: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <CoursePicker allowAll={false} width={240} />
        {programId && (
          <Button variant="contained" startIcon={<AddIcon />} disabled={batches.length === 0} onClick={() => setCreateOpen(true)}
                  sx={{ textTransform: 'none', bgcolor: 'var(--primary)', '&:hover': { bgcolor: 'var(--primary-dark)' } }}>Schedule class</Button>
        )}
        {programId && (
          <Box sx={{ ml: 'auto', display: 'flex', border: '1px solid #e2e8f0', borderRadius: 2, overflow: 'hidden' }}>
            {['list', 'calendar'].map((v) => (
              <button key={v} onClick={() => setView(v)} style={{ border: 'none', background: view === v ? '#0f172a' : '#fff', color: view === v ? '#fff' : '#475569', padding: '7px 14px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textTransform: 'capitalize' }}>{v}</button>
            ))}
          </Box>
        )}
      </Box>

      {programId && !loading && batches.length === 0 && (
        <Card style={{ marginBottom: 16, borderLeft: '3px solid #d97706' }}>
          <EmptyState icon="👥" title="Create a batch first"
            text="Classes are scheduled into a batch (a cohort of students). Add a batch to this course, then come back to schedule classes."
            action={<Btn onClick={() => navigate(`/trainer/courses/${programId}?tab=batches`)}>Go to Batches →</Btn>} />
        </Card>
      )}

      {!loading && programId && batches.length > 0 && view === 'calendar' && (
        <ClassCalendar classes={classes} onOpen={setConsoleClass} />
      )}

      {loading ? <CircularProgress /> : programId && batches.length > 0 && view === 'list' && (
        classes.length === 0 ? (
          <Card><EmptyState icon="📅" title="No classes yet" text="Schedule your first class for this course — students see it instantly with join links." /></Card>
        ) : (
          <Card pad={0} style={{ overflow: 'hidden' }}>
            <TableWrap minWidth={880} maxHeight="calc(100vh - 340px)">
              <thead>
                <tr>
                  <TH>Class</TH>
                  <TH>Batch</TH>
                  <TH>When</TH>
                  <TH width={90}>Mode</TH>
                  <TH width={110}>State</TH>
                  <TH align="right" width={210} />
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => (
                  // The whole row opens the console — the thing you almost
                  // always want — instead of hiding it behind one small link.
                  <TR key={c.id} onClick={() => navigate(`/trainer/classes/${c.id}/console`)}>
                    <TD>
                      <div style={{ fontWeight: 650, color: '#0f172a' }}>
                        {c.title}{c.kind === 'mock_test' ? ' · Mock' : ''}
                      </div>
                      {c.trainer_name && <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{c.trainer_name}</div>}
                    </TD>
                    <TD muted>{c.batch_name}</TD>
                    <TD muted>{fmtDate(c.starts_at)}</TD>
                    <TD><Badge tone="neutral">{c.mode}</Badge></TD>
                    <TD>
                      {c.ended_at ? <Badge tone="neutral">Ended</Badge>
                        : c.started_at ? <Badge tone="danger">● LIVE</Badge>
                          : <Badge tone="warning">Scheduled</Badge>}
                    </TD>
                    <RowActions>
                      {c.meeting_url && (
                        <Btn size="sm" variant="ghost" onClick={() => window.open(c.meeting_url, '_blank', 'noopener')}>Join</Btn>
                      )}
                      {!c.ended_at && (
                        <Btn size="sm" variant="ghost" onClick={() => setRescheduleClass(c)}>Reschedule</Btn>
                      )}
                      <Btn size="sm" variant="subtle" onClick={() => navigate(`/trainer/classes/${c.id}/console`)}>Open</Btn>
                    </RowActions>
                  </TR>
                ))}
              </tbody>
            </TableWrap>
          </Card>
        )
      )}

      {createOpen && (
        <CreateClassDialog programId={programId} batches={batches} modules={modules} trainers={trainers}
          onClose={() => setCreateOpen(false)}
          onDone={() => { setCreateOpen(false); loadCourse(programId); setToast({ severity: 'success', text: 'Class scheduled' }); }}
          onError={(m) => setToast({ severity: 'error', text: m })} />
      )}
      {rescheduleClass && (
        <RescheduleDialog cls={rescheduleClass} trainers={trainers}
          onClose={() => setRescheduleClass(null)}
          onDone={() => { setRescheduleClass(null); loadCourse(programId); setToast({ severity: 'success', text: 'Class updated' }); }}
          onError={(m) => setToast({ severity: 'error', text: m })} />
      )}
      {consoleClass && (
        <TrainerClassConsole cls={consoleClass} onClose={() => { setConsoleClass(null); loadCourse(programId); }} />
      )}

      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} onClose={() => setToast(null)}>{toast.text}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}

function CreateClassDialog({ programId, batches, modules, trainers = [], onClose, onDone, onError }) {
  const [f, setF] = useState({ title: '', batch_id: '', module_id: '', trainer_id: '', kind: 'lecture', mode: 'online', meeting_url: '', starts_at: '', ends_at: '' });
  const [busy, setBusy] = useState(false);
  // Tracks whether the teacher was chosen by hand. Once it is, changing the
  // module must not silently overwrite that choice.
  const [trainerTouched, setTrainerTouched] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  // The trainer bound to a module on the course roster (course_trainers row
  // with that module_id), falling back to the course head.
  const trainerForModule = (moduleId) => {
    if (!moduleId) return '';
    const bound = trainers.find((t) => t.module_id === moduleId);
    if (bound) return bound.user_id;
    const head = trainers.find((t) => t.role === 'head');
    return head ? head.user_id : '';
  };

  // Picking a module prefills the teacher, because the module already knows who
  // teaches it — asking again from scratch was pure re-entry. Still editable:
  // one session of a module is often covered by somebody else.
  const setModule = (e) => {
    const moduleId = e.target.value;
    setF((s) => ({
      ...s,
      module_id: moduleId,
      trainer_id: trainerTouched ? s.trainer_id : trainerForModule(moduleId),
    }));
  };
  const setTrainer = (e) => {
    setTrainerTouched(true);
    setF((s) => ({ ...s, trainer_id: e.target.value }));
  };
  const submit = async () => {
    if (!f.title || !f.batch_id || !f.starts_at || !f.ends_at) { onError('Title, batch, start and end are required'); return; }
    setBusy(true);
    try {
      await classesApi.create({
        program_id: programId, batch_id: f.batch_id, module_id: f.module_id || null, trainer_id: f.trainer_id || null,
        title: f.title, kind: f.kind, mode: f.mode, meeting_url: f.meeting_url || null,
        starts_at: new Date(f.starts_at).toISOString(), ends_at: new Date(f.ends_at).toISOString(),
      });
      onDone();
    } catch (e) { onError(e.message); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Schedule a class</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr', pt: 1 }}>
        <TextField size="small" label="Title" value={f.title} onChange={set('title')} sx={{ gridColumn: '1 / -1' }} />
        <TextField select size="small" label="Batch" value={f.batch_id} onChange={set('batch_id')}>
          {batches.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Module" value={f.module_id} onChange={setModule}>
          <MenuItem value="">—</MenuItem>
          {modules.map((m) => <MenuItem key={m.id} value={m.id}>{m.name}</MenuItem>)}
        </TextField>
        <TextField
          select size="small" label="Teacher" value={f.trainer_id} onChange={setTrainer}
          sx={{ gridColumn: '1 / -1' }}
          helperText={f.trainer_id && !trainerTouched && f.module_id
            ? 'Filled in from the module — change it if somebody else takes this session'
            : 'Who teaches this class'}
        >
          <MenuItem value="">— unassigned</MenuItem>
          {trainers.map((t) => <MenuItem key={t.id} value={t.user_id}>{t.user_name}{t.role === 'head' ? ' (head)' : ''}{t.module_name ? ` · ${t.module_name}` : ''}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Kind" value={f.kind} onChange={set('kind')}>
          <MenuItem value="lecture">Lecture</MenuItem><MenuItem value="mock_test">Mock test</MenuItem>
        </TextField>
        <TextField select size="small" label="Mode" value={f.mode} onChange={set('mode')}>
          <MenuItem value="online">Online</MenuItem><MenuItem value="offline">Offline</MenuItem>
        </TextField>
        <TextField size="small" label="Meeting URL (GMeet/Teams)" value={f.meeting_url} onChange={set('meeting_url')} sx={{ gridColumn: '1 / -1' }} placeholder="https://meet.google.com/…" />
        <TextField size="small" type="datetime-local" label="Starts" InputLabelProps={{ shrink: true }} value={f.starts_at} onChange={set('starts_at')} />
        <TextField size="small" type="datetime-local" label="Ends" InputLabelProps={{ shrink: true }} value={f.ends_at} onChange={set('ends_at')} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy} sx={{ textTransform: 'none', bgcolor: 'var(--primary)' }}>Schedule</Button>
      </DialogActions>
    </Dialog>
  );
}

// Reschedule / reassign an existing class.
function RescheduleDialog({ cls, trainers = [], onClose, onDone, onError }) {
  const toLocal = (iso) => { try { const d = new Date(iso); const off = d.getTimezoneOffset(); return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16); } catch { return ''; } };
  const [f, setF] = useState({ starts_at: toLocal(cls.starts_at), ends_at: toLocal(cls.ends_at), trainer_id: cls.trainer_id || '', meeting_url: cls.meeting_url || '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = async () => {
    if (!f.starts_at || !f.ends_at) { onError('Start and end are required'); return; }
    setBusy(true);
    try {
      await classesApi.update(cls.id, {
        starts_at: new Date(f.starts_at).toISOString(), ends_at: new Date(f.ends_at).toISOString(),
        trainer_id: f.trainer_id || null, meeting_url: f.meeting_url || null,
      });
      onDone();
    } catch (e) { onError(e.message); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Reschedule · {cls.title}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr', pt: 1 }}>
        <TextField size="small" type="datetime-local" label="Starts" InputLabelProps={{ shrink: true }} value={f.starts_at} onChange={set('starts_at')} />
        <TextField size="small" type="datetime-local" label="Ends" InputLabelProps={{ shrink: true }} value={f.ends_at} onChange={set('ends_at')} />
        <TextField select size="small" label="Teacher" value={f.trainer_id} onChange={set('trainer_id')} sx={{ gridColumn: '1 / -1' }}>
          <MenuItem value="">— unassigned</MenuItem>
          {trainers.map((t) => <MenuItem key={t.id} value={t.user_id}>{t.user_name}{t.role === 'head' ? ' (head)' : ''}</MenuItem>)}
        </TextField>
        <TextField size="small" label="Meeting URL" value={f.meeting_url} onChange={set('meeting_url')} sx={{ gridColumn: '1 / -1' }} placeholder="https://…" />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy} sx={{ textTransform: 'none', bgcolor: 'var(--primary)' }}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}

// Month calendar of classes. Days with classes show colored pills (accent =
// scheduled, red = live, grey = ended); clicking a class opens its console.
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function ClassCalendar({ classes, onOpen }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
  const byDay = {};
  for (const c of classes) { const d = new Date(c.starts_at); const k = ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate())); (byDay[k] ||= []).push(c); }
  const year = cursor.getFullYear(); const month = cursor.getMonth();
  const lead = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push(null);
  for (let d = 1; d <= days; d += 1) cells.push(new Date(year, month, d));
  const todayKey = ymd(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
  const shift = (n) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1));
  const pill = (c) => (c.started_at && !c.ended_at ? '#dc2626' : c.ended_at ? '#94a3b8' : 'var(--lms-accent, #2F5D9B)');
  return (
    <Card pad={16}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <button onClick={() => shift(-1)} style={navBtn}>‹</button>
        <div style={{ fontWeight: 700, color: '#0f172a' }}>{cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</div>
        <button onClick={() => shift(1)} style={navBtn}>›</button>
      </Box>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 4 }}>
        {DOW.map((d) => <div key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>{d}</div>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const k = ymd(d); const list = byDay[k] || []; const isToday = k === todayKey;
          return (
            <div key={k} style={{ minHeight: 78, border: isToday ? '2px solid #0f172a' : '1px solid #eef0f4', borderRadius: 8, padding: 4, background: '#fff', display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textAlign: 'right' }}>{d.getDate()}</div>
              {list.slice(0, 3).map((c) => (
                <button key={c.id} title={`${c.title} · ${c.batch_name}`} onClick={() => onOpen(c)}
                  style={{ border: 'none', textAlign: 'left', background: `color-mix(in srgb, ${pill(c)} 14%, transparent)`, color: pill(c), borderLeft: `3px solid ${pill(c)}`, borderRadius: 4, padding: '2px 5px', fontSize: 10.5, fontWeight: 600, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.title}
                </button>
              ))}
              {list.length > 3 && <div style={{ fontSize: 10, color: '#94a3b8' }}>+{list.length - 3} more</div>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
const navBtn = { border: '1px solid #e2e8f0', background: '#fff', borderRadius: 8, width: 30, height: 30, fontSize: 16, cursor: 'pointer', color: '#475569' };
