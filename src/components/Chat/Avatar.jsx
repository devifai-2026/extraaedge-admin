import { useEffect, useState } from 'react';
import { avatarUrl, initials, colorFor } from './chatMedia';

// Resolves a member/user avatar from its r2_key (signed, cached) and falls back
// to colored initials. size: 'sm' | 'md' | 'lg'. `online` adds the green dot.
export default function Avatar({ name, r2Key, size = 'md', online = false }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    if (r2Key) avatarUrl(r2Key).then((u) => { if (alive) setUrl(u); });
    else setUrl(null);
    return () => { alive = false; };
  }, [r2Key]);
  const face = (
    <span className={`chat-ava ${size}`} style={url ? undefined : { background: colorFor(name || '?') }}>
      {url ? <img src={url} alt={name || ''} /> : initials(name)}
    </span>
  );
  return online ? <span className="chat-ava-wrap">{face}<span className="chat-online" role="img" aria-label="Online" /></span> : face;
}
