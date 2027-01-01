// One readable message out of an API error body.
export const errorText = (data, fallback) => {
  const base = data?.error?.message || data?.message || fallback || 'Request failed';
  const details = data?.error?.details;
  if (!details) return base;

  // Request checks send `[{ path, message }]`, or now and then plain sentences.
  if (Array.isArray(details)) {
    if (!details.length) return base;
    const lines = details.slice(0, 3).map((d) => {
      if (typeof d === 'string') return d;
      const path = Array.isArray(d?.path) ? d.path.join('.') : (d?.path || '');
      const m = d?.message || 'Invalid value';
      return path ? `${path}: ${m}` : m;
    });
    const more = details.length > 3 ? ` (+${details.length - 3} more)` : '';
    return `${base} — ${lines.join('; ')}${more}`;
  }

  // Rules checked in the services send `{ field: 'sentence' }` or one plain
  // sentence. Those are written for people, so they are shown as they are.
  // Other codes (a clash, a duplicate) carry data here, not sentences.
  if (data?.error?.code !== 'VALIDATION_FAILED') return base;
  const lines = typeof details === 'string' ? [details] : Object.values(details).filter((v) => typeof v === 'string');
  return lines.slice(0, 3).join('; ') || base;
};
