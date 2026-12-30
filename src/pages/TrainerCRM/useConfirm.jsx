import { useState } from 'react';
import { Confirm } from '../../components/TrainerKit';

// → [dialog, ask]. Call ask({ title, text, yes, danger, reason, run }).
export default function useConfirm() {
  const [question, ask] = useState(null);
  return [question && <Confirm key={question.title} ask={question} onClose={() => ask((q) => (q === question ? null : q))} />, ask];
}
