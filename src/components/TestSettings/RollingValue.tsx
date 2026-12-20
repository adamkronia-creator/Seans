import { useLayoutEffect, useRef } from 'react';

export function RollingValue({ value, format }: { value?: number; format: (value: number) => string }) {
  const prior = useRef(value);
  const previous = prior.current;
  useLayoutEffect(() => { prior.current = value; }, [value]);
  const changed = previous !== undefined && value !== undefined && previous !== value;
  return (
    <span className="tf-rolling-value" key={value} data-roll={changed ? (value > previous ? 'up' : 'down') : undefined}>
      {changed && <span className="tf-rolling-value__old" data-previous={format(previous)} aria-hidden="true" />}
      <span className="tf-rolling-value__new">{value === undefined ? '—' : format(value)}</span>
    </span>
  );
}
