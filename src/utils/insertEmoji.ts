/** У textarea позиция в UTF-16, а лимиты названий заданы в кодовых точках.
 * Проверяем всю последовательность до замены, включая флаги и составные эмодзи. */
export function insertEmojiAtCursor(
  field: HTMLTextAreaElement | null, value: string, emoji: string, max: number | undefined, change: (value: string) => void,
) {
  const start = field?.selectionStart ?? value.length;
  const end = field?.selectionEnd ?? value.length;
  const next = value.slice(0, start) + emoji + value.slice(end);
  if (max !== undefined && Array.from(next).length > max) return false;
  change(next);
  const caret = start + emoji.length;
  requestAnimationFrame(() => field?.setSelectionRange(caret, caret));
  return true;
}
