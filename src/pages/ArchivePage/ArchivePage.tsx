import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatItem } from '../../components/ChatItem/ChatItem';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { ChipMenu } from '../../components/FolderMenu/ChipMenu';
import { IconUnarchive } from '../../components/FolderMenu/FolderIcons';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { setArchived, useChats } from '../../data/chatStore';
import type { Chat } from '../../data/chats';
import { plural } from '../../data/taskValues';
import { goBack, guardBack, navigate } from '../../router';
import { useStoryAuthors } from '../../data/stories';
import { StoryViewer, storyOverlayFrom, type StoryOverlay } from '../../components/Stories/Stories';
import { StoryStrip } from '../MessagesPage/StoryStrip';
import { useSwipeBack } from '../../utils/swipeBack';
import { useListMotion } from '../../utils/listMotion';
import { ChatListLayout } from './ChatListLayout';

/**
 * «Архив», как в Telegram: отдельный экран со списком убранных чатов. Строка открывает чат, долгое нажатие возвращает его в список.
 * Экран на новой системе (data-pm), как «События»: фон-сцена позади, стеклянная шапка и «назад», строки без плашки.
 */
export function ArchivePage() {
  const archived = useChats().filter((c) => c.archived);
  const hidden = useStoryAuthors().filter(author => author.hidden && author.stories.length);
  const [viewer, setViewer] = useState<StoryOverlay | null>(null);
  useEffect(() => viewer ? guardBack(() => setViewer(null)) : undefined, [viewer]);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const chats = q ? archived.filter((c) => `${c.name} ${c.lastMessage}`.toLowerCase().includes(q)) : archived;
  const rows = useRef<HTMLUListElement>(null);
  // Чат вернули из архива: его строка схлопывается на месте, остальные поднимаются; смена поиска заменяет список целиком
  useListMotion(rows, { attr: 'data-chat', view: q, leave: true });
  const [menu, setMenu] = useState<{ chat: Chat; rect: DOMRect; row: HTMLElement } | null>(null);
  const [toast, say] = useToast();
  // Свайп вправо — назад, как стрелка в шапке (жест от самого края остаётся)
  useSwipeBack('.archive', !menu && !viewer, () => goBack('/'));

  const open = useCallback((chat: Chat) => {
    navigate(`/chat/${chat.id}`);
  }, []);
  const openMenu = useCallback((chat: Chat, row: HTMLElement) => setMenu({ chat, rect: row.getBoundingClientRect(), row }), []);

  return (
    <section className="archive messages messages--dialogs">
      <ChatListLayout
        title="Архив"
        subtitle={archived.length > 0 ? `${archived.length} ${plural(archived.length, ['чат', 'чата', 'чатов'])}` : hidden.length ? 'Скрытые истории' : 'Пока пусто'}
        placeholder="Поиск в архиве"
        query={query}
        onChange={setQuery}
        onBack={() => goBack('/')}
      >
        {!q && hidden.length > 0 && (
          <section className="archive__stories">
            <h2>Скрытые истории</h2>
            <StoryStrip contacts={hidden} onMoved={say}
              onOpen={(id, anchor) => setViewer(storyOverlayFrom(hidden, id, anchor))} />
          </section>
        )}
        {chats.length > 0 ? (
          <ul ref={rows} className="chat-list archive__list" data-list-size="large">
            {chats.map((chat) => (
              <ChatItem key={chat.id} chat={chat} onClick={open} onLongPress={openMenu} />
            ))}
          </ul>
        ) : (
          <div className="archive__empty">
            {q ? (
              <EmptyState variant="chat" scene="search" title="Ничего не найдено" text="Попробуйте другое имя или слово из сообщения." />
            ) : (
              <EmptyState variant="chat" scene="archive" title={hidden.length ? 'Нет архивных чатов' : 'В архиве пусто'} text="Чтобы убрать чат из списка, удерживайте его строку и выберите «В архив»." />
            )}
          </div>
        )}
      </ChatListLayout>

      {viewer && <StoryViewer {...viewer} onClose={() => setViewer(null)} />}
      {menu && (
        <ChipMenu
          anchor={menu.rect}
          opener={menu.row}
          onClose={() => setMenu(null)}
          items={[
            {
              key: 'unarchive',
              label: 'Вернуть из архива',
              Icon: IconUnarchive,
              run: () => {
                setArchived(menu.chat.id, false);
                say(`«${menu.chat.name}» возвращён из архива`);
              },
            },
          ]}
        />
      )}
      {toast && <Toast text={toast} />}
    </section>
  );
}
