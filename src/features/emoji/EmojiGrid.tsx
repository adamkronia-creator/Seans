import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EmojiButton, type ShowPreview } from './EmojiButton';

export interface EmojiPanelProps {
  onPick: (emoji: string) => boolean | void;
  canErase?: boolean;
  hidden?: boolean;
  onErase?: (forward?: boolean) => void;
  onClose?: () => void;
  keyboardNavigation?: boolean;
}

// Заголовки и высоты категорий остаются в ленте для точных переходов.
// В DOM нужны только кнопки видимых категорий и небольшого запаса рядом.
export interface GridProps extends EmojiPanelProps {
  setPreview: ShowPreview;
}

// Высота каждой категории остаётся постоянной. В длинных разделах и в
// результатах поиска держим только видимые строки и запас до/после них.
const WINDOW_ROWS = 12;
const BUFFER_ROWS = 2;

export const EmojiGrid = memo(function EmojiGrid({ emojis, active, onPick, setPreview, keyboardNavigation, search }: GridProps & {
  emojis: string[];
  active: boolean;
  search?: string;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [firstRow, setFirstRow] = useState(0);
  const nextFocus = useRef<number>();
  const columns = 8;
  const count = emojis.length;
  const rows = Math.ceil(count / columns);
  const maxRow = Math.max(0, rows - WINDOW_ROWS);
  const first = Math.min(maxRow, firstRow) * columns;
  const last = Math.min(first + WINDOW_ROWS * columns, count);
  const visible = active || near;
  useEffect(() => {
    const node = grid.current;
    if (!node || search) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: node.closest('.emoji-panel__scroll'),
      rootMargin: '120px 0px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [!!search]);

  useLayoutEffect(() => {
    if (!search) return;
    setCursor(0);
    setFirstRow(0);
  }, [search]);

  useLayoutEffect(() => {
    const node = grid.current;
    const scroller = node?.closest<HTMLElement>('.emoji-panel__scroll');
    if (!node || !scroller || !visible || !maxRow) return;
    const update = () => {
      const rowHeight = node.offsetHeight / rows;
      if (!rowHeight) return;
      const offset = scroller.getBoundingClientRect().top - node.getBoundingClientRect().top;
      setFirstRow(Math.min(maxRow, Math.max(0, Math.floor(offset / rowHeight) - BUFFER_ROWS)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    scroller.addEventListener('scroll', update);
    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', update);
    };
  }, [visible, maxRow, rows]);

  useLayoutEffect(() => {
    if (nextFocus.current === undefined) return;
    const target = grid.current?.children[nextFocus.current - first] as HTMLButtonElement | undefined;
    nextFocus.current = undefined;
    target?.focus();
  }, [first]);

  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = event.currentTarget.children;
    const offset = Array.prototype.indexOf.call(buttons, event.target);
    if (offset < 0) return;
    const index = first + offset;
    const end = count - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = Math.max(0, index - 1); break;
      case 'ArrowRight': next = Math.min(end, index + 1); break;
      case 'ArrowDown': next = Math.min(end, index + columns); break;
      case 'ArrowUp': next = index - columns; break;
      case 'Home': next = 0; break;
      case 'End': next = end; break;
      default: return;
    }
    event.preventDefault();
    if (next < 0) {
      event.currentTarget.closest('.emoji-panel')?.querySelector<HTMLElement>(
        search ? '.search-field__input' : '[aria-selected="true"]')?.focus();
    } else if (next < first || next >= last) {
      nextFocus.current = next;
      setFirstRow(Math.min(maxRow, Math.max(0, Math.floor(next / columns) - BUFFER_ROWS)));
    } else {
      (buttons[next - first] as HTMLButtonElement).focus();
    }
  };
  const entry = cursor >= first && cursor < last ? cursor : first;
  const cell = 'var(--picker-cell)';
  return (
    <div ref={grid} className="emoji-panel__grid" onKeyDown={keyboardNavigation ? navigate : undefined}
      style={{ height: `calc(${rows} * ${cell})`, paddingTop: `calc(${first / columns} * ${cell})` }}>
      {visible && emojis.slice(first, last).map((value, offset) => (
        <EmojiButton key={value} value={value} setPreview={setPreview} onPick={() => onPick(value)}
          tabIndex={keyboardNavigation ? (active && first + offset === entry ? 0 : -1) : undefined}
          onFocus={keyboardNavigation ? () => setCursor(first + offset) : undefined} />
      ))}
    </div>
  );
});
