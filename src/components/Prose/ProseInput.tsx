import { customEmojiNode, customEmojiPattern } from '../../data/customEmoji';
import { useLayoutEffect, useRef, type HTMLAttributes, type RefObject } from 'react';
import { paragraphs, softBreak, syncParagraphStart } from '../../utils/paragraphs';

// Enter создаёт блок. Shift+Enter даёт br или LF в текстовом узле.
// В конце строки браузер может добавлять ещё один перенос для курсора.
export function readProse(root: HTMLElement): string {
  const blocks: string[] = [];
  let line = '';
  const flush = () => {
    blocks.push(line.replace(/\n$/, '').replace(/\n/g, softBreak));
    line = '';
  };
  function visit(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) line += node.textContent;
    else if (node instanceof HTMLImageElement && node.classList.contains('composer__inline-emoji')) line += node.alt;
    else if (node.nodeName === 'BR') line += '\n';
    else if (/^(P|DIV)$/.test(node.nodeName)) {
      if (line) flush();
      node.childNodes.forEach(visit);
      flush();
    } else node.childNodes.forEach(visit);
  }
  root.childNodes.forEach(visit);
  if (line) flush();
  return blocks.join('\n').replace(/\u00a0/g, ' ');
}

export function writeProse(root: HTMLElement, value: string) {
  root.removeAttribute('data-leading-text');
  root.replaceChildren(...paragraphs(value).map(line => {
    const block = document.createElement('div');
    const text = line.split(softBreak).join('\n');
    if (root.classList.contains('composer__input') && customEmojiPattern.test(text)) {
      for (const part of text.split(customEmojiPattern)) {
        if (part) block.append(customEmojiNode(part) ?? part);
      }
    } else block.textContent = text;
    if (!line || line.endsWith(softBreak)) block.append(document.createElement('br'));
    return block;
  }));
}

export function endOfInput(root: HTMLElement) {
  const range = document.createRange();
  const last = root.lastElementChild;
  const block = last?.matches('div, p') ? last : root;
  range.selectNodeContents(block);
  if (block.lastChild?.nodeName === 'BR') range.setEndBefore(block.lastChild);
  range.collapse(false);
  return range;
}

const codePoints = (s: string) => Array.from(s).length;
const codeUnits = (s: string) => s.length;
const selected = () => window.getSelection()?.toString() ?? '';

type Props = Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'onInput'> & {
  inputRef?: RefObject<HTMLDivElement>;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  /** Счётчик описания группы учитывает один символ на кодовую точку. */
  countCodePoints?: boolean;
  rows?: number;
  readOnly?: boolean;
  placeholder?: string;
};

/** Поле без форматирования. Браузер отвечает за выделение, отмену и ввод с клавиатуры.
 * Внешнее значение восстанавливаем только при смене записи или сбросе. */
export function ProseInput({ inputRef, value, onChange, maxLength, countCodePoints, className, rows = 1, readOnly, placeholder, ...rest }: Props) {
  const size = countCodePoints ? codePoints : codeUnits;
  const own = useRef<HTMLDivElement>(null);
  const ref = inputRef ?? own;
  const last = useRef<string>();
  useLayoutEffect(() => {
    const root = ref.current;
    if (root && last.current !== value) {
      if (last.current === undefined || readProse(root) !== value) writeProse(root, value);
      last.current = value;
    }
  }, [value, ref]);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || readOnly) return;
    const beforeInput = (event: InputEvent) => {
      if (event.inputType.startsWith('format')) event.preventDefault();
      if (maxLength === undefined || !event.cancelable || event.isComposing) return;
      const length = event.data ? size(event.data) : (['insertParagraph', 'insertLineBreak'].includes(event.inputType) ? 1 : 0);
      if (length && size(readProse(root)) + length - size(selected()) > maxLength) {
        event.preventDefault();
      }
    };
    root.addEventListener('beforeinput', beforeInput);
    return () => root.removeEventListener('beforeinput', beforeInput);
  }, [ref, maxLength, readOnly, size]);

  const change = (root: HTMLElement) => {
    syncParagraphStart(root);
    const next = readProse(root);
    if (maxLength !== undefined && size(next) > maxLength) {
      writeProse(root, value);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(endOfInput(root));
      return;
    }
    last.current = next;
    onChange(next);
  };

  return <div {...rest} className={`prose-editor ${className ?? ''}`} ref={ref}
    role="textbox" aria-multiline="true" aria-readonly={readOnly} aria-placeholder={placeholder}
    data-placeholder={value ? undefined : placeholder} contentEditable={!readOnly} suppressContentEditableWarning
    style={{ minHeight: rows > 1 ? `calc(${rows} * var(--line-height-md))` : undefined, ...rest.style }}
    onDrop={e => e.preventDefault()}
    onPaste={e => {
      e.preventDefault();
      if (readOnly) return;
      const plain = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
      const room = maxLength === undefined ? plain.length : maxLength - size(value) + size(selected());
      const insert = countCodePoints ? Array.from(plain).slice(0, Math.max(0, room)).join('') : plain.slice(0, Math.max(0, room)).replace(/[\uD800-\uDBFF]$/, '');
      if (insert) document.execCommand('insertText', false, insert);
    }}
    onInput={e => change(e.currentTarget)} />;
}
