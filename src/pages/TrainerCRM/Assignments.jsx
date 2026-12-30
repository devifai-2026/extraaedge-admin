import { useSearchParams } from 'react-router-dom';
import { Page, Panel, Tabs } from '../../components/TrainerKit';
import TrainerInterviews from '../Trainer/TrainerInterviews';
import AssignmentsTable from './AssignmentsTable';

export default function Assignments() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'interviews' ? 'interviews' : 'work';
  return (
    <Page title="Assignments" sub="Homework, tests and projects for every batch"
      tabs={<Tabs value={tab} onChange={(t) => setParams(t === 'work' ? {} : { tab: t })} items={[{ key: 'work', label: 'Homework, tests, projects' }, { key: 'interviews', label: 'Mock interviews' }]} />}>
      <Panel>{tab === 'work' ? <AssignmentsTable /> : <TrainerInterviews embedded />}</Panel>
    </Page>
  );
}
