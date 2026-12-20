import { reducedMotion } from '../../utils/swipe';
import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Textarea, которая растёт по тексту: виден весь текст без внутренней прокрутки */
export function AutoTextarea({
  value,
  onChange,
  inputRef,
  ...rest
}: { value: string; onChange: (v: string) => void; inputRef?: RefObject<HTMLTextAreaElement> } & Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'onChange'
>) {
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? ownRef;
  const animation = useRef<Animation>();
  const fit = (animate = false) => {
    const el = ref.current;
    if (!el) return;
    // Высота по тексту плюс рамка, чтобы последняя строка не обрезалась.
    const previous = el.style.height;
    const from = el.offsetHeight;
    const border = from - el.clientHeight;
    animation.current?.cancel();
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + border}px`;
    if (animate && previous && el.closest('.exercise-stage') && !reducedMotion() && el.offsetHeight !== from) {
      animation.current = el.animate([{ height: from + 'px' }, { height: el.style.height }], { duration: 155, easing: 'ease-out' });
    }
  };
  useLayoutEffect(() => fit(true), [value]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let width: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const next = entry.contentRect.width;
      if (width === next) return;
      width = next;
      fit();
    });
    observer.observe(el);
    const resize = () => fit();
    el.addEventListener('reading-resize', resize);
    return () => {
      observer.disconnect();
      el.removeEventListener('reading-resize', resize);
      animation.current?.cancel();
    };
  }, []);
  return <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}
