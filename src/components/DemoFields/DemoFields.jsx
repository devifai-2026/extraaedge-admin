// Trainer, date, time and meeting link of a demo. Used in the lead form and on
// the Demo Classes page.
import { Check, Field, Input, Note, Select } from '../TrainerKit';
import { istDay } from '../TrainerKit/util';

const LENGTHS = [[30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], [90, '1 hour 30 minutes'], [120, '2 hours']];

export default function DemoFields({ value: v, onChange, trainers = [] }) {
  // A new trainer or time makes an earlier "already busy" warning out of date.
  const set = (patch) => onChange({ ...v, allow_clash: false, clash: '', ...patch });
  const linkOf = (id) => trainers.find((t) => t.id === id)?.last_link || '';
  // The trainer's last demo link is filled in, unless someone typed another.
  const pickTrainer = (id) => set({ trainer_id: id, ...(!v.meeting_url || v.meeting_url === linkOf(v.trainer_id) ? { meeting_url: linkOf(id) } : {}) });
  const lengths = LENGTHS.some(([m]) => m === v.mins) ? LENGTHS : [...LENGTHS, [v.mins, `${v.mins} minutes`]];
  return (
    <div className="tk-form">
      <Field label="Trainer"><Select value={v.trainer_id} onChange={(e) => pickTrainer(e.target.value)} blank="Pick a trainer" options={trainers.map((t) => ({ value: t.id, label: t.teaches ? `${t.name} (teaches this course)` : t.name }))} /></Field>
      <div className="tk-3">
        <Field label="Date"><Input type="date" min={istDay()} value={v.day} onChange={(e) => set({ day: e.target.value })} /></Field>
        <Field label="Time"><Input type="time" value={v.start} onChange={(e) => set({ start: e.target.value })} /></Field>
        <Field label="Length"><Select value={v.mins} onChange={(e) => set({ mins: Number(e.target.value) })} options={lengths.map(([value, label]) => ({ value, label }))} /></Field>
      </div>
      <Field label="Meeting link"><Input type="url" placeholder="https://" value={v.meeting_url} onChange={(e) => onChange({ ...v, meeting_url: e.target.value })} /></Field>
      {v.clash && <Note tone="warn"><div style={{ display: 'grid', gap: 8 }}><span>{v.clash}</span><Check label="Book it anyway" checked={!!v.allow_clash} onChange={(e) => onChange({ ...v, allow_clash: e.target.checked })} /></div></Note>}
    </div>
  );
}
