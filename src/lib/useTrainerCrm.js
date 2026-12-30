// Is the new Trainer CRM switched on for this institute? Asked once per sign-in
// and shared by the menu, the routes and the pages.
import { useSyncExternalStore } from 'react';
import { auth } from './api';
import { crmApi } from './trainerCrmApi';

const ROLES = ['super_admin', 'branch_manager', 'head_trainer', 'trainer'];
const OFF = { enabled: false, ai_import: false, ready: true };
const WAIT = { enabled: false, ai_import: false, ready: false };
const listeners = new Set();
let state = WAIT;
let askedFor = null;

const publish = (next) => { state = next; listeners.forEach((l) => l()); };
const ask = () => {
  const user = auth.getUser();
  const who = user ? `${auth.getTenant()?.id}:${user.id}` : null;
  if (who === askedFor) return;
  askedFor = who;
  if (!who || !ROLES.includes(user.role)) { publish(OFF); return; }
  publish(WAIT);
  crmApi.settings()
    .then((r) => { if (askedFor === who) publish({ enabled: !!r?.data?.enabled, ai_import: !!r?.data?.ai_import, ready: true }); })
    // An older server has no such address: keep the old pages, and ask again
    // on the next visit instead of remembering a passing network problem.
    .catch(() => { if (askedFor === who) { publish(OFF); askedFor = null; } });
};
const subscribe = (l) => { listeners.add(l); queueMicrotask(ask); return () => listeners.delete(l); };

export const useTrainerCrm = () => useSyncExternalStore(subscribe, () => state);
export const setTrainerCrm = async (enabled) => {
  const r = await crmApi.setEnabled(enabled);
  publish({ enabled: !!r.data.enabled, ai_import: !!r.data.ai_import, ready: true });
};
