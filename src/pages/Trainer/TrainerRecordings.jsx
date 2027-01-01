// Trainer Recordings — upload a class recording (presign → PUT to GCS →
// confirm → attach to the class, which auto-posts an announcement). A banner
// lists ended classes still MISSING a recording (the "don't forget" prompt).
import { useSearchParams } from 'react-router-dom';
import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Box, Alert, Snackbar, CircularProgress, Button, MenuItem, TextField, LinearProgress, Chip,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import VideoLibraryOutlinedIcon from '@mui/icons-material/VideoLibraryOutlined';
import { PageHeader, Card, EmptyState } from '../../lib/lmsUi';
import { classesApi, communityApi, uploadsApi } from '../../lib/endpoints';
import { useCourseScope, CoursePicker } from './CourseScope';

export default function TrainerRecordings() {
  const [missed, setMissed] = useState([]);
  // Course comes from the shared trainer scope: picked once, kept in the URL
  // and localStorage, so it survives navigation instead of being re-chosen on
  // every page. Falls back to the first course so the page renders content
  // immediately rather than gating behind a dropdown.
  const { programId: scopedId, courses } = useCourseScope();
  const programId = scopedId || courses[0]?.id || '';
  const [classes, setClasses] = useState([]);
  // Today's "Upload" button names the class it was pressed on.
  const [searchParams] = useSearchParams();
  const [classId, setClassId] = useState(() => searchParams.get('class') || '');
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [toast, setToast] = useState(null);
  const fileRef = useRef(null);

  const loadMissed = useCallback(() => { communityApi.missedRecordings().then((r) => setMissed(r?.data || [])).catch(() => {}); }, []);
  useEffect(() => { loadMissed(); }, [loadMissed]);
  useEffect(() => { if (programId) classesApi.list({ programId }).then((r) => setClasses(r?.data || [])).catch(() => {}); }, [programId]);

  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !classId) { setToast({ severity: 'error', text: 'Pick a class first, then the video file.' }); return; }
    setBusy(true); setPct(0);
    try {
      const pre = await uploadsApi.presign({ purpose: 'recording', content_type: file.type || 'video/mp4', size_bytes: file.size, filename: file.name });
      const { upload_url, method, headers, r2_key } = pre?.data ?? pre;
      await putWithProgress(upload_url, method || 'PUT', headers || { 'Content-Type': file.type }, file, setPct);
      await uploadsApi.confirm({ purpose: 'recording', r2_key, visibility: 'private' });
      await communityApi.addRecording(classId, { r2_key, label: file.name });
      setToast({ severity: 'success', text: 'Recording uploaded — students notified via an announcement.' });
      loadMissed();
    } catch (err) {
      setToast({ severity: 'error', text: err.message || 'Upload failed' });
    } finally { setBusy(false); setPct(0); }
  };

  return (
    <Box sx={{ p: 3, maxWidth: 900, mx: 'auto' }}>
      <PageHeader title="Recordings" subtitle="Upload class recordings — students get access based on their batch join settings." icon={VideoLibraryOutlinedIcon} />

      {missed.length > 0 && (
        <Card pad={16} style={{ background: '#fffbeb', border: '1px solid #fde68a', marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 26, lineHeight: 1.2 }}>🎬</span>
            <div>
              <div style={{ fontWeight: 700, color: '#854d0e', fontSize: 13.5 }}>{missed.length} ended class{missed.length > 1 ? 'es' : ''} still need{missed.length > 1 ? '' : 's'} a recording</div>
              {/* Each class is a BUTTON, not text. This banner used to name
                  the classes you owed a recording for and then make you find
                  the same class again in two dropdowns — it knew the answer
                  and refused to act on it. */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 5 }}>
                {missed.slice(0, 8).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setClassId(m.id)}
                    title="Select this class to upload its recording"
                    style={{
                      border: `1px solid ${classId === m.id ? '#854d0e' : '#fcd34d'}`,
                      background: classId === m.id ? '#854d0e' : '#fffbeb',
                      color: classId === m.id ? '#fff' : '#854d0e',
                      borderRadius: 999, padding: '4px 10px', fontSize: 12,
                      fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                    }}
                  >
                    {m.title} · {m.batch_name}
                  </button>
                ))}
                {missed.length > 8 && <span style={{ fontSize: 12, color: '#a16207', alignSelf: 'center' }}>+{missed.length - 8} more</span>}
              </div>
            </div>
          </div>
        </Card>
      )}

      <Card title="Upload a recording">
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          <CoursePicker allowAll={false} width={240} />
          <TextField select size="small" label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} sx={{ minWidth: 240 }} disabled={!programId}>
            {[...classes, ...missed.filter((m) => m.id === classId && !classes.some((c) => c.id === m.id))].map((c) => <MenuItem key={c.id} value={c.id}>{c.title} · {c.batch_name}</MenuItem>)}
          </TextField>
          <input ref={fileRef} type="file" accept="video/*" hidden onChange={onPick} />
          <Button variant="contained" startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <UploadFileIcon />} disabled={busy || !classId}
            onClick={() => fileRef.current?.click()} sx={{ textTransform: 'none', bgcolor: 'var(--primary)', '&:hover': { bgcolor: 'var(--primary-dark)' } }}>
            {busy ? `Uploading… ${pct}%` : 'Upload recording'}
          </Button>
        </Box>
        {busy && <LinearProgress variant="determinate" value={pct} sx={{ mt: 2, borderRadius: 1 }} />}
        {classId && <RecordingList classId={classId} key={classId} />}
      </Card>

      <Snackbar open={!!toast} autoHideDuration={5000} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} onClose={() => setToast(null)}>{toast.text}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}

function RecordingList({ classId }) {
  const [rows, setRows] = useState([]);
  useEffect(() => { communityApi.listRecordings(classId).then((r) => setRows(r?.data || [])).catch(() => {}); }, [classId]);
  const open = async (id) => { try { const r = await communityApi.recordingUrl(id); const u = (r?.data ?? r)?.url; if (u) window.open(u, '_blank', 'noreferrer'); } catch { /* ignore */ } };
  if (rows.length === 0) return <div style={{ marginTop: 6 }}><EmptyState icon="🎬" title="No recordings for this class yet" text="Upload a video above — it will appear here and students get notified automatically." /></div>;
  return (
    <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
      {rows.map((r) => <Chip key={r.id} label={r.label || 'Recording'} onClick={() => open(r.id)} variant="outlined" clickable />)}
    </Box>
  );
}

// XHR upload with progress (fetch has no upload progress).
function putWithProgress(url, method, headers, file, onPct) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    Object.entries(headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onPct(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Upload failed'));
    xhr.send(file);
  });
}
