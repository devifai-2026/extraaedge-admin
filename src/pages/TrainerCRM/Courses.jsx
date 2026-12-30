import { useNavigate } from 'react-router-dom';
import { DataTable, Empty, Loaded, Page, Panel, Tag } from '../../components/TrainerKit';
import { plural, useLoad } from '../../components/TrainerKit/util';
import { coursesApi } from '../../lib/endpoints';

export default function Courses() {
  const navigate = useNavigate();
  const q = useLoad(() => coursesApi.list());
  return (
    <Page title="Courses" sub="Set the syllabus once. Every batch follows it.">
      <Panel><Loaded q={q} rows={8}>{(rows) => (
        <DataTable rows={rows} search={(c) => `${c.name} ${c.code || ''}`} onRow={(c) => navigate(`/trainer/courses/${c.id}`)} minWidth={760}
          empty={<Empty title="No courses yet" text="An admin adds you to a course as head trainer or trainer." />} columns={[
            { key: 'name', label: 'Course', render: (c) => <><div className="tk-b">{c.name}</div><div className="tk-mute tk-small">{[c.code, c.duration_value && `${c.duration_value} ${c.duration_unit}`].filter(Boolean).join(', ')}</div></> },
            { key: 'head_trainer_name', label: 'Head trainer', render: (c) => c.head_trainer_name || <span className="tk-faint">None</span> },
            { key: 'module_count', label: 'Syllabus', value: (c) => Number(c.module_count) || 0, render: (c) => (Number(c.module_count) ? plural(Number(c.module_count), 'module') : <Tag tone="warn">Not added</Tag>) },
            { key: 'batch_count', label: 'Batches', align: 'r', value: (c) => Number(c.batch_count) || 0, render: (c) => Number(c.batch_count) || <Tag tone="warn">None</Tag> },
            { key: 'type', label: 'Mode', render: (c) => c.type || '—' },
          ]} />
      )}</Loaded></Panel>
    </Page>
  );
}
