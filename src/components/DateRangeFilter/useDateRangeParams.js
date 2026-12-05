// { date_from, date_to } params for the dashboard endpoints from a picked
// range; `to` is end-of-day inclusive (same as the Analytics dashboard).
import { useMemo, useState } from 'react';

export function useDateRangeParams() {
  const [range, setRange] = useState({ from: null, to: null });
  const params = useMemo(() => {
    const p = {};
    if (range.from) {
      const f = new Date(range.from);
      f.setHours(0, 0, 0, 0);
      p.date_from = f.toISOString();
    }
    if (range.to) {
      const t = new Date(range.to);
      t.setHours(23, 59, 59, 999);
      p.date_to = t.toISOString();
    }
    return p;
  }, [range]);
  return { range, setRange, params, active: Boolean(range.from || range.to) };
}
