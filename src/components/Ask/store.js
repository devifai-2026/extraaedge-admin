// The chat's state. It lives outside React because each page mounts its own
// Layout, and the chat must stay open and keep typing while pages change.
import { useSyncExternalStore } from 'react';
import { auth } from '../../lib/api';
import { askApi } from '../../lib/endpoints';
import { getSocket, onSocketEvent } from '../../lib/socket';

const EMPTY = {
  config: null, open: false, full: false, view: 'chat',
  chat: null, messages: [], loading: false, error: null,
  live: null, // { id, status, text } of the answer being written
  list: null, draft: '', sending: false,
};
let state = EMPTY;
let owner = null;
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach((fn) => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const useAsk = () => useSyncExternalStore(subscribe, () => state);

const person = () => { const u = auth.getUser(); return u ? `${u.id}:${u.role}:${auth.isViewingAs() ? 'as' : ''}${u.impersonated ? 'po' : ''}` : null; };
const data = (r) => r?.data ?? r;
const message = (err) => err?.message || 'Something went wrong. Please try again.';

const loadConfig = async () => {
  const who = person();
  if (!who) return;
  try {
    const config = data(await askApi.config());
    if (who === person()) set({ config });
  } catch { /* asked again on the next page */ }
};

// ---------- the answer being written ----------
const early = new Map(); // events that beat the reply to our own question
let heardAt = 0;
let poll = null;

const replace = (m) => set({ messages: state.messages.map((x) => (x.id === m.id ? m : x)) });
const stopPolling = () => { clearInterval(poll); poll = null; };
// Two minutes is also when the server gives up on an answer.
const startPolling = (id) => {
  stopPolling();
  heardAt = Date.now();
  poll = setInterval(async () => {
    if (state.live?.id !== id) { stopPolling(); return; }
    if (Date.now() - heardAt < 5000) return;
    try {
      const m = data(await askApi.message(id));
      if (m && m.status !== 'running') finish(m);
    } catch { /* offline: try again */ }
  }, 3000);
};
const finish = (m) => {
  if (state.live?.id === m.id) { stopPolling(); set({ live: null }); }
  // `fresh` lets this answer finish typing and open its page, once.
  if (state.messages.some((x) => x.id === m.id)) replace({ ...m, fresh: state.open && state.view === 'chat' });
};
const onEvent = (kind) => (e) => {
  if (state.live?.id !== e.message_id) {
    if (!state.messages.some((m) => m.id === e.message_id)) early.set(e.message_id, { ...early.get(e.message_id), [kind]: e });
    // The same chat, asked from another tab.
    if (kind === 'done' && state.chat?.id === e.chat_id && !state.sending && !state.messages.some((m) => m.id === e.message_id)) openChat(e.chat_id);
    return;
  }
  heardAt = Date.now();
  if (kind === 'status') set({ live: { ...state.live, status: e.text } });
  if (kind === 'text') set({ live: { ...state.live, text: e.text } });
  if (kind === 'done') finish(e.message);
};

const titled = (id, title) => set({ list: state.list?.map((c) => (c.id === id ? { ...c, title } : c)), chat: state.chat?.id === id ? { ...state.chat, title } : state.chat });

let socket = null;
const listen = () => {
  const s = getSocket();
  if (!s || s === socket) return;
  socket = s;
  ['status', 'text', 'done'].forEach((k) => onSocketEvent(`ask:${k}`, onEvent(k)));
  onSocketEvent('ask:title', (e) => titled(e.chat_id, e.title));
};

/** Called by every page. A different person or role starts from nothing. */
export const start = () => {
  const who = person();
  if (who !== owner) { owner = who; stopPolling(); early.clear(); set(EMPTY); }
  if (!state.config) loadConfig();
  listen();
};

// ---------- what the buttons do ----------
export const openPanel = () => { set({ open: true, view: 'chat' }); loadConfig(); };
const settled = () => state.messages.map((m) => (m.fresh ? { ...m, fresh: false } : m));
export const closePanel = () => set({ open: false, messages: settled() });
export const setFull = (full) => set({ full });
export const setDraft = (draft) => set({ draft });
export const newChat = () => { stopPolling(); set({ chat: null, messages: [], live: null, error: null, view: 'chat', loading: false }); };

const findRunning = (messages) => messages.find((m) => m.sender === 'assistant' && m.status === 'running');
export const openChat = async (id) => {
  const same = state.chat?.id === id;
  set({ view: 'chat', error: null, loading: !same, ...(same ? {} : { chat: { id }, messages: [], live: null }) });
  try {
    const { messages, ...chat } = data(await askApi.chat(id));
    if (state.chat?.id !== id) return;
    const running = findRunning(messages);
    set({ chat, messages, loading: false, live: running ? { id: running.id, status: '', text: '' } : null });
    if (running) startPolling(running.id);
  } catch (err) {
    if (state.chat?.id === id) set({ loading: false, error: message(err) });
  }
};

export const send = async (raw) => {
  const text = raw.trim();
  if (!text || state.live || state.sending) return;
  const temp = { id: `new-${Date.now()}`, sender: 'user', body: text, blocks: [], status: 'done' };
  set({ sending: true, error: null, draft: '', view: 'chat', messages: [...state.messages, temp] });
  const chatId = state.chat?.id;
  try {
    const r = data(await askApi.ask({ text, ...(chatId ? { chat_id: chatId } : {}) }));
    const moved = state.chat?.id !== chatId;
    set({ sending: false, config: { ...state.config, left_today: r.left_today } });
    if (moved) return; // another chat was opened meanwhile; this one is in the history
    const seen = early.get(r.answer_id);
    early.clear();
    set({
      chat: r.chat,
      messages: [...state.messages.map((m) => (m.id === temp.id ? { ...m, id: r.question_id } : m)), { id: r.answer_id, sender: 'assistant', status: 'running', body: '', blocks: [] }],
      live: { id: r.answer_id, status: seen?.status?.text ?? '', text: seen?.text?.text ?? '' },
    });
    if (seen?.done) finish(seen.done.message); else startPolling(r.answer_id);
  } catch (err) {
    set({ sending: false, error: message(err), draft: state.draft || text, messages: state.messages.filter((m) => m.id !== temp.id) });
  }
};

export const stop = async () => {
  const id = state.live?.id;
  if (!id) return;
  heardAt = 0; // if the socket is silent, ask for the result soon
  try { await askApi.stop(id); } catch (err) { set({ error: message(err) }); }
};
export const typed = (id) => set({ messages: state.messages.map((m) => (m.id === id ? { ...m, fresh: false } : m)) });
export const rate = (m, rating) => { replace({ ...m, rating }); askApi.rate(m.id, rating).catch(() => replace(m)); };
/** Confirm or cancel a card. Throws the reason, for the card to show. */
export const decide = async (id, confirm) => {
  replace(data(await (confirm ? askApi.confirm(id) : askApi.cancel(id))));
  // The Lead Manager beside the chat loads again on this.
  if (confirm) window.dispatchEvent(new CustomEvent('ee:lead-created'));
};
export const reloadChat = () => state.chat?.id && openChat(state.chat.id);

// ---------- history ----------
let listAsked = 0;
export const loadList = async (q) => {
  listAsked += 1;
  const mine = listAsked;
  try {
    const list = data(await askApi.chats(q ? { q } : undefined));
    if (mine === listAsked) set({ list });
  } catch (err) { if (mine === listAsked) set({ list: state.list ?? [], error: message(err) }); }
};
export const showHistory = () => { set({ view: 'history', messages: settled() }); loadList(); };
export const showChat = () => set({ view: 'chat' });
export const renameChat = async (id, title) => {
  await askApi.rename(id, title);
  titled(id, title);
};
export const removeChat = async (id) => {
  await askApi.remove(id);
  set({ list: state.list?.filter((c) => c.id !== id) });
  if (state.chat?.id === id) { const { view } = state; newChat(); set({ view }); }
};
