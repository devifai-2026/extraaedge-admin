// Shows an answer's text: paragraphs, headings, lists, tables, bold, italic and
// code. Links, pictures and HTML are never made, whatever the text says.
const inline = (text) => text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g).map((s, i) => {
  if (s.startsWith('**') && s.length > 4) return <strong key={i}>{s.slice(2, -2)}</strong>;
  if (s.startsWith('`') && s.length > 2) return <code key={i}>{s.slice(1, -1)}</code>;
  if (s.startsWith('*') && s.endsWith('*') && s.length > 2) return <em key={i}>{s.slice(1, -1)}</em>;
  return s;
});
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const isRule = (line) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line ?? '') && line.includes('-');
const isNumber = (s) => /^[₹+-]?\s?[\d,०-९]+(\.\d+)?\s?%?$/.test(s);
const LIST = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/;

const parse = (text) => {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const last = out[out.length - 1];
    if (!line.trim()) { out.push({ t: 'gap' }); continue; }
    if (line.trim().startsWith('```')) {
      const code = [];
      while (i + 1 < lines.length && !lines[i + 1].trim().startsWith('```')) { i += 1; code.push(lines[i]); }
      i += 1;
      out.push({ t: 'code', text: code.join('\n') });
    } else if (line.trim().startsWith('|') && isRule(lines[i + 1])) {
      const rows = [];
      const head = cells(line);
      i += 1;
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) { i += 1; rows.push(cells(lines[i])); }
      out.push({ t: 'table', head, rows });
    } else if (/^#{1,6}\s/.test(line)) out.push({ t: 'head', text: line.replace(/^#+\s+/, '') });
    else if (LIST.test(line)) {
      const [, n, item] = line.match(LIST);
      const t = n ? 'ol' : 'ul';
      // A blank line between two points does not start a new list.
      const before = last?.t === 'gap' ? out[out.length - 2] : last;
      if (before?.t === t) { before.items.push(item); if (last.t === 'gap') out.pop(); } else out.push({ t, items: [item], from: n ? Number(n) : undefined });
    } else if (last?.t === 'p') last.text += `\n${line}`;
    else out.push({ t: 'p', text: line });
  }
  return out.filter((b) => b.t !== 'gap');
};

export default function Markdown({ text }) {
  return (
    <div className="ask-md">
      {parse(text).map((b, i) => {
        if (b.t === 'head') return <h4 key={i}>{inline(b.text)}</h4>;
        if (b.t === 'code') return <pre key={i}>{b.text}</pre>;
        if (b.t === 'ul') return <ul key={i}>{b.items.map((x, n) => <li key={n}>{inline(x)}</li>)}</ul>;
        if (b.t === 'ol') return <ol key={i} start={b.from}>{b.items.map((x, n) => <li key={n}>{inline(x)}</li>)}</ol>;
        if (b.t === 'table') {
          return <DataTable key={i} head={b.head.map(inline)} rows={b.rows.map((r) => b.head.map((_, n) => ({ show: inline(r[n] ?? ''), number: isNumber(r[n] ?? '') })))} />;
        }
        return <p key={i}>{inline(b.text)}</p>;
      })}
    </div>
  );
}

export function DataTable({ head, rows }) {
  return (
    <div className="ask-table" tabIndex={0} role="group">
      <table>
        <thead><tr>{head.map((h, i) => <th key={i} className={rows.length && rows.every((r) => r[i].number) ? 'is-number' : ''}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, n) => <td key={n} className={c.number ? 'is-number' : ''}>{c.show}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
