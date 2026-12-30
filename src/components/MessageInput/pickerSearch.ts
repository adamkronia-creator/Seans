/** Поиск открывает системную клавиатуру прямо под панелью.
 * Учитываем сдвиг окна Safari и клавиатуру поверх страницы в Android. */
export function watchPickerSearch(input: HTMLInputElement) {
  const panel = input.closest<HTMLElement>('.emoji-panel')!;
  const host = panel.closest<HTMLElement>('.composer-wrap, .fp__emoji-panel, .tf-diary-emoji-picker')!;
  const viewport = window.visualViewport;
  const keyboard = (navigator as Navigator & {
    virtualKeyboard?: EventTarget & { boundingRect: DOMRectReadOnly };
  }).virtualKeyboard;
  let lift = 0;
  let frame = 0;
  const place = () => {
    const top = viewport?.offsetTop ?? 0;
    const rect = keyboard?.boundingRect;
    const bottom = Math.min(top + (viewport?.height ?? innerHeight), rect?.height ? rect.top : Infinity);
    panel.style.maxHeight = Math.max(0, bottom - top) + 'px';
    const edge = panel.getBoundingClientRect().bottom + lift;
    lift = Math.max(0, Math.round(edge - bottom));
    host.style.translate = lift ? '0 -' + lift + 'px' : '';
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(place);
  };
  const observer = new ResizeObserver(schedule);
  observer.observe(panel);
  viewport?.addEventListener('resize', schedule);
  viewport?.addEventListener('scroll', schedule);
  keyboard?.addEventListener('geometrychange', schedule);
  schedule();
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    viewport?.removeEventListener('resize', schedule);
    viewport?.removeEventListener('scroll', schedule);
    keyboard?.removeEventListener('geometrychange', schedule);
    host.style.removeProperty('translate');
    panel.style.removeProperty('max-height');
  };
}
