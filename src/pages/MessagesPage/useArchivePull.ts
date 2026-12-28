import { useLayoutEffect, type RefObject } from 'react';
import { elastic, reducedMotion, runSpring, SWIPE_DOMINANCE, SWIPE_SLOP, takeOver, VelocityTracker } from '../../utils/swipe';

interface Pull {
  x: number;
  y: number;
  base: number;
  origin: Element;
  tracking: boolean;
  speed: VelocityTracker;
}

// Раскрытие по пройденному пути. При небольшом движении обратно значок не мигает.
const REVEAL = .84;
const RETRACT = .68;
const HIDE_SCROLL = .3;

export function useArchivePull(button: RefObject<HTMLButtonElement>) {
  useLayoutEffect(() => {
    const row = button.current;
    const list = row?.parentElement;
    const content = row?.firstElementChild;
    if (!list || !row || !(content instanceof HTMLElement)) return;

    let height = content.offsetHeight;
    let offset = 0;
    let open = false;
    let ready = false;
    let pull: Pull | null = null;
    let stop: (() => void) | undefined;
    let scrollTimer: number | undefined;

    const arm = (value: boolean) => {
      if (ready === value) return;
      ready = value;
      row.toggleAttribute('data-ready', ready);
    };

    // Не перерисовываем чаты в React на каждом кадре. Высота строки зависит от шрифта и размера аватара.
    const draw = (value: number) => {
      offset = Math.max(0, value);
      row.style.height = offset + 'px';
      row.style.setProperty('--pull', String(Math.min(1, offset / (height * REVEAL))));
    };

    const settle = (show: boolean, velocity = 0, instant = false) => {
      stop?.();
      stop = undefined;
      open = show;
      arm(show);
      const to = show ? height : 0;
      // Часть строки уже могла уйти вверх вместе с поиском. Вычитаем её из
      // прокрутки по мере закрытия, чтобы чаты не проходили тот же путь дважды.
      const start = offset;
      const covered = show ? 0 : Math.min(start, list.scrollTop);
      let compensated = 0;
      const apply = (value: number) => {
        if (covered > 0) {
          const shift = Math.round(covered * (1 - Math.max(0, value) / start));
          if (shift !== compensated) list.scrollTop -= shift - compensated;
          compensated = shift;
        }
        draw(value);
      };
      if (instant || reducedMotion() || Math.abs(offset - to) < .1) {
        apply(to);
        return;
      }
      stop = runSpring({
        from: offset, to,
        velocity: Math.max(-700, Math.min(700, velocity * 1000)),
        stiffness: 540, rest: .12,
        onFrame: apply, onDone: () => { stop = undefined; },
      });
    };

    const resize = new ResizeObserver(() => {
      const next = content.offsetHeight;
      if (!next || next === height) return;
      height = next;
      if (!pull?.tracking) settle(open, 0, true);
    });
    resize.observe(content);

    const canScroll = () => list.scrollHeight - list.clientHeight >= height * HIDE_SCROLL;
    const start = (target: EventTarget | null, x: number, y: number) => {
      pull = null;
      if (!(target instanceof Element) || list.scrollTop > 0 || !height ||
          target.closest('input, textarea, .sticky-tabs, .list-search, [data-no-swipe], [inert]')) return;
      pull = { origin: target, x, y, base: offset, tracking: false, speed: new VelocityTracker() };
    };

    const move = (event: TouchEvent | PointerEvent, x: number, y: number) => {
      const p = pull;
      if (!p) return;
      const dy = y - p.y;
      if (!p.tracking) {
        const dx = x - p.x;
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= SWIPE_SLOP) return;
        // Прокрутка вверх и свайп в соседнюю папку остаются у браузера и SwipePager.
        const nativeUp = dy < 0 && (!open || ('touches' in event && canScroll()));
        if (nativeUp || Math.abs(dy) < Math.abs(dx) * SWIPE_DOMINANCE || list.scrollTop > 0 || !event.cancelable) {
          pull = null;
          return;
        }
        stop?.();
        stop = undefined;
        p.tracking = true;
        row.setAttribute('data-dragging', '');
        p.base = offset;
        if ('pointerId' in event) takeOver(list, p.origin, event);
      }
      if (event.cancelable) event.preventDefault();
      const distance = Math.sign(dy) * Math.max(0, Math.abs(dy) - SWIPE_SLOP);
      const raw = p.base + distance;
      // После порога тянуть всё труднее. Повторный захват открытой строки начинается с её текущей высоты.
      const limit = Math.max(height * .8, p.base);
      const value = raw <= limit ? raw : limit + elastic(raw - limit, height * .65);
      draw(value);
      arm(offset >= height * (ready ? RETRACT : REVEAL));
      p.speed.push(event.timeStamp, offset);
    };

    const finish = (cancel = false) => {
      const p = pull;
      pull = null;
      if (!p?.tracking) return;
      row.removeAttribute('data-dragging');
      const velocity = cancel ? 0 : p.speed.velocity(performance.now());
      const show = cancel ? open : ready;
      settle(show, show ? velocity : Math.min(0, velocity));
    };

    // События касания продолжаются и после pointercancel от вертикальной прокрутки.
    const touchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return finish(true);
      start(e.target, e.touches[0].clientX, e.touches[0].clientY);
    };
    const touchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return finish(true);
      move(e, e.touches[0].clientX, e.touches[0].clientY);
    };
    const touchEnd = (e: TouchEvent) => finish(e.type === 'touchcancel');
    const mouseDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) start(e.target, e.clientX, e.clientY);
    };
    const mouseMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.buttons === 1) move(e, e.clientX, e.clientY);
    };
    const mouseEnd = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.isTrusted) finish(e.type !== 'pointerup');
    };

    // Во время инерционной прокрутки строка уходит вместе с чатами. Убираем её только
    // после остановки, компенсируя высоту уже за пределами экрана.
    const scrollEnd = () => {
      window.clearTimeout(scrollTimer);
      if (!open || pull?.tracking || list.scrollTop < height * HIDE_SCROLL) return;
      const offscreen = row.getBoundingClientRect().bottom <= list.getBoundingClientRect().top;
      settle(false, 0, offscreen);
    };
    const scroll = () => {
      if (!open || 'onscrollend' in list) return;
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(scrollEnd, 160);
    };

    // Не открывать от хвоста инерции тачпада, когда список только что докрутился вверх.
    let lastWheel = -Infinity;
    let wheelDistance = 0;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || pull?.tracking) return;
      if (e.timeStamp - lastWheel > 180) wheelDistance = 0;
      lastWheel = e.timeStamp;
      if (list.scrollTop > 0) { wheelDistance = -Infinity; return; }
      if (e.deltaY > 0) {
        wheelDistance = 0;
        if (open && !canScroll()) settle(false);
        return;
      }
      if (open) return;
      wheelDistance -= e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? list.clientHeight : 1);
      if (wheelDistance >= height * .55) settle(true);
    };

    // Tab должен показывать скрытую строку до нажатия Enter.
    const focus = () => {
      if (!row.matches(':focus-visible')) return;
      list.scrollTop = 0;
      settle(true, 0, true);
    };
    const cancel = () => finish(true);
    const controller = new AbortController();
    const { signal } = controller;
    list.addEventListener('touchstart', touchStart, { signal, passive: true });
    list.addEventListener('touchmove', touchMove, { signal, passive: false });
    list.addEventListener('touchend', touchEnd, { signal });
    list.addEventListener('touchcancel', touchEnd, { signal });
    list.addEventListener('pointerdown', mouseDown, { signal });
    list.addEventListener('pointermove', mouseMove, { signal });
    list.addEventListener('pointerup', mouseEnd, { signal });
    list.addEventListener('pointercancel', mouseEnd, { signal });
    list.addEventListener('lostpointercapture', mouseEnd, { signal });
    list.addEventListener('wheel', wheel, { signal, passive: true });
    list.addEventListener('scroll', scroll, { signal, passive: true });
    list.addEventListener('scrollend', scrollEnd, { signal });
    row.addEventListener('focus', focus, { signal });
    window.addEventListener('blur', cancel, { signal });
    return () => {
      stop?.();
      window.clearTimeout(scrollTimer);
      resize.disconnect();
      controller.abort();
    };
  }, [button]);
}
