import { TASK_META } from '../../data/libraryMeta';
import { lazy, Suspense, type ComponentProps } from 'react';
import { ScreenSkeleton } from '../Skeleton/Skeleton';

const Loaded = lazy(() => import('./TaskSettings').then((m) => ({ default: m.TaskSettings })));

/** Настройки задания грузятся отдельным файлом при первом открытии; пока он идет — заготовка экрана */
export function TaskSettings(props: ComponentProps<typeof Loaded>) {
  const id = props.task.variantBaseId ?? props.task.id;
  return (
    <Suspense fallback={<ScreenSkeleton settings={!props.sent && !props.incoming}
      material={{ kind: 'task', id, diary: TASK_META[id]?.shape === 'diary' }} />}>
      <Loaded {...props} />
    </Suspense>
  );
}
