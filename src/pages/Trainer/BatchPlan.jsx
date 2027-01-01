// One batch's module plan: dates, completion and extensions.
//
// The course modules are written once; every batch has its own dated copy.
// The head trainer edits dates here. The module's trainer marks it complete or
// extends it with a reason. The server enforces the same rules.
import { useCallback, useEffect, useState } from 'react';
import { ask } from '../../lib/ask';
import {
  Alert, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, TextField,
} from '@mui/material';
import { Badge, EmptyState } from '../../lib/lmsUi';
import { batchPlanApi } from '../../lib/endpoints';
import { isRole } from '../../lib/rbac';

const DAY = 86400000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const todayIst = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const show = (d) => (d
  ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
  : '—');
const laterOf = (a, b) => (a > b ? a : b);

const STATUS = {
  completed: ['success', 'Completed'], completed_late: ['warning', 'Completed late'],
  overdue: ['danger', 'Overdue'], running: ['info', 'Running'],
  upcoming: ['neutral', 'Not started'], unscheduled: ['neutral', 'No dates'],
};

const dateProps = (min) => ({ inputLabel: { shrink: true }, htmlInput: { min: min || undefined } });
const plain = { textTransform: 'none' };
// The client's own colour, not MUI's blue.
const brand = {
  '& .MuiButton-contained:not(.Mui-disabled)': { bgcolor: 'var(--primary, #2F5D9B)' },
  '& .MuiButton-text': { color: '#475569' },
  '& .Mui-checked': { color: 'var(--primary, #2F5D9B)' },
  '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: 'var(--primary, #2F5D9B)' },
  '& .MuiInputLabel-root.Mui-focused': { color: '#475569' },
};

// Extend a module, with the reason. Also used by the overdue pop-up.
export function ExtendDialog({ item, onClose, onDone }) {
  const earliest = laterOf(addDays(item.end_date, 1), todayIst());
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [shift, setShift] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setBusy(true); setError('');
    try {
      const r = await batchPlanApi.extend(item.program_id, item.batch_id, item.module_id, {
        end_date: end, reason: reason.trim(), shift_following: shift,
      });
      const moved = r?.data?.shifted || 0;
      onDone(`${item.name} extended to ${show(end)}${moved ? `. ${moved} later module${moved === 1 ? '' : 's'} moved too` : ''}`);
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Dialog open sx={brand} onClose={() => !busy && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle>Extend {item.name}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <div style={{ fontSize: 13, color: '#64748b' }}>{item.batch_name} · currently ends {show(item.end_date)}</div>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField size="small" type="date" label="New end date" required value={end}
          onChange={(e) => setEnd(e.target.value)} slotProps={dateProps(earliest)} />
        <TextField size="small" label="Reason for extending" required multiline minRows={2} value={reason}
          onChange={(e) => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }}
          helperText="Saved with your name. The head trainer can see it." />
        <FormControlLabel control={<Checkbox size="small" checked={shift} onChange={(e) => setShift(e.target.checked)} />}
          label={<span style={{ fontSize: 13 }}>Move later modules by the same number of days</span>} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} sx={plain}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || !end || end < earliest || reason.trim().length < 5} sx={plain}>Extend</Button>
      </DialogActions>
    </Dialog>
  );
}

// Mark complete. After the end date the reason for the delay is required.
export function CompleteDialog({ item, onClose, onDone }) {
  const late = !!item.end_date && item.end_date < todayIst();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setBusy(true); setError('');
    try {
      await batchPlanApi.complete(item.program_id, item.batch_id, item.module_id, { note: note.trim() || undefined });
      onDone(`${item.name} marked complete`);
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Dialog open sx={brand} onClose={() => !busy && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle>Complete {item.name}?</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <div style={{ fontSize: 13, color: '#64748b' }}>
          {item.batch_name}{item.end_date ? ` · ${late ? 'was due' : 'due'} ${show(item.end_date)}` : ''}
        </div>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField size="small" multiline minRows={2} value={note} required={late}
          label={late ? 'Reason for the delay' : 'Note (optional)'} onChange={(e) => setNote(e.target.value)}
          slotProps={{ htmlInput: { maxLength: 500 } }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} sx={plain}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || (late && note.trim().length < 5)} sx={plain}>Mark complete</Button>
      </DialogActions>
    </Dialog>
  );
}

