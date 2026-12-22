import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { reducedMotion } from '../../utils/swipe';
import ArrowLeft from '../../assets/icons/solar/arrow-left.svg?react';
import { Illustration } from '../../components/EmptyState/ChatEmpty';
import { TestWallpaper } from '../../components/TestSettings/TestWallpaper';
import { FormPanel } from '../../components/TestSettings/FormPanel';
import '../../components/TestSettings/TaskHeader.css';
import '../../components/TestSettings/TaskSettings.css';
import '../../components/TestSettings/TestDocument.css';
import { useTabAction } from '../../components/TabBar/useTabAction';
import { goBack } from '../../router';
import './CollectionLayout.css';

export function FolderDone() {
  useTabAction({ icon: 'done', label: 'Готово', disabled: false, onClick: () => goBack('/') });
  return null;
}

export function CollectionHeader({ multiple = false }: { multiple?: boolean }) {
  return (
    <>
      <TestWallpaper />
      <header className="collection-header task-pass-header">
        <div className="task-pass-header__row">
          <button type="button" className="task-pass-header__action task-header-disc task-header-disc--start"
            aria-label="Назад" onClick={() => goBack('/')}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <h1 className="task-pass-header__title">{multiple ? 'Настройка сборников' : 'Настройка сборника'}</h1>
        </div>
      </header>
    </>
  );
}

export function CollectionIntro({ children }: { children: ReactNode }) {
  return <div className="collection-intro"><Illustration scene="folder" />{children}</div>;
}

/** При переносе второго чипса под первый поле ввода остаётся под пальцем в начале перехода. */
export function CollectionSamples({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  useLayoutEffect(() => {
    const samples = ref.current;
    if (!samples) return;
    const before = height.current;
    height.current = samples.offsetHeight;
    if (!before || before === height.current || reducedMotion()) return;
    const timing = { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' };
    samples.animate([{ marginBottom: `${before - height.current}px` }, { marginBottom: '0px' }], timing);
    samples.lastElementChild?.animate([{ opacity: 0 }, { opacity: 1 }], timing);
  });
  return <div ref={ref} className="collection-samples">{children}</div>;
}

export function CollectionPanel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <FormPanel title={title} action={action} diary className="task-settings__panel collection-panel">
      {() => children}
    </FormPanel>
  );
}
