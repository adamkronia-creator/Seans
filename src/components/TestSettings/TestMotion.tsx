import { useEffect, useLayoutEffect, useRef, useState, type RefObject, type TouchEvent } from 'react';
import { reducedMotion } from '../../utils/swipe';
import { useBackHandler } from '../../utils/backHandler';
import './TestMotion.css';

export function feedback(pattern: number | number[]) {
  if (!reducedMotion() && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
}

const shift = 'cubic-bezier(.2,.8,.25,1)';
const questionSelector = '.assessment-question:not(.question-ghost)';
const answerSelector = '.blank-answer,.blank-scale__item';

export function useTestMotion(ref: RefObject<HTMLDivElement>, step: number, enabled: boolean,
  onSwipe: (delta: number) => void, cover?: string) {
  const prior = useRef(step);
  const touch = useRef<{ x: number; y: number; dx: number }>();
  const [busy, setBusy] = useState(false);
  const timer = useRef<number>();
  useBackHandler(busy, () => {});
  useLayoutEffect(() => {
    const host = ref.current;
    if (!busy || !host) return;
    const elements = [host, host.parentElement?.querySelector<HTMLElement>(':scope > .test-feed__bar')];
    for (const element of elements) if (element) element.inert = true;
    return () => { for (const element of elements) if (element) element.inert = false; };
  }, [busy, ref]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function finish(done: () => void) {
    if (timer.current !== undefined) return;
    if (reducedMotion()) return done();
    setBusy(true);
    feedback([10, 55, 10]);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      setBusy(false);
      done();
    }, 850);
  }

  // Копия уходящего вопроса исключена из навигации и групп радиокнопок.
  function leave(next: number) {
    const host = ref.current;
    const old = host?.querySelector<HTMLElement>(questionSelector);
    if (!host || !old || next === step || reducedMotion()) return;
    const frame = host.getBoundingClientRect();
    const rect = old.getBoundingClientRect();
    const ghost = old.cloneNode(true) as HTMLElement;
    ghost.style.removeProperty('translate');
    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    ghost.querySelectorAll('input').forEach(node => node.removeAttribute('name'));
    ghost.classList.add('question-ghost');
    Object.assign(ghost.style, { position: 'absolute', top: rect.top - frame.top + 'px',
      left: rect.left - frame.left + 'px', width: rect.width + 'px', margin: 0 });
    host.append(ghost);
    const out = ghost.animate([{ opacity: .8, transform: 'none' },
      { opacity: 0, transform: 'translateX(' + (next > step ? -42 : 42) + '%) scale(.93)' }],
    { duration: 205, easing: shift });
    out.onfinish = out.oncancel = () => ghost.remove();
  }

  useLayoutEffect(() => {
    const host = ref.current;
    const previous = prior.current;
    prior.current = step;
    touch.current = undefined;
    if (!host) return;
    host.scrollTop = 0;
    host.scrollLeft = 0;
    host.querySelector<HTMLElement>('.assessment-question:not(.question-ghost)')?.style.removeProperty('translate');
    if (step === previous || step === -2 || reducedMotion()) return;
    const direction = step > previous ? 1 : -1;
    feedback(5);
    const target = host.querySelector('.assessment-question:not(.question-ghost), .tf-entry-panel:not(.question-ghost)');
    target?.animate([{ opacity: 0, transform: 'translateX(' + direction * 38 + '%) scale(.96)' },
      { opacity: 1, transform: 'none' }], { duration: 260, easing: shift });
    const paper = host.parentElement?.querySelector<HTMLElement>(':scope > .test-wallpaper');
    paper?.animate([{ translate: direction * 14 + 'px 0' }, { translate: '0 0' }], { duration: 480, easing: shift });
    if (paper && previous === -1 && cover) {
      const image = new Image();
      image.className = 'test-dissolve';
      image.alt = '';
      image.src = cover;
      paper.append(image);
      const fade = image.animate([{ opacity: .6, scale: '1' }, { opacity: 0, scale: '1.24' }],
        { duration: 720, easing: 'ease-out' });
      fade.onfinish = fade.oncancel = () => image.remove();
      return () => image.remove();
    }
  }, [ref, step, cover]);

  function restore() {
    touch.current = undefined;
    const panel = ref.current?.querySelector<HTMLElement>(questionSelector);
    if (!panel?.style.translate) return;
    const from = panel.style.translate;
    panel.style.removeProperty('translate');
    if (!reducedMotion()) panel.animate([{ translate: from }, { translate: '0 0' }],
      { duration: 255, easing: 'cubic-bezier(.22,1.3,.4,1)' });
  }

  const swipe = {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      if (!enabled || busy || e.touches.length !== 1 || t.clientX < 28 ||
        (e.target as Element).closest('textarea,select,input:not([type=radio]),[data-no-swipe]')) return restore();
      touch.current = { x: t.clientX, y: t.clientY, dx: 0 };
    },
    onTouchMove(e: TouchEvent) {
      const start = touch.current;
      if (!start) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (Math.abs(dy) > 8 && Math.abs(dx) < Math.abs(dy) * 1.8) return restore();
      if (Math.abs(dx) < 6 && !start.dx) return;
      start.dx = dx;
      const panel = ref.current?.querySelector<HTMLElement>(questionSelector);
      if (panel && !reducedMotion()) panel.style.translate = 104 * Math.tanh(dx / 155) + 'px 0';
    },
    onTouchCancel: restore,
    onTouchEnd(e: TouchEvent) {
      const start = touch.current;
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (enabled && !busy && Math.abs(dx) >= 60 && Math.abs(dx) >= Math.abs(dy) * 1.8)
        onSwipe(dx < 0 ? 1 : -1);
      restore();
    },
  };
  return { swipe, leave, finish, busy };
}

