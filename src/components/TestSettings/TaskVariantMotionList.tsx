import { useRef, type ReactNode } from 'react';
import { useListMotion } from '../../utils/listMotion';

export function TaskVariantMotionList({ children }: { children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  useListMotion(list, { attr: 'data-variant-block', leave: true });
  return <div ref={list} className="task-variant__block-list">{children}</div>;
}
