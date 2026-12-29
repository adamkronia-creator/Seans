import { testSettings } from '../../data/testSettings';
import { lazy, Suspense, type ComponentProps } from 'react';
import { getPendingPass } from '../../data/selfTest';
import { ScreenSkeleton } from '../Skeleton/Skeleton';

/*
 * Настройки теста, бланк, пример заключения и прохождение — самая тяжелая часть кода, и нужна она не сразу.
 * Поэтому грузится отдельным файлом при открытии библиотеки тестов или самого теста, а пока он идет — заготовка экрана.
 */
export const loadTestSettings = () => import('./TestSettings');
const Loaded = lazy(() => loadTestSettings().then((m) => ({ default: m.TestSettings })));

export function TestSettings(props: ComponentProps<typeof Loaded>) {
  return (
    <Suspense fallback={<ScreenSkeleton settings={!props.sent && !getPendingPass(props.test.id)}
      material={{ kind: 'test', id: props.test.id, forms: testSettings(props.test).forms?.length ?? 0 }} />}>
      <Loaded {...props} />
    </Suspense>
  );
}
