import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Message, MessageGroup } from '../../data/messages';
import { reducedMotion } from '../../utils/swipe';

const PAGE = 24;
const LIMIT = PAGE * 3;
type Position = { id: string; top: number };
type WindowRange = { chatId: string; first: number; end?: number };
const positions = new Map<string, Position>();

// Храним сообщение и смещение, поскольку высота переписки меняется при подгрузке.
function position(feed: HTMLElement): Position | undefined {
  const edge = feed.getBoundingClientRect().top;
  for (const row of feed.querySelectorAll<HTMLElement>('[data-mid]')) {
    const rect = row.getBoundingClientRect();
    if (rect.bottom > edge + 64) return { id: row.dataset.mid!, top: rect.top - edge };
  }
}

export function useChatHistory(chatId: string, groups: MessageGroup[], flat: Message[], list: RefObject<HTMLDivElement>) {
  const tail = (): WindowRange => ({ chatId, first: Math.max(0, flat.length - PAGE) });
  function around(index: number): WindowRange {
    const first = Math.max(0, index - PAGE);
    const end = first + LIMIT;
    return { chatId, first, end: end < flat.length ? end : undefined };
  }
  const initial = () => {
    const saved = positions.get(chatId);
    const index = saved ? flat.findIndex(m => m.id === saved.id) : -1;
    return index < 0 ? tail() : around(index);
  };
  const [range, setRange] = useState(initial);
  if (range.chatId !== chatId) setRange(initial());
  const end = Math.min(range.end ?? flat.length, flat.length);
  const first = Math.min(range.first, Math.max(0, end - PAGE));
  const latest = end === flat.length;
  const visible = useMemo(() => {
    let offset = 0;
    return groups.flatMap(group => {
      const start = offset;
      offset += group.messages.length;
      if (offset <= first || start >= end) return [];
      if (start >= first && offset <= end) return [group];
      return [{ ...group, messages: group.messages.slice(Math.max(0, first - start), end - start) }];
    });
  }, [groups, first, end]);

  const anchor = useRef<Position>();
  const target = useRef<{ id: string; flash: boolean }>();
  const goingDown = useRef(false);
  const [returnTo, setReturnTo] = useState<Position>();

  function align(saved: Position) {
    const feed = list.current;
    const row = feed?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(saved.id)}"]`);
    if (!feed || !row) return false;
    const delta = row.getBoundingClientRect().top - feed.getBoundingClientRect().top - saved.top;
    if (Math.abs(delta) >= 1) feed.scrollTop += delta;
    return true;
  }
  function restore() {
    const saved = positions.get(chatId);
    return !!saved && align(saved);
  }
  useLayoutEffect(() => {
    const feed = list.current;
    return () => {
      if (!feed) return;
      const atEnd = !range.end && feed.scrollHeight - feed.clientHeight - feed.scrollTop < 80;
      const saved = !atEnd && position(feed);
      if (saved) positions.set(chatId, saved);
      else positions.delete(chatId);
    };
  }, [chatId, range.end]);

  // На высоком экране все строки могут поместиться сразу. События
  // scroll тогда не будет. Сохраняем видимые строки и добавляем страницу
  // при каждом новом замере, пока не появится прокрутка или не кончится история.
  function fillWindow() {
    const feed = list.current;
    if (!feed || !feed.clientHeight || feed.scrollHeight > feed.clientHeight || anchor.current || target.current || goingDown.current) return;
    if (!first && latest) return;
    if (first) {
      anchor.current = position(feed);
      setRange({ chatId, first: Math.max(0, first - PAGE), end: range.end });
    } else {
      const stop = end + PAGE;
      setRange({ chatId, first, end: stop < flat.length ? stop : undefined });
    }
  }

  // Сдвигаем окно на страницу. С противоположного края удаляем только далёкие строки.
  function shiftWindow() {
    const feed = list.current;
    if (!feed || anchor.current || target.current || goingDown.current) return;
    const distance = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
    // Если окно ещё не покрывает два экрана, противоположная страница
    // тоже может быть видна. Расширяем окно до появления запаса для сдвига.
    const limit = Math.max(LIMIT, end - first + (feed.scrollHeight < 2 * feed.clientHeight ? PAGE : 0));
    let next: WindowRange;
    if (first && feed.scrollTop <= feed.clientHeight && (distance > feed.scrollTop || latest)) {
      const start = Math.max(0, first - PAGE);
      next = { chatId, first: start, end: end > start + limit ? start + limit : range.end };
    } else if (!latest && distance <= feed.clientHeight) {
      const stop = Math.min(flat.length, end + PAGE);
      next = { chatId, first: Math.max(first, stop - limit), end: stop === flat.length ? undefined : stop };
    } else if (latest && distance <= 1 && end - first > PAGE && feed.scrollHeight > feed.clientHeight * 2) {
      next = tail();
    } else return;
    const saved = position(feed);
    if (!saved) return;
    const index = flat.findIndex(m => m.id === saved.id);
    if (index < next.first || index >= (next.end ?? flat.length)) return;
    anchor.current = saved;
    setRange(next);
  }

  function scrollToBottom(smooth = false) {
    const feed = list.current;
    if (!feed) return;
    if (!latest || range.end !== undefined) {
      goingDown.current = true;
      setRange(tail());
    } else feed.scrollTo({ top: feed.scrollHeight, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  }

  function scrollToMessage(id: string, flash = true, smooth = true) {
    const node = list.current?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`);
    if (!node) {
      const index = flat.findIndex(m => m.id === id);
      if (index < 0 || (index >= first && index < end)) return;
      target.current = { id, flash };
      setRange(around(index));
      return;
    }
    node.scrollIntoView({ behavior: smooth && !reducedMotion() ? 'smooth' : 'auto', block: 'center' });
    if (!flash) return;
    node.classList.remove('bubble--flash');
    void node.offsetWidth;
    node.classList.add('bubble--flash');
    window.setTimeout(() => node.classList.remove('bubble--flash'), 1200);
  }

  function visit(id: string) {
    if (list.current) setReturnTo(position(list.current));
    scrollToMessage(id);
  }

  function goBackToReading() {
    setReturnTo(undefined);
    if (!returnTo || align(returnTo)) return;
    const index = flat.findIndex(m => m.id === returnTo.id);
    if (index < 0) return;
    anchor.current = returnTo;
    setRange(around(index));
  }

  useLayoutEffect(() => {
    const saved = anchor.current;
    const jump = target.current;
    anchor.current = target.current = undefined;
    if (goingDown.current) {
      goingDown.current = false;
      scrollToBottom();
    } else if (jump) scrollToMessage(jump.id, jump.flash, false);
    else if (saved) align(saved);
  }, [range]);

  return { visible, latest, fillWindow, shiftWindow, scrollToBottom, scrollToMessage, visit, restore,
    returnTo: returnTo && flat.some(m => m.id === returnTo.id) ? goBackToReading : undefined };
}
