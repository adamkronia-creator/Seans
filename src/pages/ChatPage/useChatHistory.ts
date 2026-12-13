import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Message, MessageGroup } from '../../data/messages';

const PAGE = 24;

// Данные уже локальные. Ограничиваем только число смонтированных сообщений,
// сохраняя всю переписку для поиска, цитат и закреплений.
export function useChatHistory(chatId: string, groups: MessageGroup[], flat: Message[], list: RefObject<HTMLDivElement>) {
  const initial = () => ({ chatId, first: Math.max(0, flat.length - PAGE) });
  const [range, setRange] = useState(initial);
  if (range.chatId !== chatId) setRange(initial());
  const first = Math.min(range.first, Math.max(0, flat.length - PAGE));
  const visible = useMemo(() => {
    let skip = first;
    return groups.flatMap(group => {
      if (!skip) return [group];
      if (skip >= group.messages.length) {
        skip -= group.messages.length;
        return [];
      }
      const messages = group.messages.slice(skip);
      skip = 0;
      return [{ ...group, messages }];
    });
  }, [groups, first]);

  const anchor = useRef<{ node: HTMLElement; top: number } | null>(null);
  const target = useRef<{ id: string; flash: boolean } | null>(null);

  function loadOlder() {
    const feed = list.current;
    if (!feed || !first || anchor.current || target.current || feed.scrollTop > feed.clientHeight) return;
    const node = feed.querySelector<HTMLElement>('[data-mid]');
    if (!node) return;
    anchor.current = { node, top: node.getBoundingClientRect().top };
    setRange({ chatId, first: Math.max(0, first - PAGE) });
  }

  function scrollToMessage(id: string, flash = true) {
    const node = list.current?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`);
    if (!node) {
      const index = flat.findIndex(m => m.id === id);
      if (index < 0 || index >= first) return;
      target.current = { id, flash };
      setRange({ chatId, first: Math.max(0, index - PAGE) });
      return;
    }
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!flash) return;
    node.classList.remove('bubble--flash');
    void node.offsetWidth;
    node.classList.add('bubble--flash');
    window.setTimeout(() => node.classList.remove('bubble--flash'), 1200);
  }

  useLayoutEffect(() => {
    const feed = list.current;
    const saved = anchor.current;
    const jump = target.current;
    anchor.current = target.current = null;
    if (!feed) return;
    // Браузер может уже компенсировать сдвиг сам. Поправляем только остаток.
    if (saved && feed.contains(saved.node)) {
      const delta = saved.node.getBoundingClientRect().top - saved.top;
      if (Math.abs(delta) >= 1) feed.scrollTop += delta;
    }
    if (jump) scrollToMessage(jump.id, jump.flash);
  }, [first, chatId]);

  return { visible, loadOlder, scrollToMessage };
}
