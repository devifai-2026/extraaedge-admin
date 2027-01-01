// Draws a graph from the rows the server kept, never from numbers in the text.
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DataTable } from './Markdown';

// Checked for colour-blind readers in this order; do not reorder.
const COLORS = ['#2F5D9B', '#D64545', '#1BAF7A', '#EDA100', '#7A5AC9', '#E87BA4'];
const full = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const short = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const tick = (n) => (Math.abs(n) >= 10000 ? short.format(n) : full.format(n));
const AXIS = { tick: { fontSize: 11.5, fill: '#666' }, tickLine: false, axisLine: { stroke: '#c2c2c2' } };
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const moves = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function Tip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="ask-tip">
      <div>{payload[0].payload.label ?? label}</div>
      {payload.map((p) => <div key={p.dataKey ?? p.name}><i style={{ background: p.payload.fill ?? p.color }} /><strong>{full.format(p.value)}</strong>{p.dataKey !== 'value' && <span>{p.name}</span>}</div>)}
    </div>
  );
}

const Legend = ({ items }) => <ul className="ask-legend">{items.map((x) => <li key={x.name}><i style={{ background: x.color }} />{x.name}{x.value !== undefined && <strong>{x.value}</strong>}</li>)}</ul>;

function Bars({ data, series }) {
  // Names are long here (courses, people), so rows are easier to read than columns.
  const rows = data.length > 8 || data.some((d) => d.label.length > 9);
  const thick = series.length > 1 ? 11 : 18;
  const bars = series.map((s) => (
    <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} maxBarSize={24} barSize={rows ? thick : undefined} radius={rows ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive={moves()} animationDuration={600}>
      {series.length === 1 && data.length <= 20 && <LabelList dataKey={s.key} position={rows ? 'right' : 'top'} formatter={tick} style={{ fontSize: 11.5, fill: '#444' }} />}
    </Bar>
  ));
  if (rows) {
    const width = Math.min(150, 14 + Math.max(...data.map((d) => cut(d.label, 20).length)) * 7);
    return (
      <ResponsiveContainer width="100%" height={data.length * (series.length * (thick + 2) + 12) + 34}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 44, bottom: 0, left: 0 }} barGap={2}>
          <CartesianGrid horizontal={false} stroke="#e7e7e7" />
          <XAxis type="number" {...AXIS} axisLine={false} tickFormatter={tick} allowDecimals={false} />
          <YAxis type="category" dataKey="label" width={width} interval={0} {...AXIS} tickFormatter={(s) => cut(s, 20)} />
          <Tooltip content={<Tip />} cursor={{ fill: 'rgba(47,93,155,.07)' }} />
          {bars}
        </BarChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="#e7e7e7" />
        <XAxis dataKey="label" interval={0} {...AXIS} />
        <YAxis width={46} {...AXIS} axisLine={false} tickFormatter={tick} allowDecimals={false} />
        <Tooltip content={<Tip />} cursor={{ fill: 'rgba(47,93,155,.07)' }} />
        {bars}
      </BarChart>
    </ResponsiveContainer>
  );
}

const Lines = ({ data, series }) => (
  <ResponsiveContainer width="100%" height={230}>
    <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
      <CartesianGrid vertical={false} stroke="#e7e7e7" />
      <XAxis dataKey="label" {...AXIS} minTickGap={18} tickFormatter={(s) => cut(s, 12)} />
      <YAxis width={46} {...AXIS} axisLine={false} tickFormatter={tick} allowDecimals={false} />
      <Tooltip content={<Tip />} cursor={{ stroke: '#c2c2c2' }} />
      {series.map((s) => <Line key={s.key} type="linear" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeLinecap="round" dot={data.length <= 12 ? { r: 4, fill: s.color, stroke: '#fff', strokeWidth: 2 } : false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={moves()} animationDuration={700} />)}
    </LineChart>
  </ResponsiveContainer>
);

function Parts({ data }) {
  const slices = data.map((d, i) => ({ label: d.label, name: d.label, value: d.v0, fill: COLORS[i] }));
  const total = slices.reduce((n, s) => n + s.value, 0);
  return (
    <div className="ask-pie">
      <ResponsiveContainer width="100%" height={180}>
        <PieChart>
          <Pie data={slices} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} stroke="#fff" strokeWidth={2} isAnimationActive={moves()} animationDuration={600} />
          <Tooltip content={<Tip />} />
        </PieChart>
      </ResponsiveContainer>
      <Legend items={slices.map((s) => ({ name: s.name, color: s.fill, value: `${full.format(s.value)} (${total ? Math.round((s.value / total) * 100) : 0}%)` }))} />
    </div>
  );
}

export default function Graph({ block, words }) {
  const [table, setTable] = useState(false);
  const { data, title } = block;
  const series = block.series.map((s, i) => ({ ...s, color: COLORS[i] }));
  // A ring needs few parts, all above zero. Anything else is clearer as bars.
  const pie = block.kind === 'pie' && data.length <= COLORS.length && data.every((d) => d.v0 > 0);
  const top = (s) => Math.max(...data.map((d) => Math.abs(d[s.key])), 1);
  // Rupees and counts do not share one scale: give each its own graph.
  const apart = series.length > 1 && Math.max(...series.map(top)) / Math.min(...series.map(top)) > 20;
  const Shape = block.kind === 'line' && data.length > 1 ? Lines : Bars;
  const shape = () => {
    if (pie) return <Parts data={data} />;
    if (apart) return series.map((s) => <div key={s.key}><div className="ask-graph-part">{s.name}</div><Shape data={data} series={[s]} /></div>);
    return <>{series.length > 1 && <Legend items={series} />}<Shape data={data} series={series} /></>;
  };
  return (
    <figure className="ask-graph">
      <figcaption>{title}<button type="button" onClick={() => setTable((v) => !v)}>{table ? words.graph : words.table}</button></figcaption>
      {table ? <DataTable head={['', ...series.map((s) => s.name)]} rows={data.map((d) => [{ show: d.label }, ...series.map((s) => ({ show: full.format(d[s.key]), number: true }))])} /> : shape()}
    </figure>
  );
}
