import { useSyncExternalStore } from 'react';
import { auth } from '../../lib/api';

// Unsent text, kept per person and per conversation so it can never follow the
// user into someone else's chat. Memory only: a private message that was never
// sent should not be left behind in the browser's storage.
const drafts = new Map();
const listeners = new Set();
const keyOf = (conversationId) => `${auth.getUser()?.id || ''}:${conversationId}`;

export const getDraft = (conversationId) => drafts.get(keyOf(conversationId)) || '';

export const setDraft = (conversationId, text) => {
  const key = keyOf(conversationId);
  if ((drafts.get(key) || '') === text) return;
  if (text) drafts.set(key, text); else drafts.delete(key);
  listeners.forEach((fn) => fn());
};

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const useDraft = (conversationId) => useSyncExternalStore(subscribe, () => getDraft(conversationId));
