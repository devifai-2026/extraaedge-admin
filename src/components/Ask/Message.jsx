import { useEffect, useState } from 'react';
import Bot from './Bot';
import Markdown from './Markdown';
import Graph from './Graph';
import useTyped from './useTyped';
import { wordsFor } from './words';

const Icon = ({ d }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const UP = 'M7 11v9H4v-9zM7 11l4-8a2.5 2.5 0 0 1 2.5 2.5V9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7';
const DOWN = 'M17 13V4h3v9zM17 13l-4 8a2.5 2.5 0 0 1-2.5-2.5V15H5a2 2 0 0 1-2-2.3l1.2-7A2 2 0 0 1 6.2 4H17';
const COPY = 'M9 9h11v11H9zM5 15H4V4h11v1';

function Card({ block, words, onDecide }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A card left open gets too old by itself.
  const [late, setLate] = useState(false);
  const waiting = block.status === 'waiting' && !late;
  useEffect(() => {
    if (block.status !== 'waiting') return undefined;
    const t = setTimeout(() => setLate(true), Math.max(0, new Date(block.expires_at) - Date.now()));
    return () => clearTimeout(t);
  }, [block.status, block.expires_at]);
  const decide = async (yes) => {
    setBusy(true); setError('');
    try { await onDecide(block.id, yes); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const status = block.status === 'waiting' ? (late ? 'expired' : null) : block.status;
  const { card } = block;
  return (
    <section className={`ask-card is-${status ?? 'waiting'}`} aria-label={card.title}>
      <h4>{card.title}</h4>
      <dl>
        {card.lines.map((l, i) => (
          <div key={i}><dt>{l.label}</dt><dd>{l.before && <><s>{l.before}</s><span aria-hidden="true"> → </span></>}<strong>{l.value}</strong></dd></div>
        ))}
      </dl>
      {waiting && card.warning && <p className="ask-card-note">{card.warning}</p>}
      {waiting && onDecide && (
        <div className="ask-card-buttons">
          <button type="button" className="ask-main" disabled={busy} onClick={() => decide(true)}>{busy ? words.saving : card.confirm}</button>
          <button type="button" disabled={busy} onClick={() => decide(false)}>{card.cancel}</button>
        </div>
      )}
      {error && <p className="ask-card-error" role="alert">{error}</p>}
      {status && (
        <div className="ask-card-result" role="status">
          <strong>{{ done: `✓ ${words.done}`, partly: words.partly, failed: `✕ ${words.failed}`, cancelled: words.cancelled, expired: words.expired, running: words.saving }[status]}</strong>
          {Array.isArray(block.result) && (block.result.length > 1 || !block.result[0]?.ok) && (
            <ul>{block.result.map((r, i) => <li key={i} className={r.ok ? 'is-ok' : 'is-bad'}>{r.ok ? '✓' : '✕'} {r.name}{r.message ? `: ${r.message}` : ''}</li>)}</ul>
          )}
        </div>
      )}
    </section>
  );
}

const pageButton = (b, words, onOpen) => (
  <button key={b.path} type="button" className="ask-page" onClick={() => onOpen(b.path)} disabled={!onOpen}>
    <Icon d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />{words.open}: {b.label}
  </button>
);

/**
 * One message. Without the on… handlers it is read-only, as for the admin.
 *   live     { status, text } while this answer is being written
 *   newest   only the last answer's bot moves
 */
export default function Message({ m, live, newest, onOpen, onDecide, onRate, onTyped }) {
  const active = !!live || !!m.fresh;
  const { shown, typing } = useTyped(live ? live.text : m.body ?? '', active);
  const ended = !!m.fresh && !live && !typing;
  useEffect(() => { if (ended) onTyped?.(m); }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps

  if (m.sender === 'user') return <div className="ask-msg is-me"><div className="ask-bubble">{m.body}</div></div>;

  const words = wordsFor(m);
  const thinking = live && !shown;
  const whole = !live && !typing;
  const blocks = whole ? m.blocks ?? [] : [];
  const sources = blocks.filter((b) => b.type === 'source');
  return (
    <div className={`ask-msg is-bot is-${m.status}`}>
      <div className="ask-face"><Bot size={34} mood={thinking ? 'think' : active && !whole ? 'talk' : newest ? 'idle' : 'still'} /></div>
      <div className="ask-answer">
        {thinking && <div className="ask-thinking"><span className="ask-status" key={live.status}>{live.status || '…'}</span><span className="ask-dots"><i /><i /><i /></span></div>}
        {shown && <div className={typing ? 'is-typing' : ''}><Markdown text={shown} /></div>}
        {m.status === 'stopped' && !live && <p className="ask-small">{words.stopped}</p>}
        {blocks.map((b, i) => {
          if (b.type === 'chart') return <Graph key={i} block={b} words={words} />;
          if (b.type === 'page') return pageButton(b, words, onOpen);
          if (b.type === 'action' && b.card) return <Card key={b.id} block={b} words={words} onDecide={onDecide} />;
          return null;
        })}
        {whole && (sources.length > 0 || (onRate && m.status === 'done')) && (
          <div className="ask-foot">
            {sources.length > 0 && <span className="ask-small">{words.from}: {sources.map((s, i) => <span key={s.path}>{i > 0 && ', '}{onOpen ? <button type="button" onClick={() => onOpen(s.path)}>{s.label}</button> : s.label}</span>)}</span>}
            {onRate && m.status === 'done' && (
              <span className="ask-tools">
                {m.body && navigator.clipboard && <button type="button" title={words.copy} aria-label={words.copy} onClick={() => navigator.clipboard.writeText(m.body).catch(() => {})}><Icon d={COPY} /></button>}
                <button type="button" title={words.good} aria-label={words.good} aria-pressed={m.rating === 1} onClick={() => onRate(m, m.rating === 1 ? null : 1)}><Icon d={UP} /></button>
                <button type="button" title={words.bad} aria-label={words.bad} aria-pressed={m.rating === -1} onClick={() => onRate(m, m.rating === -1 ? null : -1)}><Icon d={DOWN} /></button>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
