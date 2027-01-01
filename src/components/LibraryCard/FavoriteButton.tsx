import { Button } from '../Controls/Button';
import { useJustOn } from '../../utils/useJustOn';
import './FavoriteButton.css';

export function TaskHeart({ favorite }: { favorite: boolean }) {
  return <span aria-hidden="true" className={favorite ? 'task-heart is-filled' : 'task-heart'} />;
}

export function FavoriteButton({ title, favorite, disabled, onToggle }: {
  title: string;
  favorite: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  const pop = useJustOn(favorite);
  return (
    <Button className={`lib-card__favorite is-plain${pop ? ' is-pop' : ''}`} aria-label={`Избранное — ${title}`}
      aria-pressed={favorite} disabled={disabled} onClick={onToggle}>
      <TaskHeart favorite={favorite} />
    </Button>
  );
}
