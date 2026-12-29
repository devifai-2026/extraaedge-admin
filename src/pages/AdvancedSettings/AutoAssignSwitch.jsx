// Pause / resume automatic lead assignment for the whole institute.
// Super admins and branch managers can change it.
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle,
  Paper, Switch, Typography,
} from '@mui/material';
import { leadRoutingApi } from '../../lib/endpoints';
import { isRole, ROLES } from '../../lib/rbac';

const when = (iso) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export default function AutoAssignSwitch() {
  const canChange = isRole(ROLES.SUPER_ADMIN, ROLES.BRANCH_MANAGER);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    leadRoutingApi.autoAssignStatus()
      .then((r) => { if (!cancelled) setStatus(r?.data || null); })
      .catch((e) => { if (!cancelled) setError(e?.message || 'Could not load the auto-assignment status'); });
    return () => { cancelled = true; };
  }, []);

  if (error && !status) return <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>;
  if (!status) return null;

  const { paused } = status;
  const change = async () => {
    setBusy(true); setError('');
    try {
      const r = await leadRoutingApi.setAutoAssignPaused(!paused);
      setStatus(r.data);
    } catch (e) {
      setError(e?.message || 'Could not change auto-assignment');
    } finally {
      setBusy(false); setConfirming(false);
    }
  };

  return (
    <Paper
      variant="outlined"
      sx={{ p: 2, mb: 2, borderColor: paused ? '#f59e0b' : '#86efac', background: paused ? '#fffbeb' : '#f0fdf4' }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Box>
          <Typography sx={{ fontWeight: 700 }}>
            Auto-assignment is {paused ? 'paused' : 'on'}
          </Typography>
          <Typography sx={{ fontSize: 13, color: '#475569' }}>
            {paused
              ? 'New leads wait unassigned unless a course rule below covers them.'
              : 'New leads are given to counsellors automatically.'}
          </Typography>
          {status.changed_at && (
            <Typography sx={{ fontSize: 12, color: '#64748b', mt: 0.5 }}>
              {paused ? 'Paused' : 'Turned on'} by {status.changed_by_name || 'a removed user'}, {when(status.changed_at)}
            </Typography>
          )}
        </Box>
        <Switch
          checked={!paused} disabled={!canChange || busy} color="success"
          onChange={() => setConfirming(true)}
          slotProps={{ input: { 'aria-label': 'Auto-assignment' } }}
        />
      </Box>
      {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}

      <Dialog open={confirming} onClose={() => setConfirming(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>{paused ? 'Turn auto-assignment on?' : 'Pause auto-assignment?'}</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 14, color: '#475569' }}>
            {paused
              ? 'New leads will be given to counsellors automatically again, and inactive leads can move to another counsellor. Leads already waiting stay unassigned until you press Auto-assign in Lead Manager.'
              : 'New leads will wait unassigned, except those covered by a course rule. Inactive leads will stay with their counsellor. You can still assign leads by hand.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)} disabled={busy}>Cancel</Button>
          <Button variant="contained" color={paused ? 'success' : 'warning'} onClick={change} disabled={busy}>
            {paused ? 'Turn on' : 'Pause'}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
