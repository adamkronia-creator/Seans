import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { Badge } from '../Badge/Badge';

export function SelectionHeader({ count, onCancel }: { count: number; onCancel: () => void }) {
  return (
    <>
      <button type="button" className="chats-header__action" aria-label="Отменить выбор" onClick={onCancel}>
        <IconBack />
      </button>
      <span className="chats-header__count" aria-live="polite" aria-label={`Выбрано: ${count}`}>
        <span className="library-selection__title">Выбрано<Badge count={count} /></span>
      </span>
    </>
  );
}
