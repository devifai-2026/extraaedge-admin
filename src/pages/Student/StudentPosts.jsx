// The student's side of the batch channel: the same screen trainers use.
import { useEffect, useMemo, useState } from 'react';
import { studentApi, studentFetch } from '../../lib/studentApi';
import { joinStudentBatch, onStudentSocketEvent } from '../../lib/studentSocket';
import { studentPostsApi } from '../../lib/trainerCrmApi';
import { Empty, Failed, Panel, Skeleton, Toasts } from '../../components/TrainerKit';
import { uploadFile, useLoad } from '../../components/TrainerKit/util';
import Posts from '../TrainerCRM/Posts';

const upload = (f, onPct) => uploadFile(f, 'material', { onPct, presign: (file, type) => studentApi.profilePresign({ kind: 'cv', content_type: type, size_bytes: file.size, filename: file.name }) });

export default function StudentPosts() {
  const q = useLoad(() => studentApi.myCourse());
  const [api] = useState(() => studentPostsApi(studentFetch));
  const batch = useMemo(() => q.data?.batch, [q.data]);
  useEffect(() => { if (batch?.id) joinStudentBatch(batch.id); }, [batch?.id]);
  return (
    <div className="tk" style={{ '--primary': 'var(--lms-accent)', paddingTop: 20 }}>
      <h1 className="tk-title" style={{ marginBottom: 12 }}>{batch ? `${batch.name} posts` : 'Batch posts'}</h1>
      <Panel>
        {q.loading ? <Skeleton /> : q.error ? <Failed error={q.error} retry={q.reload} />
          : !batch ? <Empty title="You are not in a batch yet" text="Posts appear here once your institute adds you to one." />
            : <Posts batchId={batch.id} api={api} onSocketEvent={onStudentSocketEvent} upload={upload} />}
      </Panel>
      <Toasts />
    </div>
  );
}
