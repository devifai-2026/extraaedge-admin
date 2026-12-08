import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { leadsApi } from '../../lib/endpoints';
import { IconLead } from './icons';
import { colorFor, initials } from './chatMedia';

// A shared lead rendered as a compact card. Tapping it navigates to the lead in
// the browser via the existing deep-link (/leadlist?focus=<id>) and closes the
// chat overlay so the lead is visible underneath.
export default function LeadChip({ leadId, onNavigate }) {
  const navigate = useNavigate();
  const [lead, setLead] = useState(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let alive = true;
    leadsApi.get(leadId)
      .then((res) => { if (alive) setLead(res?.data ?? res); })
      .catch(() => { if (alive) setErr(true); });
    return () => { alive = false; };
  }, [leadId]);

  const go = () => {
    if (onNavigate) onNavigate();
    navigate(`/leadlist?focus=${leadId}`);
  };

  const name = lead?.name || (err ? 'Lead unavailable' : 'Loading…');
  const sub = lead ? [lead.stage_name, lead.assigned_to_name].filter(Boolean).join(' · ') : '';

  return (
    <div className="chat-leadchip" onClick={go} role="button" tabIndex={0} title="Open lead">
      <span className="chat-ava md" style={{ background: colorFor(name) }}>{lead ? initials(name) : <IconLead style={{ width: 18, height: 18 }} />}</span>
      <div className="chat-leadchip-body">
        <div className="chat-leadchip-name">{name}</div>
        {sub && <div className="chat-leadchip-sub">{sub}</div>}
        <span className="chat-leadchip-pill">Open lead →</span>
      </div>
    </div>
  );
}
