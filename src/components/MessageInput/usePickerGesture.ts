import { useEffect, useRef, type PointerEvent, type MouseEvent, type WheelEvent } from 'react';

interface Drag {
  id: number;
  x: number;
  y: number;
  strip: HTMLElement | null;
  scrollLeft: number;
}

/** Перетаскивание и колесо мыши прокручивают ленту категорий. */
export function usePickerGesture() {
  const content = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>();
  const moved = useRef(false);

  useEffect(() => {
    const node = content.current!;
    // После горизонтального жеста на сетке браузер может поглотить
    // следующее нажатие, пытаясь остановить инерцию прокрутки.
    const preventFling = (event: TouchEvent) => {
      const start = drag.current;
      if (event.touches.length === 1 && event.cancelable && (node.hasAttribute('data-holding') || start && !start.strip && moved.current)) {
        event.preventDefault();
      }
    };
    node.addEventListener('touchmove', preventFling, { passive: false });
    return () => node.removeEventListener('touchmove', preventFling);
  }, []);

  return {
    ref: content,
    onPointerDownCapture(event: PointerEvent<HTMLDivElement>) {
      if (!event.isPrimary) return;
      moved.current = false;
      drag.current = undefined;
      const target = event.target as Element;
      if (event.button !== 0 || target.closest('.emoji-panel__search')) return;
      const strip = target.closest<HTMLElement>('.emoji-panel__categories, .emoji-panel__tabs');
      if (strip && event.pointerType !== 'mouse') return;
      if (!strip && !target.closest('.emoji-panel__scroll')) return;
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, strip, scrollLeft: strip?.scrollLeft ?? 0 };
    },
    onPointerMoveCapture(event: PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      if (!start || start.id !== event.pointerId) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!moved.current) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
        moved.current = true;
        if (Math.abs(dx) < Math.abs(dy) * 1.4) {
          drag.current = undefined;
          return;
        }
        if (start.strip) start.strip.setPointerCapture(event.pointerId);
      }
      if (start.strip) start.strip.scrollLeft = start.scrollLeft - dx;
    },
    onPointerCancelCapture() { drag.current = undefined; },
    onPointerUpCapture() { drag.current = undefined; },
    onClickCapture(event: MouseEvent<HTMLDivElement>) {
      if (moved.current && event.detail) event.stopPropagation();
    },
    onWheel(event: WheelEvent<HTMLDivElement>) {
      const strip = (event.target as Element).closest<HTMLElement>('.emoji-panel__categories, .emoji-panel__tabs');
      if (strip && !event.deltaX && !event.shiftKey) strip.scrollLeft += event.deltaY;
    },
  };
}
