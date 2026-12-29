// Changes to already-approved discounts, waiting for a second approval. All
// manager tiers see their team's queue; only branch managers and super admins
// can decide (enforced server-side).
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Link, Paper,
  Snackbar, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { leadDiscountsApi } from '../../lib/endpoints';
import { onSocketEvent } from '../../lib/socket';
import { percentError } from '../../lib/percent';
import { canApproveDiscountChange } from '../../lib/rbac';
import PercentField from '../../components/PercentField/PercentField';

export default function DiscountChangeApprovals() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [deciding, setDeciding] = useState(null); // { row, decision }
  const [toast, setToast] = useState('');
  const canDecide = canApproveDiscountChange();

  const load = useCallback(() => leadDiscountsApi.pendingChanges()
    .then((res) => { setRows(res?.data || []); setError(''); })
    .catch((e) => setError(e?.message || 'Failed to load discount changes')), []);

  useEffect(() => {
    load();
    return onSocketEvent('notification:new', (n) => { if (n?.type?.startsWith('discount_edit_')) load(); });
  }, [load]);

  if (!rows.length && !error) return null;

  return (
    <Box sx={{ mt: 4 }}>
      <Typography variant="h6">Discount changes</Typography>
      <Typography variant="body2" sx={{ color: '#64748b', mb: 2 }}>
        Edits to discounts that were already approved. The current % stays active until a branch manager
        or super admin approves.
      </Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {rows.length > 0 && (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ background: '#fafafa' }}>
                <TableCell>Lead</TableCell>
                <TableCell align="center">Change</TableCell>
                <TableCell>Requested by</TableCell>
                <TableCell>Reason</TableCell>
                <TableCell align="right">Decision</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell>
                    <Link component="button" underline="hover" onClick={() => navigate(`/leadlist?focus=${row.lead_id}`)}>
                      {row.lead_name || 'Lead'}
                    </Link>
                  </TableCell>
                  <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                    <Chip
                      size="small" color="warning" sx={{ fontWeight: 700 }}
                      label={`Edit: ${Number(row.previous_percent)}% → ${Number(row.requested_percent)}%`}
                    />
                  </TableCell>
                  <TableCell>{row.requested_by_name || '—'}</TableCell>
                  <TableCell sx={{ maxWidth: 240, color: '#64748b' }}>{row.reason}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {canDecide ? (
                      <>
                        <Button
                          size="small" variant="contained" color="success" disableElevation
                          onClick={() => setDeciding({ row, decision: 'approved' })} sx={{ mr: 1, textTransform: 'none' }}
                        >
                          Approve
                        </Button>
                        <Button
                          size="small" variant="outlined" color="error"
                          onClick={() => setDeciding({ row, decision: 'rejected' })} sx={{ textTransform: 'none' }}
                        >
                          Reject
                        </Button>
                      </>
                    ) : (
                      <Typography sx={{ fontSize: 12, color: '#64748b' }}>Waiting for branch manager</Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}
      {deciding && (
        <DecideDialog
          key={`${deciding.row.id}-${deciding.decision}`}
          {...deciding}
          onClose={() => setDeciding(null)}
          onDone={(text) => { setDeciding(null); setToast(text); load(); }}
        />
      )}
      <Snackbar
        open={Boolean(toast)} autoHideDuration={4000} onClose={() => setToast('')} message={toast}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
}

function DecideDialog({ row, decision, onClose, onDone }) {
  const approving = decision === 'approved';
  const previous = Number(row.previous_percent);
  const [percent, setPercent] = useState(String(Number(row.requested_percent)));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await leadDiscountsApi.decideChange(row.lead_id, approving
        ? { decision, final_percent: Number(percent) }
        : { decision, reject_reason: reason.trim() || undefined });
      onDone(approving
        ? `Discount is now ${Number(percent)}%. The fee offer must be saved again.`
        : `Change rejected. Discount stays at ${previous}%.`);
    } catch (e) {
      setError(e?.message || 'Could not save the decision');
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{approving ? 'Approve' : 'Reject'} discount change · {row.lead_name}</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 13, color: '#64748b', mb: 2 }}>
          {previous}% → {Number(row.requested_percent)}%, requested by {row.requested_by_name || 'staff'}.
          {approving ? ' You can grant a different %.' : ` The discount stays at ${previous}%.`}
        </Typography>
        {approving ? (
          <PercentField fullWidth autoFocus label="Approved discount %" value={percent} onChange={setPercent} />
        ) : (
          <TextField
            size="small" fullWidth autoFocus label="Reason (optional)" value={reason}
            onChange={(e) => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        )}
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button
          color={approving ? 'success' : 'error'} variant="contained" disableElevation onClick={submit}
          disabled={busy || (approving && Boolean(percentError(percent)))}
        >
          {approving ? 'Approve change' : 'Reject change'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
