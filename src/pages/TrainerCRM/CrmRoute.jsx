// Every /trainer address goes through here, so one switch decides whether the
// new or the old page answers, and no saved link or notification breaks.
import { lazy, Suspense } from 'react';
import { Navigate, useParams, useLocation } from 'react-router-dom';
import { Skeleton } from '../../components/TrainerKit';
import { useTrainerCrm } from '../../lib/useTrainerCrm';

const NEW = {
  home: lazy(() => import('./Home')), calendar: lazy(() => import('./Calendar')), batches: lazy(() => import('./Batches')), batch: lazy(() => import('./Batch')),
  courses: lazy(() => import('./Courses')), course: lazy(() => import('./Course')), klass: lazy(() => import('./ClassPage')), assignments: lazy(() => import('./Assignments')),
  marking: lazy(() => import('./Marking')), students: lazy(() => import('./Students')), reports: lazy(() => import('./Reports')),
};

// page: the new page. old: the old page's element. to / oldTo: where to go
// when this address only exists on the other side; `:name` is filled in, and
// the query is carried over when the target has none.
export default function CrmRoute({ page, old, to, oldTo }) {
  const { enabled, ready } = useTrainerCrm();
  const params = useParams();
  const { search } = useLocation();
  if (!ready) return <Skeleton rows={8} />;
  const go = (path) => { const p = path.replace(/:(\w+)/g, (_, k) => params[k] ?? ''); return <Navigate to={p.includes('?') ? p : `${p}${search}`} replace />; };
  if (!enabled) return old || go(oldTo);
  if (!page) return go(to);
  const New = NEW[page];
  return <Suspense fallback={<Skeleton rows={8} />}><New key={JSON.stringify(params)} /></Suspense>;
}
