import { useRef, useEffect, type PointerEvent } from 'react';
import { blocksToText, paragraphsToText, type CaseSection } from '../../data/case';
import type { CaseNote } from '../../data/notes';
import './ChatCase.css';

/** Выбор карточек: в режиме выбора они получают отметку, нажатие переключает её, а долгое нажатие выбор начинает */
export interface PickProps {
  /** Режим выбора включён */
  selecting?: boolean;
  /** Эта карточка отмечена */
  selected?: boolean;
  /** Отметить или снять отметку; вне выбора вызов начинает его с этой карточки */
  onPick?: (id: string) => void;
}

const HOLD_MS = 450;

/** Долгое нажатие (начать выбор) и короткое касание в режиме выбора (отметить): без сдвига и не по кнопкам внутри */
interface PickHandlers {
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove?: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp?: (e: PointerEvent<HTMLElement>) => void;
  onPointerCancel?: () => void;
  onClickCapture?: (e: React.MouseEvent) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
}

export function usePick(id: string, { selecting, onPick }: PickProps, allowButtons = false, nativeClick = false): PickHandlers {
  const hold = useRef<{ x: number; y: number; timer: number; fired: boolean } | null>(null);
  // Долгое нажатие уже начало выбор: следующий за ним «клик» не должен открывать карточку
  const swallow = useRef(false);
  const clear = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };
  useEffect(() => () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
  }, []);
  if (!onPick) return {};
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest(allowButtons ? 'a, input, textarea, select, [contenteditable=true]' : 'button, a, input, textarea, select, [contenteditable=true]')) return;
      clear();
      swallow.current = false;
      const h = { x: e.clientX, y: e.clientY, fired: false, timer: 0 };
      if (!selecting) {
        h.timer = window.setTimeout(() => {
          h.fired = true;
          swallow.current = true;
          window.getSelection()?.removeAllRanges();
          onPick(id);
        }, HOLD_MS);
      }
      hold.current = h;
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const h = hold.current;
      if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) clear();
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const h = hold.current;
      if (!h) return;
      const tap = !h.fired && selecting && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 10;
      clear();
      if (tap && !nativeClick) onPick(id);
    },
    onPointerCancel: clear,
    ...(allowButtons
      ? {
          onClickCapture: (e: React.MouseEvent) => {
            if ((selecting && !nativeClick) || swallow.current) {
              e.stopPropagation();
              e.preventDefault();
              swallow.current = false;
            }
          },
        }
      : {}),
    onContextMenu: (e: React.MouseEvent) => {
      if (!(e.target as HTMLElement).closest('input, textarea, [contenteditable=true]')) e.preventDefault();
    },
  };
}

/** Текст сведений для копирования: название, затем содержимое */
export const sectionText = (s: CaseSection) =>
  [s.title, s.blocks ? blocksToText(s.blocks) : '', ...(s.rows ?? []).map((r) => `${r.label}: ${r.value}`)].filter(Boolean).join('\n');

/** Текст заметки для копирования: название, затем текст */
export const noteText = (n: CaseNote) => [n.title, paragraphsToText(n.paragraphs)].filter(Boolean).join('\n');

/** Дата «дд.мм.гггг» как число для порядка; без даты — самое давнее */
const dayKey = (date?: string) => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date ?? '');
  return m ? Number(m[3]) * 372 + Number(m[2]) * 31 + Number(m[1]) : 0;
};
/** Как в переписке: давние выше, свежие ниже (при одной дате порядок записи сохраняется) */
export const oldestFirst = <T extends { updated?: string }>(list: T[]) => list.map((x, i) => ({ x, i })).sort((a, b) => dayKey(a.x.updated) - dayKey(b.x.updated) || a.i - b.i).map(({ x }) => x);
