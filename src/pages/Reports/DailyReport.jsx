// Daily Report (super admin): one saved report per finished day. The server
// sends the sections with their own labels, so an old report still reads as it
// was saved even after the lines change.
import { useEffect, useState } from 'react';
import SummarizeIcon from '@mui/icons-material/SummarizeOutlined';
import { dailyReportsApi } from '../../lib/endpoints';
import { PageHeader, Card, EmptyState, Btn, Badge, Skeleton, TableWrap, TH, TD, TR, useToast, input, lmsTokens } from '../../lib/lmsUi';

const { INK, MUTE, FAINT, LINE } = lmsTokens;

const fmtValue = (v, kind) => {
  if (v == null) return null;
  if (kind === 'money') return `₹${Number(v).toLocaleString('en-IN')}`;
  return kind === 'count' ? Number(v).toLocaleString('en-IN') : v;
};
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
      {value != null && line.note && <div style={{ fontSize: 12, color: MUTE, marginTop: 3 }}>{line.note}</div>}
    </div>
  );
};

const Table = ({ table }) => (
  <div style={{ marginTop: 18 }}>
    <div style={{ fontSize: 13, fontWeight: 700, color: INK, marginBottom: 6 }}>{table.title}</div>
    <TableWrap minWidth={table.columns.length * 105} maxHeight={420}>
      <thead><tr>{table.columns.map((c) => <TH key={c.key} align={isNumber(c.kind) ? 'right' : 'left'} style={{ whiteSpace: 'normal', minWidth: isNumber(c.kind) ? 80 : 120 }}>{c.label}</TH>)}</tr></thead>
      <tbody>
        {table.rows.map((r, i) => (
          <TR key={i}>{table.columns.map((c) => <TD key={c.key} align={isNumber(c.kind) ? 'right' : 'left'}>{fmtValue(r[c.key], c.kind) || '—'}</TD>)}</TR>
        ))}
      </tbody>
    </TableWrap>
  </div>
);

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
          <div style={{ display: 'grid', gap: 16 }}>
            {report.sections.map((s) => (
              <Card key={s.key} title={s.title} style={{ minWidth: 0 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
                  {s.lines.map((l) => <Line key={l.label} line={l} />)}
                </div>
                {s.tables.filter((t) => t.rows.length).map((t) => <Table key={t.title} table={t} />)}
              </Card>
            ))}
          </div>
        </>
      )}
      {toast.node}
    </div>
  );
}
