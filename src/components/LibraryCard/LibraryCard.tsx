import { Button } from '../Controls/Button';
import { catalogCover, materialAvatar, materialTile } from '../../utils/materialArt';
import { LoadingImage } from '../Skeleton/LoadingImage';
import { MaterialFacts } from './MaterialFacts';
import { taskApproachLabel, type Kind, type Described } from '../../data/libraryMeta';
import { testCardDescription } from '../../data/testSettings';
import { materialLabel } from '../../data/materialLabel';
import Variant from '../../assets/icons/solar/pen-new-round.svg?react';
import { useState, useLayoutEffect, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { useLongPress } from '../../utils/useLongPress';
import { useJustOn } from '../../utils/useJustOn';
import { ChatItemCheck } from '../ChatItem/ChatItem';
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

export const catalogClasses: Record<CatalogLayout, string> = {
  list: 'catalog-list chat-list',
  tiles: 'catalog-test-tiles',
  feed: 'library-page__list--cards catalog-cards',
};

interface LibraryCardProps {
  test: LibraryItem;
  layout: CatalogLayout;
  hasVariant?: boolean;
  kind: Kind;
  descriptions: boolean;
  favorite: boolean;
  onFavoriteChange: (on: boolean) => void;
  selecting?: boolean;
  onClick?: (test: LibraryItem, origin: HTMLElement) => void;
  /** Строка сведений под описанием (у задания: «Дневник · КПТ · 5–7 мин на запись») — по ней материалы различают, не открывая */
  details?: Described;
  /** Закреплён: значок рядом с названием, в списке стоит выше остальных */
  pinned?: boolean;
  /** Материал выбран долгим нажатием */
  selected?: boolean;
  /** Долгое нажатие на строку включает выбор */
  onLongPress?: (test: LibraryItem) => void;
}

function MaterialRowContent({ test, preview, action, marks }: {
  test: LibraryItem;
  preview?: string | false;
  action: ReactNode;
  marks?: ReactNode;
}) {
  return (
    <div className="chat-item__button">
      {action}
      <span className="avatar test-card__avatar">
        <LoadingImage className="avatar__img test-card__icon" src={materialAvatar(test)} alt="" loading="lazy" decoding="async" />
      </span>
      <ChatItemCheck />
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
export function LibraryCard({ test, kind, layout, hasVariant, descriptions, favorite, onFavoriteChange, selecting, onClick, details, pinned = false, selected = false, onLongPress }: LibraryCardProps) {
  const feed = layout === 'feed';
  const cover = feed ? catalogCover(test) : undefined;
  const coverBadge = feed && (kind === 'task' ? taskApproachLabel(test.id) : test.abbr);
  const description = descriptions && (
    (feed && kind === 'test' ? testCardDescription(test.id) : undefined) ?? test.catalogDescription ?? test.description
  );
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
  const heart = (layout === 'list' || favorite) && (
    <FavoriteButton title={test.title} favorite={favorite} disabled={selecting} onToggle={() => onFavoriteChange(!favorite)} />
  );
  const marks = (hasVariant || pin || heart) && (
    <span className="lib-card__marks">
      {hasVariant && <Variant className="lib-task-variant" role="img" aria-label="Есть свой вариант" />}
      {pin}
      {heart}
    </span>
  );
  const open = <Button className={layout === 'list' ? 'test-card catalog-row__open' : 'catalog-row__open'} aria-label={test.title} {...openProps} />;
  if (layout === 'list') {
    // Кнопка открытия покрывает строку. Сердце рядом с названием остаётся отдельной кнопкой.
    return (
      <li data-unpin={leavingPin || undefined} className={`lib-card chat-item${newPin ? ' lib-card--pin-new' : ''}${selected ? ' lib-card--selected chat-item--selected' : ''}${!description ? ' chat-item--private' : ''}`} data-item={test.id}>
        <MaterialRowContent test={test} preview={description} action={open} marks={marks} />
      </li>
    );
  }
  return (
    <li className={`lib-card${selected ? ' lib-card--selected' : ''}${newPin ? ' lib-card--pin-new' : ''}`} data-item={test.id} data-unpin={leavingPin || undefined}>
      {layout === 'tiles' ? (
        <>
          <Button style={{ '--tint': test.tint } as CSSProperties} className="test-tile" aria-label={test.abbr ? `${test.abbr} — ${test.title}` : test.title} {...openProps}>
            <LoadingImage className="test-tile__image" src={materialTile(test)} alt="" loading="lazy" decoding="async" />
            <span className="test-tile__marks">
              {pin}
              {hasVariant && <span className="test-tile__variant" role="img" aria-label="Есть свой вариант"><Variant aria-hidden="true" /></span>}
            </span>
          </Button>
          <span className="test-tile__badge" data-task={!test.abbr || undefined}>
            <span className="test-tile__label">{materialLabel(test)}</span>
            {heart && <span className="lib-card__marks">{heart}</span>}
          </span>
        </>
      ) : (
        <div className="test-card">
          {open}
          <span className="test-card__avatar" style={{ '--tint': test.tint } as CSSProperties}>
            <LoadingImage className="lib-card__cover" src={cover} alt="" loading="lazy" decoding="async" />
            {cover && coverBadge && <span className="lib-card__abbr">{coverBadge}</span>}
          </span>
          <span className="test-card__body">
            <span className="test-card__title">{test.title}{marks && '\u00a0'}{marks}</span>
            {description && <span className="test-card__description">{description}</span>}
            <span className="lib-card__facts"><MaterialFacts kind={kind} item={test} details={details} /></span>
          </span>
        </div>
      )}
    </li>
  );
}
