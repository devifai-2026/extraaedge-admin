// The Ask CloseFlow character: its head is a sales funnel, and a won lead (the
// red drop) falls out of the spout. Drawn for this app; the moves are in Ask.css.
//   mood: 'idle' blinks, 'think' looks up while drops fall, 'talk' moves its mouth.
import { useId } from 'react';

const HEAD = 'M8 20c0-5 3-8 8-8h32c5 0 8 3 8 8v9c0 7-6 11-14 15-2 1-3 2-3 4v2c0 2-1 3-3 3h-8c-2 0-3-1-3-3v-2c0-2-1-3-3-4C14 40 8 36 8 29z';

export default function Bot({ size = 40, mood = 'idle', title }) {
  const id = useId();
  return (
    <svg className={`ask-bot is-${mood}`} width={size} height={size} viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5B8FD6" /><stop offset="1" stopColor="#2F5D9B" />
        </linearGradient>
      </defs>
      <circle className="ask-bot-drop" cx="32" cy="58.5" r="3" fill="#D64545" />
      <circle className="ask-bot-drop is-second" cx="32" cy="58.5" r="3" fill="#D64545" />
      <g className="ask-bot-head">
        <path d="M32 12V7" stroke="#244A7D" strokeWidth="2.5" strokeLinecap="round" />
        <circle className="ask-bot-light" cx="32" cy="5" r="3.2" fill="#D64545" />
        <rect x="3.5" y="19" width="6" height="10" rx="3" fill="#244A7D" />
        <rect x="54.5" y="19" width="6" height="10" rx="3" fill="#244A7D" />
        <path d={HEAD} fill={`url(#${id}h)`} />
        <path d="M25.5 47.5h13" stroke="#fff" strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" />
        <rect x="13" y="16.5" width="38" height="20" rx="9" fill="#12233D" />
        <path d="M18 20.5c1-1 2-1.4 3.5-1.4h6" stroke="#fff" strokeOpacity=".25" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <g className="ask-bot-eyes" fill="#fff">
          <rect className="ask-bot-eye" x="21" y="21" width="5" height="7.5" rx="2.5" />
          <rect className="ask-bot-eye" x="38" y="21" width="5" height="7.5" rx="2.5" />
        </g>
        <path className="ask-bot-smile" d="M28 31c1 1.6 7 1.6 8 0" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
        <ellipse className="ask-bot-mouth" cx="32" cy="31.6" rx="3.4" ry="2.2" fill="#fff" />
      </g>
    </svg>
  );
}

/** One colour and no moves, for the side menu. Takes the colour of the text. */
export function BotIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
      <circle cx="32" cy="5.5" r="4" /><rect x="30" y="8" width="4" height="6" />
      <path fillRule="evenodd" d={`${HEAD}M21 18a7 7 0 0 0 0 16h22a7 7 0 0 0 0-16z`} />
      <rect x="21.5" y="21.5" width="5.5" height="9" rx="2.7" /><rect x="37" y="21.5" width="5.5" height="9" rx="2.7" />
      <circle cx="32" cy="59.5" r="4" />
    </svg>
  );
}
