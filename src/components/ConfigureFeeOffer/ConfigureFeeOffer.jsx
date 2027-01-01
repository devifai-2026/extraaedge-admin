// Configure-fee-offer modal for the accounts team.
//
// Opened from a "Configure offer" / "Reconfigure" button on the Pending
// Admissions row. Lets the accounts user:
//   1. Pick a course (defaults to the lead's program_id).
//   2. Tweak course fees + registration amount + registration date.
//   3. Pick payment mode (Full / Installment).
//   4. If Installment: up to 4 installments, each with amount + due_date.
//      Math rule (BE-enforced too): registration + Σ installments must
//      equal course fees exactly (epsilon 0.01).
//
// Saves to PUT /lead-fee-offers/:leadId. Until a row exists the public
// share-link generator refuses to mint a token — so this modal IS the
// gate to "Copy link" + "Start admission form" buttons.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton,
  TextField, MenuItem, Button, Alert, CircularProgress, Box, Typography, Divider, Tooltip, Chip,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import { leadFeeOffersApi, paymentAccountsApi } from '../../lib/endpoints';
import { computeFee, FULL_PAYMENT_WAIVER } from '../../lib/feeMath';
import { canRequestDiscountChange } from '../../lib/rbac';
import RequestDiscountChangeDialog from './RequestDiscountChangeDialog';

// Short, scannable label for a payment account in the picker dropdown.
const acctLabel = (a) => {
  if (!a) return 'Account';
  const base = a.label || a.bank_name || a.upi_id || (a.account_number ? 'Bank account' : a.qr_r2_key ? 'QR account' : 'Account');
  const detail = a.account_number ? `••••${String(a.account_number).slice(-4)}` : a.upi_id || '';
  return [base, detail].filter(Boolean).join(' · ') + (a.is_primary ? ' · Primary' : '');
};

// Full, readable breakdown of the chosen account (bank fields / UPI / QR)
// shown under the picker so the accounts user can confirm exactly what the
// student will be told to pay into. Renders nothing when no account picked.
function PaymentAccountDetails({ account: a }) {
  if (!a) return null;
  const rows = [
    ['Account holder', a.account_holder_name],
    ['Account number', a.account_number],
    ['IFSC', a.ifsc],
    ['Bank', [a.bank_name, a.branch].filter(Boolean).join(' · ')],
    ['Account type', a.account_type],
    ['UPI ID', a.upi_id],
  ].filter(([, v]) => v);
  return (
    <Box sx={{ mt: 1.25, border: '1px solid #e5e7eb', borderRadius: 1, background: '#fff', p: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: rows.length ? 1 : 0 }}>
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
          {a.label || 'Selected account'}
        </Typography>
        {a.is_primary && <Chip size="small" label="Primary" sx={{ height: 18, fontSize: 10, bgcolor: '#f59e0b', color: '#fff' }} />}
      </Box>
      {rows.length > 0 ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', rowGap: 0.5, columnGap: 1 }}>
          {rows.map(([k, v]) => (
            <Box key={k} sx={{ display: 'contents' }}>
              <Typography sx={{ fontSize: 12, color: '#94a3b8' }}>{k}</Typography>
              <Typography sx={{ fontSize: 12.5, color: '#0f172a', wordBreak: 'break-all' }}>{v}</Typography>
            </Box>
          ))}
        </Box>
      ) : (
        <Typography sx={{ fontSize: 12, color: '#94a3b8' }}>
          QR-only account — the student scans the QR shown on their form.
        </Typography>
      )}
      {a.qr_r2_key && (
        <Typography sx={{ fontSize: 11, color: '#16a34a', mt: 0.75 }}>✓ A payment QR is attached and shown to the student.</Typography>
      )}
    </Box>
  );
}

// HTML date inputs expect YYYY-MM-DD. Convert any incoming value (Date
// object, ISO string, or already-YYYY-MM-DD) to that format. Returns ''
// for null/undefined so the input renders empty.
const toYmd = (v) => {
  if (!v) return '';
  try {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  } catch { return ''; }
};

// Today in the user's LOCAL timezone as YYYY-MM-DD. Using toISOString()
// would shift "today" to yesterday for users west of UTC (or to tomorrow
// for IST after ~05:30 AM) — both wrong for a Date-of-Registration default
// that should match the calendar date the admin sees on their machine.
const todayYmd = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const blankInstallments = () => [1, 2, 3, 4].map((n) => ({
  installment_no: n, amount: '', due_date: '',
}));

