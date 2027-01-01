import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { chatApi } from '../../lib/endpoints';
import { useTrainerCrm } from '../../lib/useTrainerCrm';
import { isTrainingRole, isRole, ROLES } from '../../lib/rbac';
import { fmtWhen } from '../TrainerKit/util';
import { colorFor, initials } from './chatMedia';
import { useChat } from './ChatProvider';

const NAME = { student: 'student', batch: 'batch', class: 'class' };
const line = (c) => [c.program_name, c.batch_name, c.starts_at && fmtWhen(c.starts_at), c.start_date && `starts ${c.start_date.split('-').reverse().join('-')}`].filter(Boolean).join(' · ');

// A shared student, batch or class. The server answers as the person reading, so
// someone without access sees only that something was shared.
export default function RecordCard({ msg, readOnly }) {
  const navigate = useNavigate();
  const chat = useChat();
  const crm = useTrainerCrm().enabled;
  const [card, setCard] = useState(undefined);

  useEffect(() => {
    if (readOnly) return undefined;
    let live = true;
    chatApi.card(msg.id).then((r) => { if (live) setCard(r?.data?.card ?? null); }).catch(() => { if (live) setCard(null); });
    return () => { live = false; };
  }, [msg.id, readOnly]);

  if (readOnly) return <span className="chat-text">Shared a {NAME[msg.kind]}</span>;
  if (card === undefined) return <div className="chat-leadchip is-plain">Loading…</div>;
  if (!card) return <div className="chat-leadchip is-plain">A {NAME[msg.kind]} was shared. It was removed, or you do not have access to it.</div>;

  const training = crm && (isTrainingRole() || isRole(ROLES.SUPER_ADMIN, ROLES.BRANCH_MANAGER));
  const to = {
    student: training ? `/trainer/students?student=${card.id}` : isRole(ROLES.TRAINER) ? '/trainer/students' : `/placement/students/${card.id}`,
    batch: training ? `/trainer/batches/${card.id}` : null,
    class: training ? `/trainer/class/${card.id}` : null,
  }[card.kind];
  const body = (
    <>
      <span className="chat-ava md" style={{ background: colorFor(card.name) }} aria-hidden="true">{initials(card.name)}</span>
      <span className="chat-leadchip-body">
        <span className="chat-leadchip-name">{card.name}</span>
        <span className="chat-leadchip-sub">{line(card) || 'No course'}</span>
        {to && <span className="chat-leadchip-pill">Open {NAME[card.kind]} →</span>}
      </span>
    </>
  );
  return to
    ? <button type="button" className="chat-leadchip" onClick={() => { chat?.closeChat(); navigate(to); }}>{body}</button>
    : <div className="chat-leadchip is-still">{body}</div>;
}
