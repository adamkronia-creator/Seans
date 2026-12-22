import type { LibraryItem } from '../../data/library';
import { CompletionCheck } from './TestMotion';
import './CompletionCover.css';

/** Одинаковая обложка в примере, после прохождения и в сохранённом отчёте. */
export function CompletionCover({ item }: { item: LibraryItem }) {
  return (
    <div className="completion-cover" aria-hidden="true">
      {item.catalogCover ? (
        <img className="completion-cover__image" src={item.catalogCover} alt="" />
      ) : (
        <div className="completion-cover__image" style={{ backgroundColor: item.tint }} />
      )}
      <div className="completion-cover__avatar">
        <img src={item.icon} alt="" style={{ backgroundColor: item.tint }} />
        <CompletionCheck />
      </div>
    </div>
  );
}
