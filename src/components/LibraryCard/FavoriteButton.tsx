import IconHeart from '../../assets/icons/solar/heart.svg?react';
import IconHeartBold from '../../assets/icons/solar/heart-bold.svg?react';
import { useJustOn } from '../../utils/useJustOn';
import './FavoriteButton.css';

export function FavoriteButton({ title, favorite, disabled, onToggle }: {
  title: string;
  favorite: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  const pop = useJustOn(favorite);
  return (
    <button type="button" className={`lib-card__favorite${pop ? ' is-pop' : ''}`} aria-label={`Избранное — ${title}`}
      aria-pressed={favorite} disabled={disabled} onClick={onToggle}>
      {favorite ? <IconHeartBold aria-hidden="true" /> : <IconHeart aria-hidden="true" />}
    </button>
  );
}
