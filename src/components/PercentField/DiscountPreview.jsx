import { Box, Typography } from '@mui/material';
import { computeFee, FULL_PAYMENT_WAIVER, ONLINE_DEDUCTION } from '../../lib/feeMath';
import { percentError } from '../../lib/percent';

const inr = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const ROWS = [
  { label: 'EMI / part payment', online: false, fullWaiver: false },
  { label: 'Pay in full', online: false, fullWaiver: true },
  { label: 'Online, EMI / part payment', online: true, fullWaiver: false },
  { label: 'Online, pay in full', online: true, fullWaiver: true },
];

// What the student will pay under each payment type. The same % gives very
// different fees because the flat cuts come off before the discount.
export default function DiscountPreview({ courseFees, percent }) {
  const gross = Number(courseFees || 0);
  if (!(gross > 0) || percentError(percent)) return null;
  return (
    <Box sx={{ mt: 1, p: 1.25, border: '1px solid #e2e8f0', borderRadius: 1, background: '#f8fafc', maxWidth: 420 }}>
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#475569', mb: 0.5 }}>
        Final fee at {Number(percent)}% off (course fee {inr(gross)})
      </Typography>
      {ROWS.map(({ label, ...opts }) => (
        <Box key={label} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
          <Typography sx={{ fontSize: 12.5, color: '#475569' }}>{label}</Typography>
          <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
            {inr(computeFee({ courseFees: gross, discountPct: percent, ...opts }).payable)}
          </Typography>
        </Box>
      ))}
      <Typography sx={{ fontSize: 11, color: '#64748b', mt: 0.5 }}>
        Pay in full takes {inr(FULL_PAYMENT_WAIVER)} off and online takes {inr(ONLINE_DEDUCTION)} off before
        the discount. Don&apos;t include those in the %.
      </Typography>
    </Box>
  );
}
