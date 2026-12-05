// Placement Dashboard — home for the placement team: companies, live openings,
// and applications pipeline. KPIs + firing land in E5; quick links are live.
import { useEffect, useState } from 'react';
import { Box } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import BusinessIcon from '@mui/icons-material/BusinessOutlined';
import WorkIcon from '@mui/icons-material/WorkOutlineOutlined';
import PeopleIcon from '@mui/icons-material/PeopleAltOutlined';
import { auth } from '../../lib/api';
import { placementApi } from '../../lib/endpoints';
import { Card, StatGrid, StatTile, Btn, ACCENT } from '../../lib/lmsUi';
import DateRangeFilter from '../../components/DateRangeFilter/DateRangeFilter';
import { useDateRangeParams } from '../../components/DateRangeFilter/useDateRangeParams';

export default function PlacementDashboard() {
  const navigate = useNavigate();
  const me = auth.getUser();
  const [c, setC] = useState(null);
  const { range, setRange, params, active } = useDateRangeParams();
  useEffect(() => { placementApi.counts(params).then((r) => setC(r?.data ?? r)).catch(() => {}); }, [params]);
  const v = (n) => (c ? (c[n] ?? 0) : '—');
  return (
    <Box sx={{ p: 3, maxWidth: 1100, mx: 'auto' }}>
      <div style={{ background: `linear-gradient(120deg, ${ACCENT} 0%, #0e1729 130%)`, color: '#fff', borderRadius: 18, padding: '24px 28px', margin: '18px 0 20px', boxShadow: `0 18px 40px -22px ${ACCENT}` }}>
        <div style={{ fontSize: 13, opacity: 0.85, fontWeight: 600 }}>Placement workspace</div>
        <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.4, margin: '4px 0 6px' }}>Hi {me?.name?.split(' ')[0] || 'there'} 👋</div>
        <div style={{ fontSize: 13.5, opacity: 0.92 }}>Manage company profiles, publish job openings, and place your students.</div>
      </div>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1, mb: 1.5 }}>
        {active && <span style={{ fontSize: 12.5, color: '#64748b' }}>Openings and applications created in the selected period</span>}
        <DateRangeFilter range={range} setRange={setRange} />
      </Box>
      <StatGrid>
        <StatTile icon={BusinessIcon} label="Companies" value={v('companies')} />
        <StatTile icon={WorkIcon} tint="#2563eb" label="Open positions" value={v('open_positions')} sub={c ? `${c.closed_positions} closed` : undefined} />
        <StatTile icon={PeopleIcon} tint="#7c3aed" label="Applications" value={v('applications')} sub={c ? `${c.fired ?? 0} fired · ${c.applied ?? 0} in pipeline` : undefined} />
        <StatTile icon={PeopleIcon} tint="#059669" label="Placed" value={v('selected')} sub={c ? `${c.offers ?? 0} offer${(c.offers ?? 0) === 1 ? '' : 's'} · ${c.applications ? Math.round(100 * (c.selected / c.applications)) : 0}% of applicants` : undefined} />
      </StatGrid>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <Card title="Companies" icon={BusinessIcon}>
          <div style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>Maintain hiring-partner profiles (single or bulk upload).</div>
          <Btn onClick={() => navigate('/placement/companies')}>Manage companies →</Btn>
        </Card>
        <Card title="Job openings" icon={WorkIcon}>
          <div style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>Create openings, set eligibility criteria, and fire to matched students.</div>
          <Btn variant="ghost" onClick={() => navigate('/placement/openings')}>Openings →</Btn>
        </Card>
        <Card title="Applications" icon={PeopleIcon}>
          <div style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>Track each opening's applicants through the hiring pipeline.</div>
          <Btn variant="ghost" onClick={() => navigate('/placement/applications')}>Applications →</Btn>
        </Card>
      </div>
    </Box>
  );
}
