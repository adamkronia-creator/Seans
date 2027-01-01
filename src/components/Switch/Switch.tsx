import { Button } from '../Controls/Button';
import './Switch.css';

interface SwitchProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
}

/** Переключатель 48×32 с ползунком 24 */
export function Switch({ checked, onChange, label, disabled = false, className, children }: SwitchProps) {
  const track = `switch${checked ? ' switch--on' : ''}`;
  return (
    <Button
      role="switch"
      disabled={disabled}
      aria-checked={checked}
      aria-label={label}
      className={children ? className : track}
      onClick={() => onChange(!checked)}
    >
      {children}
      {children && <span className={track} aria-hidden="true" />}
    </Button>
  );
}
