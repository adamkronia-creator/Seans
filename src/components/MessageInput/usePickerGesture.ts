import { useEffect, useRef, type PointerEvent, type MouseEvent, type WheelEvent } from 'react';

interface Drag {
  id: number;
  x: number;
  y: number;
  strip: HTMLElement | null;
  scrollLeft: number;
}

/** На ленте категорий жест прокручивает её, на сетке меняет режим.
 * Вертикальную прокрутку и инерцию на сенсорных экранах оставляем браузеру. */
export function usePickerGesture(switchMode: (stickers: boolean) => void) {
  const content = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>();
  const moved = useRef(false);

  useEffect(() => {
    const node = content.current!;
    // Если браузер начнёт инерционную прокрутку при смене режима,
    // первое касание после свайпа уйдёт на её остановку.
    const preventFling = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        drag.current = undefined;
        return;
      }
      const start = drag.current;
      if (event.cancelable && start && !start.strip && moved.current) event.preventDefault();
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
      if (event.button !== 0 || target.closest('.emoji-panel__search, .sticker-preview')) return;
      const strip = target.closest<HTMLElement>('.emoji-panel__tabs');
      if (strip && event.pointerType !== 'mouse') return;
      if (!strip && !target.closest('.emoji-panel__scroll, .pack-list')) return;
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
    onPointerUpCapture(event: PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      if (!start || event.pointerId !== start.id) return;
      drag.current = undefined;
      const dx = event.clientX - start.x;
      if (start.strip || Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(event.clientY - start.y) * 1.4) return;
      moved.current = true;
      switchMode(dx < 0);
    },
    onClickCapture(event: MouseEvent<HTMLDivElement>) {
      if (moved.current && event.detail) event.stopPropagation();
    },
    onWheel(event: WheelEvent<HTMLDivElement>) {
      const strip = (event.target as Element).closest<HTMLElement>('.emoji-panel__tabs');
      if (strip && !event.deltaX && !event.shiftKey) strip.scrollLeft += event.deltaY;
    },
  };
}
