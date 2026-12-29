/** Навигация включает закреплённые кнопки, которые рисуются рядом с листом. */
export function cycleFocus(event: KeyboardEvent, overlay: HTMLElement) {
  const targets = Array.from(overlay.querySelectorAll<HTMLElement>(
    'button, a[href], input, textarea, select, audio[controls], video[controls], [tabindex], [contenteditable="true"]',
  )).filter(el => (el.tabIndex >= 0 || el.isContentEditable) && !el.matches(':disabled')
    && !el.closest('[inert], [aria-hidden="true"]') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  const current = targets.findIndex(el => el === document.activeElement);
  const end = event.shiftKey ? 0 : targets.length - 1;
  if (current !== -1 && current !== end) return;
  event.preventDefault();
  targets[event.shiftKey ? targets.length - 1 : 0]?.focus();
}
