import { useEffect, useState } from 'react';
import { avatarUrl, initials, colorFor } from './chatMedia';

// Resolves a member/user avatar from its r2_key (signed, cached) and falls back
// to colored initials. size: 'sm' | 'md' | 'lg'.
export default function Avatar({ name, r2Key, size = 'md' }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    if (r2Key) avatarUrl(r2Key).then((u) => { if (alive) setUrl(u); });
    else setUrl(null);
    return () => { alive = false; };
  }, [r2Key]);
  return (
    <span className={`chat-ava ${size}`} style={url ? undefined : { background: colorFor(name || '?') }}>
      {url ? <img src={url} alt={name || ''} /> : initials(name)}
    </span>
  );
}
