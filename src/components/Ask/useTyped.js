import { useEffect, useState } from 'react';

const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Shows `text` word by word while `on`, a little faster when far behind. */
export default function useTyped(text, on) {
  const [n, setN] = useState(0);
  const live = on && !calm();
  // A new round starts its text again.
  const from = Math.min(n, text.length);
  const behind = live && from < text.length;
  useEffect(() => {
    if (!behind) return undefined;
    const t = setTimeout(() => {
      const next = from + Math.max(2, Math.ceil((text.length - from) / 14));
      // Stop at the end of a word, so half a letter of हिंदी is never shown.
      const space = text.slice(next).search(/\s/);
      setN(space < 0 ? text.length : next + space + 1);
    }, 32);
    return () => clearTimeout(t);
  }, [behind, from, text]);
  return { shown: live ? text.slice(0, from) : text, typing: behind };
}
