import { materialAvatar, materialCover } from '../../utils/materialArt';
import type { LibraryItem } from '../../data/library';
import { CompletionCheck } from './TestMotion';
import './CompletionCover.css';

/** Одинаковая обложка в примере, после прохождения и в сохранённом отчёте. */
export function CompletionCover({ item }: { item: LibraryItem }) {
  const cover = materialCover(item);
  return (
    <div className="completion-cover" aria-hidden="true">
      {cover ? (
        <img className="completion-cover__image" src={cover} alt="" />
      ) : (
        <div className="completion-cover__image" style={{ backgroundColor: item.tint }} />
      )}
      <div className="completion-cover__avatar">
        <img src={materialAvatar(item)} alt="" style={{ backgroundColor: item.tint }} />
        <CompletionCheck />
      </div>
    </div>
  );
}
