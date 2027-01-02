import { type KeyboardEvent, type RefObject } from 'react';
import { Chip } from '../Chip/Chip';
import { chipGreen } from '../Chip/collectionPaint';
import { useChipPill } from '../../utils/useChipPill';
import { IconAlbum, IconImage, IconStories } from './ProfileIcons';
import './PhotoTabs.css';

export type PhotoView = 'photos' | 'albums' | 'stories';

export const PHOTO_PATHS: Record<PhotoView, string> = {
  photos: '/profile/photos',
  albums: '/profile/photos/albums',
  stories: '/profile/photos/stories',
};

export const PHOTO_VIEWS: readonly PhotoView[] = ['photos', 'albums', 'stories'];

interface PhotoTabsProps {
  compact?: boolean;
  chipRow: RefObject<HTMLDivElement>;
  value: PhotoView;
  onChange: (view: PhotoView) => void;
  photos: number;
  albums: number;
  stories: number;
}

interface MediaTab<T extends string> {
  id: T;
  label: string;
  count: number;
  Icon: typeof IconImage;
}

export function MediaTabs<T extends string>({ value, onChange, tabs, label, chipRow: row, compact }: {
  value: T;
  onChange: (value: T) => void;
  tabs: readonly MediaTab<T>[];
  label: string;
  compact?: boolean;
  chipRow: RefObject<HTMLDivElement>;
}) {
  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = tabs.length;
    let next: number;
    switch (event.key) {
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      case 'ArrowLeft': next = (index + count - 1) % count; break;
      case 'ArrowRight': next = (index + 1) % count; break;
      default: return;
    }
    event.preventDefault();
    row.current?.querySelectorAll('button')[next]?.focus({ preventScroll: true });
    onChange(tabs[next].id);
  };

  return (
    <div ref={row} className="ptabs ptabs--compact screen-header__chips" role="tablist" aria-label={label} data-hscroll>
      <span className="chips-pill" aria-hidden="true" />
      {tabs.map(({ id, label, count, Icon }, index) => (
        <Chip key={id} follow paint={chipGreen} active={value === id}
          count={compact ? undefined : count} showZero onTabKeyDown={e => moveFocus(e, index)}
          onClick={() => onChange(id)}>
          <span className="ptabs__label">{!compact && <Icon aria-hidden="true" />}{label}</span>
        </Chip>
      ))}
    </div>
  );
}

export function useMediaChips() {
  const { row, onPosition } = useChipPill();
  return { chipRow: row, onPosition };
}

/** Разделы собственной галереи с количеством фото, альбомов и историй. */
export function PhotoTabs({ compact, chipRow, value, onChange, photos, albums, stories }: PhotoTabsProps) {
  const tabs: MediaTab<PhotoView>[] = [
    { id: 'photos', label: 'Фото', count: photos, Icon: IconImage },
    { id: 'albums', label: 'Альбомы', count: albums, Icon: IconAlbum },
    { id: 'stories', label: 'Истории', count: stories, Icon: IconStories },
  ];
  return <MediaTabs compact={compact} chipRow={chipRow} value={value} onChange={onChange} tabs={tabs} label="Раздел фото" />;
}
