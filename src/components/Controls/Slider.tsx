import type { ComponentPropsWithoutRef, CSSProperties } from 'react';
import './Slider.css';

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'min' | 'max' | 'value' | 'defaultValue'> & {
  min: number;
  max: number;
  value: number;
  unset?: boolean;
};

export function Slider({ min, max, value, unset, className, style, ...props }: Props) {
  const ratio = max > min ? (value - min) / (max - min) : 0;
  const fill = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <input {...props} type="range" min={min} max={max} value={value}
      className={className ? `ui-slider ${className}` : 'ui-slider'}
      data-unset={unset || undefined}
      style={{ ...style, '--fill': fill } as CSSProperties} />
  );
}
