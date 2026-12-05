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
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    // Высота по тексту плюс рамка, чтобы последняя строка не обрезалась.
    const border = el.offsetHeight - el.clientHeight;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + border}px`;
  };
  useLayoutEffect(fit, [value]);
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
    return () => observer.disconnect();
  }, []);
  return <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}
