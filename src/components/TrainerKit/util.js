import { auth } from '../../lib/api';
// Hooks and small helpers for the Trainer CRM pages. India time throughout:
// the server schedules in it, whatever zone the browser is in.
import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadsApi } from '../../lib/endpoints';

const IST = 5.5 * 3600000;
const DAY = 86400000;
export const TZ = 'Asia/Kolkata';
export const istDay = (d = new Date()) => new Date(new Date(d).getTime() + IST).toISOString().slice(0, 10);
export const istMinutes = (d) => { const x = new Date(new Date(d).getTime() + IST); return x.getUTCHours() * 60 + x.getUTCMinutes(); };
export const istHM = (d) => new Date(new Date(d).getTime() + IST).toISOString().slice(11, 16);
export const toInstant = (day, hm) => new Date(`${day}T${hm}:00+05:30`).toISOString();
export const plusDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const weekdayOf = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

const day = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T12:00:00+05:30` : v);
export const fmtTime = (v) => (v ? new Date(v).toLocaleTimeString('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : '');
export const fmtDate = (v, year) => (v ? new Date(day(v)).toLocaleDateString('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }) : '—');
export const fmtDay = (v) => {
  if (!v) return '—';
  const d = istDay(day(v)); const t = istDay();
  if (d === t) return 'Today';
  if (d === plusDays(t, 1)) return 'Tomorrow';
  if (d === plusDays(t, -1)) return 'Yesterday';
  return new Date(day(v)).toLocaleDateString('en-IN', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
};
export const fmtWhen = (v) => (v ? `${fmtDay(v)}, ${fmtTime(v)}` : '—');
export const fmtHM = (hm) => (hm ? fmtTime(`2000-01-01T${hm}:00+05:30`) : '');
export const fmtAgo = (v) => {
  const m = Math.round((Date.now() - new Date(v)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} hr ago`;
  if (m < 10080) return `${Math.round(m / 1440)} day${m >= 2160 ? 's' : ''} ago`;
  return fmtDate(v, true);
};
const dayText = (days) => {
  const at = WEEK.flatMap((d, i) => (days.includes(d) ? [i] : []));
  if (at.length === 7) return 'Every day';
  const run = at.length > 2 && at.at(-1) - at[0] === at.length - 1;
  return run ? `${DAYS[WEEK[at[0]]]} to ${DAYS[WEEK[at.at(-1)]]}` : at.map((i) => DAYS[WEEK[i]]).join(', ');
};
// A branch manager plans batches and looks at everything else. The server
// refuses the rest, so those buttons are not offered.
export const isViewer = () => auth.getUser()?.role === 'branch_manager';
export const timetable = (b) => (b?.class_days?.length
  ? `${dayText(b.class_days)}${b.class_start ? `, ${fmtHM(b.class_start)} to ${fmtHM(b.class_end)}` : ''}` : '');
