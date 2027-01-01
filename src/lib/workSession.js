// Tells every part of the app, and other open tabs, that the work session was
// started, paused or stopped, so no clock shows a state the server does not have.
const EVENT = 'ee:work-session-changed';
const KEY = 'ee_work_session_changed';

export const workSessionChanged = () => {
  window.dispatchEvent(new Event(EVENT));
  try { localStorage.setItem(KEY, String(Date.now())); } catch { /* storage blocked */ }
};

// Runs `fn` after a change here or in another tab, and when this tab is shown again.
export const onWorkSession = (fn) => {
  const shown = () => { if (document.visibilityState === 'visible') fn(); };
  const stored = (e) => { if (e.key === KEY) fn(); };
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', stored);
  document.addEventListener('visibilitychange', shown);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener('storage', stored);
    document.removeEventListener('visibilitychange', shown);
  };
};
