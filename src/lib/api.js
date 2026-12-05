// Shared API client for the tenant frontend.
// Reads VITE_API_BASE_URL, attaches JWT, refreshes once on 401, surfaces clean errors.
import { API_URL } from './config';

const API_BASE = import.meta.env.VITE_API_BASE_URL || API_URL;

const STORAGE = {
  ACCESS: 'ee_access_token',
  REFRESH: 'ee_refresh_token',
  USER: 'ee_user',
  TENANT: 'ee_tenant',
  ALLOWED_TABS: 'ee_allowed_tabs',
  TENANT_SETUP: 'ee_tenant_setup',
  ACTIVE_BRANCH: 'ee_active_branch',
  // Branch-manager "view as": the viewer's OWN session, parked while they look
  // at a staff member's screens. The view-as token deliberately has no refresh
  // token (it is a 30-minute look, not a login), so without stashing this,
  // exiting would drop them at the login screen.
  VIEW_AS_PARKED: 'ee_view_as_parked',
  VIEW_AS_TARGET: 'ee_view_as_target',
};

export const auth = {
  getAccess: () => localStorage.getItem(STORAGE.ACCESS),
  getRefresh: () => localStorage.getItem(STORAGE.REFRESH),
  getUser: () => {
    const raw = localStorage.getItem(STORAGE.USER);
    return raw ? JSON.parse(raw) : null;
  },
  getTenant: () => {
    const raw = localStorage.getItem(STORAGE.TENANT);
    return raw ? JSON.parse(raw) : null;
  },
  getAllowedTabs: () => {
    const raw = localStorage.getItem(STORAGE.ALLOWED_TABS);
    return raw ? JSON.parse(raw) : [];
  },
  // Branch onboarding state from /auth/me: { needs_branch_setup, branch_count }.
  getTenantSetup: () => {
    const raw = localStorage.getItem(STORAGE.TENANT_SETUP);
    return raw ? JSON.parse(raw) : null;
  },
  setTenantSetup: (tenant_setup) => {
    if (tenant_setup) localStorage.setItem(STORAGE.TENANT_SETUP, JSON.stringify(tenant_setup));
    else localStorage.removeItem(STORAGE.TENANT_SETUP);
  },
  // Branch switcher: the branch a super_admin is currently viewing. Empty
  // string / null = "All branches". Only meaningful for super_admin — other
  // roles are branch-scoped server-side and ignore this. Lead/analytics API
  // helpers merge it into their query params.
  getActiveBranch: () => localStorage.getItem(STORAGE.ACTIVE_BRANCH) || '',
  setActiveBranch: (branch_id) => {
    if (branch_id) localStorage.setItem(STORAGE.ACTIVE_BRANCH, branch_id);
    else localStorage.removeItem(STORAGE.ACTIVE_BRANCH);
  },
  setSession: ({ access_token, refresh_token, user, tenant, allowed_tabs, tenant_setup, isRefresh }) => {
    // A fresh login nonce — the "download the app" popup shows once per nonce,
    // i.e. once per successful login. Bump it only on a real login (access_token
    // present), NOT on a silent /auth/refresh (isRefresh) or a /auth/me refresh,
    // otherwise the popup would re-appear every time the token is refreshed.
    if (access_token && !isRefresh) localStorage.setItem('ee_login_nonce', `${Date.now()}`);
    if (access_token) localStorage.setItem(STORAGE.ACCESS, access_token);
    if (refresh_token) localStorage.setItem(STORAGE.REFRESH, refresh_token);
    if (user) localStorage.setItem(STORAGE.USER, JSON.stringify(user));
    if (tenant) localStorage.setItem(STORAGE.TENANT, JSON.stringify(tenant));
    if (allowed_tabs) localStorage.setItem(STORAGE.ALLOWED_TABS, JSON.stringify(allowed_tabs));
    if (tenant_setup) localStorage.setItem(STORAGE.TENANT_SETUP, JSON.stringify(tenant_setup));
    // Re-pin date rendering to the tenant's zone as soon as we know it, so the
    // post-login screens don't have to wait for a reload to show IST. Imported
    // lazily to keep lib/api dependency-free (appTimezone imports nothing, but
    // this keeps the module graph acyclic for any future change there).
    if (tenant) {
      import('./appTimezone').then((m) => m.setAppTimezone(tenant)).catch(() => {});
    }
  },
  clear: () => {
    Object.values(STORAGE).forEach((k) => localStorage.removeItem(k));
  },
  isAuthed: () => !!localStorage.getItem(STORAGE.ACCESS),

  // ---- Branch-manager "view as" ----------------------------------------
  // Who is being viewed right now, or null. Drives the banner and the
  // read-only affordances; the server is the real enforcer either way.
  getViewAsTarget: () => {
    const raw = localStorage.getItem(STORAGE.VIEW_AS_TARGET);
    return raw ? JSON.parse(raw) : null;
  },
  isViewingAs: () => !!localStorage.getItem(STORAGE.VIEW_AS_PARKED),
  // Park the viewer's own session and swap in the view-as token. Only the
  // access token changes: the parked blob holds everything needed to put the
  // original session back, including the refresh token the view-as session
  // does not have.
  startViewAs: ({ access_token, target_user }) => {
    // Already viewing (e.g. a double-click) → keep the ORIGINAL parked session
    // rather than parking the view-as one over it, which would strand the
    // branch manager in a session they cannot exit.
    if (!localStorage.getItem(STORAGE.VIEW_AS_PARKED)) {
      localStorage.setItem(STORAGE.VIEW_AS_PARKED, JSON.stringify({
        access: localStorage.getItem(STORAGE.ACCESS),
        refresh: localStorage.getItem(STORAGE.REFRESH),
        user: localStorage.getItem(STORAGE.USER),
        allowed_tabs: localStorage.getItem(STORAGE.ALLOWED_TABS),
      }));
    }
    localStorage.setItem(STORAGE.VIEW_AS_TARGET, JSON.stringify(target_user));
    localStorage.setItem(STORAGE.ACCESS, access_token);
    // The view-as token has no refresh counterpart. Removing the viewer's own
    // refresh token from the live slot stops the 401 path silently refreshing
    // BACK into the branch manager's full session mid-look.
    localStorage.removeItem(STORAGE.REFRESH);
  },
  // Put the viewer's own session back. Safe to call when not viewing.
  stopViewAs: () => {
    const raw = localStorage.getItem(STORAGE.VIEW_AS_PARKED);
    localStorage.removeItem(STORAGE.VIEW_AS_PARKED);
    localStorage.removeItem(STORAGE.VIEW_AS_TARGET);
    if (!raw) return false;
    try {
      const p = JSON.parse(raw);
      if (p.access) localStorage.setItem(STORAGE.ACCESS, p.access);
      if (p.refresh) localStorage.setItem(STORAGE.REFRESH, p.refresh);
      if (p.user) localStorage.setItem(STORAGE.USER, p.user);
      if (p.allowed_tabs) localStorage.setItem(STORAGE.ALLOWED_TABS, p.allowed_tabs);
      return true;
    } catch {
      return false;
    }
  },
};

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

