// Ask CloseFlow: the button, and the panel beside the page. Mounted once in Layout.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMediaQuery } from '@mui/material';
import { auth } from '../../lib/api';
import { ROLES } from '../../lib/rbac';
import useEscape from '../../lib/useEscape';
import Bot from './Bot';
import History from './History';
import Message from './Message';
import { closePanel, decide, newChat, openPanel, rate, reloadChat, send, setDraft, setFull, showChat, showHistory, start, stop, typed, useAsk } from './store';
import './Ask.css';

const Head = ({ label, d, onClick, pressed }) => <button type="button" className="ask-icon" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}><svg viewBox="0 0 24 24"><path d={d} /></svg></button>;

function Welcome({ starters }) {
  const name = auth.getUser()?.name?.trim().split(/\s+/)[0];
  return (
    <div className="ask-welcome">
      <Bot size={92} mood="idle" />
      <h3>Hi{name ? ` ${name}` : ''}, what do you need?</h3>
      <p>Ask in English, <span lang="hi">हिंदी</span> or <span lang="mr">मराठी</span>. I can find numbers, draw graphs, open pages and prepare changes.</p>
      {starters?.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}
    </div>
  );
}

function Composer() {
  const { draft, live, sending, config } = useAsk();
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);
  useEffect(() => { if (window.matchMedia('(pointer: fine)').matches) box.current.focus({ preventScroll: true }); }, []);
  const left = config?.left_today;
  const admin = auth.getUser()?.role === ROLES.SUPER_ADMIN;
  return (
    <form className="ask-composer" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
      <div>
        <textarea ref={box} rows={1} maxLength={2000} value={draft} placeholder="Ask anything about your work" aria-label="Your question"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(draft); } }} />
        {live
          ? <button type="button" className="ask-send" title="Stop" aria-label="Stop" onClick={stop}><svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2" /></svg></button>
          : <button type="submit" className="ask-send" title="Send" aria-label="Send" disabled={!draft.trim() || sending}><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6" /></svg></button>}
      </div>
      <p className="ask-small">{left !== undefined && left <= 5 ? `${left} ${left === 1 ? 'question' : 'questions'} left today. ` : ''}{config?.questions_only ? 'Signed in as this institute: questions only, saved in its admin\'s chats.' : admin ? 'CloseFlow can read these chats.' : 'Your admin and CloseFlow can read these chats.'}</p>
    </form>
  );
}

function Panel() {
  const { full, view, chat, messages, live, loading, error, config } = useAsk();
  const navigate = useNavigate();
  const phone = useMediaQuery('(max-width: 768px)');
  const wide = full && !phone;
  useEscape(closePanel);

  const open = (path) => {
    navigate(path);
    if (phone) closePanel(); else if (full) setFull(false); // so the page can be seen
  };
  // The answer has finished typing: a page the person asked for opens now.
  const ended = (m) => {
    typed(m.id);
    const page = m.blocks?.find((b) => b.type === 'page' && b.auto);
    if (page) open(page.path);
  };

  // Follow the answer down, unless the person has scrolled up to read.
  const scroll = useRef(null);
  const inner = useRef(null);
  const follow = useRef(true);
  const count = messages.length;
  useEffect(() => { follow.current = true; if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; }, [chat?.id, count]);
  useEffect(() => {
    if (!inner.current) return undefined;
    const o = new ResizeObserver(() => { if (follow.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; });
    o.observe(inner.current);
    return () => o.disconnect();
  }, [view, wide]);

  const history = view === 'history' && !wide;
  return (
    <aside className={`ask-panel ${wide ? 'is-full' : ''}`} aria-label="Ask CloseFlow">
      <header>
        <Bot size={34} mood={live ? 'think' : 'idle'} />
        <div><h2>Ask CloseFlow</h2><p>{chat?.title ?? 'Your assistant in the CRM'}</p></div>
        <Head label="New chat" d="M12 5v14M5 12h14" onClick={newChat} />
        {!wide && <Head label="Your chats" d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4l3 2" pressed={history} onClick={history ? showChat : showHistory} />}
        {!phone && <Head label={full ? 'Smaller' : 'Full screen'} d={full ? 'M10 4v6H4M14 20v-6h6' : 'M14 4h6v6M10 20H4v-6'} onClick={() => setFull(!full)} />}
        <Head label="Close" d="M6 6l12 12M18 6L6 18" onClick={closePanel} />
      </header>
      <div className="ask-body">
        {(wide || history) && <History />}
        {!history && (
          <div className="ask-chat">
            <div className="ask-scroll" ref={scroll} onScroll={(e) => { const el = e.currentTarget; follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}>
              <div className="ask-list" ref={inner} role="log" aria-busy={!!live}>
                {loading && <p className="ask-small">Loading…</p>}
                {!loading && !messages.length && <Welcome starters={config.starters} />}
                {messages.map((m, i) => (
                  <Message key={m.id} m={m} live={live?.id === m.id ? live : null} newest={i === messages.length - 1} onOpen={open} onRate={rate} onTyped={ended}
                    onDecide={config.questions_only ? undefined : (id, yes) => decide(id, yes).catch((err) => { reloadChat(); throw err; })} />
                ))}
                {error && <p className="ask-error" role="alert">{error}</p>}
              </div>
            </div>
            <Composer />
          </div>
        )}
      </div>
    </aside>
  );
}

export default function AskRoot() {
  const { config, open, full } = useAsk();
  useEffect(() => { start(); });
  const on = !!config?.enabled;
  const beside = on && open && !full;
  useEffect(() => {
    document.body.classList.toggle('ask-beside', beside);
    return () => document.body.classList.remove('ask-beside');
  }, [beside]);
  if (!on) return null;
  if (open) return <Panel />;
  return <button type="button" className="ask-button" title="Ask CloseFlow" aria-label="Ask CloseFlow" onClick={openPanel}><Bot size={44} mood="idle" /></button>;
}
