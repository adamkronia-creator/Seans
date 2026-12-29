import { TASK_META } from '../../data/libraryMeta';
import { lazy, Suspense, type ComponentProps } from 'react';
import { ScreenSkeleton } from '../Skeleton/Skeleton';

export const loadTaskSettings = () => import('./TaskSettings');
const Loaded = lazy(() => loadTaskSettings().then((m) => ({ default: m.TaskSettings })));

/** Настройки задания грузятся отдельным файлом в библиотеке или при прямом переходе; пока он идет — заготовка экрана */
export function TaskSettings(props: ComponentProps<typeof Loaded>) {
  const id = props.task.variantBaseId ?? props.task.id;
  return (
    <Suspense fallback={<ScreenSkeleton settings={!props.sent && !props.incoming}
      material={{ kind: 'task', id, diary: TASK_META[id]?.shape === 'diary' }} />}>
      <Loaded {...props} />
    </Suspense>
  );
}
