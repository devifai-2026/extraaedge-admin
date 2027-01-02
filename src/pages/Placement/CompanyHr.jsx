// One company's HR people, calls to them, student profiles sent, and student
// interviews. The Daily Report counts what is entered here.
import { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, IconButton, TextField, MenuItem, Autocomplete, useMediaQuery } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { ask } from '../../lib/ask';
import { placementApi } from '../../lib/endpoints';
import { isReadOnlyRole } from '../../lib/rbac';
import { Badge, Btn, EmptyState, Section, Skeleton, useToast, lmsTokens } from '../../lib/lmsUi';

const { INK, MUTE, LINE } = lmsTokens;
const when = (v) => new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const RESULTS = [['scheduled', 'Scheduled'], ['done', 'Done'], ['no_show', 'No show'], ['cancelled', 'Cancelled']];

const Row = ({ children }) => (
  <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: '10px 0', borderBottom: `1px solid ${LINE}` }}>{children}</div>
);
const Facts = ({ title, sub }) => (
  <div style={{ minWidth: 0, flex: '1 1 200px' }}>
    <div style={{ fontSize: 14, fontWeight: 600, color: INK, overflowWrap: 'anywhere' }}>{title}</div>
    {sub && <div style={{ fontSize: 12.5, color: MUTE, overflowWrap: 'anywhere' }}>{sub}</div>}
  </div>
);
const Form = ({ onSave, onCancel, busy, children }) => (
  <form onSubmit={(e) => { e.preventDefault(); onSave(); }} style={{ display: 'grid', gap: 12, padding: 14, margin: '8px 0', border: `1px solid ${LINE}`, borderRadius: 12, background: '#f8fafc' }}>
    {children}
    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
      <Btn type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Btn>
      <Btn type="submit" size="sm" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn>
    </div>
  </form>
);
const Choice = ({ label, value, onChange, options, none }) => (
  <TextField select size="small" label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
    {none && <MenuItem value="">{none}</MenuItem>}
    {options.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
  </TextField>
);
const WARMTH = [['warm', 'Warm'], ['cold', 'Cold']];

// Searches on the server: an institute has far more students than one page.
function StudentPicker({ multiple, value, onChange }) {
  const [q, setQ] = useState('');
  const [options, setOptions] = useState([]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      placementApi.students({ q: q || undefined, page_size: 20 })
        .then((r) => { if (live) setOptions(r?.data?.students || []); }).catch(() => {});
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return (
    <Autocomplete
      size="small" multiple={multiple} options={options} value={value} filterOptions={(x) => x}
      onChange={(_e, v) => onChange(v)} onInputChange={(_e, v, why) => why === 'input' && setQ(v)}
      getOptionLabel={(s) => s?.name || ''} getOptionKey={(s) => s.id} isOptionEqualToValue={(a, b) => a.id === b.id}
      renderOption={({ key, ...p }, s) => <li key={key} {...p}>{s.name}{s.batch_name ? ` · ${s.batch_name}` : ''}</li>}
      renderInput={(p) => <TextField {...p} label={multiple ? 'Students' : 'Student'} placeholder="Type a name" />}
    />
  );
}

export default function CompanyHr({ company, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null); // { kind: 'contact' | 'call' | 'share' | 'interview', ...values }
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const canEdit = !isReadOnlyRole();
  const phone = useMediaQuery('(max-width:600px)');
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));

  const load = useCallback(() => placementApi.companyHr(company.id).then((r) => setData(r?.data)).catch((e) => setError(e.message)), [company.id]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, done) => {
    setBusy(true);
    try { const r = await fn(); setForm(null); toast.show(typeof done === 'function' ? done(r?.data) : done); await load(); } catch (e) { toast.show(e.message); } finally { setBusy(false); }
  };

  const saveContact = () => {
    const { id, name, phone: ph, email, designation, temperature } = form;
    const body = { name, phone: ph, email, designation, temperature };
    return run(() => (id ? placementApi.updateContact(id, body) : placementApi.addContact(company.id, body)), 'Contact saved');
  };
  const removeContact = async (c) => {
    if (await ask({ title: `Remove ${c.name}?`, yes: 'Remove', danger: true })) run(() => placementApi.removeContact(c.id), 'Contact removed');
  };
  const saveCall = () => {
    if (!form.result) { toast.show('Choose how the call went'); return; }
    run(() => placementApi.logContactCall(form.contact.id, {
      connected: form.result === 'yes', note: form.note || undefined, temperature: form.temperature,
    }), 'Call saved');
  };
  const saveShare = () => {
    if (!form.students.length) { toast.show('Choose a student'); return; }
    run(() => placementApi.shareProfiles(company.id, {
      student_ids: form.students.map((s) => s.id), contact_id: form.contact_id || null, opening_id: form.opening_id || null,
    }), (d) => (d?.shared ? `${d.shared} profile${d.shared === 1 ? '' : 's'} recorded as shared` : 'Already recorded today'));
  };
  const saveInterview = () => {
    if (!form.student || !form.at) { toast.show('Choose a student and a time'); return; }
    run(() => placementApi.scheduleInterview(company.id, {
      student_id: form.student.id, scheduled_at: new Date(form.at).toISOString(), opening_id: form.opening_id || null,
    }), 'Interview saved');
  };

  const openings = (data?.openings || []).map((o) => [o.id, o.title]);
  const open = (kind) => form?.kind === kind;

  return (
    <Dialog open onClose={() => !busy && onClose()} maxWidth="md" fullWidth fullScreen={phone}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        {company.name}
        <IconButton onClick={onClose} aria-label="Close"><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {error && <EmptyState title={error} />}
        {!data && !error && <Skeleton h={120} />}
        {data && (
          <>
            <Section title="HR contacts" right={canEdit && <Btn size="sm" onClick={() => setForm({ kind: 'contact', name: '', phone: '', email: '', designation: '', temperature: 'cold' })}>Add contact</Btn>}>
              {open('contact') && (
                <Form onSave={saveContact} onCancel={() => setForm(null)} busy={busy}>
                  <TextField size="small" required label="Name" value={form.name} onChange={set('name')} />
                  <TextField size="small" label="Phone" value={form.phone ?? ''} onChange={set('phone')} />
                  <TextField size="small" label="Email" type="email" value={form.email ?? ''} onChange={set('email')} />
                  <TextField size="small" label="Designation" value={form.designation ?? ''} onChange={set('designation')} />
                  <Choice label="Warm or cold" value={form.temperature} onChange={set('temperature')} options={WARMTH} />
                </Form>
              )}
              {!data.contacts.length && !open('contact') && <div style={{ fontSize: 13.5, color: MUTE }}>No HR contact added yet.</div>}
              {data.contacts.map((c) => (
                <div key={c.id}>
                  <Row>
                    <Facts
                      title={<>{c.name} <Badge tone={c.temperature === 'warm' ? 'warning' : 'info'}>{c.temperature === 'warm' ? 'Warm' : 'Cold'}</Badge></>}
                      sub={[c.designation, c.phone, c.email, c.last_call_at
                        ? `Last call ${when(c.last_call_at)}: ${c.last_call_connected ? 'connected' : 'not connected'}${c.last_call_note ? `, ${c.last_call_note}` : ''}`
                        : 'No calls yet'].filter(Boolean).join(' · ')}
                    />
                    {canEdit && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Btn size="sm" variant="subtle" onClick={() => setForm({ kind: 'call', contact: c, result: '', note: '', temperature: c.temperature })}>Log call</Btn>
                      <Btn size="sm" variant="ghost" onClick={() => setForm({ kind: 'contact', ...c })}>Edit</Btn>
                      <Btn size="sm" variant="ghost" onClick={() => removeContact(c)}>Remove</Btn>
                    </div>}
                  </Row>
                  {open('call') && form.contact.id === c.id && (
                    <Form onSave={saveCall} onCancel={() => setForm(null)} busy={busy}>
                      <Choice label="How did the call go?" value={form.result} onChange={set('result')} options={[['yes', 'Connected'], ['no', 'Not connected']]} />
                      <Choice label="Warm or cold" value={form.temperature} onChange={set('temperature')} options={WARMTH} />
                      <TextField size="small" label="Note" multiline value={form.note} onChange={set('note')} />
                    </Form>
                  )}
                </div>
              ))}
            </Section>

            <Section title="Interviews" right={canEdit && <Btn size="sm" onClick={() => setForm({ kind: 'interview', student: null, at: '', opening_id: '' })}>Schedule interview</Btn>}>
              {open('interview') && (
                <Form onSave={saveInterview} onCancel={() => setForm(null)} busy={busy}>
                  <StudentPicker value={form.student} onChange={set('student')} />
                  <TextField size="small" type="datetime-local" label="Date and time" value={form.at} onChange={set('at')} slotProps={{ inputLabel: { shrink: true } }} />
                  <Choice label="Job" value={form.opening_id} onChange={set('opening_id')} options={openings} none="No job chosen" />
                </Form>
              )}
              {!data.interviews.length && !open('interview') && <div style={{ fontSize: 13.5, color: MUTE }}>No interviews yet.</div>}
              {data.interviews.map((i) => (
                <Row key={i.id}>
                  <Facts title={i.student_name} sub={[when(i.scheduled_at), i.opening_title, i.added_by && `added by ${i.added_by}`].filter(Boolean).join(' · ')} />
                  <TextField
                    select size="small" value={i.status} disabled={busy || !canEdit} sx={{ width: 140 }} slotProps={{ select: { 'aria-label': `Result for ${i.student_name}` } }}
                    onChange={(e) => run(() => placementApi.updateInterview(i.id, { status: e.target.value }), 'Result saved')}
                  >
                    {RESULTS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
                  </TextField>
                </Row>
              ))}
            </Section>

            <Section title="Profiles shared" right={canEdit && <Btn size="sm" onClick={() => setForm({ kind: 'share', students: [], contact_id: '', opening_id: '' })}>Record share</Btn>}>
              {open('share') && (
                <Form onSave={saveShare} onCancel={() => setForm(null)} busy={busy}>
                  <div style={{ fontSize: 12.5, color: MUTE }}>This keeps a record only. It does not send anything to the company.</div>
                  <StudentPicker multiple value={form.students} onChange={set('students')} />
                  <Choice label="Shared with" value={form.contact_id} onChange={set('contact_id')} options={data.contacts.map((c) => [c.id, c.name])} none="Not chosen" />
                  <Choice label="Job" value={form.opening_id} onChange={set('opening_id')} options={openings} none="No job chosen" />
                </Form>
              )}
              {!data.shares.length && !open('share') && <div style={{ fontSize: 13.5, color: MUTE }}>No profiles shared yet.</div>}
              {data.shares.map((s) => (
                <Row key={s.id}>
                  <Facts title={s.student_name} sub={[when(s.created_at), s.contact_name && `to ${s.contact_name}`, s.opening_title, s.shared_by && `by ${s.shared_by}`].filter(Boolean).join(' · ')} />
                </Row>
              ))}
            </Section>
          </>
        )}
        {toast.node}
      </DialogContent>
    </Dialog>
  );
}
