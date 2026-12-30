// Turns the Trainer CRM pages on or off for the whole institute.
import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Switch, Typography } from '@mui/material';
import { isRole, ROLES } from '../../lib/rbac';
import { setTrainerCrm, useTrainerCrm } from '../../lib/useTrainerCrm';

export default function TrainerCrmSettings() {
  const { enabled, ready } = useTrainerCrm();
  const canChange = isRole(ROLES.SUPER_ADMIN);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const change = async () => {
    setBusy(true); setError('');
    try { await setTrainerCrm(!enabled); } catch (e) { setError(e.message || 'Could not save'); } finally { setBusy(false); setAsking(false); }
  };
  return (
    <Box sx={{ p: 3, maxWidth: 720, mx: 'auto' }}>
      <Typography variant="h6" sx={{ mb: 2 }}>Trainer CRM</Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Paper variant="outlined" sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Box>
          <Typography sx={{ fontWeight: 700 }}>{enabled ? 'On' : 'Off'}</Typography>
          <Typography sx={{ fontSize: 13, color: '#475569' }}>{enabled ? 'Trainers use the new pages, and students see batch posts.' : 'Trainers use the old pages.'}</Typography>
        </Box>
        <Switch checked={enabled} disabled={!ready || !canChange || busy} onChange={() => setAsking(true)} slotProps={{ input: { 'aria-label': 'Trainer CRM' } }} />
      </Paper>
      {!canChange && <Typography sx={{ fontSize: 13, color: '#64748b', mt: 1 }}>Only a super admin can change this.</Typography>}
      <Dialog open={asking} onClose={() => !busy && setAsking(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>{enabled ? 'Go back to the old trainer pages?' : 'Turn on the new trainer pages?'}</DialogTitle>
        <DialogContent><Typography sx={{ fontSize: 14, color: '#475569' }}>{enabled ? 'Classes, attendance and marks stay. Batch posts are hidden until you turn it on again.' : 'Every trainer in your institute gets the new menu the next time they open the site. Nothing is deleted, and you can switch back.'}</Typography></DialogContent>
        <DialogActions><Button onClick={() => setAsking(false)} disabled={busy}>Cancel</Button><Button variant="contained" onClick={change} disabled={busy}>{enabled ? 'Go back' : 'Turn on'}</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
