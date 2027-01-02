// Daily Report (super admin): one saved report per finished day. The server
// sends the sections with their own labels, so an old report still reads as it
// was saved even after the lines change.
import { useEffect, useState } from 'react';
import { CartesianGrid, Line as Plot, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import SummarizeIcon from '@mui/icons-material/SummarizeOutlined';
import { dailyReportsApi } from '../../lib/endpoints';
import { PageHeader, Card, EmptyState, Btn, Badge, Skeleton, TableWrap, TH, TD, TR, useToast, input, lmsTokens } from '../../lib/lmsUi';

const { INK, MUTE, FAINT, LINE } = lmsTokens;

const fmtValue = (v, kind) => {
  if (v == null) return null;
  if (kind === 'money') return `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  if (kind === 'date') return fmtShort(v);
  return kind === 'count' ? Number(v).toLocaleString('en-IN') : v;
};
const fmtShort = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const isNumber = (kind) => kind === 'money' || kind === 'count';

const Line = ({ line }) => {
  const value = fmtValue(line.value, line.kind);
  return (
    <div style={{ padding: '12px 14px', border: `1px solid ${LINE}`, borderRadius: 12, minWidth: 0 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5, color: MUTE }}>
        {line.label}{line.estimate && <Badge tone="warning">Estimate</Badge>}
      </div>
      {value == null
        ? <div style={{ fontSize: 14, color: FAINT, marginTop: 6 }}>Not recorded yet</div>
        : <div style={{ fontSize: line.kind === 'text' ? 15 : 22, fontWeight: 700, color: INK, marginTop: 4, overflowWrap: 'anywhere' }}>{value}</div>}
      {value != null && line.compare?.map((c) => <div key={c.label} style={{ fontSize: 12, color: MUTE, marginTop: 3 }}>{c.label}: {fmtValue(c.value, line.kind)}</div>)}
      {value != null && line.note && <div style={{ fontSize: 12, color: MUTE, marginTop: 3 }}>{line.note}</div>}
    </div>
  );
};

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const Chart = ({ chart }) => (
  <div style={{ border: `1px solid ${LINE}`, borderRadius: 12, padding: '12px 14px 6px', minWidth: 0 }}>
    <div style={{ fontSize: 13, fontWeight: 700, color: INK, marginBottom: 8 }}>{chart.title}</div>
    <ResponsiveContainer width="100%" height={190}>
      <LineChart data={chart.points} margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="#eef1f5" />
        <XAxis dataKey="date" tickFormatter={(d) => fmtShort(d).slice(0, -5)} tick={{ fontSize: 11, fill: MUTE }} tickLine={false} axisLine={{ stroke: LINE }} minTickGap={26} />
        <YAxis width={44} tickFormatter={(n) => compact.format(n)} tick={{ fontSize: 11, fill: MUTE }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip formatter={(v) => [fmtValue(v, chart.kind), chart.kind === 'money' ? 'Amount' : 'Number']} labelFormatter={fmtShort} contentStyle={{ borderRadius: 10, border: `1px solid ${LINE}`, fontSize: 12.5 }} />
        <Plot type="linear" dataKey="value" stroke="#2F5D9B" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

const Rows = ({ table }) => (
  <div>
    <TableWrap minWidth={table.columns.length * 105} maxHeight={table.title ? 420 : undefined}>
      <thead><tr>{table.columns.map((c) => <TH key={c.key} align={isNumber(c.kind) ? 'right' : 'left'} style={{ whiteSpace: 'normal', minWidth: isNumber(c.kind) ? 80 : 120 }}>{c.label}</TH>)}</tr></thead>
      <tbody>
        {table.rows.map((r, i) => (
          <TR key={i}>{table.columns.map((c) => <TD key={c.key} align={isNumber(c.kind) ? 'right' : 'left'}>{fmtValue(r[c.key], c.kind) || '—'}</TD>)}</TR>
        ))}
        {table.total && <TR>{table.columns.map((c) => <TD key={c.key} align={isNumber(c.kind) ? 'right' : 'left'} style={{ fontWeight: 700, position: 'sticky', bottom: 0, background: '#f9fafb' }}>{table.total[c.key] == null ? '' : fmtValue(table.total[c.key], c.kind)}</TD>)}</TR>}
      </tbody>
    </TableWrap>
  </div>
);

// The main lists are open; the rest open with a click, so the page stays short.
const Table = ({ table }) => {
  const body = table.rows.length ? <Rows table={table} /> : <div style={{ fontSize: 13.5, color: MUTE }}>{table.empty}</div>;
  if (!table.title) return body;
  return (
    <details open={table.open || undefined} style={{ marginTop: 12, border: `1px solid ${LINE}`, borderRadius: 12, padding: '0 14px 12px' }}>
      <summary style={{ cursor: 'pointer', fontSize: 13.5, fontWeight: 700, color: INK, padding: '12px 0 0' }}>
        {table.title}{table.rows.length > 0 && <span style={{ color: MUTE, fontWeight: 500 }}> ({table.rows.length})</span>}
      </summary>
      <div style={{ marginTop: 10 }}>{body}</div>
    </details>
  );
};

export default function DailyReport() {
  const [dates, setDates] = useState(null); // newest first
  const [date, setDate] = useState('');
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(''); // 'pdf' | 'excel' | 'create'
  const [version, setVersion] = useState(0); // bumped when today's report is made again
  const toast = useToast();

  useEffect(() => {
    dailyReportsApi.dates()
      .then((r) => { setDates(r?.data || []); setDate(r?.data?.[0] || ''); })
      .catch((e) => { setError(e.message); setDates([]); });
  }, []);

  useEffect(() => {
    if (!date) return undefined;
    let live = true;
    setReport(null); setError('');
    dailyReportsApi.get(date).then((r) => { if (live) setReport(r?.data); }).catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [date, version]);

  const download = async (kind) => {
    setBusy(kind);
    try {
      if (kind === 'excel') await dailyReportsApi.download(date);
      // The link is marked as a download, so the browser saves it and stays on this page.
      else window.location.assign((await dailyReportsApi.pdf(date)).data.url);
    } catch (e) { toast.show(e.message); } finally { setBusy(''); }
  };

  const createNow = async () => {
    setBusy('create');
    try {
      const { date: today } = (await dailyReportsApi.createNow()).data;
      setDates((await dailyReportsApi.dates())?.data || []);
      setDate(today); setVersion((v) => v + 1); setError('');
      toast.show('Report created for today so far. Tonight it is replaced by the full day.');
    } catch (e) { toast.show(e.message); } finally { setBusy(''); }
  };

  const older = dates?.find((d) => d < date);
  const newer = dates?.filter((d) => d > date).at(-1);

  return (
    <div style={{ padding: '0 20px 32px', maxWidth: 1200, margin: '0 auto' }}>
      <PageHeader
        title="Daily Report" icon={SummarizeIcon}
        subtitle="Saved automatically every night for the day that just ended."
        right={dates && (
          <>
            {dates.length > 0 && (
              <>
                <Btn variant="ghost" size="sm" disabled={!older} onClick={() => setDate(older)} aria-label="Earlier day">‹</Btn>
                <input
                  type="date" aria-label="Report date" value={date} min={dates.at(-1)} max={dates[0]}
                  onChange={(e) => e.target.value && setDate(e.target.value)} style={{ ...input, width: 160 }}
                />
                <Btn variant="ghost" size="sm" disabled={!newer} onClick={() => setDate(newer)} aria-label="Later day">›</Btn>
                <Btn variant="ghost" onClick={() => download('excel')} disabled={!!busy || !report}>{busy === 'excel' ? 'Preparing…' : 'Excel'}</Btn>
                <Btn onClick={() => download('pdf')} disabled={!!busy || !report}>{busy === 'pdf' ? 'Preparing…' : 'Download PDF'}</Btn>
              </>
            )}
            <Btn variant={dates.length ? 'subtle' : 'primary'} onClick={createNow} disabled={!!busy}>{busy === 'create' ? 'Creating…' : 'Create report now'}</Btn>
          </>
        )}
      />

      {error && <Card><EmptyState icon="📄" title={error} /></Card>}
      {!error && dates?.length === 0 && <Card><EmptyState icon="🌙" title="No report yet" text="The first one is saved tonight, just after midnight. You can also create today's now." /></Card>}
      {!error && (dates === null || (date && !report)) && <Card><Skeleton h={18} w="30%" /><div style={{ height: 12 }} /><Skeleton h={90} /></Card>}

      {report && !error && (
        <>
          <div style={{ fontSize: 13.5, color: MUTE, marginBottom: 14 }}>
            <strong style={{ color: INK }}>{fmtDay(report.date)}</strong>
            {report.is_final === false && <> <Badge tone="info">Day so far</Badge></>}
            {' · '}saved {new Date(report.generated_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
          </div>
          <nav aria-label="Report sections" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            {report.sections.map((s) => <Btn key={s.key} variant="ghost" size="sm" onClick={() => document.getElementById(`dr-${s.key}`)?.scrollIntoView({ behavior: 'smooth' })}>{s.title}</Btn>)}
          </nav>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
            {report.sections.map((s) => (
              <section key={s.key} id={`dr-${s.key}`} style={{ scrollMarginTop: 80, minWidth: 0 }}>
              <Card title={s.title} style={{ minWidth: 0, ...(s.key === 'attention' && { borderColor: '#f59e0b' }) }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap: 10 }}>
                  {s.lines.map((l) => <Line key={l.label} line={l} />)}
                </div>
                {s.charts?.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(380px, 100%), 1fr))', gap: 10, marginTop: 12 }}>
                    {s.charts.map((c) => <Chart key={c.title} chart={c} />)}
                  </div>
                )}
                {s.tables.filter((t) => t.rows.length || t.empty).map((t) => <Table key={t.title} table={t} />)}
              </Card>
              </section>
            ))}
          </div>
        </>
      )}
      {toast.node}
    </div>
  );
}
