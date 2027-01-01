// Placement Students — who is ready for placement calls. Drill down course →
// batch → students; every view shares the same filters. The rules live on the
// server (modules/placement/readiness.js); this page only shows the result.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography,
} from '@mui/material';
import PeopleIcon from '@mui/icons-material/PeopleAltOutlined';
import { placementApi } from '../../lib/endpoints';
import { canOverrideReadiness } from '../../lib/rbac';
import {
  Badge, Btn, Card, EmptyState, FilterPill, PageHeader, RowActions, SearchBox, Skeleton, TableWrap, Tabs, TD, TH, TR,
} from '../../lib/lmsUi';

const PAGE_SIZE = 50;
const NO_FILTERS = { q: '', program_id: '', batch_id: '', min_attendance: '', min_marks: '', project: '', interview: '', cv: '' };
const pct = (v) => (v == null ? '—' : `${v}%`);
const ofTotal = (done, total) => (total ? `${done}/${total}` : 'None set');

// Filter values survive opening a student and coming back.
const STORE = 'placement.students.view';
const savedView = () => { try { return JSON.parse(sessionStorage.getItem(STORE)) || {}; } catch { return {}; } };

export default function PlacementStudents() {
  const navigate = useNavigate();
  const [view, setView] = useState(() => ({ tab: 'course', status: '', page: 1, ...savedView(), filters: { ...NO_FILTERS, ...savedView().filters } }));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { tab, status, page, filters } = view;

  const patch = (next) => setView((v) => ({ ...v, page: 1, ...next }));
  const setFilter = (next) => setView((v) => ({ ...v, page: 1, filters: { ...v.filters, ...next } }));

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(view));
    let cancelled = false;
    const params = Object.fromEntries(
      Object.entries({ ...view.filters, status: view.status, page: view.page, page_size: PAGE_SIZE }).filter(([, v]) => v !== ''),
    );
    // Short pause so typing a name or % sends one request, not one per key.
    const timer = setTimeout(() => {
      placementApi.students(params)
        .then((r) => { if (!cancelled) { setData(r?.data ?? r); setError(''); } })
        .catch((e) => { if (!cancelled) setError(e?.message || 'Could not load students'); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [view, reloadKey]);

  const { students = [], total = 0, counts = {}, by_course: byCourse = [], by_batch: byBatch = [], options } = data || {};
  const batches = (options?.batches || []).filter((b) => !filters.program_id || b.program_id === filters.program_id);
  const filtered = Object.values(filters).some(Boolean) || Boolean(status);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const select = (key, label, choices, width = 130) => (
    <TextField select size="small" label={label} value={filters[key]} sx={{ width }}
      onChange={(e) => setFilter({ [key]: e.target.value, ...(key === 'program_id' ? { batch_id: '' } : {}) })}>
      <MenuItem value="">Any</MenuItem>
      {choices.map(([value, text]) => <MenuItem key={value} value={value}>{text}</MenuItem>)}
    </TextField>
  );
  const percent = (key, label) => (
    <TextField size="small" label={label} value={filters[key]} sx={{ width: 165 }}
      slotProps={{ htmlInput: { inputMode: 'numeric' } }}
      onChange={(e) => { if (/^\d{0,3}$/.test(e.target.value) && Number(e.target.value) <= 100) setFilter({ [key]: e.target.value }); }} />
  );

  const leftOut = [[data?.left_out?.suspended, 'suspended'], [data?.left_out?.dropped, 'dropped or rejected']]
    .filter(([n]) => n > 0).map(([n, why]) => `${n} ${why}`).join(' and ');

  return (
    <Box sx={{ p: 3, maxWidth: 1240, mx: 'auto' }}>
      <PageHeader title="Students" subtitle="Class progress, projects and placement eligibility, by course, batch and student." icon={PeopleIcon} />

      <Card style={{ marginBottom: 16 }}>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
          <SearchBox value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search name or email" width={220} />
          {select('program_id', 'Course', (options?.courses || []).map((c) => [c.id, c.name]), 190)}
          {select('batch_id', 'Batch', [...batches.map((b) => [b.id, b.name]), ['none', 'No batch']], 170)}
          {percent('min_attendance', 'Min attendance %')}
          {percent('min_marks', 'Min marks %')}
          {select('project', 'Project', [['yes', 'Completed'], ['no', 'Not completed']])}
          {select('interview', 'Interview', [['yes', 'Done'], ['no', 'Not done']])}
          {select('cv', 'CV', [['yes', 'Uploaded'], ['no', 'Missing']])}
          {filtered && <Button size="small" onClick={() => patch({ filters: NO_FILTERS, status: '' })}>Clear</Button>}
        </Box>
        <Typography sx={{ fontSize: 12, color: '#64748b', mt: 1.25 }}>
          Eligible = attendance of at least {filters.min_attendance || 75}%, all projects submitted and graded, and all modules completed.
          Marks count tests, projects, capstone and interviews, not attendance.
          {leftOut && ` ${leftOut} are not listed here, so Training shows more students.`}
        </Typography>
      </Card>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card pad={0}>
        <Tabs value={tab} onChange={(t) => patch({ tab: t })} items={[
          { key: 'course', label: 'By course', count: data ? byCourse.length : undefined },
          { key: 'batch', label: 'By batch', count: data ? byBatch.length : undefined },
          { key: 'student', label: 'Students', count: counts.all },
        ]} />

        {!data ? (!error && <div style={{ padding: 18 }}><Skeleton h={16} w="60%" /></div>)
          : tab === 'course' ? (
            <GroupTable first="Course" rows={byCourse} onOpen={(g) => patch({ tab: 'batch', filters: { ...filters, program_id: g.id, batch_id: '' } })} />
          ) : tab === 'batch' ? (
            <GroupTable first="Batch" rows={byBatch} showCourse onOpen={(g) => patch({ tab: 'student', filters: { ...filters, batch_id: g.id } })} />
          ) : (
            <>
              <Box sx={{ display: 'flex', gap: 1, p: 1.5, flexWrap: 'wrap' }}>
                {[['', 'All', counts.all], ['eligible', 'Eligible', counts.eligible], ['not_eligible', 'Not eligible', counts.not_eligible], ['placed', 'Placed', counts.placed]].map(([k, label, n]) => (
                  <FilterPill key={k} active={status === k} onClick={() => patch({ status: k })}>{label} {n ?? 0}</FilterPill>
                ))}
              </Box>
              {students.length === 0 ? <EmptyState icon="🎓" title="No students found" text={filtered ? 'Try clearing a filter.' : 'Students appear here once accounts confirms their course.'} /> : (
                <TableWrap minWidth={1080}>
                  <thead><tr>
                    <TH>Student</TH><TH>Batch</TH><TH>Attendance</TH><TH>Modules</TH><TH>Projects graded</TH><TH>Marks</TH><TH>Interviews</TH><TH>CV</TH><TH>Placement</TH><TH />
                  </tr></thead>
                  <tbody>{students.map((s) => (
                    <TR key={s.id} onClick={() => navigate(`/placement/students/${s.id}`)}>
                      <TD><b>{s.name}</b><div style={{ fontSize: 12, color: '#64748b' }}>{s.program_name || 'No course'}</div></TD>
                      <TD>{s.batch_name || 'No batch'}</TD>
                      <TD>{pct(s.attendance_pct)}</TD>
                      <TD>{ofTotal(s.modules_done, s.modules_total)}</TD>
                      <TD>{ofTotal(s.projects_graded, s.projects_total)}</TD>
                      <TD>{pct(s.marks_pct)}</TD>
                      <TD>{s.interviews_total ? `${s.interviews_done}/${s.interviews_total}` : '—'}</TD>
                      <TD>{s.has_cv ? 'Yes' : 'No'}</TD>
                      <TD style={{ maxWidth: 260 }}><Readiness s={s} /></TD>
                      <RowActions>{canOverrideReadiness() && <Btn size="sm" variant="ghost" onClick={() => setEditing(s)}>Override</Btn>}</RowActions>
                    </TR>
                  ))}</tbody>
                </TableWrap>
              )}
              {pages > 1 && (
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1, p: 1.5, fontSize: 13 }}>
                  <Button size="small" disabled={page <= 1} onClick={() => patch({ page: page - 1 })}>Previous</Button>
                  Page {page} of {pages}
                  <Button size="small" disabled={page >= pages} onClick={() => patch({ page: page + 1 })}>Next</Button>
                </Box>
              )}
            </>
          )}
      </Card>

      {editing && <OverrideDialog student={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); setReloadKey((k) => k + 1); }} />}
    </Box>
  );
}

