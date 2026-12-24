/** В простом тексте Enter хранится как LF, Shift+Enter — как разделитель строк Unicode. */
export const softBreak = '\u2028';

export function paragraphs(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split('\n');
}

/** В заметках и описаниях один абзац отделяется парой LF.
 * Две пары подряд оставляют между абзацами одну пустую строку. */
export function richParagraphs(text?: string | null): string[] {
  if (!text?.trim()) return [];
  return text.replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n/).map(part => part.trim());
}

/** Переводим только новые записи из поля чата в формат заметок. */
export function toRichParagraphs(text: string): string {
  return paragraphs(text.trim()).map(line => line.split(softBreak).join('\n')).join('\n\n');
}

/** После очистки contenteditable браузер может оставить первый абзац текстовым
 * узлом. CSS не учитывает такой узел в селекторе соседних элементов. */
export function syncParagraphStart(root: HTMLElement) {
  const first = root.firstChild;
  root.toggleAttribute('data-leading-text', first?.nodeType === Node.TEXT_NODE && !!first.textContent);
}
