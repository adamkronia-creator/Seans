import { testSettings } from '../../data/testSettings';
import { lazy, Suspense, type ComponentProps } from 'react';
import { getPendingPass } from '../../data/selfTest';
import { ScreenSkeleton } from '../Skeleton/Skeleton';

/*
 * Настройки теста, бланк, пример заключения и прохождение — самая тяжелая часть кода, и нужна она не сразу.
 * Поэтому грузится отдельным файлом при первом открытии теста, а пока он идет — заготовка экрана.
 */
const Loaded = lazy(() => import('./TestSettings').then((m) => ({ default: m.TestSettings })));

export function TestSettings(props: ComponentProps<typeof Loaded>) {
  const method = props.test.prototypeOf ?? props.test;
  return (
    <Suspense fallback={<ScreenSkeleton settings={!props.sent && !getPendingPass(props.test.id)}
      material={{ kind: 'test', id: method.id, forms: testSettings(method).forms?.length ?? 0 }} />}>
      <Loaded {...props} />
    </Suspense>
  );
}
