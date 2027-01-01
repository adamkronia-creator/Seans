import { materialAvatar } from '../../utils/materialArt';
import { Avatar } from '../Avatar/Avatar';
import { isWhiteBackground } from '../../utils/appearance';
import IconDocument from '../../assets/icons/solar/document-text.svg?react';
import { reducedMotion } from '../../utils/swipe';
import { RollingValue } from './RollingValue';
import { useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import './TaskHeader.css';
import './TestSettingsFeed.css';
import { FavoriteButton } from '../LibraryCard/FavoriteButton';
import { toggleFavorite, toggleTaskFavorite, useFavorites, useTaskFavorites, type LibraryItem } from '../../data/library';
import { BLIND_FALLBACK_TITLE } from '../../data/resultMode';
import './TestSettings.css';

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
  /** Короткое название текущего экрана. */
  status: string;
  shortName?: string;
  /** Без обработчика кнопка «Назад» неактивна: так в рамке телефона в предпросмотре */
  onBack?: () => void;
  /** В клиентском режиме нет избранного. В слепом тесте также скрыты название и иллюстрация. */
  client?: { blind?: boolean; /** Название слепого теста («Тест №131020261007») */ title?: string };
}

function shortTitle(title: string) {
  const chars = Array.from(title);
  return chars.length > 40 ? chars.slice(0, 40).join('').trimEnd() + '…' : title;
}

export function TestHeader({ test, kind = 'test', status, shortName, onBack, client, progress, barRef, actions }: TestHeaderProps) {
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
  const title = hidden ? (client?.title ?? BLIND_FALLBACK_TITLE) : test.title;
  const trailing = actions ?? (progress ? (
    <button type="button" className="task-pass-header__steps" aria-haspopup="dialog"
      aria-label={`${kind === 'task' ? 'Все шаги' : 'Все вопросы'}. ${progress.at} из ${progress.total}`} onClick={progress.onOpen}>
      <span><RollingValue value={progress.at} format={String} /> / {progress.total}</span>
    </button>
  ) : !client && (
    <FavoriteButton title={title} favorite={favorite} onToggle={() => toggle(test.id)} />
  ));

  const label = hidden ? title : shortName && !client ? shortName : test.variantBaseId ? 'Модификация' : status;
  return (
    <header ref={barRef} className="nav-row test-feed__bar" aria-label={title}>
      <button type="button" className="test-feed__back task-pass-header__back" aria-label="Назад" disabled={!onBack} onClick={onBack}>
        <IconBack aria-hidden="true" />
      </button>
      {isWhiteBackground() ? (
        <div className="material-heading">
          {hidden ? <Avatar icon={<IconDocument aria-hidden="true" />} /> : <Avatar src={materialAvatar(test)} />}
          <div className="material-heading__copy">
            <h1 className="test-feed__badge" title={title} aria-label={title}>{!hidden && shortName ? shortName : shortTitle(title)}</h1>
            <span className="material-heading__status">{status}</span>
          </div>
        </div>
      ) : <h1 className="test-feed__badge" title={title}>{label}</h1>}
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
