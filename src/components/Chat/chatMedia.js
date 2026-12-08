// Signed-URL resolution for chat avatars (uploads/by-key signed URL) and chat
// message media (the members-only /chat/messages/:id/media endpoint, 1h TTL).
// A tiny in-memory cache keyed by r2_key / message id avoids re-signing the
// same object on every re-render. Entries expire a little before the server
// TTL so we never hand a stale URL to an <img>.
import { chatApi } from '../../lib/endpoints';

const SAFE_TTL_MS = 50 * 60 * 1000; // refresh at 50min, under the 1h signature

const avatarCache = new Map(); // r2_key -> { url, at }
const mediaCache = new Map();  // messageId -> { url, at }

export const avatarUrl = async (r2Key) => {
  if (!r2Key) return null;
  const hit = avatarCache.get(r2Key);
  if (hit && Date.now() - hit.at < SAFE_TTL_MS) return hit.url;
  try {
    // Chat's own avatar signer: avatars are confirmed 'private', so the generic
    // uploads by-key endpoint 403s for non-elevated users. The chat endpoint
    // signs any colleague's avatar for an authenticated staff user.
    const res = await chatApi.avatarUrl(r2Key);
    const url = (res?.data ?? res)?.url ?? null;
    if (url) avatarCache.set(r2Key, { url, at: Date.now() });
    return url;
  } catch { return null; }
};

export const messageMediaUrl = async (messageId) => {
  if (!messageId) return null;
  const hit = mediaCache.get(messageId);
  if (hit && Date.now() - hit.at < SAFE_TTL_MS) return hit.url;
  try {
    const res = await chatApi.mediaUrl(messageId);
    const url = (res?.data ?? res)?.url ?? null;
    if (url) mediaCache.set(messageId, { url, at: Date.now() });
    return url;
  } catch { return null; }
};

export const initials = (name) => {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
};

// Deterministic pleasant color from a string (avatar fallback backgrounds).
export const colorFor = (seed) => {
  let h = 0;
  for (let i = 0; i < String(seed).length; i += 1) h = (h * 31 + String(seed).charCodeAt(i)) % 360;
  return `hsl(${h}, 52%, 48%)`;
};

export const fmtTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const fmtDay = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};

export const fmtListTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return fmtTime(iso);
  return fmtDay(iso);
};
