import { useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Alert, Typography,
} from '@mui/material';
import { leadDiscountsApi } from '../../lib/endpoints';
import { percentError } from '../../lib/percent';
import { canApproveDiscountChange } from '../../lib/rbac';
import PercentField from '../PercentField/PercentField';
import DiscountPreview from '../PercentField/DiscountPreview';

// Ask to change an approved discount. Mount only while open, so each opening
// starts from the current %.
export default function RequestDiscountChangeDialog({ leadId, currentPercent, courseFees, onClose, onDone }) {
  const [percent, setPercent] = useState(String(currentPercent));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const immediate = canApproveDiscountChange();
  const valid = !percentError(percent) && Number(percent) !== currentPercent && reason.trim() !== '';

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await leadDiscountsApi.requestChange(leadId, { discount_percent: Number(percent), reason: reason.trim() });
      onDone();
    } catch (e) {
      setError(e?.message || 'Could not request the change');
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Change approved discount</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 13, color: '#64748b', mb: 2 }}>
          {immediate
            ? `Current discount: ${currentPercent}%. Your change applies immediately.`
            : `Current discount: ${currentPercent}%. It stays active until a branch manager or super admin approves the change.`}
        </Typography>
        <PercentField fullWidth autoFocus label="New discount %" value={percent} onChange={setPercent} />
        <DiscountPreview courseFees={courseFees} percent={percent} />
        <TextField
          size="small" fullWidth required multiline minRows={2} label="Reason" value={reason}
          onChange={(e) => setReason(e.target.value)}
          slotProps={{ htmlInput: { maxLength: 500 } }} sx={{ mt: 2 }}
        />
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" disableElevation disabled={!valid || busy} onClick={submit}>
          {immediate ? 'Change discount' : 'Send for approval'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
