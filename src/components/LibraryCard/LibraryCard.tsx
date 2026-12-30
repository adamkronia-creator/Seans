import { materialAvatar, materialTile } from '../../utils/materialArt';
import { LoadingImage } from '../Skeleton/LoadingImage';
import { materialLabel } from '../../data/materialLabel';
import Variant from '../../assets/icons/solar/pen-new-round.svg?react';
import { useState, useLayoutEffect, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { useLongPress } from '../../utils/useLongPress';
import { useJustOn } from '../../utils/useJustOn';
import { ChatItemCheck, ChatItemPin } from '../ChatItem/ChatItem';
import { FavoriteButton } from './FavoriteButton';
import type { CatalogLayout } from '../../data/sectionSettings';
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
  layout: CatalogLayout;
  hasVariant?: boolean;
  cover?: string;
  coverBadge?: string;
  description?: string | false;
  favorite: boolean;
  onFavoriteChange: (on: boolean) => void;
  selecting?: boolean;
  onClick?: (test: LibraryItem, origin: HTMLElement) => void;
  /** Строка сведений под описанием (у задания: «Дневник · КПТ · 5–7 мин на запись») — по ней материалы различают, не открывая */
  facts?: ReactNode;
  /** Закреплён: значок рядом с названием, в списке стоит выше остальных */
  pinned?: boolean;
  /** Материал выбран долгим нажатием */
  selected?: boolean;
  /** Долгое нажатие на строку включает выбор */
  onLongPress?: (test: LibraryItem) => void;
}

/** В настройках та же строка без интерактивных кнопок. */
export function MaterialRowContent({ test, preview, action, marks }: {
  test: LibraryItem;
  preview?: string | false;
  action?: ReactNode;
  marks?: ReactNode;
}) {
  return (
    <div className="chat-item__button">
      {action}
      <span className="avatar test-card__avatar">
        <LoadingImage className="avatar__img test-card__icon" src={materialAvatar(test)} alt="" loading="lazy" decoding="async" />
      </span>
      {action && <ChatItemCheck />}
      <span className="chat-item__body">
        <span className="chat-item__row chat-item__row--top">
          <span className="chat-item__title">
            <span className="chat-item__name test-card__title">{test.title}</span>
            {marks}
          </span>
        </span>
        {preview && <span className="chat-item__row chat-item__row--bottom">
          <span className="chat-item__preview test-card__description">{preview}</span>
        </span>}
      </span>
    </div>
  );
}

/** Материал в списке, ленте или сетке. Кнопка избранного действует независимо от открытия материала. */
export function LibraryCard({ test, layout, hasVariant, cover, coverBadge, description, favorite, onFavoriteChange, selecting, onClick, facts, pinned = false, selected = false, onLongPress }: LibraryCardProps) {
  const { handlers, swallow } = useLongPress(onLongPress ? () => onLongPress(test) : undefined);
  const leavingPin = useLeavingMark(pinned);
  const newPin = useJustOn(pinned);
  const pin = (pinned || leavingPin) && <span className="lib-card__pin task-pin" aria-hidden={leavingPin} role="img" aria-label="Закреплено" />;
  const openProps = {
    type: 'button' as const,
    'aria-pressed': selecting ? selected : undefined,
    'aria-description': favorite ? 'В избранном' : undefined,
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (!swallow(e)) onClick?.(test, e.currentTarget.closest('li') ?? e.currentTarget);
    },
    ...handlers,
  };
  const heart = <FavoriteButton title={test.title} favorite={favorite} disabled={selecting} onToggle={() => onFavoriteChange(!favorite)} />;
  if (layout === 'list') {
    // Кнопка открытия покрывает строку. Сердце рядом с названием остаётся отдельной кнопкой.
    const preview = description ?? test.catalogDescription ?? test.description;
    return (
      <li className={`lib-card chat-item${selected ? ' lib-card--selected chat-item--selected' : ''}${!preview ? ' chat-item--private' : ''}`} data-item={test.id}>
        <MaterialRowContent test={test} preview={preview}
          action={<button className="test-card catalog-row__open" aria-label={test.title} {...openProps} />}
          marks={<>
            {heart}
            {pinned && <ChatItemPin label="Закреплено" />}
            {hasVariant && <Variant className="chat-item__mark lib-task-variant" role="img" aria-label="Есть свой вариант" />}
          </>} />
      </li>
    );
  }
  return (
    <li className={`lib-card${selected ? ' lib-card--selected' : ''}${newPin ? ' lib-card--pin-new' : ''}`} data-item={test.id} data-unpin={leavingPin || undefined}>
      {layout === 'tiles' ? (
        <button style={{ '--tint': test.tint } as CSSProperties} className="test-tile" aria-label={test.abbr ? `${test.abbr} — ${test.title}` : test.title} {...openProps}>
          <LoadingImage className="test-tile__image" src={materialTile(test)} alt="" loading="lazy" decoding="async" />
          <span className="test-tile__badge" data-task={!test.abbr || undefined}>{materialLabel(test)}</span>
          {hasVariant && <span className="test-tile__variant" role="img" aria-label="Есть свой вариант"><Variant aria-hidden="true" /></span>}
          {pin}
        </button>
      ) : (
        <button className="test-card" {...openProps}>
          <span className="test-card__avatar" style={{ '--tint': test.tint } as CSSProperties}>
            <LoadingImage className="lib-card__cover" src={cover} alt="" loading="lazy" decoding="async" />
            {cover && coverBadge && <span className="lib-card__abbr">{coverBadge}</span>}
          </span>
          <span className="test-card__body">
            <span className="test-card__top lib-card__top">
              <span className="test-card__title">
                {test.title}
              </span>
              {hasVariant && <Variant className="lib-task-variant" role="img" aria-label="Есть свой вариант" />}
              {pin}
            </span>
            {description !== false && <span className="test-card__description">
              {description ?? test.catalogDescription ?? test.description}
            </span>}
            {facts && <span className="lib-card__facts">{facts}</span>}
          </span>
        </button>
      )}
      {heart}
    </li>
  );
}
