import { useEffect, useState } from 'react';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  MenuItem, TextField, Typography,
} from '@mui/material';
import { admissionsApi } from '../../lib/endpoints';
import { seatText, suggestBatch } from '../../lib/suggestBatch';
import { fmtDate } from './utils';

// Mount only while open.
export default function AddToBatchDialog({ row, onClose, onDone }) {
  const [batches, setBatches] = useState(null); // null = loading
  const [batchId, setBatchId] = useState('');
  const [shareRecordings, setShareRecordings] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    admissionsApi.openBatches(row.admission_id)
      .then((r) => setBatches(r?.data || []))
      .catch((e) => setError(e?.message || 'Could not load batches'));
  }, [row.admission_id]);

  const best = suggestBatch(batches || []);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await admissionsApi.addToBatch(row.admission_id, { batch_id: batchId, share_recordings: shareRecordings });
      onDone(`${row.student_name} added to ${r?.data?.batch_name}`);
    } catch (e) {
      setError(e?.message || 'Could not add the student');
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Add {row.student_name} to a batch</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 13, color: '#64748b', mb: 2 }}>
          {row.program_name}. After this, only the branch manager or trainer lead can move them.
        </Typography>
        {batches?.length === 0 ? (
          <Alert severity="info">No open batches on this course. Ask the branch manager or trainer lead to create one.</Alert>
        ) : (
          <>
            <TextField
              select fullWidth size="small" label="Batch" value={batchId} disabled={!batches}
              onChange={(e) => setBatchId(e.target.value)}
            >
              {(batches || []).map((b) => (
                <MenuItem key={b.id} value={b.id}>
                  {b.name}{b.start_date ? ` · starts ${fmtDate(b.start_date)}` : ''} · {seatText(b) || `${b.student_count} students`}{b.id === best?.id ? ' (suggested)' : ''}
                </MenuItem>
              ))}
            </TextField>
            <FormControlLabel
              sx={{ mt: 1 }} label="Give access to earlier class recordings"
              control={<Checkbox checked={shareRecordings} onChange={(e) => setShareRecordings(e.target.checked)} />}
            />
          </>
        )}
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" disableElevation disabled={!batchId || busy} onClick={submit}>Add to batch</Button>
      </DialogActions>
    </Dialog>
  );
}
