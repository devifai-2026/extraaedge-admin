// "This module's end date has passed": the trainer completes it or extends it
// with a reason. "Later" hides it until the next page load, so a live class is
// never blocked, but it keeps coming back until it is answered.
import { useCallback, useEffect, useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { batchPlanApi } from '../../lib/endpoints';
import { CompleteDialog, ExtendDialog } from './BatchPlan';

export default function OverdueModulePrompt() {
  const [rows, setRows] = useState([]);
  const [later, setLater] = useState(false);
  const [act, setAct] = useState(null);
  const load = useCallback(() => {
    batchPlanApi.overdue().then((r) => setRows(r?.data || [])).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  if (later || !rows.length) return null;
  const done = () => { setAct(null); load(); };
  return (
    <>
      {/* Other mandatory pop-ups (app feedback) can sit on top; let them take the keyboard. */}
      <Dialog open maxWidth="sm" fullWidth disableEnforceFocus>
        <DialogTitle>{rows.length === 1 ? 'A module is past its end date' : `${rows.length} modules are past their end date`}</DialogTitle>
        <DialogContent>
          <div style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>
            Mark it complete, or extend it and give the reason. New classes can’t be scheduled in it until then.
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {rows.map((r) => {
              const item = { ...r, name: r.module_name };
              return (
                <div key={`${r.batch_id}:${r.module_id}`} style={{ border: '1px solid #fecaca', borderRadius: 10, padding: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{r.module_name}</div>
                    <div style={{ fontSize: 12.5, color: '#475569' }}>{r.batch_name} · {r.course_name}</div>
                    <div style={{ fontSize: 12.5, color: '#b91c1c', fontWeight: 600 }}>{r.days_late} day{r.days_late === 1 ? '' : 's'} late</div>
                  </div>
                  <Button size="small" sx={{ textTransform: 'none' }} onClick={() => setAct({ kind: 'extend', item })}>Extend</Button>
                  <Button size="small" variant="contained" sx={{ textTransform: 'none' }} onClick={() => setAct({ kind: 'complete', item })}>Mark complete</Button>
                </div>
              );
            })}
          </div>
        </DialogContent>
        <DialogActions><Button onClick={() => setLater(true)} sx={{ textTransform: 'none', color: '#64748b' }}>Later</Button></DialogActions>
      </Dialog>
      {act?.kind === 'extend' && <ExtendDialog item={act.item} onClose={() => setAct(null)} onDone={done} />}
      {act?.kind === 'complete' && <CompleteDialog item={act.item} onClose={() => setAct(null)} onDone={done} />}
    </>
  );
}
