import { useEffect, useRef } from 'react';

// Escape closes only the newest open panel, not everything under it. Dialogs and
// menus from MUI stop the key themselves, so they always come first.
const open = [];
const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) open.at(-1)?.current(); };

export default function useEscape(close, active = true) {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    if (!active) return undefined;
    if (!open.length) window.addEventListener('keydown', onKey);
    open.push(latest);
    return () => {
      open.splice(open.indexOf(latest), 1);
      if (!open.length) window.removeEventListener('keydown', onKey);
    };
  }, [active]);
}
