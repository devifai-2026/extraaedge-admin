import { useSearchParams } from 'react-router-dom';
import { Loaded, Page, Panel } from '../../components/TrainerKit';
import { useLoad } from '../../components/TrainerKit/util';
import { crmApi } from '../../lib/trainerCrmApi';
import StudentsTable from './StudentsTable';

export default function Students() {
  const [params, setParams] = useSearchParams();
  const q = useLoad(() => crmApi.students());
  const show = ['risk', 'none'].includes(params.get('show')) ? params.get('show') : 'all';
  return (
    <Page title="Students" sub="At risk means attendance below 75%, 2 missed classes in a row, 2 overdue assignments, or an average below 40%">
      <Panel><Loaded q={q} rows={10}>{(rows) => <StudentsTable key={show} linked={params.get('course')} rows={rows} reload={q.reload} first={show} openId={params.get('student')} onClosed={() => setParams((p) => { p.delete('student'); return p; }, { replace: true })} />}</Loaded></Panel>
    </Page>
  );
}
