// What staff ask the assistant, for the institute's admin: every chat (read-only,
// each opening is logged), how much it is used, and the switch and limits.
import { useEffect, useState } from 'react';
import { askApi } from '../../lib/endpoints';
import { Btn, Check, DataTable, Empty, Failed, Field, Input, Loaded, Note, Panel, Select, Skeleton, Stats, Toasts } from '../../components/TrainerKit';
import { useAction, useLoad } from '../../components/TrainerKit/util';
import Graph from '../../components/Ask/Graph';
import Message from '../../components/Ask/Message';
import '../../components/Ask/Ask.css';

const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const roleName = (r) => (/^(hr|qa)/.test(r) ? r.slice(0, 2).toUpperCase() + r.slice(2) : r.charAt(0).toUpperCase() + r.slice(1)).replace(/_/g, ' ');
// Gemini 3.8 Flash, in dollars per million tokens. Google's bill is the real number.
const cost = (m) => (m.tokens_in * 1.5 + m.tokens_out * 7.5) / 1e6;

function Settings({ value, onSaved }) {
  const [form, setForm] = useState(value);
  const [busy, run] = useAction();
  const daily = Number(form.daily_per_user);
  const monthly = Number(form.monthly_limit);
  const ok = Number.isInteger(daily) && daily >= 1 && daily <= 1000 && Number.isInteger(monthly) && monthly >= 1 && monthly <= 1000000;
  const save = async () => { if (await run(() => askApi.saveSettings({ enabled: form.enabled, daily_per_user: daily, monthly_limit: monthly }), 'Saved')) onSaved(); };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
      <div style={{ paddingBottom: 8 }}><Check label="Ask CloseFlow is on for all staff" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /></div>
      <Field label="Questions a day, per person"><Input type="number" min={1} max={1000} value={form.daily_per_user} onChange={(e) => setForm({ ...form, daily_per_user: e.target.value })} /></Field>
      <Field label="Questions a month, whole institute"><Input type="number" min={1} max={1000000} value={form.monthly_limit} onChange={(e) => setForm({ ...form, monthly_limit: e.target.value })} /></Field>
      <div style={{ paddingBottom: 2 }}><Btn kind="primary" disabled={busy || !ok} onClick={save}>Save</Btn></div>
    </div>
  );
}

function Reader({ id }) {
  const q = useLoad(() => askApi.openAny(id), [id]);
  if (q.error) return <Failed error={q.error} retry={q.reload} />;
  if (!q.data || q.data.id !== id) return <Skeleton rows={6} />;
  const c = q.data;
  return (
    <>
      <div className="chat-head"><span className="chat-title">{c.title}</span><span className="chat-sub" style={{ marginLeft: 8 }}>{c.user_name}, {roleName(c.role)}, {when(c.created_at)}{c.deleted_by_user && ', deleted by the person'}</span></div>
      <div className="ask-scroll"><div className="ask-list">{c.messages.map((m) => <Message key={m.id} m={m} />)}</div></div>
    </>
  );
}

function Chats({ people }) {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [person, setPerson] = useState('');
  const [active, setActive] = useState(null);
  useEffect(() => { const t = setTimeout(() => setSearch(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const q = useLoad(() => askApi.allChats({ q: search, user_id: person, limit: 200 }), [search, person]);
  return (
    <Panel title="Chats">
      <div className="ask-peek">
        <div className="ask-peek-list">
          <div style={{ display: 'grid', gap: 8, padding: 10 }}>
            <Input type="search" placeholder="Search words or a name" aria-label="Search chats" value={text} onChange={(e) => setText(e.target.value)} />
            <Select aria-label="Person" blank="Everyone" options={people.map((p) => ({ value: p.user_id, label: p.name }))} value={person} onChange={(e) => setPerson(e.target.value)} />
          </div>
          <Loaded q={q} rows={6}>{(list) => (list.length ? list.map((c) => (
            <button key={c.id} type="button" className={`chat-list-item ${c.id === active ? 'active' : ''}`} onClick={() => setActive(c.id)}>
              <span className="chat-li-main">
                <span className="chat-li-name">{c.title}</span>
                <span className="chat-li-preview">{c.user_name}, {when(c.updated_at)}, {c.questions} {c.questions === 1 ? 'question' : 'questions'}{c.changes > 0 && `, ${c.changes} saved`}{c.deleted_by_user && ', deleted'}</span>
              </span>
            </button>
          )) : <Empty title="No chats found" />)}</Loaded>
        </div>
        <div className="ask-peek-read">
          <div className="chat-peek-ribbon">READ-ONLY OVERSIGHT</div>
          {active ? <Reader key={active} id={active} /> : <Empty title="Choose a chat to read it" text="Each opening is recorded in the audit log." />}
        </div>
      </div>
    </Panel>
  );
}

const Usage = ({ data: { month, by_person: people, by_day: days } }) => (
  <>
    <Stats items={[
      { label: 'Questions this month', value: month.questions }, { label: 'Changes saved', value: month.changes },
      { label: 'Liked / disliked', value: `${month.liked} / ${month.disliked}` }, { label: 'Not answered', value: month.failed, bad: month.failed > 0 && month.failed > month.questions / 20 },
      { label: 'Estimated AI cost this month', value: `$${cost(month).toFixed(2)}` },
    ]} />
    <div className="ask-peek-usage">
      {days.length > 1 && <Graph words={{ table: 'Show as table', graph: 'Show as graph' }} block={{ kind: 'line', title: 'Questions per day, last 30 days', series: [{ key: 'v0', name: 'Questions' }], data: days.map((d) => ({ label: new Date(`${d.day}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), v0: d.questions })) }} />}
      <Panel title="By person, this month">
        <DataTable name="ask-usage" rows={people} idOf={(r) => r.user_id} search={(r) => r.name} pageSize={10} minWidth={380} empty={<Empty title="Nobody has asked anything yet" />} columns={[
          { key: 'name', label: 'Person', value: (r) => r.name, render: (r) => r.name }, { key: 'role', label: 'Role', value: (r) => r.role, render: (r) => roleName(r.role) },
          { key: 'questions', label: 'Questions', value: (r) => r.questions, render: (r) => r.questions }, { key: 'last', label: 'Last used', value: (r) => r.last_used, render: (r) => when(r.last_used) },
        ]} />
      </Panel>
    </div>
  </>
);

export default function AskPeek() {
  const settings = useLoad(() => askApi.settings());
  const usage = useLoad(() => askApi.usage());
  if (settings.error) return <div className="tk"><Failed error={settings.error} retry={settings.reload} /></div>;
  return (
    <div className="tk"><div style={{ display: 'grid', gap: 14 }}>
      <Panel title="Switch and limits" pad>{settings.data ? <Settings key={JSON.stringify(settings.data)} value={settings.data} onSaved={settings.reload} /> : <Skeleton rows={1} />}</Panel>
      {usage.error ? <Note tone="bad">{usage.error}</Note> : usage.data ? <Usage data={usage.data} /> : <Skeleton rows={3} />}
      <Chats people={usage.data?.by_person ?? []} />
    </div><Toasts /></div>
  );
}
