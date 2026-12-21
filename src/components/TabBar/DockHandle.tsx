import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { guardBack } from '../../router';
import { useLayer } from '../../utils/layer';
import { VelocityTracker } from '../../utils/swipe';
import { switchTab } from '../../utils/tabNav';
import { TabBar, type TabId } from './TabBar';
import './DockHandle.css';

interface Drag {
  id: number;
  y: number;
  start: number;
  height: number;
  moved: boolean;
  speed: VelocityTracker;
}

/** Жест принадлежит только ручке. Панель, действия и средства чтения
 * используют одну долю раскрытия в пределах своего слоя приложения. */
export function DockHandle({ standalone }: { standalone?: TabId }) {
  const { element, top } = useLayer();
  const [open, setOpen] = useState(false);
  const drag = useRef<Drag>();
  const ignoreClick = useRef(false);

  useLayoutEffect(() => {
    if (!element) return;
    element.setAttribute('data-action-dock', '');
    return () => {
      drag.current = undefined;
      element.removeAttribute('data-action-dock');
      element.removeAttribute('data-dock-open');
      element.removeAttribute('data-dock-drag');
      element.style.removeProperty('--dock-progress');
    };
  }, [element]);

  useLayoutEffect(() => {
    if (!top) setOpen(false);
    element?.toggleAttribute('data-dock-open', top && open);
  }, [element, top, open]);

  useEffect(() => {
    if (!top || !open) return;
    const close = () => setOpen(false);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !element?.querySelector('[role="dialog"]')) close();
    };
    const release = guardBack(close, { systemOnly: true });
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
      release();
    };
  }, [element, top, open]);

  function begin(e: PointerEvent<HTMLButtonElement>) {
    if (!element || !e.isPrimary || e.button !== 0 || drag.current) return;
    const bar = element.querySelector<HTMLElement>('.tabbar-glass');
    if (!bar || !bar.offsetHeight) return;
    // Системный отступ входит в фон панели, но не в ход кнопок.
    const style = getComputedStyle(bar.querySelector('nav')!);
    const height = bar.offsetHeight - parseFloat(style.paddingBottom) + parseFloat(style.paddingTop);
    const start = (element.getBoundingClientRect().bottom - bar.getBoundingClientRect().top) / bar.offsetHeight;
    const speed = new VelocityTracker();
    speed.push(e.timeStamp, -e.clientY);
    ignoreClick.current = false;
    drag.current = { id: e.pointerId, y: e.clientY, start, height, speed, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!element || !d || d.id !== e.pointerId) return;
    const distance = d.y - e.clientY;
    if (!d.moved && Math.abs(distance) < 4) return;
    d.moved = true;
    d.speed.push(e.timeStamp, -e.clientY);
    if (!element.hasAttribute('data-dock-drag')) element.setAttribute('data-dock-drag', '');
    element.style.setProperty('--dock-progress', String(Math.max(0, Math.min(1, d.start + distance / d.height))));
  }

  function end(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!element || !d || d.id !== e.pointerId) return;
    drag.current = undefined;
    ignoreClick.current = d.moved;
    if (d.moved && e.type === 'pointerup') {
      const v = d.speed.velocity(e.timeStamp);
      setOpen(Math.abs(v) > .4 ? v > 0 : d.start + (d.y - e.clientY) / d.height >= .5);
    }
    element.removeAttribute('data-dock-drag');
    element.style.removeProperty('--dock-progress');
  }

  return <>
    <button type="button" className="dock-handle" data-no-press="" data-no-swipe=""
      aria-label={open ? 'Скрыть панель разделов' : 'Показать панель разделов'} aria-expanded={open}
      onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onClick={e => { if (!e.detail || !ignoreClick.current) setOpen(value => !value); }} />
    {standalone && element && createPortal(<TabBar active={standalone} onChange={switchTab} />, element)}
  </>;
}
