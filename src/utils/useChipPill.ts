import { useCallback, useLayoutEffect, useRef } from 'react';
import { centerChips } from './centerChips';
import { followChips, placePill, type PositionVia } from './followChips';

/** Общая плашка выбора и прокрутка ряда вслед за страницами. */
export function useChipPill(rowKey?: string) {
  const row = useRef<HTMLDivElement>(null);
  const onPosition = useCallback((position: number, via?: PositionVia) => {
    const list = row.current;
    if (!list) return;
    followChips(list.querySelectorAll<HTMLElement>('.chip'), position, via);
    centerChips(list, position, '.chip', via);
  }, []);

  useLayoutEffect(() => {
    const list = row.current;
    if (!list) return;
    const chips = Array.from(list.querySelectorAll<HTMLElement>('.chip'));
    const pill = list.querySelector<HTMLElement>('.chips-pill');
    const observer = new ResizeObserver(() => {
      const weights = pill?.dataset.weights?.split(',').map(Number);
      if (weights?.length === chips.length) placePill(chips, weights);
    });
    observer.observe(list);
    chips.forEach((chip) => observer.observe(chip));
    return () => observer.disconnect();
  }, [rowKey]);

  return { row, onPosition };
}
