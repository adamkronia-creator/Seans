/** В простом тексте Enter хранится как LF, Shift+Enter — как разделитель строк Unicode.
 * Для старых форматированных записей по-прежнему действуют правила richText. */
export const softBreak = '\u2028';

export function paragraphs(text: string): string[] {
  return text.split(/\r?\n/).filter(line => line.trim());
}

/** Переводим только новые записи из поля чата в формат заметок. */
export function toRichParagraphs(text: string): string {
  return paragraphs(text).map(line => line.split(softBreak).join('\n')).join('\n\n');
}
