// Per-admission detail page — read view + receipt management.
//
// Sections:
//   1. Header with name, status, primary actions (Edit / Verify & Approve).
//   2. KPI strip: total / paid / pending.
//   3. Photo + identity + address + counsellor/manager/source.
//   4. Education table.
//   5. Fee schedule: per-installment row with paid status + receipt link.
//      Registration shown above the installment table when present.
//   6. Receipts table with public share-link + view buttons.
//
// Receipts can be tagged to a specific installment slot OR the one-time
// registration amount OR generic Misc. The AddReceiptDialog reads the
// schedule + existing receipts so it can pre-fill amounts and gate
// already-paid slots.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ask } from '../../lib/ask';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button, TextField, MenuItem, Select, FormControl, CircularProgress, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton, Tooltip,
  Chip, Snackbar, RadioGroup, FormControlLabel, Radio, InputLabel,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import DownloadIcon from '@mui/icons-material/Download';
import SchoolIcon from '@mui/icons-material/School';
import { admissionsApi, uploadsApi, paymentAccountsApi, publicReceiptsApi } from '../../lib/endpoints';
import { buildReceiptHtml, receiptFileName } from '../../lib/receiptTemplate';
import { downloadHtmlAsPdf } from '../../lib/htmlToPdf';
import { fullName, fmtDate, fmtMoney } from './utils';
import { isRole, ROLES } from '../../lib/rbac';
import StatusPill from './StatusPill';
import VerifyAdmissionDialog from '../../components/VerifyAdmissionDialog/VerifyAdmissionDialog';
import './Accounts.css';

// Assemble a copy-paste-friendly login message from the credentials the
// confirm-course response returns (for Accounts to WhatsApp/share).
// Block the keystrokes a type=number input would otherwise accept to make a
// money/amount value negative. Pair with a clamp-on-change in the handler.
const noNeg = (e) => { if (e.key === '-' || e.key === 'e' || e.key === '+') e.preventDefault(); };
const clampNonNeg = (v) => (v !== '' && Number(v) < 0 ? '0' : v);

const credentialMessage = (c) => [
  'Your student portal login:',
  `Portal: ${window.location.origin}/student/login`,
  `Institute code: ${c.tenant_slug}`,
  `Email: ${c.email}`,
  `Temporary password: ${c.temp_password}`,
  'Please change your password after logging in.',
].join('\n');

const AdmissionDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  // Who may see real amounts. Everyone else gets the registration figures
  // only — the server already nulls the rest (stripAdmissionMoney), this just
  // avoids rendering tiles and tables full of em-dashes.
  const canSeeMoney = isRole(ROLES.SUPER_ADMIN, ROLES.ACCOUNT_MANAGER);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receiptOpen, setReceiptOpen] = useState(null); // null | {kind, installment_no?, suggestedAmount?}
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [reduceOpen, setReduceOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmResult, setConfirmResult] = useState(null); // { student, credentials }

  const reload = useCallback(() => {
    setLoading(true);
    return admissionsApi.get(id)
      .then((r) => setData(r?.data || null))
      .catch((e) => setError(e?.message || 'Failed to load admission'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { (async () => { await reload(); })(); }, [reload]);

  // Photo signed URL — fetched once per photo_r2_key. Best-effort.
  useEffect(() => {
    if (!data?.photo_r2_key) { setPhotoUrl(null); return undefined; }
    let alive = true;
    uploadsApi.signedUrl(data.photo_r2_key)
      .then((r) => { if (alive) setPhotoUrl(r?.data?.url || null); })
      .catch(() => { /* placeholder stays */ });
    return () => { alive = false; };
  }, [data?.photo_r2_key]);

  // Index receipts by what they paid for, so the schedule row can show
  // "Paid" vs "Pending" and the AddReceipt dialog can grey out slots
  // that are already covered.
  const paidIndex = useMemo(() => {
    const idx = { registration: null, installments: {} };
    for (const r of data?.receipts || []) {
      if (r.receipt_kind === 'registration') idx.registration = r;
      else if (r.receipt_kind === 'installment' && r.installment_no != null) {
        idx.installments[r.installment_no] = r;
      }
    }
    return idx;
  }, [data?.receipts]);

  const installments = useMemo(() => Array.isArray(data?.fee_schedule) ? data.fee_schedule : [], [data]);
  const offerRegistration = useMemo(() => {
    // Prefer the server-supplied `registration_amount` (sourced from the
    // per-lead fee offer). Fall back to the legacy total − Σ installments
    // synthesis when the BE hasn't surfaced one (very old admissions).
    if (data?.registration_amount != null) {
      const n = Number(data.registration_amount);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    if (!installments.length) return null;
    const total = Number(data?.total_fees || 0);
    const sumInst = installments.reduce((s, r) => s + Number(r.amount || 0), 0);
    const reg = total - sumInst;
    return reg > 0.01 ? reg : null;
  }, [installments, data]);

  // Full-mode admissions still have something to capture: total_fees
  // minus whatever the offer's registration_amount carved out. We
  // surface this as a single "Course Fees" row so accounts can tag a
  // receipt to it (receipt_kind='misc'). Empty for installment-mode —
  // the per-slot rows already cover the course amount end-to-end.
  const fullModeCourseBalance = useMemo(() => {
    // Full and Lumpsum both have no installment plan.
    if (!data?.mode_of_payment || data.mode_of_payment === 'installment') return null;
    const total = Number(data?.total_fees || 0);
    if (!Number.isFinite(total) || total <= 0) return null;
    const reg = offerRegistration || 0;
    const balance = total - reg;
    return balance > 0.01 ? balance : null;
  }, [data?.mode_of_payment, data?.total_fees, offerRegistration]);

  const copyReceiptLink = useCallback(async (r) => {
    if (!r?.share_token) {
      setToast({ severity: 'error', text: 'Old receipt — re-create it to mint a share link.' });
      return;
    }
    const url = `${window.location.origin}/r/${r.share_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast({ severity: 'success', text: `Receipt link copied:\n${url}` });
    } catch {
      setToast({ severity: 'info', text: `Copy this link manually:\n${url}` });
    }
  }, []);

  // Download the receipt as a PDF that matches the public /r/:token page
  // exactly — we fetch the SAME public payload and feed the SAME shared
  // template, so print and download can't drift.
  const [downloadingId, setDownloadingId] = useState(null);
  const downloadReceiptPdf = useCallback(async (r) => {
    if (!r?.share_token) {
      setToast({ severity: 'error', text: 'Old receipt — re-create it to mint a downloadable receipt.' });
      return;
    }
    setDownloadingId(r.id);
    try {
      const res = await publicReceiptsApi.lookup(r.share_token);
      const payload = res?.data;
      if (!payload) throw new Error('Receipt not found');
      const html = buildReceiptHtml(payload);
      // Name the file after the student, from the same payload the receipt
      // body is built from — so the filename can never disagree with what is
      // printed on the page.
      await downloadHtmlAsPdf(html, receiptFileName(payload));
    } catch (e) {
      setToast({ severity: 'error', text: e?.message || 'Failed to generate the PDF.' });
    } finally {
      setDownloadingId(null);
    }
  }, []);

  // Confirm the student into their course (post-approval): provisions the LMS
  // portal and returns the student's login credentials (email + temp password)
  // for Accounts to share manually. Shown once (temp password isn't stored).
  const confirmCourse = useCallback(async () => {
    setConfirming(true);
    try {
      const res = await admissionsApi.confirmCourse(id);
      const data = res?.data ?? res;
      setConfirmResult(data);
      setToast({ severity: 'success', text: 'Course confirmed — copy the login details below and share them with the student.' });
      reload();
    } catch (e) {
      setToast({ severity: 'error', text: e?.message || 'Failed to confirm the course.' });
    } finally {
      setConfirming(false);
    }
  }, [id, reload]);

  // Open the student's submitted payment screenshot via a signed URL.
  const viewPaymentProof = useCallback(async () => {
    const key = data?.payment_proof_r2_key;
    if (!key) return;
    try {
      const sr = await uploadsApi.signedUrl(key);
      const u = sr?.data?.url;
      if (u) window.open(u, '_blank', 'noreferrer');
    } catch (e) { setToast({ severity: 'error', text: e?.message || 'Could not open the screenshot.' }); }
  }, [data]);

  const copyText = useCallback(async (text, label = 'Link') => {
    try { await navigator.clipboard.writeText(text); setToast({ severity: 'success', text: `${label} copied.` }); }
    catch { setToast({ severity: 'info', text: text }); }
  }, []);

  // Has the lump-sum Course Fees row been captured? We treat the first
  // 'misc' receipt as the course-balance payment. (No DB enum dedicated
  // to this yet — misc covers it cleanly.) MUST live above the early
  // returns so the hook order stays stable across loading → ready.
  // Also settled when receipts already cover the whole course fee (a Pay
  // in Full student's single payment is receipted as registration).
  const courseBalancePaid = useMemo(
    () => (data?.receipts || []).find((r) => r.receipt_kind === 'misc')
      || (Number(data?.total_fees || 0) > 0 && Number(data?.paid_till_date || 0) >= Number(data.total_fees) - 0.01 ? {} : null),
    [data?.receipts, data?.paid_till_date, data?.total_fees],
  );

  if (loading) return <div className="accounts-page"><div className="accounts-empty"><CircularProgress size={20} /></div></div>;
  if (!data) return <div className="accounts-page"><Alert severity="error">{error || 'Not found'}</Alert></div>;

  const isInstallmentMode = data.mode_of_payment === 'installment' && installments.length > 0;
  // Show the Fee Schedule section whenever there is *something* to
  // track money against — installment slots, a registration line, or
  // the Full-mode course balance. Without this, Full-mode admissions
  // had no surface to tag the registration receipt (the section was
  // hidden entirely).
  // A role without money access sees the schedule ONLY when there is a
  // registration line on it — that single row is their carve-out. The
  // installment slots and the Full-mode course balance are course fees, and
  // the server has already emptied fee_schedule for them anyway.
  const showFeeSchedule = canSeeMoney
    ? (isInstallmentMode || offerRegistration != null || fullModeCourseBalance != null)
    : offerRegistration != null;

  return (
    <div className="accounts-page">
      <div className="accounts-page-head">
        <div>
          <div className="accounts-page-title">{fullName(data)}</div>
          <div className="accounts-page-subtitle">
            <StatusPill status={data.status} />
            {' '}· {data.program_name || '—'}{' '}· Admitted {fmtDate(data.admission_date)}
          </div>
          {/* Uncollected registration balance flag — reminds Accounts to
              collect the remaining registration amount. */}
          {Number(data.registration_due || 0) > 0.01 && (
            <Chip
              size="small"
              label={`Registration balance ₹ ${fmtMoney(data.registration_due)} to collect`}
              sx={{ mt: 1, bgcolor: '#fef9c3', color: '#854d0e', fontWeight: 600, height: 22, fontSize: 11 }}
            />
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="outlined" startIcon={<EditIcon />} onClick={() => navigate(`/accounts/admission/${id}/edit`)} sx={{ textTransform: 'none' }}>
            Edit
          </Button>
          {data.status === 'pending_approval' && (
            <Button
              variant="contained"
              color="success"
              startIcon={<CheckCircleIcon />}
              onClick={() => setVerifyOpen(true)}
              sx={{ textTransform: 'none' }}
            >
              Verify &amp; Approve
            </Button>
          )}
          {/* Course-confirm: available once approved (attending/break/completed).
              Before confirmation → primary "Confirm course". After → a
              "Course confirmed" chip + a subtle "Reissue credentials" action
              (re-confirm is idempotent and mints a fresh temp password so
              Accounts can re-share it if the student lost it). */}
          {['attending', 'on_break', 'completed'].includes(data.status) && (
            data.course_confirmed_at ? (
              <>
                <Chip size="small" color="success" variant="outlined" label="Course confirmed" sx={{ alignSelf: 'center' }} />
                <Button
                  variant="text" size="small" startIcon={<SchoolIcon />}
                  onClick={confirmCourse} disabled={confirming}
                  sx={{ textTransform: 'none', color: '#64748b' }}
                >
                  {confirming ? 'Reissuing…' : 'Reissue credentials'}
                </Button>
              </>
            ) : (
              <Button
                variant="contained"
                startIcon={<SchoolIcon />}
                onClick={confirmCourse}
                disabled={confirming}
                sx={{ textTransform: 'none', bgcolor: 'var(--primary)', '&:hover': { bgcolor: 'var(--primary-dark)' } }}
              >
                {confirming ? 'Confirming…' : 'Confirm course'}
              </Button>
            )
          )}
        </div>
      </div>

      {/* Credentials callout — shown ONCE right after confirming so Accounts
          can copy + share the student's login details manually (WhatsApp/call).
          The temp password isn't stored in plaintext, so it can't be shown
          again — re-confirm to reissue a fresh one. */}
      {confirmResult?.credentials && (
        <Alert severity="success" sx={{ mt: 2 }} action={
          <Button size="small" onClick={() => copyText(credentialMessage(confirmResult.credentials), 'Login details')} sx={{ textTransform: 'none' }}>
            Copy details
          </Button>
        }>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Student portal ready — share these login details:</div>
          <div style={{ fontFamily: 'monospace', fontSize: 13, lineHeight: 1.7 }}>
            Portal: {window.location.origin}/student/login<br />
            Institute code: <b>{confirmResult.credentials.tenant_slug}</b><br />
            Email: <b>{confirmResult.credentials.email}</b><br />
            Temp password: <b>{confirmResult.credentials.temp_password}</b>
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 6 }}>
            Won’t be shown again — copy it now. The student can change their password after logging in.
          </div>
          {/* Whether the welcome email actually went out. Email is best-effort
              (it must never block course-confirm), so staff need to know
              explicitly when it failed — otherwise they assume the student was
              told and nobody follows up. */}
          <div style={{ fontSize: 12, marginTop: 8, fontWeight: 600 }}>
            {confirmResult.welcome_emailed
              ? <span style={{ color: '#047857' }}>✓ Welcome email with these details sent to {confirmResult.credentials.email}</span>
              : <span style={{ color: '#b45309' }}>⚠ Welcome email could not be sent — share these details with the student yourself.</span>}
          </div>
        </Alert>
      )}

      {/* Course-fee tiles. Hidden from roles that may not see amounts — the
          server nulls these fields for them (admissions/service.stripAdmissionMoney),
          so the tiles would render three em-dashes. The registration balance
          chip above stays: that one figure IS theirs. */}
      {canSeeMoney && (
      <div className="accounts-kpi-row">
        <div className="accounts-kpi-card" style={{ '--kpi-accent': '#4f46e5' }}>
          <div className="accounts-kpi-label">Total Fees</div>
          <div className="accounts-kpi-value">₹ {fmtMoney(data.total_fees)}</div>
        </div>
        <div className="accounts-kpi-card" style={{ '--kpi-accent': '#10b981' }}>
          <div className="accounts-kpi-label">Paid Till Date</div>
          <div className="accounts-kpi-value">₹ {fmtMoney(data.paid_till_date)}</div>
        </div>
        <div className="accounts-kpi-card" style={{ '--kpi-accent': '#f59e0b' }}>
          <div className="accounts-kpi-label">Pending</div>
          <div className="accounts-kpi-value">₹ {fmtMoney(data.pending_fees)}</div>
        </div>
      </div>
      )}

      {/* Pending fee-reduction banner — a reduction request is awaiting a
          manager's decision; no money has moved yet. */}
      {canSeeMoney && data.pending_fee_reduction && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Fee reduction of <b>₹ {fmtMoney(data.pending_fee_reduction.reduction_amount)}</b>
          {' '}requested{data.pending_fee_reduction.requested_by_name ? ` by ${data.pending_fee_reduction.requested_by_name}` : ''}
          {' '}— new total would be <b>₹ {fmtMoney(data.pending_fee_reduction.new_total_fees)}</b>.
          {' '}<b>Awaiting manager approval.</b>
          {data.pending_fee_reduction.reason ? ` Reason: ${data.pending_fee_reduction.reason}` : ''}
        </Alert>
      )}

      {/* Identity card — photo on the left, KV grid on the right. */}
      <div className="accounts-table-card" style={{ marginBottom: 16, padding: 16 }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={fullName(data)}
              style={{ width: 120, height: 120, borderRadius: 8, objectFit: 'contain', background: '#f1f5f9', border: '1px solid #e5e7eb', flexShrink: 0 }}
            />
          ) : data.photo_r2_key ? (
            <div style={{ width: 120, height: 120, borderRadius: 8, background: '#f1f5f9', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <CircularProgress size={20} />
            </div>
          ) : (
            <div style={{ width: 120, height: 120, borderRadius: 8, background: '#f1f5f9', border: '1px dashed #cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 11, flexShrink: 0 }}>
              No photo
            </div>
          )}
          <div style={{ flex: 1, minWidth: 240, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <KV label="Email" value={data.email} />
            <KV label="WhatsApp" value={data.whatsapp_number} />
            <KV label="Alt Contact" value={data.alternate_contact} />
            <KV label="Mode of Training" value={data.mode_of_training} />
            <KV label="Mode of Payment" value={PLAN_LABELS[data.mode_of_payment] || data.mode_of_payment} />
            <KV label="Center" value={data.center_name} />
            <KV label="Counsellor" value={data.guided_by_counsellor_name} />
            <KV label="Manager" value={data.guided_by_manager_name} />
            <KV label="Source" value={data.source} />
            <KV label="Address" value={data.address} fullSpan />
          </div>
        </div>
      </div>

      {/* Payment the student submitted with the form (registration/pay-now).
          Recorded UNVERIFIED — accounts confirm it at approval. */}
      {(data.payment_amount != null || data.payment_utr || data.payment_proof_r2_key) && (
        <Section title="Payment submitted by student">
          <div className="accounts-table-card" style={{ padding: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'start' }}>
              <KV label="Amount paid" value={data.payment_amount != null ? `₹ ${fmtMoney(data.payment_amount)}` : '—'} />
              <KV label="Method" value={data.payment_method === 'cash_deposit' ? 'Cash deposit' : 'Online transfer'} />
              <KV label="UTR / Reference" value={data.payment_utr || (data.payment_method === 'cash_deposit' ? '— (cash)' : '—')} />
              <KV label="Status" value={data.payment_verified_at ? 'Verified' : 'Awaiting verification'} />
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.04 }}>Payment proof</div>
                {data.payment_proof_r2_key ? (
                  <Button size="small" startIcon={<AttachFileIcon />} onClick={viewPaymentProof} sx={{ textTransform: 'none', mt: 0.25, ml: -0.5 }}>
                    {data.payment_method === 'cash_deposit' ? 'View deposit slip' : 'View screenshot'}
                  </Button>
                ) : <div style={{ fontSize: 13, color: '#111827', marginTop: 2 }}>—</div>}
              </div>
            </div>
          </div>
        </Section>
      )}

      {data.education?.length > 0 && (
        <Section title="Education">
          <table className="accounts-table">
            <thead><tr>
              <th>Examination</th><th>Stream</th><th>College</th>
              <th>Board / University</th><th>Year</th><th>Grade</th>
            </tr></thead>
            <tbody>
              {data.education.map((e) => (
                <tr key={e.id}>
                  <td>{e.examination}</td>
                  <td>{e.stream || '—'}</td>
                  <td>{e.college_name || '—'}</td>
                  <td>{e.board_university || '—'}</td>
                  <td>{e.year_of_passing || '—'}</td>
                  <td>
                    {e.percentage != null && e.percentage !== ''
                      ? `${e.percentage} ${e.grade_unit === 'cgpa' ? 'CGPA' : '%'}`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {/* Fee schedule with per-row paid status. Renders whenever there
          is something to track:
            • Installment-mode → registration (if any) + per-slot rows.
            • Full-mode        → registration (if any) + a single
                                 Course Fees row covering the rest.
          Each row carries a Pending / Paid chip and a Capture CTA. */}
      {showFeeSchedule && (
        <Section
          title="Fee Schedule"
          right={
            <div style={{ display: 'flex', gap: 8 }}>
              {canSeeMoney && (
                <Button onClick={() => setPlanOpen(true)} variant="outlined" sx={{ textTransform: 'none' }}>
                  Change payment plan
                </Button>
              )}
              {canSeeMoney && !data.pending_fee_reduction && (
                <Button onClick={() => setReduceOpen(true)} variant="outlined" color="warning" sx={{ textTransform: 'none' }}>
                  Reduce fees
                </Button>
              )}
              {canSeeMoney && (
                <Button startIcon={<EditIcon />} onClick={() => setScheduleOpen(true)} variant="outlined" sx={{ textTransform: 'none' }}>
                  Edit schedule
                </Button>
              )}
              <Button startIcon={<AddIcon />} onClick={() => setReceiptOpen({ kind: 'misc' })} variant="outlined" sx={{ textTransform: 'none' }}>
                Add receipt
              </Button>
            </div>
          }
        >
          <table className="accounts-table">
            <thead><tr>
              <th>Slot</th>
              <th>Due Date</th>
              <th style={{ textAlign: 'right' }}>Amount</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr></thead>
            <tbody>
              {/* Registration row — with a PAID/DUE split so a partial reg
                  payment (e.g. reg 5000, paid 2500 now) shows 2500 still to
                  collect. Uses the backend's registration_paid / _due /
                  _declared_unverified breakdown. */}
              {offerRegistration != null && (() => {
                const regPaid = Number(data.registration_paid || 0);
                const regUnverified = Number(data.registration_declared_unverified || 0);
                const regDue = data.registration_due != null ? Number(data.registration_due) : Math.max(0, offerRegistration - regPaid - regUnverified);
                const settled = regPaid + regUnverified;
                const fullyPaid = regDue <= 0.01;
                return (
                  <tr>
                    <td>
                      <strong>Registration</strong>
                      {(regPaid > 0 || regUnverified > 0) && !fullyPaid && (
                        <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>
                          ₹ {fmtMoney(settled)} {regUnverified > 0 && regPaid === 0 ? 'declared' : 'paid'} · ₹ {fmtMoney(regDue)} due
                        </div>
                      )}
                    </td>
                    <td>—</td>
                    <td style={{ textAlign: 'right' }}>₹ {fmtMoney(offerRegistration)}</td>
                    <td>
                      {fullyPaid ? (
                        <Chip size="small" label="Paid" sx={{ bgcolor: '#dcfce7', color: '#166534', fontWeight: 600, height: 22, fontSize: 11 }} />
                      ) : settled > 0 ? (
                        <Chip size="small" label={regUnverified > 0 && regPaid === 0 ? 'Partial · unverified' : 'Partial'} sx={{ bgcolor: '#fef9c3', color: '#854d0e', fontWeight: 600, height: 22, fontSize: 11 }} />
                      ) : (
                        <Chip size="small" label="Pending" sx={{ bgcolor: '#fef3c7', color: '#92400e', fontWeight: 600, height: 22, fontSize: 11 }} />
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {!fullyPaid && (
                        <Button
                          size="small"
                          onClick={() => setReceiptOpen({ kind: 'registration', suggestedAmount: regDue > 0 ? regDue : offerRegistration })}
                          sx={{ textTransform: 'none' }}
                        >
                          {settled > 0 ? 'Collect balance' : 'Capture'}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })()}
              {/* Full-mode lump sum row — only when there's no installment
                  schedule. Tagged as misc on receipt creation. */}
              {fullModeCourseBalance != null && installments.length === 0 && (
                <tr>
                  <td>
                    <strong>Course Fees</strong>
                    {canSeeMoney && !courseBalancePaid && (
                      <div style={{ fontSize: 11, color: '#b45309', marginTop: 2 }}>No due date set — use Edit schedule</div>
                    )}
                  </td>
                  <td>—</td>
                  <td style={{ textAlign: 'right' }}>₹ {fmtMoney(fullModeCourseBalance)}</td>
                  <td>
                    {courseBalancePaid ? (
                      <Chip size="small" label="Paid" sx={{ bgcolor: '#dcfce7', color: '#166534', fontWeight: 600, height: 22, fontSize: 11 }} />
                    ) : (
                      <Chip size="small" label="Pending" sx={{ bgcolor: '#fef3c7', color: '#92400e', fontWeight: 600, height: 22, fontSize: 11 }} />
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {!courseBalancePaid && (
                      <Button
                        size="small"
                        onClick={() => setReceiptOpen({ kind: 'misc', suggestedAmount: fullModeCourseBalance })}
                        sx={{ textTransform: 'none' }}
                      >
                        Capture
                      </Button>
                    )}
                  </td>
                </tr>
              )}
              {installments.map((s) => {
                const paid = paidIndex.installments[s.installment_no];
                return (
                  <tr key={s.id || s.installment_no}>
                    <td>{data.mode_of_payment && data.mode_of_payment !== 'installment'
                      ? (installments.length === 1 ? 'Balance (lump sum)' : `Balance part ${installments.indexOf(s) + 1}`)
                      : `Installment ${s.installment_no}`}</td>
                    <td>{fmtDate(s.due_date)}</td>
                    <td style={{ textAlign: 'right' }}>₹ {fmtMoney(s.amount)}</td>
                    <td>
                      {paid ? (
                        <Chip size="small" label="Paid" sx={{ bgcolor: '#dcfce7', color: '#166534', fontWeight: 600, height: 22, fontSize: 11 }} />
                      ) : (
                        <Chip size="small" label="Pending" sx={{ bgcolor: '#fef3c7', color: '#92400e', fontWeight: 600, height: 22, fontSize: 11 }} />
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {!paid && (
                        <Button
                          size="small"
                          onClick={() => setReceiptOpen({ kind: 'installment', installment_no: s.installment_no, suggestedAmount: s.amount })}
                          sx={{ textTransform: 'none' }}
                        >
                          Capture
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>
      )}

      {/* Receipts. A role without money access still sees the REGISTRATION
          receipts — collecting that amount is their approval, so they need
          the proof it was collected. The server filters the array to
          registration-only for them (stripAdmissionMoney), so this renders
          whatever it is allowed to see; the heading says which. Adding a
          receipt stays with the accounts team.

          The receipt itself — view, download, share link — is deliberately
          NOT reduced. It renders from the public /r/:token payload, which
          carries course fees and the installment schedule, because that is
          the document as issued to the student. A branch manager sharing a
          registration receipt has to be able to share the real thing, so the
          money rules on this page stop at the table. Do not "fix" this by
          stripping the receipt payload: it would change what the student
          receives. */}
      <Section
        title={canSeeMoney ? 'Receipts' : 'Registration receipts'}
        right={canSeeMoney ? (
          <Button startIcon={<AddIcon />} onClick={() => setReceiptOpen({ kind: 'misc' })} variant="outlined" sx={{ textTransform: 'none' }}>
            Add receipt
          </Button>
        ) : null}
      >
        {(!data.receipts || data.receipts.length === 0) ? (
          <div className="accounts-empty">
            {canSeeMoney ? 'No receipts yet.' : 'No registration receipt yet.'}
          </div>
        ) : (
          <table className="accounts-table">
            <thead><tr>
              <th>Receipt No.</th><th>Date</th><th>For</th><th>Mode</th>
              <th style={{ textAlign: 'right' }}>Amount</th><th>Notes</th><th aria-label="actions" />
            </tr></thead>
            <tbody>
              {data.receipts.map((r) => (
                <tr key={r.id}>
                  <td>{r.receipt_no}</td>
                  <td>{fmtDate(r.receipt_date)}</td>
                  <td>
                    {r.receipt_kind === 'installment' ? `Installment ${r.installment_no}` :
                     r.receipt_kind === 'registration' ? 'Registration' :
                     'Misc'}
                  </td>
                  <td>{r.mode_of_payment}{r.is_old_collection ? ' · Old' : ''}</td>
                  <td style={{ textAlign: 'right' }}>{fmtMoney(r.amount)}</td>
                  <td style={{ fontSize: 12, color: '#6b7280' }}>{r.transaction_details || '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {r.payment_screenshot_r2_key && (
                      <Tooltip title="View payment screenshot">
                        <IconButton
                          size="small"
                          onClick={async () => {
                            try {
                              const sr = await uploadsApi.signedUrl(r.payment_screenshot_r2_key);
                              const u = sr?.data?.url;
                              if (u) window.open(u, '_blank', 'noreferrer');
                            } catch { /* silent — clicking again retries */ }
                          }}
                          sx={{ color: '#475569' }}
                        >
                          <AttachFileIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title="Copy public share link">
                      <span>
                        <IconButton size="small" onClick={() => copyReceiptLink(r)} disabled={!r.share_token} sx={{ color: '#475569' }}>
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    {r.share_token && (
                      <Tooltip title="Open receipt in new tab">
                        <IconButton size="small" component="a" href={`/r/${r.share_token}`} target="_blank" rel="noreferrer" sx={{ color: '#475569' }}>
                          <OpenInNewIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    {r.share_token && (
                      <Tooltip title="Download receipt PDF">
                        <span>
                          <IconButton size="small" onClick={() => downloadReceiptPdf(r)} disabled={downloadingId === r.id} sx={{ color: '#475569' }}>
                            {downloadingId === r.id ? <CircularProgress size={16} /> : <DownloadIcon fontSize="small" />}
                          </IconButton>
                        </span>
                      </Tooltip>
                    )}
                    <Tooltip title="Delete">
                      <IconButton size="small" onClick={async () => {
                        if (!await ask({ title: 'Delete this receipt?', yes: 'Delete', danger: true })) return;
                        await admissionsApi.deleteReceipt(r.id);
                        reload();
                      }} sx={{ color: '#dc2626' }}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <AddReceiptDialog
        open={Boolean(receiptOpen)}
        prefill={receiptOpen || undefined}
        installments={installments}
        offerRegistration={offerRegistration}
        paidIndex={paidIndex}
        lumpSum={Boolean(data.mode_of_payment) && data.mode_of_payment !== 'installment'}
        onClose={() => setReceiptOpen(null)}
        admissionId={id}
        onSaved={() => { setReceiptOpen(null); reload(); }}
      />

      <ChangePlanDialog
        open={planOpen}
        admission={data}
        installments={installments}
        paidIndex={paidIndex}
        registration={offerRegistration || 0}
        onClose={() => setPlanOpen(false)}
        onSaved={() => { setPlanOpen(false); setToast({ severity: 'success', text: 'Payment plan changed.' }); reload(); }}
      />

      <ReduceFeesDialog
        open={reduceOpen}
        admission={data}
        installments={installments}
        paidIndex={paidIndex}
        registration={offerRegistration || 0}
        onClose={() => setReduceOpen(false)}
        onSaved={() => { setReduceOpen(false); setToast({ severity: 'success', text: 'Fee reduction sent for manager approval.' }); reload(); }}
      />

      <EditScheduleDialog
        open={scheduleOpen}
        admissionId={id}
        installments={installments}
        paidIndex={paidIndex}
        totalFees={Number(data.total_fees || 0)}
        registration={offerRegistration || 0}
        suggestBalance={fullModeCourseBalance}
        onClose={() => setScheduleOpen(false)}
        onSaved={() => { setScheduleOpen(false); setToast({ severity: 'success', text: 'Fee schedule saved.' }); reload(); }}
      />

      <VerifyAdmissionDialog
        open={verifyOpen}
        admissionId={id}
        onClose={() => setVerifyOpen(false)}
        onChanged={() => { setVerifyOpen(false); reload(); }}
      />

      <Snackbar
        open={!!toast}
        autoHideDuration={5000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {toast && (
          <Alert severity={toast.severity} sx={{ whiteSpace: 'pre-line', maxWidth: 520 }}>
            {toast.text}
          </Alert>
        )}
      </Snackbar>
    </div>
  );
};

const Section = ({ title, right, children }) => (
  <div style={{ marginBottom: 18 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: 0.04 }}>{title}</div>
      {right}
    </div>
    <div className="accounts-table-card">{children}</div>
  </div>
);

const KV = ({ label, value, fullSpan }) => (
  <div style={fullSpan ? { gridColumn: '1 / -1' } : undefined}>
    <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.04 }}>{label}</div>
    <div style={{ fontSize: 13, color: '#111827', marginTop: 2 }}>{value || '—'}</div>
  </div>
);

const MODES = ['cash', 'online', 'cheque', 'upi', 'card'];

// Switch a student's plan after admission — e.g. from installments to paying
// the rest in full, or in 2–4 lump-sum parts (50% / 50%). Paid installments
// are kept; the unpaid ones are replaced by the new parts, which must add up
// to what's still owed on the schedule. Mirrors changePaymentPlan on the BE.
// Human labels for the stored lowercase payment modes.
const PLAN_LABELS = { full: 'Pay in full', part_payment: 'Part payment', installment: 'EMI' };

const ChangePlanDialog = ({ open, onClose, onSaved, admission, installments, paidIndex, registration }) => {
  const [mode, setMode] = useState('full');
  const [parts, setParts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const keptPaid = installments.filter((s) => paidIndex?.installments?.[s.installment_no]);
  const misc = (admission?.receipts || []).filter((r) => r.receipt_kind === 'misc').reduce((a, r) => a + Number(r.amount || 0), 0);
  const target = Math.round((Number(admission?.total_fees || 0) - Number(registration || 0)
    - keptPaid.reduce((a, s) => a + Number(s.amount || 0), 0) - misc) * 100) / 100;
  const isSplit = mode === 'part_payment' || mode === 'installment';
  const even = (n, prev = []) => {
    const each = Math.floor((target / n) * 100) / 100;
    return Array.from({ length: n }, (_, k) => ({
      amount: String(k === n - 1 ? Math.round((target - each * (n - 1)) * 100) / 100 : each),
      due_date: prev[k]?.due_date || '',
    }));
  };
  useEffect(() => {
    if (!open) return;
    setErr(''); setMode('full');
    setParts(target > 0 ? [{ amount: String(target), due_date: '' }] : []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const pickMode = (m) => { setMode(m); setParts(m === 'full' ? [{ amount: String(target), due_date: parts[0]?.due_date || '' }] : even(2, parts)); };
  const sum = Math.round(parts.reduce((a, p) => a + (Number(p.amount) || 0), 0) * 100) / 100;
  const setPart = (k, key) => (e) => {
    const v = key === 'amount' ? clampNonNeg(e.target.value) : e.target.value;
    setParts((ps) => ps.map((p, j) => (j === k ? { ...p, [key]: v } : p)));
  };
  const save = async () => {
    setErr('');
    if (mode === 'part_payment' && parts.length > 3) { setErr('Part payment allows at most 3 parts.'); return; }
    if (mode === 'installment' && parts.length > 4) { setErr('EMI allows at most 4 installments.'); return; }
    if (parts.some((p) => !p.due_date || !(Number(p.amount) > 0))) { setErr('Every part needs an amount and a due date.'); return; }
    if (Math.abs(sum - target) > 0.01) { setErr(`Parts must add up to ₹ ${fmtMoney(target)}.`); return; }
    setSaving(true);
    try {
      await admissionsApi.changePaymentPlan(admission.id, { mode, parts: parts.map((p) => ({ amount: Number(p.amount), due_date: p.due_date })) });
      onSaved?.();
    } catch (e) { setErr(e?.message || 'Could not change the plan.'); } finally { setSaving(false); }
  };
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Change payment plan</DialogTitle>
      <DialogContent dividers>
        {target <= 0 ? (
          <Alert severity="info">Nothing is left to schedule — the fees are already covered.</Alert>
        ) : (
          <>
            <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 12 }}>
              Current plan: <b>{PLAN_LABELS[admission?.mode_of_payment] || admission?.mode_of_payment || '—'}</b>
              {keptPaid.length ? ` · ${keptPaid.length} paid installment${keptPaid.length > 1 ? 's' : ''} kept` : ''}
              {' '}· Remaining to schedule <b>₹ {fmtMoney(target)}</b>
            </div>
            <RadioGroup row value={mode} onChange={(e) => pickMode(e.target.value)} sx={{ mb: 1 }}>
              <FormControlLabel value="full" control={<Radio size="small" />} label="Pay in full" />
              <FormControlLabel value="part_payment" control={<Radio size="small" />} label="Part payment (up to 3)" />
              <FormControlLabel value="installment" control={<Radio size="small" />} label="EMI (up to 4)" />
            </RadioGroup>
            {isSplit && (
              <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                {(mode === 'part_payment' ? [1, 2, 3] : [2, 3, 4]).map((n) => (
                  <Button key={n} size="small" variant={parts.length === n ? 'contained' : 'outlined'} disableElevation onClick={() => setParts(even(n, parts))} sx={{ textTransform: 'none' }}>
                    {n === 1 ? '1 payment' : n === 2 ? '50% / 50%' : `${n} equal parts`}
                  </Button>
                ))}
              </div>
            )}
            {parts.map((p, k) => (
              <div key={k} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 1fr', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{mode === 'full' ? 'Balance' : `Part ${k + 1}`}</div>
                <TextField size="small" type="number" label="Amount (₹)" value={p.amount} onChange={setPart(k, 'amount')} onKeyDown={noNeg} inputProps={{ min: 0, step: 'any' }} disabled={mode === 'full'} />
                <TextField size="small" type="date" label="Due date" InputLabelProps={{ shrink: true }} inputProps={{ min: today }} value={p.due_date} onChange={setPart(k, 'due_date')} />
              </div>
            ))}
            {isSplit && Math.abs(sum - target) > 0.01 && (
              <Alert severity="warning" sx={{ mt: 1 }}>Parts add up to ₹ {fmtMoney(sum)} — they must add up to ₹ {fmtMoney(target)}.</Alert>
            )}
          </>
        )}
        {err && <Alert severity="error" sx={{ mt: 1.5 }}>{err}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: 'none' }}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving || target <= 0} sx={{ textTransform: 'none' }}>
          {saving ? <CircularProgress size={18} /> : 'Save plan'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// Reduce the REMAINING balance of an active admission (student renegotiated
// their fee). Accounts enters an amount OR a percent of the remaining balance;
// the request ALWAYS goes to a manager for approval. On approval the server
// lowers total_fees and re-splits the remaining schedule evenly (same dates) —
// money already paid is never touched. This dialog only shows a live preview
// and submits the request; it does not change anything itself.
const ReduceFeesDialog = ({ open, onClose, onSaved, admission, installments, paidIndex, registration }) => {
  const [kind, setKind] = useState('amount');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  // Remaining balance = total − registration − paid installments − misc
  // (mirrors the server `remainingToSchedule`).
  const keptPaid = installments.filter((s) => paidIndex?.installments?.[s.installment_no]);
  const misc = (admission?.receipts || []).filter((r) => r.receipt_kind === 'misc').reduce((a, r) => a + Number(r.amount || 0), 0);
  const remaining = Math.round((Number(admission?.total_fees || 0) - Number(registration || 0)
    - keptPaid.reduce((a, s) => a + Number(s.amount || 0), 0) - misc) * 100) / 100;
  // Unpaid schedule slots keep their count & dates; the new remaining re-splits
  // evenly across them (same convention as the server).
  const unpaidCount = Math.max(1, installments.filter((s) => !paidIndex?.installments?.[s.installment_no]).length);

  useEffect(() => {
    if (!open) return;
    setErr(''); setKind('amount'); setValue(''); setReason('');
  }, [open]);

  const v = Number(value);
  const reduction = value === '' || Number.isNaN(v) ? 0
    : (kind === 'percent' ? Math.round(remaining * (v / 100) * 100) / 100 : Math.round(v * 100) / 100);
  const newRemaining = Math.round((remaining - reduction) * 100) / 100;
  const newTotal = Math.round((Number(admission?.total_fees || 0) - reduction) * 100) / 100;
  const perSlot = newRemaining > 0 ? Math.round((newRemaining / unpaidCount) * 100) / 100 : 0;
  const valid = reduction > 0 && reduction <= remaining;

  const save = async () => {
    setErr('');
    if (!(reduction > 0)) { setErr('Enter a reduction greater than zero.'); return; }
    if (reduction > remaining) { setErr(`Reduction cannot exceed the remaining balance (₹ ${fmtMoney(remaining)}).`); return; }
    setSaving(true);
    try {
      await admissionsApi.requestFeeReduction(admission.id, {
        kind, value: v, reason: reason.trim() || undefined,
      });
      onSaved?.();
    } catch (e) { setErr(e?.message || 'Could not request the reduction.'); } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Reduce remaining fees</DialogTitle>
      <DialogContent dividers>
        {remaining <= 0 ? (
          <Alert severity="info">Nothing is left to reduce — the fees are already covered.</Alert>
        ) : (
          <>
            <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 12 }}>
              Registration and any paid installments are kept. Current remaining balance:{' '}
              <b>₹ {fmtMoney(remaining)}</b>{' '}across <b>{unpaidCount}</b> unpaid slot{unpaidCount > 1 ? 's' : ''}.
            </div>
            <RadioGroup row value={kind} onChange={(e) => setKind(e.target.value)} sx={{ mb: 1 }}>
              <FormControlLabel value="amount" control={<Radio size="small" />} label="Amount off (₹)" />
              <FormControlLabel value="percent" control={<Radio size="small" />} label="Percent off (%)" />
            </RadioGroup>
            <TextField
              size="small" fullWidth type="number" sx={{ mb: 1.5 }}
              label={kind === 'percent' ? 'Percent off remaining' : 'Amount off (₹)'}
              value={value}
              onChange={(e) => setValue(clampNonNeg(e.target.value))}
              onKeyDown={noNeg}
              inputProps={{ min: 0, step: 'any', max: kind === 'percent' ? 100 : remaining }}
            />
            <TextField
              size="small" fullWidth multiline minRows={2} sx={{ mb: 1.5 }}
              label="Reason (optional)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span>Reduction</span><b>− ₹ {fmtMoney(reduction)}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span>New remaining balance</span><b>₹ {fmtMoney(newRemaining)}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span>New total fee</span><b>₹ {fmtMoney(newTotal)}</b>
              </div>
              {newRemaining > 0 && (
                <div style={{ color: '#64748b', marginTop: 6 }}>
                  On approval, the {unpaidCount} unpaid slot{unpaidCount > 1 ? 's' : ''} re-split evenly to
                  {' '}≈ ₹ {fmtMoney(perSlot)} each (same due dates).
                </div>
              )}
            </div>
            <Alert severity="info" sx={{ mt: 1.5 }}>This is sent to a manager for approval — no fees change until it&apos;s approved.</Alert>
          </>
        )}
        {err && <Alert severity="error" sx={{ mt: 1.5 }}>{err}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: 'none' }}>Cancel</Button>
        <Button variant="contained" color="warning" onClick={save} disabled={saving || remaining <= 0 || !valid} sx={{ textTransform: 'none' }}>
          {saving ? <CircularProgress size={18} /> : 'Send for approval'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// Edit the admission's payment schedule: due dates + amounts. Used to set
// the remaining-fees due date for Pay in Full students, and to move dates
// on installment plans. Slots that already have a receipt can't be removed.
const toDateInput = (v) => (v ? new Date(v).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '');
const EditScheduleDialog = ({ open, onClose, onSaved, admissionId, installments, paidIndex, totalFees, registration, suggestBalance }) => {
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    setErr('');
    setRows(installments.length
      ? installments.map((s) => ({ installment_no: s.installment_no, due_date: toDateInput(s.due_date), amount: String(Number(s.amount || 0)) }))
      : [{ installment_no: 1, due_date: '', amount: suggestBalance ? String(suggestBalance) : '' }]);
  }, [open, installments, suggestBalance]);

  const sum = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const expected = Math.max(0, totalFees - registration);
  const diff = Math.round((expected - sum) * 100) / 100;
  const setRow = (i, k) => (e) => {
    const v = k === 'amount' ? clampNonNeg(e.target.value) : e.target.value;
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  };
  const addRow = () => setRows((rs) => [...rs, {
    installment_no: Math.max(0, ...rs.map((r) => Number(r.installment_no))) + 1,
    due_date: '', amount: diff > 0 ? String(diff) : '',
  }]);

  const save = async () => {
    setErr('');
    if (rows.some((r) => !r.due_date || !(Number(r.amount) > 0))) {
      setErr('Every payment needs a due date and an amount above zero.');
      return;
    }
    setSaving(true);
    try {
      await admissionsApi.update(admissionId, {
        fee_schedule: rows.map((r) => ({ installment_no: Number(r.installment_no), due_date: r.due_date, amount: Number(r.amount) })),
      });
      onSaved?.();
    } catch (e) {
      setErr(e?.message || 'Could not save the schedule.');
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Edit fee schedule</DialogTitle>
      <DialogContent dividers>
        <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 12 }}>
          Total fee ₹ {fmtMoney(totalFees)}{registration ? ` (incl. registration ₹ ${fmtMoney(registration)})` : ''} · To schedule ₹ {fmtMoney(expected)}
        </div>
        {rows.map((r, i) => {
          const paid = Boolean(paidIndex?.installments?.[r.installment_no]);
          return (
            <div key={r.installment_no} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 1fr 40px', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>#{r.installment_no}{paid ? <div style={{ fontSize: 11, color: '#166534' }}>Paid</div> : null}</div>
              <TextField size="small" type="date" label="Due date" InputLabelProps={{ shrink: true }} value={r.due_date} onChange={setRow(i, 'due_date')} />
              <TextField size="small" type="number" label="Amount (₹)" value={r.amount} onChange={setRow(i, 'amount')} onKeyDown={noNeg} inputProps={{ min: 0, step: 'any' }} />
              <Tooltip title={paid ? 'Has a receipt — cannot remove' : 'Remove'}>
                <span>
                  <IconButton size="small" disabled={paid || rows.length === 1} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} sx={{ color: '#dc2626' }}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </div>
          );
        })}
        <Button size="small" startIcon={<AddIcon />} onClick={addRow} disabled={rows.length >= 20} sx={{ textTransform: 'none' }}>Add payment</Button>
        {Math.abs(diff) > 0.01 && (
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            {diff > 0
              ? `₹ ${fmtMoney(diff)} of the fee is not scheduled yet.`
              : `Scheduled payments are ₹ ${fmtMoney(-diff)} more than the remaining fees.`}
          </Alert>
        )}
        {err && <Alert severity="error" sx={{ mt: 1.5 }}>{err}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: 'none' }}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving} sx={{ textTransform: 'none' }}>
          {saving ? <CircularProgress size={18} /> : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const AddReceiptDialog = ({ open, onClose, admissionId, onSaved, prefill, installments, offerRegistration, paidIndex, lumpSum }) => {
  // Init form once per open — re-init when the prefill kind changes (e.g.
  // user clicked "Capture" on a specific slot vs the generic "Add receipt").
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  // Tracks whether a screenshot upload is in-flight so we can disable
  // the Save button while bytes are still on the wire.
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
  // Tenant payment accounts for the "Received into" picker. Primaries
  // first; the form defaults to the first one (required before save).
  const [accounts, setAccounts] = useState([]);

  useEffect(() => {
    if (!open) return;
    setForm({
      receipt_date: new Date().toISOString().slice(0, 10),
      amount: prefill?.suggestedAmount != null ? String(prefill.suggestedAmount) : '',
      mode_of_payment: 'cash',
      utr: '',
      transaction_details: '',
      is_old_collection: false,
      receipt_kind: prefill?.kind || 'misc',
      installment_no: prefill?.installment_no ?? '',
      // Optional payment screenshot — accounts can attach a UPI / bank
      // confirmation image so the public receipt page can show what
      // was sent. r2_key only; the FE swaps for a signed URL on render.
      payment_screenshot_r2_key: null,
      // Which account the money was received into. Defaulted below once
      // accounts load.
      payment_account_id: '',
    });
    setErr('');
    setUploadingScreenshot(false);
  }, [open, prefill?.kind, prefill?.installment_no, prefill?.suggestedAmount]);

  // Load active payment accounts when the dialog opens; default-select
  // the first primary (else the first active one).
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    paymentAccountsApi.list()
      .then((r) => {
        if (!alive) return;
        const active = (r?.data || []).filter((a) => a.is_active !== false);
        const ordered = [...active.filter((a) => a.is_primary), ...active.filter((a) => !a.is_primary)];
        setAccounts(ordered);
        if (ordered[0]) setForm((f) => (f ? { ...f, payment_account_id: f.payment_account_id || ordered[0].id } : f));
      })
      .catch(() => { if (alive) setAccounts([]); });
    return () => { alive = false; };
  }, [open]);

  // Which installment slots are still unpaid — drives the dropdown.
  const unpaidSlots = useMemo(() => {
    if (!installments) return [];
    return installments
      .filter((s) => !paidIndex?.installments?.[s.installment_no])
      .map((s) => ({ no: s.installment_no, amount: s.amount, due_date: s.due_date }));
  }, [installments, paidIndex]);

  const registrationAlreadyPaid = Boolean(paidIndex?.registration);

  if (!open || !form) {
    return (
      <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
        <DialogContent>
          <div style={{ padding: 20, textAlign: 'center' }}><CircularProgress size={20} /></div>
        </DialogContent>
      </Dialog>
    );
  }

  const onKindChange = (kind) => {
    // Switching kind clears the slot picker + suggested amount unless we
    // can recompute it. Keeps the form honest.
    setForm((f) => ({
      ...f,
      receipt_kind: kind,
      installment_no: kind === 'installment' ? (unpaidSlots[0]?.no || '') : '',
      amount: kind === 'registration' && offerRegistration != null
        ? String(offerRegistration)
        : kind === 'installment' && unpaidSlots[0]?.amount != null
          ? String(unpaidSlots[0].amount)
          : '',
    }));
  };

  const onSlotChange = (no) => {
    const slot = unpaidSlots.find((s) => s.no === Number(no));
    setForm((f) => ({
      ...f,
      installment_no: Number(no),
      amount: slot?.amount != null ? String(slot.amount) : f.amount,
    }));
  };

  // Upload an optional payment screenshot. Same presign + PUT + confirm
  // pipeline used elsewhere; we hold only the r2_key in form state.
  const onPickScreenshot = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setUploadingScreenshot(true);
    try {
      const ps = await uploadsApi.presign({
        purpose: 'receipt_screenshot',
        content_type: file.type || 'image/jpeg',
        size_bytes: file.size,
        filename: file.name,
      });
      const presign = ps?.data;
      if (!presign?.upload_url || !presign?.r2_key) throw new Error('Presign failed');
      const putRes = await fetch(presign.upload_url, {
        method: 'PUT',
        headers: presign.headers || { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      });
      if (!putRes.ok) throw new Error(`Upload failed (${putRes.status})`);
      await uploadsApi.confirm({ purpose: 'receipt_screenshot', r2_key: presign.r2_key });
      setForm((f) => ({ ...f, payment_screenshot_r2_key: presign.r2_key }));
    } catch (uploadErr) {
      setErr(uploadErr?.message || 'Screenshot upload failed');
    } finally {
      setUploadingScreenshot(false);
      // Reset so re-picking the same file works (browser would
      // otherwise skip the change event).
      if (e.target) e.target.value = '';
    }
  };
  const clearScreenshot = () => setForm((f) => ({ ...f, payment_screenshot_r2_key: null }));

  const submit = async () => {
    setErr('');
    if (!form.amount || Number(form.amount) <= 0) { setErr('Enter a positive amount'); return; }
    if (form.receipt_kind === 'installment' && !form.installment_no) { setErr('Pick which installment this pays for.'); return; }
    if (form.receipt_kind === 'registration' && registrationAlreadyPaid) {
      setErr('Registration is already captured for this admission.'); return;
    }
    // Require an account when the tenant has any configured — we want
    // every recorded rupee attributed to where it landed.
    if (accounts.length > 0 && !form.payment_account_id) {
      setErr('Pick which account this payment was received into.'); return;
    }
    setSaving(true);
    try {
      await admissionsApi.createReceipt(admissionId, {
        receipt_date: form.receipt_date,
        amount: Number(form.amount),
        mode_of_payment: form.mode_of_payment,
        utr: form.utr.trim() || null,
        transaction_details: form.transaction_details || null,
        is_old_collection: form.is_old_collection,
        receipt_kind: form.receipt_kind,
        installment_no: form.receipt_kind === 'installment' ? Number(form.installment_no) : null,
        payment_screenshot_r2_key: form.payment_screenshot_r2_key || null,
        payment_account_id: form.payment_account_id || null,
      });
      onSaved?.();
    } catch (e) {
      setErr(e?.message || 'Save failed');
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Add Receipt</DialogTitle>
      <DialogContent>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
          {/* What is this money for? — radio with three options. The
              Registration radio is disabled when registration is already
              captured for this admission (DB uniqueness backs it up). */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>
              Pay for
            </div>
            <RadioGroup
              row
              value={form.receipt_kind}
              onChange={(e) => onKindChange(e.target.value)}
            >
              <FormControlLabel
                value="registration"
                control={<Radio size="small" />}
                label="Registration"
                disabled={registrationAlreadyPaid || offerRegistration == null}
              />
              <FormControlLabel
                value="installment"
                control={<Radio size="small" />}
                label="Installment"
                disabled={unpaidSlots.length === 0}
              />
              <FormControlLabel value="misc" control={<Radio size="small" />} label="Other" />
            </RadioGroup>
          </div>

          {form.receipt_kind === 'installment' && (
            <FormControl size="small" fullWidth>
              <InputLabel id="slot-label" shrink>Installment slot</InputLabel>
              <Select
                labelId="slot-label"
                value={form.installment_no || ''}
                label="Installment slot"
                onChange={(e) => onSlotChange(e.target.value)}
              >
                {unpaidSlots.map((s) => (
                  <MenuItem key={s.no} value={s.no}>
                    Installment {s.no} · ₹ {fmtMoney(s.amount)} · due {fmtDate(s.due_date)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          <TextField label="Date" type="date" size="small" value={form.receipt_date} onChange={(e) => setForm({ ...form, receipt_date: e.target.value })} InputLabelProps={{ shrink: true }} />
          <TextField label="Amount (₹)" type="number" size="small" value={form.amount} onChange={(e) => setForm({ ...form, amount: clampNonNeg(e.target.value) })} onKeyDown={noNeg} inputProps={{ min: 0, step: 'any' }} />
          {(() => {
            // Lump-sum balance paid in parts: say what happens to the rest.
            if (!lumpSum || form.receipt_kind !== 'installment' || !form.installment_no) return null;
            const slot = unpaidSlots.find((x) => Number(x.no) === Number(form.installment_no));
            const rest = slot ? Math.round((Number(slot.amount) - Number(form.amount || 0)) * 100) / 100 : 0;
            if (!(Number(form.amount) > 0) || rest <= 0) return null;
            return (
              <Alert severity="info" sx={{ py: 0 }}>
                Partial payment — ₹ {fmtMoney(rest)} stays due on {fmtDate(slot.due_date)}.
              </Alert>
            );
          })()}
          <FormControl size="small">
            <InputLabel id="mode-label" shrink>Mode of payment</InputLabel>
            <Select labelId="mode-label" label="Mode of payment" value={form.mode_of_payment} onChange={(e) => setForm({ ...form, mode_of_payment: e.target.value })}>
              {MODES.map((m) => <MenuItem key={m} value={m}>{m.toUpperCase()}</MenuItem>)}
            </Select>
          </FormControl>

          {/* Received into — which bank/UPI account this money landed in.
              Required when the tenant has any account configured. */}
          {accounts.length > 0 && (
            <FormControl size="small" error={!form.payment_account_id}>
              <InputLabel id="acct-label" shrink>Received into</InputLabel>
              <Select
                labelId="acct-label"
                label="Received into"
                value={form.payment_account_id || ''}
                onChange={(e) => setForm({ ...form, payment_account_id: e.target.value })}
              >
                {accounts.map((a) => (
                  <MenuItem key={a.id} value={a.id}>
                    {(a.label || a.bank_name || a.upi_id || 'Account')}
                    {a.account_number ? ` · ••••${String(a.account_number).slice(-4)}` : a.upi_id ? ` · ${a.upi_id}` : ''}
                    {a.is_primary ? ' · Primary' : ''}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          {/* UTR is its own field, not part of the notes below: it identifies
              one real bank transaction, so the DB holds a unique index on it
              and re-entering the same reference is rejected instead of
              quietly creating a second receipt for the same money. */}
          <TextField
            label="UTR / reference number"
            size="small"
            value={form.utr}
            onChange={(e) => setForm({ ...form, utr: e.target.value })}
            placeholder="Leave blank for cash"
            helperText="Must be unique — the same transaction can't be receipted twice."
          />
          <TextField label="Transaction details" size="small" value={form.transaction_details} onChange={(e) => setForm({ ...form, transaction_details: e.target.value })} multiline minRows={2} />
          <label style={{ fontSize: 12, color: '#374151', display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={form.is_old_collection} onChange={(e) => setForm({ ...form, is_old_collection: e.target.checked })} />
            Old collection (pre-system entry)
          </label>

          {/* Optional payment screenshot — UPI / bank confirmation that
              the student / parent forwarded. Surfaces on the public
              receipt URL for parents to verify. */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>
              Payment screenshot <span style={{ fontWeight: 500, textTransform: 'none', letterSpacing: 0, color: '#94a3b8' }}>(optional)</span>
            </div>
            {form.payment_screenshot_r2_key ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 6 }}>
                <span style={{ fontSize: 12, color: '#15803d', fontWeight: 600, flex: 1 }}>
                  ✓ Attached
                </span>
                <Button size="small" onClick={clearScreenshot} sx={{ textTransform: 'none', fontSize: 11, color: '#dc2626', minWidth: 0 }}>
                  Remove
                </Button>
              </div>
            ) : (
              <Button
                component="label"
                size="small"
                variant="outlined"
                disabled={uploadingScreenshot}
                sx={{ textTransform: 'none', fontSize: 12, borderColor: '#cbd5e1', color: '#0f172a' }}
              >
                {uploadingScreenshot ? 'Uploading…' : 'Attach screenshot'}
                <input type="file" accept="image/*" onChange={onPickScreenshot} disabled={uploadingScreenshot} style={{ display: 'none' }} />
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={saving || uploadingScreenshot} sx={{ textTransform: 'none', bgcolor: 'var(--primary)' }}>
          {saving ? 'Saving…' : uploadingScreenshot ? 'Uploading…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// Record a payment against an admission from outside its detail page (the
// Pay Schedule report's quick buttons). Loads the admission so the receipt
// dialog gets the same schedule / paid-slot context — and therefore the same
// guards — as the Capture buttons on the detail page.
export const QuickPaymentDialog = ({ admissionId, prefill, onClose, onSaved }) => {
  const [adm, setAdm] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!admissionId) return undefined;
    let alive = true;
    admissionsApi.get(admissionId)
      .then((r) => { if (alive) setAdm(r?.data || null); })
      .catch((e) => { if (alive) setErr(e?.message || 'Could not load the admission.'); });
    return () => { alive = false; };
  }, [admissionId]);
  const installments = Array.isArray(adm?.fee_schedule) ? adm.fee_schedule : [];
  const paidIndex = { registration: null, installments: {} };
  for (const r of adm?.receipts || []) {
    if (r.receipt_kind === 'registration') paidIndex.registration = r;
    else if (r.receipt_kind === 'installment' && r.installment_no != null) paidIndex.installments[r.installment_no] = r;
  }
  const reg = adm?.registration_amount != null ? Number(adm.registration_amount) : null;
  if (err) {
    return (
      <Dialog open onClose={onClose}><DialogContent><Alert severity="error">{err}</Alert></DialogContent>
        <DialogActions><Button onClick={onClose}>Close</Button></DialogActions></Dialog>
    );
  }
  return (
    <AddReceiptDialog
      open={Boolean(admissionId && adm)}
      prefill={prefill}
      installments={installments}
      offerRegistration={reg && reg > 0 ? reg : null}
      paidIndex={paidIndex}
      lumpSum={Boolean(adm?.mode_of_payment) && adm?.mode_of_payment !== 'Installment'}
      admissionId={admissionId}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
};

export default AdmissionDetail;