export const pct = (a, b) => (b > 0 ? Math.round((100 * a) / b) : 0);
export const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || `${one}s`)}`;
// A stable colour per batch, dark enough to read as a stripe.
const HUES = ['#3d6fb4', '#2f7d57', '#a3591a', '#7a4fa8', '#b0415f', '#23788a', '#6b7a1f', '#8a4b2f'];
const hueAt = (id) => [...String(id ?? '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % HUES.length;
// Two batches on one screen only share a colour once all eight are used.
export const huesFor = (ids) => {
  const out = new Map();
  for (const id of [...new Set(ids)].sort()) {
    let at = hueAt(id);
    if (out.size < HUES.length) while ([...out.values()].includes(HUES[at])) at = (at + 1) % HUES.length;
    out.set(id, HUES[at]);
  }
  return out;
};

export const classState = (c) => {
  if (c.completion_status === 'not_conducted') return ['bad', 'Did not happen'];
  if (c.completion_status === 'completed') return ['good', 'Done'];
  if (c.ended_at || new Date(c.ends_at) < new Date()) return ['warn', 'Wrap up'];
  if (c.started_at) return ['live', 'Live'];
  return ['', 'Scheduled'];
};

// A class can be started from an hour before its time until it ends.
// Draws the page again twice a minute, so what depends on the clock stays right.
export const useTick = () => { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((n) => n + 1), 30000); return () => clearInterval(t); }, []); };
export const canStart = (c) => new Date(c.starts_at) - Date.now() <= 3600000 && new Date(c.ends_at) > new Date();

// → { data, error, loading, reload }. `fn` returns the API envelope.
export const useLoad = (fn, deps = []) => {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const [tick, setTick] = useState(0);
  const latest = useRef(fn);
  useEffect(() => { latest.current = fn; });
  const key = JSON.stringify(deps);
  useEffect(() => {
    let alive = true;
    Promise.resolve(latest.current())
      .then((r) => { if (alive) setState({ data: r?.data ?? null, error: '', loading: false }); })
      .catch((e) => { if (alive) setState((s) => ({ ...s, error: e.message || 'Could not load', loading: false })); });
    return () => { alive = false; };
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
};

// Runs an action once at a time and shows what happened.
export const toast = (text, bad = false) => text && window.dispatchEvent(new CustomEvent('tk:toast', { detail: { text, bad } }));
export const useAction = () => {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = useCallback(async (fn, done) => {
    if (lock.current) return undefined;
    lock.current = true; setBusy(true);
    try {
      const r = await fn();
      if (done) toast(typeof done === 'function' ? done(r?.data) : done);
      return { data: r?.data };
    } catch (e) { toast(e.message || 'Something went wrong', true); return undefined; } finally { lock.current = false; setBusy(false); }
  }, []);
  return [busy, run];
};

const put = (url, method, headers, file, onPct) => new Promise((resolve, reject) => {
  const x = new XMLHttpRequest();
  x.open(method, url);
  Object.entries(headers || {}).forEach(([k, v]) => x.setRequestHeader(k, v));
  x.upload.onprogress = (e) => { if (e.lengthComputable) onPct?.(Math.round((e.loaded / e.total) * 100)); };
  x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`Upload failed (${x.status})`)));
  x.onerror = () => reject(new Error('Upload failed. Check your connection.'));
  x.send(file);
});
// `presign` lets the student portal use its own endpoint.
export const uploadFile = async (file, purpose, { onPct, presign } = {}) => {
  const type = file.type || 'application/octet-stream';
  const r = await (presign ? presign(file, type) : uploadsApi.presign({ purpose, content_type: type, size_bytes: file.size, filename: file.name }));
  const { upload_url: url, method, headers, r2_key: key } = r?.data ?? r;
  await put(url, method || 'PUT', headers || { 'Content-Type': type }, file, onPct);
  if (!presign) await uploadsApi.confirm({ purpose, r2_key: key, visibility: 'private' });
  return { r2_key: key, name: file.name, type, size: file.size };
};

// The course picked on one Trainer page is offered on the next one. `options`
// is what this page can show: a course that is not in it counts as no choice.
// A link that names a course (?course=) wins, and `fresh` starts with all.
const COURSE = 'tk-course';
export const useCourse = (options, { linked, fresh } = {}) => {
  const [picked, setPicked] = useState(() => { try { return linked || (fresh ? '' : sessionStorage.getItem(COURSE)) || ''; } catch { return linked || ''; } });
  const set = (id) => { setPicked(id); try { sessionStorage.setItem(COURSE, id); } catch { /* private window */ } };
  return [options?.some((o) => o.value === picked) ? picked : '', set];
};

// errors: { field: what is wrong, or nothing }. They show once someone tries to
// save, then the first wrong box gets the cursor: a greyed-out button never says why.
//   const [show, check] = useErrors({ name: !f.name && 'Enter a name.' });
//   <Field error={show.name}> … <Btn onClick={check(save)}>
export const useErrors = (errors) => {
  const [tried, setTried] = useState(false);
  const check = (save) => () => {
    if (!Object.values(errors).some(Boolean)) { setTried(false); save(); return; }
    setTried(true);
    requestAnimationFrame(() => document.querySelector('.tk-form [aria-invalid=true]')?.focus());
  };
  return [tried ? errors : {}, check];
};
export const seatsWrong = (v) => v !== '' && !(Number.isInteger(Number(v)) && v >= 1 && v <= 1000) && 'Enter a whole number from 1 to 1000, or leave it empty.';
