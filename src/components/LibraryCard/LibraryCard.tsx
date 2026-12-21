import { materialLabel } from '../../data/materialLabel';
import Variant from '../../assets/icons/solar/pen-new-round.svg?react';
import { useState, useLayoutEffect, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { useLongPress } from '../../utils/useLongPress';
import { useJustOn } from '../../utils/useJustOn';
import { IconHeartRed } from '../icons';
import { FavoriteButton } from './FavoriteButton';
import { Highlight } from '../LibraryFilters/Highlight';
import type { LibraryItem } from '../../data/library';
import '../TestCard/TestCard.css';
import './LibraryCard.css';
import './CatalogCard.css';

/** Оставляем знак на месте, пока проигрывается анимация снятия отметки. */
function useLeavingMark(active: boolean) {
  const [present, setPresent] = useState(active);
  useLayoutEffect(() => {
    if (active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPresent(active);
    } else if (present) {
      const timer = window.setTimeout(() => setPresent(false), 180);
      return () => window.clearTimeout(timer);
    }
  }, [active, present]);
  return present && !active;
}

interface LibraryCardProps {
  test: LibraryItem;
  inlineFavorite?: boolean;
  tile?: boolean;
  plainFavorite?: boolean;
  hasVariant?: boolean;
  cover?: string;
  coverBadge?: string;
  description?: string;
  favorite: boolean;
  onFavoriteChange?: (on: boolean) => void;
  selecting?: boolean;
  onClick?: (test: LibraryItem, origin: HTMLElement) => void;
  /** Строка сведений под описанием (у задания: «Дневник · КПТ · 5–7 мин на запись») — по ней материалы различают, не открывая */
  facts?: ReactNode;
  /** Почему найдено, если в названии и описании этого нет: «Шкала: Ипохондрия (Hs)» */
  why?: string;
  /** Слова, по которым нашлось: подсвечиваются в названии и описании */
  marks?: ReadonlySet<string> | null;
  /** Закреплён: значок рядом с названием, в списке стоит выше остальных */
  pinned?: boolean;
  trailing?: ReactNode;
  /** Идёт выбор: строка выбрана (галочка на значке и заливка) */
  selected?: boolean;
  /** Долгое нажатие на строку включает выбор */
  onLongPress?: (test: LibraryItem) => void;
}

/** Материал в ленте, списке или сетке. Кнопка избранного действует независимо от открытия материала. */
export function LibraryCard({ test, trailing, tile, plainFavorite, inlineFavorite, hasVariant, cover, coverBadge, description, favorite, onFavoriteChange, selecting, onClick, facts, why, marks, pinned = false, selected = false, onLongPress }: LibraryCardProps) {
  const { handlers, swallow } = useLongPress(onLongPress ? () => onLongPress(test) : undefined);
  // Отметили избранным или закрепили, пока строка на экране: значок выскакивает с пружинкой
  const newFav = useJustOn(favorite && (inlineFavorite || !onFavoriteChange));
  const leavingFav = useLeavingMark(Boolean(inlineFavorite && favorite));
  const leavingPin = useLeavingMark(pinned);
  const newPin = useJustOn(pinned);
  const pin = (pinned || leavingPin) && <span className="lib-card__pin task-pin" aria-hidden={leavingPin} role="img" aria-label="Закреплено" />;
  const CardTag = inlineFavorite ? 'div' : 'button';
  const openProps = {
    type: 'button' as const,
    'aria-pressed': selecting ? selected : undefined,
    'aria-description': favorite ? 'В избранном' : undefined,
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (!swallow(e)) onClick?.(test, e.currentTarget.closest('li') ?? e.currentTarget);
    },
    ...handlers,
  };
  return (
    <li className={`lib-card${favorite && !onFavoriteChange ? ' lib-card--fav' : ''}${selected ? ' lib-card--selected' : ''}${newFav ? ' lib-card--fav-new' : ''}${newPin ? ' lib-card--pin-new' : ''}`} data-item={test.id} data-unfavorite={leavingFav || undefined} data-unpin={leavingPin || undefined}>
      {tile ? (
        <button style={{ '--tint': test.tint } as CSSProperties} className="test-tile" aria-label={test.abbr ? `${test.abbr} — ${test.title}` : test.title} {...openProps}>
          <img className="test-tile__image" src={test.catalogCover ?? test.icon} alt="" loading="lazy" decoding="async" />
          <span className="test-tile__badge" data-task={!test.abbr || undefined}>{materialLabel(test)}</span>
          {hasVariant && <span className="test-tile__variant" role="img" aria-label="Есть свой вариант"><Variant aria-hidden="true" /></span>}
          {pin}
        </button>
      ) : (
        <CardTag className="test-card" {...(inlineFavorite ? {} : openProps)}>
          {inlineFavorite && <button className="lib-card__open" aria-label={test.title} {...openProps} />}
          <span className="test-card__avatar" style={{ '--tint': test.tint } as CSSProperties}>
            <img className={cover ? 'lib-card__cover' : 'test-card__icon'} src={cover ?? test.icon} alt="" loading="lazy" decoding="async" />
            {cover && coverBadge && <span className="lib-card__abbr">{coverBadge}</span>}
          </span>
          <span className="lib-card__check" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <span className="test-card__body">
            <span className="test-card__top lib-card__top">
              <span className="test-card__title">
                <Highlight text={test.title} words={marks} />
              </span>
              {inlineFavorite && (favorite || leavingFav) && onFavoriteChange && (
                <FavoriteButton plain title={test.title} favorite disabled={selecting || leavingFav} onToggle={() => onFavoriteChange(!favorite)} />
              )}
              {hasVariant && <Variant className="lib-task-variant" role="img" aria-label="Есть свой вариант" />}
              {pin}
            </span>
            <span className="test-card__description">
              <Highlight text={description ?? test.catalogDescription ?? test.description} words={marks} />
            </span>
            {facts && <span className="lib-card__facts">{facts}</span>}
            {why && <span className="lib-card__why">{why}</span>}
          </span>
        </CardTag>
      )}
      {trailing}
      {inlineFavorite ? null : onFavoriteChange ? (
        <FavoriteButton plain={plainFavorite} title={test.title} favorite={favorite} disabled={selecting} onToggle={() => onFavoriteChange(!favorite)} />
      ) : favorite && <span className="lib-card__heart" aria-hidden="true"><IconHeartRed /></span>}
    </li>
  );
}
