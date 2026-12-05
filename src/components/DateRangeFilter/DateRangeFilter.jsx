// Period filter for dashboards: the shared DateRangePicker plus a removable
// "📅 1 Nov → 30 Nov" chip. Pair with useDateRangeParams() to get the
// { date_from, date_to } query params the dashboard endpoints accept
// (`to` is made end-of-day inclusive, same as the Analytics dashboard).
import { Box, Button } from '@mui/material';
import DateRangePicker from '../DatePicker/DatePicker';

const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function DateRangeFilter({ range, setRange }) {
  const label = (() => {
    if (!range.from && !range.to) return null;
    if (range.from && range.to) {
      return new Date(range.from).toDateString() === new Date(range.to).toDateString()
        ? fmt(range.from)
        : `${fmt(range.from)} → ${fmt(range.to)}`;
    }
    return fmt(range.from || range.to);
  })();
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
      {label && (
        <Box sx={{
          display: 'inline-flex', alignItems: 'center', gap: 0.5,
          background: '#fff7e6', border: '1px solid #ffd591',
          borderRadius: 999, px: 1.5, py: 0.25, fontSize: 13, color: '#d46b08',
        }}>
          <span>📅 {label}</span>
          <Button
            size="small"
            aria-label="Clear date filter"
            onClick={() => setRange({ from: null, to: null })}
            sx={{ minWidth: 0, padding: '0 4px', textTransform: 'none', color: '#d46b08' }}
          >
            ×
          </Button>
        </Box>
      )}
      <DateRangePicker onApply={(r) => setRange({ from: r?.startDate || null, to: r?.endDate || null })} />
    </Box>
  );
}
