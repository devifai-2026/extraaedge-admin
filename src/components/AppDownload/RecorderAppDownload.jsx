import { Box, Button, Typography } from '@mui/material';
import GetAppIcon from '@mui/icons-material/GetApp';
import { RECORDER_APP } from '../../lib/config';

// Download link for the call recorder app. It is a different app from the
// CloseFlow staff app offered in the header, which does not record calls.
export default function RecorderAppDownload() {
  return (
    <Box sx={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 2, p: 3, mb: 3 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Call recorder app</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        Install this on the Android phone you call leads from. It uploads your call recordings to
        the CRM. The CloseFlow app does not do this. Open this page on the phone, download, then
        sign in with your institute code.
      </Typography>
      <Button
        component="a" href={RECORDER_APP.url} download="CallRecorder.apk" variant="contained" disableElevation
        startIcon={<GetAppIcon />} sx={{ textTransform: 'none' }}
      >
        Download call recorder {RECORDER_APP.version}
      </Button>
    </Box>
  );
}
