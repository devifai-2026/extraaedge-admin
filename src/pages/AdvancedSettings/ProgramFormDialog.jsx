// Add / Edit Program dialog.
//
// Fee model (unchanged in the DB, clearer in the UI):
//   programs.course_fees          = TOTAL the student pays. Registration is a
//                                   SLICE of this, not an extra charge on top.
//                                   Admissions, fee offers and receipts all read
//                                   it this way.
//   programs.registration_amount  = the part of the course fee paid upfront at
//                                   registration (<= course_fees).
//   programs.fee_installments     = optional installment plan for the rest
//                                   (must add up to course_fees − registration).
//   programs.payment_mode         = the DEFAULT plan for new fee offers.
//
// The form asks for the "Course fee" (the full total the student pays) and then
// how much of it is the upfront "Registration" slice — registration is INSIDE
// the course fee, never added on top. Full payment is always available; the
// installment plan is an extra option on the SAME course, so a course no longer
// has to be created twice.
import { useMemo, useState } from 'react';
import {
    Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button,
    MenuItem, Switch, FormControlLabel, IconButton, InputAdornment, Alert,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import './ProgramFormDialog.css';

const MAX_INSTALLMENTS = 4;
const ORDINAL = ['1st', '2nd', '3rd', '4th'];
// Flat waiver a student gets for paying the whole fee in one go (Pay-in-full =
// course fee − this). A fixed amount, not the program's registration.
const FULL_PAYMENT_WAIVER = 5000;

const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};
const money = (n) => `₹${num(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const str = (v) => (v == null ? '' : String(v));

const fromRow = (row) => {
    const reg = row?.registration_amount != null ? num(row.registration_amount) : null;
    const total = row?.course_fees != null ? num(row.course_fees) : null;
    const plan = (Array.isArray(row?.fee_installments) ? row.fee_installments : [])
        .slice()
        .sort((a, b) => num(a.installment_no) - num(b.installment_no))
        .map((r) => str(r.amount));
    return {
        name: str(row?.name),
        code: str(row?.code),
        description: str(row?.description),
        category: str(row?.category),
        type: str(row?.type),
        duration_value: str(row?.duration_value),
        duration_unit: str(row?.duration_unit) || 'months',
        eligibility: str(row?.eligibility),
        intake_month: str(row?.intake_month),
        country: str(row?.country),
        is_active: row ? row.is_active !== false : true,
        // Course fee shown to the admin = the stored TOTAL (registration is a
        // slice of it, not added on top).
        courseFee: total != null ? str(total) : '',
        registration: reg != null ? str(reg) : '',
        offerInstallments: plan.length > 0,
        installments: plan.length ? plan : ['', ''],
        defaultPlan: row?.payment_mode === 'installment' && plan.length ? 'installment' : 'full',
    };
};

export default function ProgramFormDialog({ open, row, onClose, onSubmit }) {
    if (!open) return null;
    return <Inner key={row?.id || 'new'} row={row} onClose={onClose} onSubmit={onSubmit} />;
}

function Inner({ row, onClose, onSubmit }) {
    const isEdit = Boolean(row);
    const [f, setF] = useState(() => fromRow(row));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [touched, setTouched] = useState(false);

    const set = (k) => (e) => setF((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));

    // Course fee IS the total; registration is a slice paid upfront.
    const total = num(f.courseFee);
    const registration = num(f.registration);
    // What the installment plan must cover: the course fee minus the upfront slice.
    const balance = Math.max(0, total - registration);
    const regOverTotal = registration > total + 0.01;
    const hasFees = f.courseFee !== '' || f.registration !== '';
    const planSum = f.installments.reduce((a, v) => a + num(v), 0);
    const planDelta = balance - planSum; // installments cover (course fee − registration)
    const planOk = Math.abs(planDelta) < 0.01;

    const nameError = touched && !f.name.trim();

    const errors = useMemo(() => {
        const e = [];
        if (!f.name.trim()) e.push('Program name is required.');
        if (regOverTotal) e.push('Registration cannot be more than the course fee.');
        if (f.offerInstallments) {
            if (!balance) e.push('Enter the course fee before adding an installment plan.');
            const filled = f.installments.filter((v) => num(v) > 0);
            if (!filled.length) e.push('Add at least one installment amount.');
            else if (!planOk) e.push(`Installments must add up to the course fee after registration (${money(balance)}).`);
        }
        return e;
    }, [f, balance, planOk, regOverTotal]);

    const setInstallment = (i) => (e) => {
        const v = e.target.value;
        setF((p) => ({ ...p, installments: p.installments.map((x, j) => (j === i ? v : x)) }));
    };
    const addInstallment = () => setF((p) => (
        p.installments.length >= MAX_INSTALLMENTS ? p : { ...p, installments: [...p.installments, ''] }
    ));
    const removeInstallment = (i) => setF((p) => ({
        ...p,
        installments: p.installments.length <= 1 ? p.installments : p.installments.filter((_, j) => j !== i),
    }));
    const splitEvenly = () => {
        if (!balance) return;
        const n = f.installments.length;
        const per = Math.floor((balance / n) * 100) / 100;
        const first = Math.round((balance - per * (n - 1)) * 100) / 100;
        setF((p) => ({ ...p, installments: p.installments.map((_, i) => String(i === 0 ? first : per)) }));
    };

    const save = async () => {
        setTouched(true);
        if (errors.length) { setError(errors[0]); return; }
        setError('');
        const payload = { name: f.name.trim(), is_active: !!f.is_active };
        for (const k of ['code', 'description', 'category', 'type', 'eligibility', 'intake_month', 'country']) {
            if (f[k].trim()) payload[k] = f[k].trim();
        }
        if (f.duration_value !== '') {
            payload.duration_value = Math.max(0, Math.round(num(f.duration_value)));
            if (f.duration_unit) payload.duration_unit = f.duration_unit;
        }
        if (hasFees) {
            // Course fee IS the total; registration is a slice of it.
            payload.course_fees = total;
            payload.registration_amount = registration;
            const plan = f.offerInstallments
                ? f.installments.filter((v) => num(v) > 0).map((v, i) => ({ installment_no: i + 1, amount: num(v) }))
                : [];
            payload.fee_installments = plan.length ? plan : null;
            payload.payment_mode = plan.length && f.defaultPlan === 'installment' ? 'installment' : 'full';
        } else if (isEdit && row?.course_fees != null) {
            // Fees cleared on edit — reset the structure.
            payload.course_fees = null;
            payload.registration_amount = null;
            payload.payment_mode = null;
            payload.fee_installments = null;
        }
        setSaving(true);
        try {
            await onSubmit(payload);
        } catch (e) {
            setError(e?.message || 'Save failed');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open onClose={onClose} maxWidth="md" fullWidth slotProps={{ paper: { className: 'pfd' } }}>
            <DialogTitle className="pfd__title">
                <div>
                    <div className="pfd__eyebrow">{isEdit ? 'Edit program' : 'New program'}</div>
                    <div className="pfd__name">{f.name.trim() || 'Untitled program'}</div>
                </div>
                <IconButton onClick={onClose} aria-label="Close"><CloseIcon /></IconButton>
            </DialogTitle>

            <DialogContent className="pfd__content">
                {/* ---------- Basics ---------- */}
                <section className="pfd-card">
                    <header className="pfd-card__head">
                        <div className="pfd-card__title">Basics</div>
                        <FormControlLabel
                            className="pfd-switch"
                            control={<Switch size="small" checked={f.is_active} onChange={(e) => setF((p) => ({ ...p, is_active: e.target.checked }))} />}
                            label={f.is_active ? 'Active' : 'Inactive'}
                            labelPlacement="start"
                        />
                    </header>
                    <div className="pfd-grid">
                        <TextField
                            className="pfd-span2"
                            size="small" label="Program name" required autoFocus={!isEdit}
                            value={f.name} onChange={set('name')}
                            error={nameError} helperText={nameError ? 'Program name is required.' : ''}
                        />
                        <TextField size="small" label="Code" placeholder="e.g. DA101" value={f.code} onChange={set('code')} />
                        <TextField size="small" select label="Category" value={f.category} onChange={set('category')}>
                            <MenuItem value=""><em>Not set</em></MenuItem>
                            <MenuItem value="domestic">Domestic</MenuItem>
                            <MenuItem value="abroad">Abroad</MenuItem>
                            <MenuItem value="coaching">Coaching</MenuItem>
                        </TextField>
                        <TextField size="small" select label="Mode of training" value={f.type} onChange={set('type')}>
                            <MenuItem value=""><em>Not set</em></MenuItem>
                            <MenuItem value="online">Online</MenuItem>
                            <MenuItem value="offline">Offline</MenuItem>
                            <MenuItem value="hybrid">Hybrid</MenuItem>
                        </TextField>
                        <div className="pfd-duration">
                            <TextField
                                size="small" type="number" label="Duration"
                                value={f.duration_value} onChange={set('duration_value')}
                                slotProps={{ htmlInput: { min: 0, step: 1 } }}
                            />
                            <TextField size="small" select label="Unit" value={f.duration_unit} onChange={set('duration_unit')}>
                                <MenuItem value="days">Days</MenuItem>
                                <MenuItem value="months">Months</MenuItem>
                                <MenuItem value="years">Years</MenuItem>
                            </TextField>
                        </div>
                    </div>
                </section>

                {/* ---------- Fees ---------- */}
                <section className="pfd-card pfd-card--accent">
                    <header className="pfd-card__head">
                        <div>
                            <div className="pfd-card__title">Fees</div>
                            <div className="pfd-card__sub">One course, any payment plan. Each student&apos;s plan is picked when their fee offer is set up.</div>
                        </div>
                    </header>

                    <div className="pfd-fees">
                        <TextField
                            size="small" type="number" label="Course fee (total)"
                            value={f.courseFee} onChange={set('courseFee')}
                            slotProps={{
                                input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> },
                                htmlInput: { min: 0, step: 'any' },
                            }}
                            helperText="The full fee the student pays"
                        />
                        <span className="pfd-op">of which</span>
                        <TextField
                            size="small" type="number" label="Registration (upfront)"
                            value={f.registration} onChange={set('registration')}
                            error={regOverTotal}
                            slotProps={{
                                input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> },
                                htmlInput: { min: 0, step: 'any' },
                            }}
                            helperText={regOverTotal ? 'More than the course fee' : 'Paid when the student registers'}
                        />
                        <span className="pfd-op">=</span>
                        <div className="pfd-total">
                            <div className="pfd-total__label">Total fee</div>
                            <div className="pfd-total__value">{hasFees ? money(total) : '—'}</div>
                        </div>
                    </div>

                    <div className="pfd-plans">
                        <div className="pfd-plan pfd-plan--on">
                            <div className="pfd-plan__title">Full payment</div>
                            <div className="pfd-plan__desc">
                                {hasFees
                                    ? <>{money(Math.max(0, total - FULL_PAYMENT_WAIVER))} in one payment ({money(FULL_PAYMENT_WAIVER)} full-payment waiver off {money(total)}).</>
                                    : 'Always available.'}
                            </div>
                        </div>

                        <div className={`pfd-plan${f.offerInstallments ? ' pfd-plan--on' : ''}`}>
                            <div className="pfd-plan__row">
                                <div>
                                    <div className="pfd-plan__title">Installments</div>
                                    <div className="pfd-plan__desc">
                                        {f.offerInstallments
                                            ? <>{money(registration)} at registration, then {money(balance)} in up to {MAX_INSTALLMENTS} parts.</>
                                            : 'Let students pay the course fee in parts.'}
                                    </div>
                                </div>
                                <Switch
                                    checked={f.offerInstallments}
                                    onChange={(e) => setF((p) => ({ ...p, offerInstallments: e.target.checked }))}
                                    slotProps={{ input: { 'aria-label': 'Offer installments' } }}
                                />
                            </div>

                            {f.offerInstallments && (
                                <>
                                    <div className="pfd-inst">
                                        {f.installments.map((v, i) => (
                                            <div key={i} className="pfd-inst__row">
                                                <span className="pfd-inst__label">{ORDINAL[i]} installment</span>
                                                <TextField
                                                    size="small" type="number" value={v} onChange={setInstallment(i)}
                                                    placeholder="Amount"
                                                    slotProps={{
                                                        input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> },
                                                        htmlInput: { min: 0, step: 'any', 'aria-label': `${ORDINAL[i]} installment amount` },
                                                    }}
                                                />
                                                <IconButton
                                                    size="small" onClick={() => removeInstallment(i)}
                                                    disabled={f.installments.length <= 1} aria-label={`Remove ${ORDINAL[i]} installment`}
                                                >
                                                    <DeleteOutlineIcon fontSize="small" />
                                                </IconButton>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="pfd-inst__actions">
                                        <Button size="small" startIcon={<AddIcon />} onClick={addInstallment} disabled={f.installments.length >= MAX_INSTALLMENTS}>
                                            Add installment
                                        </Button>
                                        <Button size="small" onClick={splitEvenly} disabled={!balance}>Split evenly</Button>
                                        <span className={`pfd-inst__sum${balance ? (planOk ? ' is-ok' : ' is-bad') : ''}`}>
                                            {money(planSum)} of {money(balance)}
                                            {balance > 0 && (planOk
                                                ? ' · adds up'
                                                : planDelta > 0 ? ` · ${money(planDelta)} left` : ` · ${money(-planDelta)} over`)}
                                        </span>
                                    </div>

                                </>
                            )}
                        </div>
                    </div>

                    {f.offerInstallments && (
                        <div className="pfd-default" role="radiogroup" aria-label="Pre-selected payment plan for new students">
                            <div className="pfd-default__q">
                                <div className="pfd-default__title">Which plan should be pre-selected for new students?</div>
                                <div className="pfd-default__hint">Accounts can still change it for each student when setting up their fees.</div>
                            </div>
                            <div className="pfd-default__opts">
                                {[
                                    { v: 'full', label: 'Full payment', sub: hasFees ? `${money(Math.max(0, total - FULL_PAYMENT_WAIVER))} in one go` : 'One payment' },
                                    { v: 'installment', label: 'Installments', sub: `${money(registration)} + ${f.installments.filter((x) => num(x) > 0).length || f.installments.length} parts` },
                                ].map((o) => {
                                    const on = f.defaultPlan === o.v;
                                    return (
                                        <button
                                            key={o.v}
                                            type="button"
                                            role="radio"
                                            aria-checked={on}
                                            className={`pfd-opt${on ? ' is-on' : ''}`}
                                            onClick={() => setF((p) => ({ ...p, defaultPlan: o.v }))}
                                        >
                                            <span className="pfd-opt__dot" aria-hidden="true" />
                                            <span className="pfd-opt__text">
                                                <span className="pfd-opt__label">{o.label}</span>
                                                <span className="pfd-opt__sub">{o.sub}</span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>

                {/* ---------- Details ---------- */}
                <section className="pfd-card">
                    <header className="pfd-card__head">
                        <div>
                            <div className="pfd-card__title">More details</div>
                            <div className="pfd-card__sub">Optional</div>
                        </div>
                    </header>
                    <div className="pfd-grid">
                        <TextField className="pfd-span2" size="small" label="Description" multiline minRows={2} value={f.description} onChange={set('description')} />
                        <TextField size="small" label="Eligibility" placeholder="e.g. Any graduate" value={f.eligibility} onChange={set('eligibility')} />
                        <TextField size="small" label="Intake month" placeholder="e.g. January" value={f.intake_month} onChange={set('intake_month')} />
                        <TextField size="small" label="Country" value={f.country} onChange={set('country')} />
                    </div>
                </section>
            </DialogContent>

            <DialogActions className="pfd__actions">
                {error && <Alert severity="error" className="pfd__error">{error}</Alert>}
                <Button onClick={onClose} disabled={saving} className="pfd-btn pfd-btn--ghost">Cancel</Button>
                <Button variant="contained" onClick={save} disabled={saving} className="pfd-btn pfd-btn--primary">
                    {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add program'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