function Readiness({ s }) {
  return (
    <>
      {s.placed && <Badge tone="info">Placed</Badge>}{' '}
      <Badge tone={s.eligible ? 'success' : 'warning'}>{s.eligible ? 'Eligible' : 'Not eligible'}</Badge>
      {s.override && (
        <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>Set by {s.override.by || 'a removed user'}: {s.override.reason}</div>
      )}
      {s.missing.length > 0 && <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{s.missing.join(' · ')}</div>}
    </>
  );
}

function GroupTable({ first, rows, showCourse, onOpen }) {
  if (!rows.length) return <EmptyState icon="🎓" title="No students found" text="Try clearing a filter." />;
  return (
    <TableWrap minWidth={900}>
      <thead><tr>
        <TH>{first}</TH>{showCourse && <TH>Course</TH>}
        <TH>Students</TH><TH>Eligible</TH><TH>Placed</TH><TH>Avg attendance</TH><TH>Avg modules done</TH><TH>Avg marks</TH><TH>Projects completed</TH><TH>Interviewed</TH><TH>CVs</TH>
      </tr></thead>
      <tbody>{rows.map((g) => (
        <TR key={g.id} onClick={() => onOpen(g)}>
          <TD><b>{g.name}</b></TD>{showCourse && <TD>{g.program_name || '—'}</TD>}
          <TD>{g.students}</TD>
          <TD><Badge tone={g.eligible ? 'success' : 'neutral'}>{g.eligible}</Badge></TD>
          <TD>{g.placed}</TD><TD>{pct(g.avg_attendance)}</TD><TD>{pct(g.avg_modules)}</TD><TD>{pct(g.avg_marks)}</TD>
          <TD>{g.projects_done}</TD><TD>{g.interviews_done}</TD><TD>{g.with_cv}</TD>
        </TR>
      ))}</tbody>
    </TableWrap>
  );
}

function OverrideDialog({ student, onClose, onDone }) {
  const [status, setStatus] = useState(student.override?.status || (student.eligible ? 'not_ready' : 'ready'));
  const [reason, setReason] = useState(student.override?.reason || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (body) => {
    setBusy(true);
    setError('');
    try {
      await placementApi.setReadiness(student.id, body);
      onDone();
    } catch (e) {
      setError(e?.message || 'Could not save');
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Override for {student.name}</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 13, color: '#64748b', mb: 2 }}>
          {student.missing.length ? `Still missing: ${student.missing.join(', ')}.` : 'This student meets every rule.'}
        </Typography>
        <TextField select fullWidth size="small" label="Mark as" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ mb: 2 }}>
          <MenuItem value="ready">Eligible</MenuItem>
          <MenuItem value="not_ready">Not eligible</MenuItem>
        </TextField>
        <TextField fullWidth size="small" multiline minRows={2} required label="Reason" value={reason}
          onChange={(e) => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        {student.override && <Button color="error" disabled={busy} onClick={() => save({ status: null })} sx={{ mr: 'auto' }}>Remove override</Button>}
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" disableElevation disabled={busy || !reason.trim()} onClick={() => save({ status, reason: reason.trim() })}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
