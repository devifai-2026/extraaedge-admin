// Demo classes for leads: the API, and the booking form's values.
import { api, auth } from './api';
import { istDay, istHM, toInstant } from '../components/TrainerKit/util';

export const demosApi = {
  list: () => api.get('/demos', auth.getActiveBranch() ? { branch_id: auth.getActiveBranch() } : {}),
  options: (params) => api.get('/demos/options', params),
  book: (leadId, body) => api.post('/demos', { ...body, lead_id: leadId }),
  update: (id, body) => api.put(`/demos/${id}`, body),
  status: (id, status, feedback) => api.post(`/demos/${id}/status`, { status, ...(feedback ? { feedback } : {}) }),
  feedback: (id, feedback) => api.put(`/demos/${id}/feedback`, { feedback }),
};

// Same rule as the server: "Demo Scheduled" is the demo stage, "Demo Attended"
// is not.
export const isDemoStage = (stage) => /demo/i.test(stage?.name || '') && !/(attend|done|complete|miss|cancel)/i.test(stage.name);

export const blankDemo = { trainer_id: '', day: '', start: '', mins: 60, meeting_url: '' };
export const demoValues = (d) => (d ? {
  trainer_id: d.trainer_id || '', day: istDay(d.starts_at), start: istHM(d.starts_at),
  mins: Math.round((new Date(d.ends_at) - new Date(d.starts_at)) / 60000), meeting_url: d.meeting_url || '',
} : blankDemo);
export const demoBody = (v) => {
  const starts = toInstant(v.day, v.start);
  return { trainer_id: v.trainer_id, starts_at: starts, ends_at: new Date(+new Date(starts) + v.mins * 60000).toISOString(), meeting_url: v.meeting_url.trim(), allow_clash: !!v.allow_clash };
};
// What is still missing, or ''. An unchanged time may lie in the past.
export const demoProblem = (v, old) => {
  if (!v.trainer_id) return 'Demo class: pick a trainer.';
  if (!v.day || !v.start) return 'Demo class: pick the date and time.';
  if (!/^https?:\/\/\S+$/i.test(v.meeting_url.trim())) return 'Demo class: add the full meeting link, starting with https://';
  const starts = toInstant(v.day, v.start);
  if (new Date(starts) < new Date() && (!old || +new Date(old.starts_at) !== +new Date(starts))) return 'Demo class: pick a time that has not passed.';
  return '';
};
export const clashOf = (e) => (e?.data?.error?.details?.clashes ? e.message : '');
