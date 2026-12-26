import { isWhiteBackground } from '../../utils/appearance';
import Check from '../../assets/icons/solar/check.svg?react';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { reducedMotion } from '../../utils/swipe';
import { feedback, usePassSwipe } from './usePassSwipe';
import './TestMotion.css';

const shift = 'cubic-bezier(.2,.8,.25,1)';
const answerSelector = '.blank-answer,.blank-scale__item';

export function useTestMotion(ref: RefObject<HTMLDivElement>, step: number, enabled: boolean,
  onSwipe: (delta: number) => void, cover?: string) {
  const swipe = usePassSwipe(ref, step, enabled, onSwipe);
  const prior = useRef(step);
  useLayoutEffect(() => {
    const previous = prior.current;
    prior.current = step;
    if (step < 0 || reducedMotion() || isWhiteBackground()) return;
    const paper = ref.current?.parentElement?.querySelector<HTMLElement>(':scope > .test-wallpaper');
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

  return swipe;
}

// Радиокнопки сохраняют нативное управление с клавиатуры.
export function useAnswerMotion<T extends HTMLElement = HTMLDivElement>(index: number, answer?: number) {
  const ref = useRef<T>(null);
  const prior = useRef({ index, answer });
  useLayoutEffect(() => {
    const old = prior.current;
    prior.current = { index, answer };
    const root = ref.current;
    if (!root || answer === undefined || reducedMotion()) return;
    const labels = root.querySelectorAll<HTMLElement>(answerSelector);
    const selected = labels[answer];
    if (!selected) return;
    const white = isWhiteBackground();
    if (old.index !== index || old.answer === answer) {
      const emphasis = selected.animate([{ boxShadow: '0 0 0 0 transparent' },
        { boxShadow: '0 0 0 3px color-mix(in srgb, var(--text-link) 32%, transparent)' },
        { boxShadow: '0 0 0 0 transparent' }], { duration: white ? 490 : 810 });
      return white ? () => emphasis.cancel() : undefined;
    }
    feedback(8);
    if (old.answer === undefined) return;
    const from = labels[old.answer];
    if (!from || !selected.offsetHeight) return;
    const light = document.createElement('span');
    light.className = 'answer-glide';
    selected.append(light);
    const glide = light.animate([{ transform: 'translateY(' + (from.offsetTop - selected.offsetTop) + 'px) scaleY(' + from.offsetHeight / selected.offsetHeight + ')' },
      { transform: 'none', opacity: .25 }], { duration: 185, easing: shift });
    glide.onfinish = glide.oncancel = () => light.remove();
    if (white) return () => { glide.cancel(); light.remove(); };
  }, [index, answer]);
  return ref;
}

export function ripple(target: HTMLElement, x: number, y: number) {
  const label = target.closest<HTMLElement>(answerSelector);
  if (!label || reducedMotion()) return;
  if (isWhiteBackground()) label.querySelector('.answer-wave')?.remove();
  const rect = label.getBoundingClientRect();
  const wave = document.createElement('span');
  wave.className = 'answer-wave';
  label.append(wave);
  const origin = ' at ' + (x - rect.left) + 'px ' + (y - rect.top) + 'px)';
  const spread = wave.animate([{ clipPath: 'circle(0%' + origin }, { clipPath: 'circle(145%' + origin, opacity: 0 }],
    { duration: 280, easing: 'ease-out' });
  spread.onfinish = spread.oncancel = () => wave.remove();
}

export function CompletionCheck() {
  return <span className="completion-check" aria-hidden="true"><Check /></span>;
}
