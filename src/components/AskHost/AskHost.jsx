import { useEffect, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';
import { Confirm } from '../TrainerKit';
import { setAskHost } from '../../lib/ask';

export default function AskHost() {
  const [questions, setQuestions] = useState([]); // one at a time, in order
  const [note, setNote] = useState(null);
  useEffect(() => setAskHost({ ask: (q) => setQuestions((all) => [...all, q]), say: setNote }), []);

  const q = questions[0];
  const close = () => { q.resolve(false); setQuestions((all) => all.slice(1)); }; // after an answer, this resolve does nothing
  return (
    <>
      {/* Above every older pop-up of the app, which go up to 4000. */}
      {q && <Confirm top={5000} key={q.title + questions.length} ask={{ ...q, run: async (reason) => q.resolve(q.reason ? reason : true) }} onClose={close} />}
      <Snackbar key={note?.at} open={!!note} autoHideDuration={note?.bad ? 6500 : 3200} onClose={(_, why) => { if (why !== 'clickaway') setNote(null); }} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} sx={{ zIndex: 5001 }}>
        {note ? <Alert severity={note.bad ? 'error' : 'success'} variant="filled" onClose={() => setNote(null)} sx={{ maxWidth: 460, whiteSpace: 'pre-line' }}>{note.text}</Alert> : undefined}
      </Snackbar>
    </>
  );
}