export function DatesDialog({ item, onClose, onDone }) {
  const [f, setF] = useState({ start_date: item.start_date || '', end_date: item.end_date || '', reason: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const today = todayIst();
  const needsReason = !!item.end_date && f.end_date > item.end_date
    && (item.end_date < today || (!!item.start_date && item.start_date <= today));
  const valid = f.start_date && f.end_date && f.end_date >= f.start_date && (!needsReason || f.reason.trim().length >= 5);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = async () => {
    setBusy(true); setError('');
    try {
      await batchPlanApi.setDates(item.program_id, item.batch_id, item.module_id, {
        start_date: f.start_date, end_date: f.end_date, reason: needsReason ? f.reason.trim() : undefined,
      });
      onDone('Dates saved');
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Dialog open sx={brand} onClose={() => !busy && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle>Dates for {item.name}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <div style={{ fontSize: 13, color: '#64748b' }}>Only {item.batch_name} changes. Other modules keep their dates.</div>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField size="small" type="date" label="Start date" value={f.start_date} onChange={set('start_date')} slotProps={dateProps()} />
        <TextField size="small" type="date" label="End date" value={f.end_date} onChange={set('end_date')} slotProps={dateProps(f.start_date)} />
        {needsReason && (
          <TextField size="small" label="Reason for extending" required multiline minRows={2} value={f.reason}
            onChange={set('reason')} slotProps={{ htmlInput: { maxLength: 500 } }} />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} sx={plain}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || !valid} sx={plain}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function BatchPlan({ programId, batch, onClose, onChanged, notify }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [copyStart, setCopyStart] = useState('');
  const [busy, setBusy] = useState(false);
  const [act, setAct] = useState(null); // { kind: 'extend' | 'complete' | 'dates', item }
  const canComplete = !isRole('branch_manager');

  const load = useCallback(() => batchPlanApi.list(programId, batch.id)
    .then((r) => { setData(r?.data || null); setError(''); })
    .catch((e) => setError(e.message)), [programId, batch.id]);
  useEffect(() => { load(); }, [load]);

  const changed = (text) => { setAct(null); notify('success', text); load(); onChanged?.(); };
  const run = async (fn, text) => {
    setBusy(true);
    try { const r = await fn(); changed(typeof text === 'function' ? text(r) : text); }
    catch (e) { notify('error', e.message); } finally { setBusy(false); }
  };

  const mods = data?.modules || [];
  const manage = !!data?.can_manage;
  const done = mods.filter((m) => m.completed_at).length;
  const needsStart = !mods.some((m) => m.end_date) && !batch.start_date;

  return (
    <Dialog open sx={brand} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {batch.name} · Modules
        {mods.length > 0 && <div style={{ fontSize: 13, color: '#64748b', fontWeight: 400 }}>{done} of {mods.length} completed</div>}
      </DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        {!data && !error && <CircularProgress />}
        {data && manage && data.missing > 0 && (
          <Alert severity="info" sx={{ mb: 2, alignItems: 'center' }}
            action={(
              <Button size="small" disabled={busy} sx={{ ...plain, whiteSpace: 'nowrap' }}
                onClick={() => run(() => batchPlanApi.copy(programId, batch.id, copyStart ? { start_date: copyStart } : {}),
                  (r) => `${r?.data?.added || 0} module(s) copied`)}>
                Copy modules
              </Button>
            )}>
            <div>{data.missing} course module{data.missing === 1 ? ' is' : 's are'} not in this batch yet.</div>
            {needsStart && (
              <TextField size="small" type="date" label="First module starts" value={copyStart}
                onChange={(e) => setCopyStart(e.target.value)} slotProps={dateProps()} sx={{ mt: 1.5, background: '#fff' }} />
            )}
          </Alert>
        )}
        {data && !mods.length && (
          <EmptyState icon="🧩" title="No modules in this batch"
            text={manage ? 'Add modules to the course once, then copy them here.' : 'The head trainer hasn’t added modules to this batch yet.'} />
        )}
        <div style={{ display: 'grid', gap: 10 }}>
          {mods.map((m, i) => {
            const [tone, label] = STATUS[m.status] || STATUS.unscheduled;
            const item = { ...m, program_id: programId, batch_id: batch.id, batch_name: batch.name };
            const open = !m.completed_at;
            return (
              <div key={m.module_id} style={{ border: `1px solid ${m.status === 'overdue' ? '#fecaca' : '#e2e8f0'}`, borderRadius: 10, padding: 12 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{i + 1}. {m.name}</div>
                    <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                      {m.end_date ? `${show(m.start_date)} → ${show(m.end_date)}` : 'Dates not set'}
                      {' · '}{m.trainer_name || 'No trainer'}
                      {m.classes_planned > 0 && ` · ${m.classes_completed}/${m.classes_planned} classes done`}
                    </div>
                  </div>
                  <Badge tone={tone}>{label}</Badge>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {open && manage && <Button size="small" sx={plain} onClick={() => setAct({ kind: 'dates', item })}>{m.end_date ? 'Edit dates' : 'Set dates'}</Button>}
                    {open && m.can_teach && m.end_date && <Button size="small" sx={plain} onClick={() => setAct({ kind: 'extend', item })}>Extend</Button>}
                    {open && m.can_teach && canComplete && <Button size="small" variant="outlined" sx={plain} onClick={() => setAct({ kind: 'complete', item })}>Mark complete</Button>}
                    {!open && manage && canComplete && (
                      <Button size="small" disabled={busy} sx={plain}
                        onClick={() => run(() => batchPlanApi.complete(programId, batch.id, m.module_id, { reopen: true }), `${m.name} reopened`)}>Reopen</Button>
                    )}
                    {open && manage && canComplete && m.classes_planned === 0 && m.extensions.length === 0 && (
                      <Button size="small" disabled={busy} sx={{ ...plain, color: '#64748b' }}
                        onClick={async () => { if (await ask({ title: `Remove ${m.name} from ${batch.name}?`, text: 'The course keeps it.', yes: 'Remove', danger: true })) run(() => batchPlanApi.remove(programId, batch.id, m.module_id), `${m.name} removed from this batch`); }}>Remove</Button>
                    )}
                  </div>
                </div>
                {m.completion_note && <div style={{ fontSize: 12.5, color: '#475569', marginTop: 8 }}>Completion note: {m.completion_note}</div>}
                {m.extensions.map((x) => (
                  <div key={x.at} style={{ fontSize: 12.5, color: '#92400e', background: '#fffbeb', borderRadius: 8, padding: '6px 10px', marginTop: 8, overflowWrap: 'anywhere' }}>
                    Extended {show(x.old_end_date)} → {show(x.new_end_date)} by {x.by || 'a former user'}: {x.reason}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </DialogContent>
      <DialogActions><Button onClick={onClose} sx={plain}>Close</Button></DialogActions>
      {act?.kind === 'extend' && <ExtendDialog item={act.item} onClose={() => setAct(null)} onDone={changed} />}
      {act?.kind === 'complete' && <CompleteDialog item={act.item} onClose={() => setAct(null)} onDone={changed} />}
      {act?.kind === 'dates' && <DatesDialog item={act.item} onClose={() => setAct(null)} onDone={changed} />}
    </Dialog>
  );
}