// Whitelist must mirror the BE enum on lead_fee_offers.mode_of_training
// (Online / Offline / Hybrid). Kept in sync by hand — short list.
const TRAINING_MODES = ['Online', 'Offline', 'Hybrid'];

const defaultsFromProgram = (p) => {
  if (!p) return null;
  const installments = Array.isArray(p.fee_installments)
    ? p.fee_installments.map((r) => ({
        installment_no: Number(r.installment_no),
        amount: r.amount != null ? String(r.amount) : '',
        // Programs don't carry per-installment due_dates — accounts team
        // sets them per lead. Always start blank.
        due_date: '',
      }))
    : [];
  // Pad to 4 slots so the table renders consistently.
  const padded = [1, 2, 3, 4].map((n) => {
    const found = installments.find((r) => r.installment_no === n);
    return found || { installment_no: n, amount: '', due_date: '' };
  });
  return {
    course_fees: p.course_fees != null ? String(p.course_fees) : '',
    registration_amount: p.registration_amount != null ? String(p.registration_amount) : '',
    payment_mode: p.payment_mode || 'installment',
    fee_installments: padded,
  };
};

export default function ConfigureFeeOffer({ open, leadId, onClose, onSaved }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [programs, setPrograms] = useState([]);
  // Active payment accounts for the "Pay into" selector. Primaries first;
  // the form defaults to the first primary (else first active) when the
  // offer doesn't already carry an account.
  const [accounts, setAccounts] = useState([]);
  const [acctsError, setAcctsError] = useState('');
  const [form, putForm] = useState(null);
  // Any edit clears the last message, so a fixed problem doesn't keep showing.
  const setForm = useCallback((v) => { setError(''); putForm(v); }, []);
  // Tracks whether an offer existed when we opened — affects the title +
  // primary button label only.
  const [hadOffer, setHadOffer] = useState(false);
  // Approved discount % for this lead (backend returns it only when approved);
  // null → show N/A.
  const [discount, setDiscount] = useState(null);
  // A requested change to that discount, waiting for its second approval.
  const [pendingChange, setPendingChange] = useState(null);
  // The discount changed after this offer was saved, so its price is old.
  const [needsResave, setNeedsResave] = useState(false);
  const [changingDiscount, setChangingDiscount] = useState(false);
  // Bumped to reload everything after the discount is changed.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open || !leadId) return undefined;
    let alive = true;
    setLoading(true); setError('');
    // Load the offer + the tenant's active payment accounts together. The
    // account list is best-effort — if it fails the selector just shows
    // "None" and the share-link falls back to the tenant primaries.
    Promise.all([
      leadFeeOffersApi.get(leadId),
      // Distinguish "no accounts configured" from "couldn't load them" so the
      // warning isn't misleading. A load failure returns a sentinel we surface.
      paymentAccountsApi.list().then((r) => r?.data || []).catch((e) => ({ __error: e?.message || 'load failed' })),
    ])
      .then(([r, accts]) => {
        if (!alive) return;
        const data = r?.data || {};
        const progs = data.programs || [];
        setPrograms(progs);
        // Backend only includes `discount` when it's approved.
        setDiscount(data.discount || null);
        setPendingChange(data.discount_revision || null);
        setNeedsResave(Boolean(data.offer_needs_resave));
        // accts is either an array, or { __error } when the fetch failed.
        const acctsFailed = accts && !Array.isArray(accts) && accts.__error;
        setAcctsError(acctsFailed ? accts.__error : '');
        const acctList = Array.isArray(accts) ? accts : [];
        const activeAccts = acctList.filter((a) => a.is_active !== false);
        const orderedAccts = [...activeAccts.filter((a) => a.is_primary), ...activeAccts.filter((a) => !a.is_primary)];
        setAccounts(orderedAccts);
        const defaultAcctId = orderedAccts[0]?.id || '';
        // Seed the form. Priority:
        //   1. Existing offer row.
        //   2. Lead's program defaults.
        //   3. Empty form.
        if (data.offer) {
          setHadOffer(true);
          const installments = Array.isArray(data.offer.fee_installments) ? data.offer.fee_installments : [];
          // The Total-fee field must hold the GROSS (pre-discount) catalogue
          // price, because the discount is re-applied live in this modal. The
          // offer stores the ALREADY-discounted total, so seeding the field from
          // it would discount a second time on reopen. Seed from the program's
          // catalogue price instead; fall back to the stored value only if the
          // program is gone.
          const offerProgram = progs.find((p) => p.id === (data.offer.program_id || data.lead?.program_id));
          const grossFee = offerProgram?.course_fees != null
            ? String(offerProgram.course_fees)
            : (data.offer.course_fees != null ? String(data.offer.course_fees) : '');
          setForm({
            program_id: data.offer.program_id || data.lead?.program_id || '',
            course_fees: grossFee,
            registration_amount: data.offer.registration_amount != null ? String(data.offer.registration_amount) : '',
            registration_date: toYmd(data.offer.registration_date),
            mode_of_training: data.offer.mode_of_training || '',
            payment_mode: data.offer.payment_mode || 'installment',
            // Reuse the offer's saved account; if it's empty (legacy offer)
            // or no longer active, fall back to the default primary.
            payment_account_id:
              (data.offer.payment_account_id && orderedAccts.some((a) => a.id === data.offer.payment_account_id))
                ? data.offer.payment_account_id
                : defaultAcctId,
            // In Pay-in-full the student clears the whole fee at once, so a
            // stored registration-sized "pay now" (a stale default from when
            // the offer was in another mode) is misleading. Blank it so the
            // field falls back to the full-total placeholder; any other
            // stored amount is shown as-is.
            pay_now_amount: (() => {
              const pn = data.offer.pay_now_amount;
              const isFull = String(data.offer.payment_mode || '').toLowerCase() === 'full';
              if (isFull) {
                // Pay-in-full always pays the whole total. course_fees is
                // stored already-discounted, so it IS the amount to pay. Show
                // it outright unless a deliberate smaller amount was set.
                const reg = Number(data.offer.registration_amount || 0);
                const fullTotal = Number(data.offer.course_fees || 0);
                if (pn == null || Number(pn) === reg || Number(pn) === fullTotal) return String(fullTotal);
                return String(pn);
              }
              return pn != null ? String(pn) : '';
            })(),
            full_waiver_applied: !!data.offer.full_waiver_applied,
            fee_installments: [1, 2, 3, 4].map((n) => {
              const r2 = installments.find((x) => Number(x.installment_no) === n);
              return {
                installment_no: n,
                amount: r2?.amount != null ? String(r2.amount) : '',
                due_date: toYmd(r2?.due_date),
              };
            }),
          });
        } else {
          setHadOffer(false);
          const seedProgramId = data.lead?.program_id || '';
          const seedProgram = progs.find((p) => p.id === seedProgramId);
          const fromProgram = defaultsFromProgram(seedProgram);
          setForm({
            program_id: seedProgramId,
            course_fees: fromProgram?.course_fees || '',
            registration_amount: fromProgram?.registration_amount || '',
            // Default Date of Registration to today (local time). Admins
            // almost always configure the offer on the same day the lead
            // registers, so save them a click. They can still change it.
            registration_date: todayYmd(),
            mode_of_training: '',
            payment_mode: fromProgram?.payment_mode || 'installment',
            payment_account_id: defaultAcctId,
            // Default the "pay now" amount to the registration amount; the
            // accounts user can override it.
            pay_now_amount: fromProgram?.registration_amount || '',
            full_waiver_applied: false,
            fee_installments: fromProgram?.fee_installments || blankInstallments(),
          });
        }
      })
      .catch((e) => { if (alive) setError(e?.message || 'Failed to load'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [open, leadId, reloadKey, setForm]);

  // Swapping the course resets the fee plan to the NEW course's catalogue
  // defaults. The Total-fee field is read-only (catalogue-driven), so the
  // course's price, registration and installment amounts must all follow the
  // selected course — otherwise the plan would still reflect the old course's
  // fee and never add up. Dates the admin already set are kept per slot.
  const onChangeProgram = (newProgramId) => {
    const p = programs.find((x) => x.id === newProgramId);
    const d = defaultsFromProgram(p);
    setForm((f) => {
      const newInstallments = (d?.fee_installments || blankInstallments()).map((r, i) => ({
        ...r,
        // Preserve a due-date the admin already picked for this slot.
        due_date: f.fee_installments?.[i]?.due_date || r.due_date,
      }));
      return {
        ...f,
        program_id: newProgramId,
        course_fees: d?.course_fees || '',
        registration_amount: d?.registration_amount || '',
        registration_date: f.registration_date || todayYmd(),
        mode_of_training: f.mode_of_training || '',
        // Payment mode is treated as "user has chosen" once they've
        // touched any value in the form — preserve it across swaps so
        // we don't bounce them between Full / Installment.
        payment_mode: f.payment_mode || d?.payment_mode || 'installment',
        fee_installments: newInstallments,
      };
    });
  };

  // Live tally for the math indicator at the bottom.
  // `cfGross` is the course_fees field: the TOTAL the student pays, and the
  // registration amount is a SLICE OF IT (paid upfront), not an extra charge
  // on top. For EMI/part the discount applies to the WHOLE course fee; for
  // Pay-in-full it applies to (course fee − ₹5,000 full-payment waiver).
  const discountPct = discount ? Number(discount.discount_percent || 0) : 0;
  const cfGross = Number(form?.course_fees || 0);
  const reg = Number(form?.registration_amount || 0);
  const isFull = form?.payment_mode === 'full';
  // Both EMI and part payment carry a dated split grid.
  const isSplit = form?.payment_mode === 'installment' || form?.payment_mode === 'part_payment';
  const isPart = form?.payment_mode === 'part_payment';
  // "Part payment on full": a split offer that keeps the full-payment price.
  // Only meaningful in a split mode; the checkbox is ignored in full mode.
  const fullWaiverOnSplit = isSplit && !!form?.full_waiver_applied;
  // The ₹5,000 full-payment waiver applies in Pay-in-full, OR in a split mode
  // when the "part payment on full" option is on.
  const waiverApplies = isFull || fullWaiverOnSplit;
  // Online mode of training: a flat ₹10,000 off the course fee, before discount.
  const isOnline = String(form?.mode_of_training || '').toLowerCase() === 'online';
  // `cf` = what the student pays after the flat cuts and the discount, for the
  // current mode. See lib/feeMath.
  const { onlineCut, waiverCut, payable: cf } = computeFee({
    courseFees: cfGross, discountPct, online: isOnline, fullWaiver: waiverApplies,
  });
  const maxParts = isPart ? 3 : 4;
  const installSum = useMemo(() => (
    (form?.fee_installments || []).slice(0, maxParts).reduce((a, r) => a + Number(r.amount || 0), 0)
  ), [form?.fee_installments, maxParts]);
  const total = reg + installSum;
  const delta = cf - total;
  const sumOk = Math.abs(delta) < 0.01;

  const distributeEvenly = () => {
    if (!cf) return;
    const n = maxParts;
    const remaining = Math.max(0, cf - reg);
    const per = Math.round((remaining / n) * 100) / 100;
    const residual = Math.round((remaining - per * n) * 100) / 100;
    setForm((f) => ({
      ...f,
      // Spread across the first `n` rows; clear any beyond (part_payment=3).
      fee_installments: f.fee_installments.map((r, i) => ({
        ...r,
        amount: i >= n ? '' : String(i === 0 ? (per + residual).toFixed(2) : per.toFixed(2)),
        due_date: i >= n ? '' : r.due_date,
      })),
    }));
  };

  const setKey = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  // Money fields: never allow a negative value. Clamp on change and block the
  // keystrokes a `type=number` input would otherwise accept (-, e, +).
  const setNum = (k) => (e) => {
    let v = e.target.value;
    if (v !== '' && Number(v) < 0) v = '0';
    setForm((f) => ({ ...f, [k]: v }));
  };
  const noNeg = (e) => { if (e.key === '-' || e.key === 'e' || e.key === '+') e.preventDefault(); };
  const setMode = (e) => {
    const next = e.target.value;
    // Don't wipe the installments grid when flipping to Full — the user
    // might be exploring options and going back to Installment shouldn't
    // make them retype everything. The save handler already drops them
    // server-side when payment_mode='full', so keeping them in local
    // state is purely an undo-friendly UX choice.
    setForm((f) => {
      const patch = { ...f, payment_mode: next };
      // In Pay-in-full the student clears the whole fee at once, so the
      // "pay now" is the WHOLE discounted total (`cf`). Populate it outright
      // unless the user had already set a deliberate different amount.
      if (next === 'full') {
        const reg = Number(f.registration_amount || 0);
        const fullTotal = cf; // discounted total computed in the render body
        const pn = f.pay_now_amount;
        const deliberate = pn !== '' && pn != null && Number(pn) !== reg && Number(pn) !== fullTotal;
        if (!deliberate) patch.pay_now_amount = String(fullTotal);
      }
      return patch;
    });
  };
  const setInst = (idx, key) => (e) => {
    let v = e.target.value;
    // No negative installment amounts.
    if (key === 'amount' && v !== '' && Number(v) < 0) v = '0';
    setForm((f) => ({
      ...f,
      fee_installments: f.fee_installments.map((r, i) => {
        if (i !== idx) return r;
        const next = { ...r, [key]: v };
        // Clearing the amount also clears any stale due_date so we don't
        // post an orphan date the admin can't see (the date input below
        // is disabled when amount is empty). Mirrors the BE rule: a row
        // has no meaning without an amount.
        if (key === 'amount' && (v === '' || Number(v) === 0)) next.due_date = '';
        return next;
      }),
    }));
  };

  const save = async () => {
    setError('');
    if (!form.program_id) { setError('Pick a course first.'); return; }
    if (!form.course_fees) { setError('Total fee is required.'); return; }
    // Registration is only collected in split modes (it's the up-front slice);
    // in Pay-in-full there is no separate registration, so this guard is
    // split-only.
    if (isSplit && reg > cf) { setError('Registration cannot be more than the total fee.'); return; }
    if (isSplit) {
      // Only the parts on screen: EMI's 4th row is hidden in part payment.
      const slots = form.fee_installments.slice(0, maxParts)
        .filter((r) => Number(r.amount || 0) > 0);
      const word = isPart ? 'part' : 'installment';
      if (!slots.length) { setError(`Add at least one ${word}.`); return; }
      if (slots.length > maxParts) { setError(`${isPart ? 'Part payment' : 'EMI'} allows at most ${maxParts} ${word}s.`); return; }
      if (slots.some((r) => !r.due_date)) {
        setError(`Set a due date for every ${word} with an amount.`);
        return;
      }
      if (!sumOk) {
        setError(`Registration + ${word}s (${total.toFixed(2)}) must equal the total fee (${cf.toFixed(2)}).`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        program_id: form.program_id,
        // Save the DISCOUNTED total (course_fees is "what the student pays").
        // cf already has the approved discount applied.
        course_fees: cf,
        registration_amount: Number(form.registration_amount || 0),
        registration_date: form.registration_date || null,
        mode_of_training: form.mode_of_training || null,
        payment_mode: form.payment_mode,
        payment_account_id: form.payment_account_id || null,
        // Up-front amount:
        //  • full        → the whole discounted total (one payment).
        //  • part / EMI  → the registration amount (the splits below cover the
        //                  rest). There is no separate "pay now" field in these
        //                  modes, so registration IS the up-front figure.
        pay_now_amount: form.payment_mode === 'full'
          ? cf
          : Number(form.registration_amount || 0),
        // Record the "part payment on full" intent (only ever true in a split
        // mode where the waiver was toggled on).
        full_waiver_applied: fullWaiverOnSplit,
        // Lets the server refuse if the approved % changed while this was open.
        expected_discount_percent: discountPct,
        fee_installments: isSplit
          ? form.fee_installments
              .slice(0, maxParts)
              .filter((r) => Number(r.amount || 0) > 0)
              .map((r) => ({
                installment_no: Number(r.installment_no),
                amount: Number(r.amount),
                due_date: r.due_date,
              }))
          : null,
      };
      await leadFeeOffersApi.upsert(leadId, payload);
      onSaved?.();
      onClose?.();
    } catch (e) {
      setError(e?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            {hadOffer ? 'Reconfigure Fee Offer' : 'Configure Fee Offer'}
          </Typography>
          <Typography variant="caption" sx={{ color: '#64748b' }}>
            Customise the fees for this lead. Saves to a per-lead row; the program defaults stay untouched.
          </Typography>
        </Box>
        <IconButton onClick={onClose} size="small"><CloseIcon /></IconButton>
      </DialogTitle>

      <DialogContent>
        {loading || !form ? (
          <Box sx={{ p: 4, display: 'flex', justifyContent: 'center' }}><CircularProgress size={24} /></Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            {/* Approved discount for this lead. The counsellor set it at
                conversion; only an APPROVED discount reaches Accounts (backend
                gates it). N/A when there's no approved discount. */}
            <Box sx={{
              display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1, borderRadius: 1,
              background: discount ? '#ecfdf5' : '#f8fafc',
              border: `1px solid ${discount ? '#a7f3d0' : '#e5e7eb'}`,
            }}>
              <Typography sx={{ fontSize: 12, fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                Approved Discount
              </Typography>
              {discount ? (
                <Chip size="small" color="success" label={`${Number(discount.discount_percent)}%`} sx={{ fontWeight: 700 }} />
              ) : (
                <Chip size="small" variant="outlined" label="N/A" sx={{ color: '#94a3b8', borderColor: '#cbd5e1' }} />
              )}
              {discount?.approved_by_name && (
                <Typography sx={{ fontSize: 12, color: '#64748b' }}>
                  · approved by {discount.approved_by_name}
                </Typography>
              )}
              {discount && !pendingChange && canRequestDiscountChange() && (
                <Button size="small" onClick={() => setChangingDiscount(true)} sx={{ ml: 'auto', textTransform: 'none' }}>
                  Request change
                </Button>
              )}
            </Box>
            {pendingChange && (
              <Alert severity="info">
                Change to {Number(pendingChange.requested_percent)}% is waiting for branch manager or super admin
                approval (requested by {pendingChange.requested_by_name || 'staff'}). {discountPct}% stays active until then.
              </Alert>
            )}
            {needsResave && (
              <Alert severity="warning">
                Discount changed: review and save the offer again. The admission link is blocked until you do.
              </Alert>
            )}

            {/* Course + base figures. Four fields on one row at md+;
                wraps to 2x2 on smaller widths automatically. */}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
              <TextField
                size="small" select label="Course *" value={form.program_id}
                onChange={(e) => onChangeProgram(e.target.value)}
                helperText="Changing the course resets the fee plan to its defaults."
              >
                <MenuItem value=""><em>Select course</em></MenuItem>
                {programs.map((p) => (
                  <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
                ))}
              </TextField>
              <TextField
                size="small" label="Total fee (incl. registration)" type="number"
                // Read-only: the total fee comes from the course catalogue, not
                // hand-entry. Letting counsellors/accounts type it here would
                // bypass discount governance (they could just lower the number).
                // To change the base fee, edit the course; to lower it for a
                // lead, use an approved discount (or a mid-admission reduction).
                value={form.course_fees}
                slotProps={{ input: { readOnly: true }, htmlInput: { min: 0, step: 'any' } }}
                // The field holds the TOTAL (course fee + registration) before
                // discount. The helper spells out the split and, when a
                // discount is approved, the discounted total that gets saved.
                helperText={
                  cfGross > 0
                    ? (() => {
                        const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
                        const cuts = [];
                        if (onlineCut) cuts.push(`${inr(onlineCut)} online`);
                        if (waiverCut) cuts.push(`${inr(waiverCut)} full-payment`);
                        const cutStr = cuts.length ? ` − ${cuts.join(' − ')}` : '';
                        const discStr = discountPct > 0 ? ` − ${discountPct}%` : '';
                        const tail = isFull ? '' : ` (incl. ${inr(reg)} registration upfront)`;
                        return `Course fee ${inr(cfGross)}${cutStr}${discStr} → pays ${inr(cf)}${tail}`;
                      })()
                    : 'Course fee (registration included)'
                }
              />
              {/* Mode of Training: gets pre-filled and locked on the
                  student's admission form once saved. Optional here so
                  legacy offers don't force the manager to pick on every
                  re-save, but encouraged via the helper text. */}
              <TextField
                size="small" select label="Mode of Training"
                value={form.mode_of_training || ''} onChange={setKey('mode_of_training')}
                helperText="Locked on the student's form."
              >
                <MenuItem value=""><em>Select</em></MenuItem>
                {TRAINING_MODES.map((m) => (
                  <MenuItem key={m} value={m}>{m}</MenuItem>
                ))}
              </TextField>
              <TextField
                size="small" select label="Mode of Payment *"
                value={form.payment_mode} onChange={setMode}
              >
                <MenuItem value="full">Pay in full</MenuItem>
                <MenuItem value="part_payment">Part payment</MenuItem>
                <MenuItem value="installment">EMI</MenuItem>
              </TextField>
            </Box>

            {/* Registration row.
                In Pay-in-full the student settles the whole fee in one payment,
                so a separate "Registration Amount" field is misleading (it looks
                like an extra charge on top of the total). Hide the amount field
                in full mode and keep only the registration date; show both for
                part-payment / EMI, where the registration genuinely is the
                separate first instalment. */}
            <Box sx={{
              border: '1px solid #e5e7eb', borderRadius: 1, p: 2,
              background: '#fafafa',
              display: 'grid',
              gridTemplateColumns: form.payment_mode === 'full' ? '160px 1fr' : '160px 1fr 200px 1fr',
              gap: 2, alignItems: 'center',
            }}>
              {form.payment_mode !== 'full' && (
                <>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>
                    Registration Amount
                  </Typography>
                  <TextField
                    size="small" type="number" fullWidth
                    value={form.registration_amount} onChange={setNum('registration_amount')} onKeyDown={noNeg}
                    inputProps={{ min: 0, step: 'any' }}
                    helperText="Paid upfront; the rest is split into the parts/EMIs below."
                  />
                </>
              )}
              <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>
                Date of Registration
              </Typography>
              <TextField
                size="small" type="date" fullWidth
                value={form.registration_date} onChange={setKey('registration_date')}
                InputLabelProps={{ shrink: true }}
              />
            </Box>

            {/* Part payment on full: let the student split the fee but still get
                the full-payment price (course fee − ₹5,000 waiver). Only in a
                split mode (part/EMI); ignored in Pay-in-full. */}
            {isSplit && (
              <Box sx={{
                display: 'flex', alignItems: 'flex-start', gap: 1,
                border: '1px solid #e5e7eb', borderRadius: 1, p: 1.5,
                background: fullWaiverOnSplit ? '#ecfdf5' : '#fafafa',
              }}>
                <input
                  type="checkbox"
                  id="full-waiver-on-split"
                  checked={fullWaiverOnSplit}
                  onChange={(e) => setForm((f) => ({ ...f, full_waiver_applied: e.target.checked }))}
                  style={{ marginTop: 3, cursor: 'pointer' }}
                />
                <Box component="label" htmlFor="full-waiver-on-split" sx={{ cursor: 'pointer' }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>
                    Part payment on full price (apply ₹{FULL_PAYMENT_WAIVER.toLocaleString('en-IN')} full-payment waiver)
                  </Typography>
                  <Typography sx={{ fontSize: 11.5, color: '#64748b' }}>
                    The student splits the fee into parts/EMIs but still gets the pay-in-full price
                    (course fee − ₹{FULL_PAYMENT_WAIVER.toLocaleString('en-IN')}). Turn off to charge the full course fee across the parts.
                  </Typography>
                </Box>
              </Box>
            )}

            {/* Payment instructions — how much the student must pay now and
                which bank/UPI to pay into. Saved with the offer and shown on
                the student's form / recorded against their payment. */}
            <Box sx={{
              border: '1px solid #e5e7eb', borderRadius: 1, p: 2, background: '#fafafa',
              display: 'grid', gridTemplateColumns: '160px 1fr', gap: 2, alignItems: 'start',
            }}>
              {/* "Amount to Pay" only makes sense in Pay-in-full, where it's the
                  whole fee (locked). In Part-payment / EMI the up-front money IS
                  the registration amount above, and the rest is the splits grid
                  below — a separate "Amount to Pay Now" here just duplicates /
                  contradicts those, so it's hidden. */}
              {form.payment_mode === 'full' && (
                <>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#374151', pt: 1 }}>
                    Amount to Pay (full)
                  </Typography>
                  <TextField
                    size="small" type="number" fullWidth
                    // Pay-in-full: fixed to the whole discounted total.
                    value={cf || ''}
                    disabled
                    inputProps={{ min: 0, max: cf || undefined, step: 'any' }}
                    placeholder={String(cf || '')}
                    helperText={`Pay-in-full gets a ₹${FULL_PAYMENT_WAIVER.toLocaleString('en-IN')} waiver (course fee − ₹${FULL_PAYMENT_WAIVER.toLocaleString('en-IN')}${discountPct > 0 ? `, then −${discountPct}%` : ''}) — fixed at ₹${(cf || 0).toLocaleString('en-IN')}.`}
                  />
                </>
              )}

              <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#374151', pt: 1 }}>
                Pay into Account
              </Typography>
              {accounts.length > 0 ? (
                <Box>
                  <TextField
                    size="small" select fullWidth
                    value={form.payment_account_id || ''}
                    onChange={setKey('payment_account_id')}
                    helperText="Shown on the student's form & recorded against their payment."
                  >
                    <MenuItem value=""><em>None — show all primary accounts</em></MenuItem>
                    {accounts.map((a) => (
                      <MenuItem key={a.id} value={a.id}>{acctLabel(a)}</MenuItem>
                    ))}
                  </TextField>
                  {/* Full details of the selected account so it's clear
                      exactly what the student will see / pay into. */}
                  <PaymentAccountDetails account={accounts.find((a) => a.id === form.payment_account_id)} />
                </Box>
              ) : acctsError ? (
                <Alert severity="error" sx={{ py: 0 }}>
                  Couldn’t load payment accounts ({acctsError}). Try reopening; if it persists, contact an admin.
                </Alert>
              ) : (
                <Alert severity="warning" sx={{ py: 0 }}>
                  No active payment accounts. Add one under Settings → Payment Accounts.
                </Alert>
              )}
            </Box>

            {/* Installments — only when payment_mode='installment' */}
            {isSplit && (
              <Box sx={{ border: '1px solid #e5e7eb', borderRadius: 1, overflow: 'hidden' }}>
                <Box sx={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  px: 2, py: 1, background: '#f8fafc', borderBottom: '1px solid #e5e7eb',
                }}>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                    {isPart ? 'Payment parts' : 'Fees Payment Breakup'}
                  </Typography>
                  <Tooltip title={`Split the balance (total − registration) evenly across ${maxParts} ${isPart ? 'parts' : 'installments'}`}>
                    <span>
                      <Button
                        size="small"
                        startIcon={<AutoFixHighIcon fontSize="small" />}
                        onClick={distributeEvenly}
                        disabled={!cf}
                        sx={{ textTransform: 'none', color: 'var(--primary)' }}
                      >
                        Distribute evenly
                      </Button>
                    </span>
                  </Tooltip>
                </Box>
                <Box sx={{ overflowX: 'auto' }}>
                  <Box component="table" sx={{
                    width: '100%', borderCollapse: 'separate', borderSpacing: 0,
                    fontSize: 13,
                    '& th': { textAlign: 'left', padding: '8px 12px', fontWeight: 600, color: '#475569', borderBottom: '1px solid #e5e7eb' },
                    '& td': { padding: '8px 12px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle' },
                    '& tr:last-of-type td': { borderBottom: 'none' },
                  }}>
                    <thead>
                      <tr>
                        <th style={{ width: 130 }} />
                        {(isPart
                          ? ['Part 1', 'Part 2', 'Part 3']
                          : ['1st Installment', '2nd Installment', '3rd Installment', '4th Installment']
                        ).map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ fontWeight: 600, color: '#374151' }}>Fees Payment Breakup</td>
                        {form.fee_installments.slice(0, maxParts).map((r, idx) => (
                          <td key={`amt-${r.installment_no}`}>
                            <TextField
                              size="small" type="number" fullWidth placeholder="Amount"
                              value={r.amount} onChange={setInst(idx, 'amount')} onKeyDown={noNeg}
                              inputProps={{ min: 0, step: 'any' }}
                            />
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600, color: '#374151' }}>Date of Installments</td>
                        {form.fee_installments.slice(0, maxParts).map((r, idx) => {
                          // Date is gated on amount: no amount = no due
                          // date. Mirrors the validation in save() which
                          // only requires due_date when amount > 0.
                          const hasAmount = r.amount !== '' && Number(r.amount) > 0;
                          return (
                            <td key={`date-${r.installment_no}`}>
                              <TextField
                                size="small" type="date" fullWidth
                                value={r.due_date} onChange={setInst(idx, 'due_date')}
                                disabled={!hasAmount}
                                helperText={!hasAmount ? 'Enter amount first' : ''}
                                slotProps={{
                                  inputLabel: { shrink: true },
                                  formHelperText: { sx: { fontSize: 10, ml: 0 } },
                                }}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </Box>
                </Box>
              </Box>
            )}

            {/* Live math tally */}
            {isSplit && (
              <Box sx={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                fontSize: 12, color: '#475569',
              }}>
                <span>
                  Registration + {isPart ? 'Parts' : 'Installments'} = <strong>{total.toFixed(2)}</strong>
                  {cf > 0 && <> / Total fee <strong>{cf.toFixed(2)}</strong></>}
                </span>
                {cf > 0 && (
                  <span style={{ color: sumOk ? '#16a34a' : '#dc2626', fontWeight: 600 }}>
                    {sumOk ? '✓ Matches total fee' : delta > 0 ? `Short by ${delta.toFixed(2)}` : `Over by ${Math.abs(delta).toFixed(2)}`}
                  </span>
                )}
              </Box>
            )}

            {error && <Alert severity="error">{error}</Alert>}

            <Divider />
          </Box>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button
          variant="contained"
          onClick={save}
          disabled={saving || loading || !form}
          sx={{ background: 'var(--primary)', '&:hover': { background: 'var(--primary-dark)' } }}
        >
          {saving ? 'Saving…' : (hadOffer ? 'Save changes' : 'Save offer')}
        </Button>
      </DialogActions>
      {changingDiscount && (
        <RequestDiscountChangeDialog
          leadId={leadId}
          currentPercent={discountPct}
          courseFees={cfGross}
          onClose={() => setChangingDiscount(false)}
          onDone={() => { setChangingDiscount(false); setReloadKey((k) => k + 1); }}
        />
      )}
    </Dialog>
  );
}
