import { Button } from '../Controls/Button';
import { EmptyState } from '../EmptyState/EmptyState';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useChats } from '../../data/chatStore';
import { canSendBatch, canSendMedia, canWrite, getGroup, useSlowLeft } from '../../data/groups';
import type { Chat } from '../../data/chats';
import { guardBack } from '../../router';
import { Badge } from '../Badge/Badge';
import { ChatItem } from '../ChatItem/ChatItem';
import { SearchField } from '../SearchField/SearchField';
import '../../pages/MessagesPage/MessagesPage.css';
import './ForwardSheet.css';

interface ForwardSheetProps {
  /** Чаты, куда переслать, выбраны: кнопка «Отправить» */
  onSend: (chatIds: string[]) => void;
  onClose: () => void;
  messageCount?: number;
  media?: boolean;
}

function GroupTarget({ chat, count, selected, onClick }: { chat: Chat; count: number; selected: boolean; onClick: () => void }) {
  const left = useSlowLeft(chat.id);
  const disabledReason = canSendBatch(chat.id, count) ? undefined
    : count > 1 ? 'Медленный режим · по одному' : `Медленный режим · ещё ${left} с`;
  return <ChatItem chat={chat} disabledReason={disabledReason} selected={selected} onClick={onClick} />;
}

/** «Переслать»: список чатов, как в «Диалогах», с уже открытым поиском и без историй; чаты отмечаются галочкой (можно несколько), внизу «Отправить» */
export function ForwardSheet({ onSend, onClose, messageCount = 1, media = false }: ForwardSheetProps) {
  // В канал, где вы только подписчик, и в группу, где писать запрещено, переслать нельзя
  const all = useChats().filter((c) => !c.archived && !c.blocked && (!media || canSendMedia(getGroup(c.id))) && (!c.kind || canWrite(getGroup(c.id))));
  const [picked, setPicked] = useState<string[]>([]);
  const recipients = picked.filter(id => all.some(chat => chat.id === id) && canSendBatch(id, messageCount));
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  // Системная «назад» и Escape закрывают окно, а не уводят с экрана под ним
  useEffect(() => {
    search.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onClose();
    document.addEventListener('keydown', onKey);
    const release = guardBack(onClose);
    return () => {
      document.removeEventListener('keydown', onKey);
      release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const q = query.trim().toLowerCase();
  const chats = q ? all.filter((c) => c.name.toLowerCase().includes(q)) : all;
  const favorites = chats.find((c) => c.favorites);
  const others = chats.filter((c) => !c.favorites);
  const toggle = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  return createPortal(
    <div className="fwd-page" data-pm role="dialog" aria-modal="true" aria-label="Переслать">
      <section className="messages fwd-page__in">
        <header className="chats-header">
          <h1 className="visually-hidden">Переслать</h1>
          <div className="chats-header__top">
            <SearchField inline inputRef={search} value={query} onChange={setQuery} placeholder="Кому переслать" />
            <Button className="chats-header__cancel" onClick={onClose}>Отмена</Button>
          </div>
        </header>
        <div className="messages__list">
          <ul className="chat-list messages__rows" data-list-size="medium">
            {favorites && <ChatItem chat={favorites} onClick={() => toggle(favorites.id)} selected={picked.includes(favorites.id)} />}
            {favorites && others.length > 0 && <li className="messages__divider" role="separator" />}
            {others.map((chat) => chat.kind ? (
              <GroupTarget key={chat.id} chat={chat} count={messageCount} selected={recipients.includes(chat.id)} onClick={() => toggle(chat.id)} />
            ) : (
              <ChatItem key={chat.id} chat={chat} onClick={() => toggle(chat.id)} selected={recipients.includes(chat.id)} />
            ))}
          </ul>
          {chats.length === 0 && <EmptyState variant="chat" scene="search" title="Ничего не найдено" />}
        </div>
        {recipients.length > 0 && (
          <div className="fwd-page__bar">
            <Button className="fwd-page__send" onClick={() => onSend(recipients)}>
              Отправить
              <Badge count={recipients.length} variant="inverse" />
            </Button>
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}
