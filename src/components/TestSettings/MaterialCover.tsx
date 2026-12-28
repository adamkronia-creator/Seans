import { materialAvatar, materialCover } from '../../utils/materialArt';
import type { LibraryItem } from '../../data/library';
import { CompletionCheck } from './TestMotion';
import { useLayoutEffect, useRef } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import './MaterialCover.css';

/** Обложка прокручивается со страницей, а кнопки остаются над ней. */
export function MaterialCover({ item, completed = false, compact = false }: {
  item: LibraryItem;
  completed?: boolean;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const white = isWhiteBackground();
  useLayoutEffect(() => {
    if (!white) return;
    const page = ref.current?.closest<HTMLElement>('.test-settings__scroll');
    const header = page?.parentElement?.querySelector<HTMLElement>(':scope > .test-feed__bar');
    const image = ref.current?.querySelector<HTMLElement>('.material-cover__image');
    if (!page || !header || !image) return;
    let threshold = 0;
    const sync = () => {
      const state = page.scrollTop >= threshold ? 'solid' : 'top';
      if (header.dataset.cover !== state) header.dataset.cover = state;
    };
    const measure = () => {
      // Нижний край иллюстрации встречается с нижней границей шапки.
      threshold = image.offsetHeight - header.offsetHeight;
      sync();
    };
    measure();
    page.addEventListener('scroll', sync, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(image);
    observer.observe(header);
    return () => {
      observer.disconnect();
      page.removeEventListener('scroll', sync);
      delete header.dataset.cover;
    };
  }, [white]);

  if (!white && !completed) return null;
  const cover = materialCover(item);
  return (
    <div ref={ref} className="material-cover" data-compact={compact || undefined} aria-hidden="true">
      {cover ? (
        <img className="material-cover__image" src={cover} alt="" />
      ) : (
        <div className="material-cover__image" style={{ backgroundColor: item.tint }} />
      )}
      {completed && <div className="material-cover__avatar">
        <img src={materialAvatar(item)} alt="" style={{ backgroundColor: item.tint }} />
        <CompletionCheck />
      </div>}
    </div>
  );
}
