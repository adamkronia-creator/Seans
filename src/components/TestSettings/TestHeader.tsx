import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import type { Ref } from 'react';
import './TestSettingsFeed.css';
import { ActivityHeader } from './ActivityHeader';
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

export function TestHeader({ test, kind = 'test', status, onBack, client, progress, barRef }: TestHeaderProps) {
  const testFavorites = useFavorites();
  const taskFavorites = useTaskFavorites();
  const favorite = (kind === 'task' ? taskFavorites : testFavorites).has(test.id);
  const toggle = kind === 'task' ? toggleTaskFavorite : toggleFavorite;
  const hidden = Boolean(client?.blind);
  const title = hidden ? (client?.title ?? BLIND_FALLBACK_TITLE) : shortTitle(test.title);
  const trailing = progress ? (
    <button type="button" className="task-pass-header__action task-pass-header__steps" aria-haspopup="dialog"
      aria-label={`Все вопросы. ${progress.at} из ${progress.total}`} onClick={progress.onOpen}>
      {progress.at} / {progress.total}
    </button>
  ) : !client && (
    <FavoriteButton plain title={title} favorite={favorite} onToggle={() => toggle(test.id)} />
  );
  if (kind === 'task') {
    return <ActivityHeader item={hidden ? undefined : test} title={title} subtitle={status} onBack={onBack} trailing={trailing} />;
  }
  const section = progress ? 'Прохождение' : status.split(' ')[0];
  const label = hidden ? title : `${test.abbr || title}: ${section}`;
  return (
    <header className="test-feed__bar" ref={barRef} aria-label={label}
      style={!hidden && test.catalogCover ? { backgroundImage: `url("${test.catalogCover}")` } : undefined}>
      <button className="test-feed__back task-pass-header__back" type="button" aria-label="Назад" disabled={!onBack} onClick={onBack}>
        <IconBack aria-hidden="true" />
      </button>
      <span className="test-feed__badge" title={label}>{label}</span>
      {trailing}
      {progress && (
        <div className="test-pass__bar" role="progressbar" aria-label="Отвечено" aria-valuemin={0}
          aria-valuemax={progress.total} aria-valuenow={progress.answered}>
          <span style={{ width: `${progress.answered / progress.total * 100}%` }} />
        </div>
      )}
    </header>
  );
}
