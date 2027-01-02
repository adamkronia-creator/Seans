/** Поиск открывает системную клавиатуру прямо под панелью.
 * Учитываем сдвиг окна Safari и клавиатуру поверх страницы в Android. */
export function watchPickerSearch(input: HTMLInputElement) {
  const panel = input.closest<HTMLElement>('.emoji-panel')!;
  const host = panel.closest<HTMLElement>('.composer-wrap, .fp__emoji-panel, .tf-diary-emoji-picker')!;
  const header = host.closest('.chat')?.querySelector<HTMLElement>('.chat__header');
  const composer = host.querySelector<HTMLElement>('.composer');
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
    let ceiling = Math.max(top, header?.getBoundingClientRect().bottom ?? top);
    if (composer) {
      // Резервируем место для предпросмотра сразу при открытии поиска,
      // чтобы при удержании плитка не смещалась из-под пальца.
      const offset = panel.getBoundingClientRect().top - composer.getBoundingClientRect().top;
      ceiling = Math.max(ceiling, Math.min(top + 128 + offset, bottom - 168));
    }
    panel.style.setProperty('--picker-lift', '0px');
    panel.style.maxHeight = Math.max(0, bottom - ceiling) + 'px';
    const edge = panel.getBoundingClientRect().bottom + lift;
    lift = Math.max(0, edge - bottom);
    host.style.translate = lift ? '0 -' + lift + 'px' : '';
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(place);
  };
  const observer = new ResizeObserver(schedule);
  observer.observe(panel);
  if (header) observer.observe(header);
  if (composer) observer.observe(composer);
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
    panel.style.removeProperty('--picker-lift');
  };
}

// Один порядок обработки слов и разделителей для обоих режимов.
export function searchTerms(query: string) {
  return query.split(/[\s\p{P}]+/u).filter(Boolean);
}
export function normalizeSearch(text: string) {
  return text.toLowerCase().replace(/ё/g, 'е');
}