// Радиокнопки сохраняют нативное управление с клавиатуры.
export function useAnswerMotion(index: number, answer?: number) {
  const ref = useRef<HTMLDivElement>(null);
  const prior = useRef({ index, answer });
  useLayoutEffect(() => {
    const old = prior.current;
    prior.current = { index, answer };
    const root = ref.current;
    if (!root || answer === undefined || reducedMotion()) return;
    const labels = root.querySelectorAll<HTMLElement>(answerSelector);
    const selected = labels[answer];
    if (!selected) return;
    if (old.index !== index || old.answer === answer) {
      selected.animate([{ boxShadow: '0 0 0 0 transparent' },
        { boxShadow: '0 0 0 3px color-mix(in srgb, var(--text-link) 32%, transparent)' },
        { boxShadow: '0 0 0 0 transparent' }], { duration: 810 });
      return;
    }
    feedback(8);
    if (old.answer === undefined) return;
    const from = labels[old.answer];
    if (!from) return;
    const light = document.createElement('span');
    light.className = 'answer-glide';
    selected.append(light);
    const glide = light.animate([{ transform: 'translateY(' + (from.offsetTop - selected.offsetTop) + 'px) scaleY(' + from.offsetHeight / selected.offsetHeight + ')' },
      { transform: 'none', opacity: .25 }], { duration: 185, easing: shift });
    glide.onfinish = glide.oncancel = () => light.remove();
  }, [index, answer]);
  return ref;
}

export function ripple(target: HTMLElement, x: number, y: number) {
  const label = target.closest<HTMLElement>(answerSelector);
  if (!label || reducedMotion()) return;
  const rect = label.getBoundingClientRect();
  const wave = document.createElement('span');
  wave.className = 'answer-wave';
  label.append(wave);
  const origin = ' at ' + (x - rect.left) + 'px ' + (y - rect.top) + 'px)';
  const spread = wave.animate([{ clipPath: 'circle(0%' + origin }, { clipPath: 'circle(145%' + origin, opacity: 0 }],
    { duration: 280, easing: 'ease-out' });
  spread.onfinish = spread.oncancel = () => wave.remove();
}

export function FinishMark() {
  return <svg className="test-finish-mark" viewBox="0 0 32 32" fill="none" stroke="currentColor"
    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="16" cy="16" r="12" pathLength="100" />
    <path d="M6 17L11 22L26 8" pathLength="100" />
  </svg>;
}
