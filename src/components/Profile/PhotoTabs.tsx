import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { Badge } from '../Badge/Badge';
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

export function MediaTabs<T extends string>({ value, onChange, tabs, label, chipRow }: {
  value: T;
  onChange: (value: T) => void;
  tabs: readonly MediaTab<T>[];
  label: string;
  chipRow?: RefObject<HTMLDivElement>;
}) {
  const defaultRow = useRef<HTMLDivElement>(null);
  const row = chipRow ?? defaultRow;
  useLayoutEffect(() => {
    if (chipRow) return;
    const list = row.current;
    const selected = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !selected) return;
    const reveal = () => {
      const bounds = list.getBoundingClientRect();
      const button = selected.getBoundingClientRect();
      if (button.left < bounds.left) list.scrollLeft += button.left - bounds.left;
      else if (button.right > bounds.right) list.scrollLeft += button.right - bounds.right;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    observer.observe(selected);
    return () => observer.disconnect();
  }, [value, row, chipRow]);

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
    <div ref={row} className={chipRow ? 'ptabs ptabs--compact screen-header__chips' : 'ptabs'} role="tablist" aria-label={label} data-hscroll>
      {chipRow && <span className="chips-pill" aria-hidden="true" />}
      {tabs.map(({ id, label, count, Icon }, index) => (
        <button
          key={id}
          type="button"
          role="tab"
          className={chipRow ? `chip chip--follow${value === id ? ' chip--active' : ''}` : 'ptabs__tab'}
          data-tone={chipRow ? 'chat' : undefined}
          aria-selected={value === id}
          tabIndex={value === id ? 0 : -1}
          onClick={() => onChange(id)}
          onKeyDown={(event) => moveFocus(event, index)}
        >
          {!chipRow && <Icon aria-hidden="true" />}
          <span className="ptabs__label">{label}</span>
          {!chipRow && <Badge count={count} showZero variant={value === id ? 'inverse' : 'neutral'} />}
        </button>
      ))}
    </div>
  );
}

/** Разделы собственной галереи с количеством фото, альбомов и историй. */
export function PhotoTabs({ value, onChange, photos, albums, stories }: PhotoTabsProps) {
  const tabs: MediaTab<PhotoView>[] = [
    { id: 'photos', label: 'Фото', count: photos, Icon: IconImage },
    { id: 'albums', label: 'Альбомы', count: albums, Icon: IconAlbum },
    { id: 'stories', label: 'Истории', count: stories, Icon: IconStories },
  ];
  return <MediaTabs value={value} onChange={onChange} tabs={tabs} label="Раздел фото" />;
}
