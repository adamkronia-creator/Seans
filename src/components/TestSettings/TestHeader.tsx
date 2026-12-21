import { reducedMotion } from '../../utils/swipe';
import { RollingValue } from './RollingValue';
import { useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import './TestSettingsFeed.css';
import { FavoriteButton } from '../LibraryCard/FavoriteButton';
import { toggleFavorite, toggleTaskFavorite, useFavorites, useTaskFavorites, type LibraryItem } from '../../data/library';
import { BLIND_FALLBACK_TITLE } from '../../data/resultMode';
import './TestSettings.css';

/** Название без аббревиатуры (на случай, если она осталась в заголовке): «BDI: Шкала депрессии А. Бека» → «Шкала депрессии А. Бека» */
export const shortTitle = (title: string) => title.replace(/^[^:]+:\s*/, '');

function HeaderTitle({ label }: { label: string }) {
  const viewport = useRef<HTMLSpanElement>(null);
  const title = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const box = viewport.current!;
    const text = title.current!;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let motion: Animation | undefined;
    function fit() {
      motion?.cancel();
      box.scrollLeft = 0;
      const distance = text.scrollWidth - box.clientWidth;
      if (preference.matches || distance <= 1) return;
      const travel = distance / 32 * 1000;
      const duration = travel + 2400;
      const end = 'translateX(-' + distance + 'px)';
      motion = text.animate([
        { transform: 'none' }, { transform: 'none', offset: 1200 / duration },
        { transform: end, offset: 1 - 1200 / duration }, { transform: end },
      ], { duration, direction: 'alternate', iterations: Infinity });
    }
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    observer.observe(text);
    preference.addEventListener('change', fit);
    return () => {
      observer.disconnect();
      motion?.cancel();
      preference.removeEventListener('change', fit);
    };
  }, [label]);
  return (
    <span className="test-feed__badge" title={label}>
      <span className="header-title" ref={viewport}><span ref={title}>{label}</span></span>
    </span>
  );
}

export interface TestProgress {
  at: number;
  total: number;
  answered: number;
  onOpen: () => void;
}

interface TestHeaderProps {
  progress?: TestProgress;
  actions?: ReactNode;
  barRef?: Ref<HTMLElement>;
  test: LibraryItem;
  /** Задание или тест: у них отдельные «избранные» */
  kind?: 'test' | 'task';
  /** Что открыто под шапкой: «Настройка теста», «Бланк тестирования», «Результат тестирования»… */
  status: string;
  /** Без обработчика кнопка «Назад» неактивна: так в рамке телефона в предпросмотре */
  onBack?: () => void;
  /**
   * Шапка клиента (тест или задание, присланное специалистом, и предпросмотр): те же значок, название и раздел,
   * но без «избранного» — это библиотека специалиста. Слепой тест клиенту не называют: значка нет, название нейтральное.
   */
  client?: { blind?: boolean; /** Название слепого теста («Тест №131020261007») */ title?: string };
}

export function TestHeader({ test, kind = 'test', status, onBack, client, progress, barRef, actions }: TestHeaderProps) {
  const fill = useRef<HTMLSpanElement>(null);
  const prior = useRef(progress?.answered ?? 0);
  useLayoutEffect(() => {
    const next = progress?.answered ?? 0;
    const before = prior.current;
    prior.current = next;
    if (!progress || !fill.current || next <= before || reducedMotion()) return;
    const bar = fill.current;
    bar.animate([{ scale: '1 1' }, { scale: '1 1.65' }, { scale: '1 1' }], { duration: 360 });
    if ([.25, .5, .75].some(p => before < progress.total * p && next >= progress.total * p)) {
      bar.querySelector('i')?.animate([{ backgroundPosition: '100% 0' }, { backgroundPosition: '0% 0' }],
        { duration: 650, easing: 'ease-in-out' });
    }
  }, [progress?.answered, progress?.total]);
  const testFavorites = useFavorites();
  const taskFavorites = useTaskFavorites();
  const favorite = (kind === 'task' ? taskFavorites : testFavorites).has(test.id);
  const toggle = kind === 'task' ? toggleTaskFavorite : toggleFavorite;
  const hidden = Boolean(client?.blind);
  const title = hidden ? (client?.title ?? BLIND_FALLBACK_TITLE) : shortTitle(test.title);
  const trailing = actions ?? (progress ? (
    <button type="button" className="task-pass-header__steps" aria-haspopup="dialog"
      aria-label={`${kind === 'task' ? 'Все шаги' : 'Все вопросы'}. ${progress.at} из ${progress.total}`} onClick={progress.onOpen}>
      <span><RollingValue value={progress.at} format={String} /> / {progress.total}</span>
    </button>
  ) : !client && (
    <FavoriteButton plain title={title} favorite={favorite} onToggle={() => toggle(test.id)} />
  ));

  const phase = kind === 'task'
    ? status.replace(/ (задания|выполнения)$/, '')
    : progress ? 'Прохождение' : client ? 'Завершение' : status.split(' ')[0];
  const label = hidden ? title : phase ? `${test.title}: ${phase}` : test.title;
  return (
    <header ref={barRef} className="test-feed__bar" data-solid={!barRef || undefined} aria-label={hidden ? title : test.title}>
      <button type="button" className="test-feed__back task-pass-header__back" aria-label="Назад" disabled={!onBack} onClick={onBack}>
        <IconBack aria-hidden="true" />
      </button>
      <HeaderTitle label={label} />
      {trailing}
      {progress && (
        <div className="test-pass__bar" role="progressbar" aria-label={kind === 'task' ? 'Завершено шагов' : 'Отвечено'} aria-valuemin={0}
          aria-valuemax={progress.total} aria-valuenow={progress.answered}>
          <span ref={fill} data-active={progress.answered > 0 || undefined} className="test-progress-fill" style={{ width: `${progress.answered / Math.max(progress.total, 1) * 100}%` }}><i /></span>
        </div>
      )}
    </header>
  );
}