let refreshInFlight = null;

const tryRefresh = async () => {
  if (refreshInFlight) return refreshInFlight;
  const refresh_token = auth.getRefresh();
  if (!refresh_token) return null;
  refreshInFlight = (async () => {
    try {
      const res = await fetchWithRetry(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refresh_token }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const payload = json?.data ?? json;
      auth.setSession({
        access_token: payload.access_token,
        refresh_token: payload.refresh_token,
        isRefresh: true,   // silent token refresh — don't re-trigger the app popup
      });
      return payload.access_token ?? null;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Network-level fetch failures (server restarting, transient drop) throw a
// generic TypeError("Failed to fetch") with no status. Retry the request a
// couple of times with a short backoff before surfacing the error — this
// hides the brief gap when nodemon swaps the dev server. If every attempt
// still fails, the page is in an unrecoverable state from this user's
// perspective: force a full reload so they land on a fresh boot instead of
// staring at a stale UI under a red error banner.
let reloadingForNetworkError = false;

// The login page must NEVER be force-reloaded. It calls /auth/login-methods on
// every keystroke of the tenant slug, and if the API is unreachable the reload
// re-mounts the page, which calls it again — a loop that reloads every few
// seconds and makes signing in impossible. Nobody can escape it either, since
// the reload discards whatever they had typed.
//
// A reload only helps a SIGNED-IN user whose app is wedged mid-session. On the
// login screen the component's own catch already handles the failure and shows
// the form, which is the correct outcome.
const isAuthScreen = () => {
  if (typeof window === 'undefined') return true;
  const p = window.location.pathname;
  return p === '/' || p.startsWith('/student/login') || p.startsWith('/login');
};

const forceReload = () => {
  if (reloadingForNetworkError || isAuthScreen()) return;
  reloadingForNetworkError = true;
  if (typeof window !== 'undefined') window.location.reload();
};

const fetchWithRetry = async (url, init, attempts = 3) => {
  let lastErr;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fetch(url, init);
    } catch (err) {
      lastErr = err;
      // Only retry the network-layer TypeError. Aborts and HTTP errors do
      // not land here. Don't retry idempotency-unsafe verbs blindly: GET is
      // safe; everything else only retries if it never hit the server, which
      // is exactly what TypeError("Failed to fetch") means.
      if (!(err instanceof TypeError)) throw err;
      if (i < attempts - 1) await sleep(300 * (i + 1));
    }
  }
  forceReload();
  throw lastErr;
};

const doFetch = async (path, init = {}, retried = false) => {
  const headers = { ...(init.headers || {}) };
  if (!(init.body instanceof FormData)) headers['content-type'] ??= 'application/json';
  const token = auth.getAccess();
  if (token) headers.authorization = `Bearer ${token}`;

  const res = await fetchWithRetry(`${API_BASE}${path}`, { ...init, headers });
  if (res.status === 401 && !retried && auth.getRefresh()) {
    const newToken = await tryRefresh();
    if (newToken) return doFetch(path, init, true);
    auth.clear();
    // Same reasoning: bouncing to '/' FROM '/' is a reload of the login page,
    // and a 401 there is the normal answer to bad credentials rather than an
    // expired session.
    if (typeof window !== 'undefined' && !isAuthScreen()) window.location.href = '/';
    throw new ApiError('Session expired', 401);
  }
  let data = null;
  const text = await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!res.ok) {
    // For validation errors the server sends `error.details: [{path, message}]`.
    // The bare "Validation failed" top-level message isn't useful — expand the
    // first ~3 details into a single string so the UI shows what's actually wrong.
    const baseMsg = data?.error?.message || data?.message || res.statusText || 'Request failed';
    const details = data?.error?.details;
    let msg = baseMsg;
    if (Array.isArray(details) && details.length > 0) {
      const lines = details.slice(0, 3).map((d) => {
        const path = Array.isArray(d?.path) ? d.path.join('.') : (d?.path || '');
        const m = d?.message || 'Invalid value';
        return path ? `${path}: ${m}` : m;
      });
      const more = details.length > 3 ? ` (+${details.length - 3} more)` : '';
      msg = `${baseMsg} — ${lines.join('; ')}${more}`;
    }
    // Broadcast so ClockInGate (mounted once in Layout) can react instantly
    // from anywhere in the app, not just the call site that happened to hit
    // this — a stale client shouldn't be able to dodge the gate just because
    // the request that got blocked wasn't one the gate itself was watching.
    if (data?.error?.code === 'CLOCK_IN_REQUIRED' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ee:clock-in-required'));
    }
    // Same reasoning for permission denials. A 403 means the server refused an
    // action the UI should not have offered in the first place, and most call
    // sites either swallow the error in a bare catch or surface it as inline
    // text the user never looks at — so the click just appeared to do nothing.
    // Broadcasting lets GlobalErrorToast (mounted once in Layout) always say
    // why, no matter which of the ~200 call sites made the request.
    if (res.status === 403 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ee:forbidden', {
        detail: { message: msg, code: data?.error?.code || null },
      }));
    }
    throw new ApiError(msg, res.status, data);
  }
  return data;
};

export const api = {
  get: (path, params) => {
    const qs = params ? `?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()}` : '';
    return doFetch(`${path}${qs}`, { method: 'GET' });
  },
  post: (path, body) => doFetch(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
  put: (path, body, ifMatch) => doFetch(path, {
    method: 'PUT',
    headers: ifMatch ? { 'if-match': ifMatch } : {},
    body: JSON.stringify(body ?? {}),
  }),
  patch: (path, body, ifMatch) => doFetch(path, {
    method: 'PATCH',
    headers: ifMatch ? { 'if-match': ifMatch } : {},
    body: JSON.stringify(body ?? {}),
  }),
  delete: (path) => doFetch(path, { method: 'DELETE' }),
};

export { ApiError, API_BASE };
