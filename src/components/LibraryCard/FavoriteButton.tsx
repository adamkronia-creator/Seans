import IconHeart from '../../assets/icons/solar/heart.svg?react';
import IconHeartBold from '../../assets/icons/solar/heart-bold.svg?react';
import { useJustOn } from '../../utils/useJustOn';
import './FavoriteButton.css';

export function TaskHeart({ favorite }: { favorite: boolean }) {
  return <span aria-hidden="true" className={favorite ? 'task-heart is-filled' : 'task-heart'} />;
}

export function FavoriteButton({ title, favorite, disabled, onToggle, plain }: {
  title: string;
  favorite: boolean;
  disabled?: boolean;
  plain?: boolean;
  onToggle: () => void;
}) {
  const pop = useJustOn(favorite);
  return (
    <button type="button" className={`lib-card__favorite${plain ? ' is-plain' : ''}${pop ? ' is-pop' : ''}`} aria-label={`Избранное — ${title}`}
      aria-pressed={favorite} disabled={disabled} onClick={onToggle}>
      {plain ? <TaskHeart favorite={favorite} /> : favorite ? <IconHeartBold aria-hidden="true" /> : <IconHeart aria-hidden="true" />}
    </button>
  );
}
