import { RollingValue } from './RollingValue';
import type { ReactNode, Ref } from 'react';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import './TestSettingsFeed.css';
import { materialLabel } from '../../data/materialLabel';
import { FavoriteButton } from '../LibraryCard/FavoriteButton';
import { toggleFavorite, toggleTaskFavorite, useFavorites, useTaskFavorites, type LibraryItem } from '../../data/library';
import { BLIND_FALLBACK_TITLE } from '../../data/resultMode';
import './TestSettings.css';

/** Название без аббревиатуры (на случай, если она осталась в заголовке): «BDI: Шкала депрессии А. Бека» → «Шкала депрессии А. Бека» */
export const shortTitle = (title: string) => title.replace(/^[^:]+:\s*/, '');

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
  const testFavorites = useFavorites();
  const taskFavorites = useTaskFavorites();
  const favorite = (kind === 'task' ? taskFavorites : testFavorites).has(test.id);
  const toggle = kind === 'task' ? toggleTaskFavorite : toggleFavorite;
  const hidden = Boolean(client?.blind);
  const title = hidden ? (client?.title ?? BLIND_FALLBACK_TITLE) : shortTitle(test.title);
  const trailing = actions ?? (progress ? (
    <button type="button" className="task-pass-header__steps" aria-haspopup="dialog"
      aria-label={`${kind === 'task' ? 'Все шаги' : 'Все вопросы'}. ${progress.at} из ${progress.total}`} onClick={progress.onOpen}>
      <span>{kind === 'task' ? <RollingValue value={progress.at} format={String} /> : progress.at} / {progress.total}</span>
    </button>
  ) : !client && (
    <FavoriteButton plain title={title} favorite={favorite} onToggle={() => toggle(test.id)} />
  ));

  const phase = kind === 'task'
    ? status.replace(/ (задания|выполнения)$/, '')
    : progress ? 'Прохождение' : client ? 'Завершение' : status.split(' ')[0];
  const label = hidden ? title : phase ? `${materialLabel(test)}: ${phase}` : test.title;
  return (
    <header ref={barRef} className="test-feed__bar" data-solid={!barRef || undefined} aria-label={hidden ? title : test.title}>
      <button type="button" className="test-feed__back task-pass-header__back" aria-label="Назад" disabled={!onBack} onClick={onBack}>
        <IconBack aria-hidden="true" />
      </button>
      <span className="test-feed__badge" title={label}>{label}</span>
      {trailing}
      {progress && (
        <div className="test-pass__bar" role="progressbar" aria-label={kind === 'task' ? 'Шаги задания' : 'Отвечено'} aria-valuemin={0}
          aria-valuemax={progress.total} aria-valuenow={progress.answered}>
          <span style={{ width: `${progress.answered / Math.max(progress.total, 1) * 100}%` }} />
        </div>
      )}
    </header>
  );
}
