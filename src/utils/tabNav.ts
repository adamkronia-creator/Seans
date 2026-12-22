import { useEffect, useRef, type RefObject } from 'react';
import type { TabId } from '../components/TabBar/TabBar';
import type { TransitionKind } from './transition';
import { edgeTouch, SWIPE_DOMINANCE, SWIPE_SLOP, swipeCommits, VelocityTracker } from './swipe';

/** Переключатель разделов нижней панели: его регистрирует App, а жесты экранов вызывают switchTab */
let handler: ((id: TabId, kind?: TransitionKind) => void) | null = null;
export const registerTabSwitch = (fn: (id: TabId, kind?: TransitionKind) => void) => {
  handler = fn;
};
/** Перейти в раздел; `kind` — как показать переход (по свайпу экраны едут вместе: slide-next влево, slide-prev вправо) */
export const switchTab = (id: TabId, kind?: TransitionKind) => handler?.(id, kind);

const NOT_FROM = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-no-swipe], [data-hscroll]';

/**
 * Свайп по экрану раздела переключает раздел: вправо ведёт к предыдущему (dir = 'right'), влево к следующему ('left').
 * `when` ограничивает, откуда жест принимается (например, только с ряда чипсов и только на крайнем чипсе).
 * Касание у левого края принадлежит жесту «назад» и сюда не попадает; в полях ввода и в блоках с боковой прокруткой жест их собственный.
 */
export function useTabSwipe(ref: RefObject<HTMLElement>, dir: 'left' | 'right', target: TabId, when?: (origin: Element) => boolean) {
  useSwipeAction(ref, dir, () => switchTab(target, dir === 'right' ? 'slide-prev' : 'slide-next'), 24, when);
}

/**
 * Запасной свайп «назад» для экрана с полями ввода: вправо с любого места, кроме самих полей. Жест у края с перетаскиванием экрана
 * (utils/edgeBack.ts) остаётся главным; сюда попадает всё, что он не взял (палец начал не у края, касание пришлось рядом с полем).
 */
export function useSwipeBack(ref: RefObject<HTMLElement>, back: () => void) {
  useSwipeAction(ref, 'right', back, 0);
}

function useSwipeAction(ref: RefObject<HTMLElement>, dir: 'left' | 'right', action: () => void, minX: number, when?: (origin: Element) => boolean) {
  const allow = useRef(when);
  allow.current = when;
  // Действие читается в момент жеста: новая функция на каждой отрисовке не должна пересоздавать подписку посреди касания
  const act = useRef(action);
  act.current = action;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sign = dir === 'right' ? 1 : -1;
    let g: { id: number; x: number; y: number; live: boolean; tracker: VelocityTracker } | null = null;

    const down = (e: PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const origin = e.target instanceof Element ? e.target : null;
      if (!origin || origin.closest(NOT_FROM) || e.clientX < minX || edgeTouch.active) return;
      if (allow.current && !allow.current(origin)) return;
      g = { id: e.pointerId, x: e.clientX, y: e.clientY, live: true, tracker: new VelocityTracker() };
      g.tracker.push(e.timeStamp, e.clientX);
    };
    const move = (e: PointerEvent) => {
      if (!g || e.pointerId !== g.id || !g.live) return;
      g.tracker.push(e.timeStamp, e.clientX);
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (Math.abs(dy) > SWIPE_SLOP && Math.abs(dy) * SWIPE_DOMINANCE > Math.abs(dx)) g.live = false; // это прокрутка
    };
    const up = (e: PointerEvent) => {
      const s = g;
      g = null;
      if (!s || e.pointerId !== s.id || !s.live) return;
      const dx = (e.clientX - s.x) * sign;
      if (dx > SWIPE_SLOP * 2 && Math.abs(e.clientY - s.y) * SWIPE_DOMINANCE < Math.abs(e.clientX - s.x)) {
        if (swipeCommits(dx, s.tracker.velocity(e.timeStamp) * sign, el.clientWidth)) act.current();
      }
    };
    const cancel = () => {
      g = null;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, [ref, dir, minX]);
}

/** Ряд чипсов тянется за пальцем сам (браузеру его прокрутку отдавать нельзя: горизонтальный жест здесь листает разделы приложения) */
export function useChipsDrag(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let g: { id: number; x: number; left: number; row: HTMLElement } | null = null;
    const down = (e: PointerEvent) => {
      const row = e.target instanceof Element ? e.target.closest<HTMLElement>('.screen-header__chips') : null;
      g = row && e.isPrimary && !edgeTouch.active ? { id: e.pointerId, x: e.clientX, left: row.scrollLeft, row } : null;
    };
    const move = (e: PointerEvent) => {
      // Чипс, который переставляют, ряд не прокручивает: палец ведёт чипс (см. useFolderDrag)
      if (!g || e.pointerId !== g.id || g.row.querySelector('.chip--dragging')) return;
      const dx = e.clientX - g.x;
      // После перетаскивания мышью pointerup должен попасть в ряд, иначе чипс под мышью получит click.
      if (e.pointerType === 'mouse' && e.buttons === 1 && Math.abs(dx) > SWIPE_SLOP &&
          !g.row.hasPointerCapture(e.pointerId) && !g.row.querySelector('.chip--editing')) {
        g.row.setPointerCapture(e.pointerId);
      }
      g.row.scrollLeft = g.left - dx;
    };
    const end = () => {
      g = null;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
    };
  }, [ref]);
}

/** Открыть чат из любого раздела: сначала вкладка «Диалоги», затем сам чат (после возврата к списку переход в чат встаёт поверх него) */
export function openChat(id: string, go: (path: string) => void) {
  switchTab('messages', 'fade');
  window.setTimeout(() => go(`/chat/${id}`), 380);
}
