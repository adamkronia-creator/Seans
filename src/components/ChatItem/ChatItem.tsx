import { Button } from '../Controls/Button';
import { useSectionSettings } from '../../data/sectionSettings';
import { useDraft } from '../../data/chatSession';
import { useTyping } from '../../data/chatStore';
import type { Chat } from '../../data/chats';
import { useLongPress } from '../../utils/useLongPress';
import { Avatar } from '../Avatar/Avatar';
import { Badge } from '../Badge/Badge';
import { IconBookmarkMk, IconTicksMk } from './ChatIcons';
import './ChatItem.css';

export function ChatItemPin({ label = 'Закреплён' }: { label?: string }) {
  return (
    <svg className="chat-item__mark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}>
      <path d="M9 3.5h6l-1 6 3 3.5H7l3-3.5-1-6zM12 13v7.5" />
    </svg>
  );
}

export function ChatItemCheck() {
  return (
    <span className="chat-item__check" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}

interface ChatItemProps {
  chat: Chat;
  onClick?: (chat: Chat) => void;
  /** Долгое нажатие на строку: меню действий (в архив и обратно) */
  onLongPress?: (chat: Chat, row: HTMLElement) => void;
  /** Идёт выбор чатов: строка выбрана (галочка на аватаре и заливка) */
  selected?: boolean;
  /** Причина, по которой сейчас нельзя переслать сообщение в эту группу. */
  disabledReason?: string;
  story?: { unseen: number; onOpen: (anchor: HTMLElement) => void };
}

/**
 * Строка списка чатов (ChatListItem системы мессенджера, раскладка как в Telegram): аватар, имя и время,
 * превью и справа счётчик непрочитанных или значок закрепа. Размер аватара, поля и высота строки заданы токенами в ChatItem.css.
 */
export function ChatItem({ chat, onClick, onLongPress, selected = false, disabledReason, story }: ChatItemProps) {
  const { previews } = useSectionSettings('chats');
  const showPreview = previews || Boolean(disabledReason);
  const draft = useDraft(chat.id).trim();
  const typing = useTyping(chat.id);
  const alternate = chat.blocked ? null : draft
    ? <><span className="chat-item__draft">Черновик: </span>{draft}</>
    : typing ? <span className="chat-item__typing">печатает…</span> : null;
  const pinned = chat.favorites === true;
  const cls = ['chat-item', !showPreview && 'chat-item--private', chat.unread > 0 && 'chat-item--unread', pinned && 'chat-item--pinned', selected && 'chat-item--selected'].filter(Boolean).join(' ');
  const { handlers, swallow } = useLongPress(onLongPress ? (el) => onLongPress(chat, el) : undefined);
  // «Избранное» — компактная строка без шеврона: без счётчика
  if (pinned) {
    return (
      <li className={`${cls} chat-item--compact`}>
        <Button className="chat-item__button" onClick={() => onClick?.(chat)}>
          <span className="visually-hidden">Закреплённый чат. </span>
          <Avatar icon={<IconBookmarkMk />} />
          <ChatItemCheck />
          <span className="chat-item__body">
            <span className="chat-item__row chat-item__row--top">
              <span className="chat-item__name">{chat.name}</span>
              {chat.time && <span key={chat.time} className="chat-item__time">{chat.time}</span>}
            </span>
            {showPreview && <span className="chat-item__row chat-item__row--bottom">
              <span key={draft ? 'draft' : typing ? 'typing' : chat.lastMessage} className="chat-item__preview">{alternate ?? chat.lastMessage}</span>
            </span>}
          </span>
        </Button>
      </li>
    );
  }
  const avatar = <Avatar src={chat.avatar} alt="" />;
  const chatButton = (
    <Button className="chat-item__button" disabled={!!disabledReason} onClick={(e) => !swallow(e) && onClick?.(chat)} {...handlers}>
      {!story && avatar}
      <ChatItemCheck />

      <span className="chat-item__body">
        <span className="chat-item__row chat-item__row--top">
          <span className="chat-item__title">
            <span className="chat-item__name">{chat.name}</span>
            {chat.muted && (
              <svg className="chat-item__mark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Уведомления выключены">
                <path d="M18 9a6 6 0 0 0-9.4-4.9M6.2 6.7A6.2 6.2 0 0 0 6 9c0 6.5-2.5 8.5-2.5 8.5h13M18 12.5c.1 2.8.9 4 1.5 5M10.2 20.5a2 2 0 0 0 3.6 0M3 3l18 18" />
              </svg>
            )}
            {chat.blocked && (
              <svg className="chat-item__mark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Заблокирован">
                <circle cx="12" cy="12" r="8.5" />
                <path d="M6 6l12 12" />
              </svg>
            )}
            {chat.pinned && <ChatItemPin />}
          </span>
          <span key={chat.time} className="chat-item__time">{chat.time}</span>
          {!showPreview && <Badge count={chat.unread} ariaLabel={`Непрочитанных: ${chat.unread}`} />}
        </span>
        {showPreview && <span className="chat-item__row chat-item__row--bottom">
          <span key={draft ? 'draft' : typing ? 'typing' : chat.lastMessage} className="chat-item__preview">
            {disabledReason ?? alternate ?? <>
            {chat.outgoing && (
              <span className={`chat-item__ticks chat-item__ticks--${chat.outgoing}`} role="img" aria-label={chat.outgoing === 'read' ? 'Прочитано' : 'Отправлено'}>
                <IconTicksMk />
              </span>
            )}
            {chat.lastAuthor && <span className="chat-item__author">{chat.lastAuthor}: </span>}
            {chat.lastMessage}
            </>}
          </span>
          <Badge key={chat.unread} count={chat.unread} ariaLabel={`Непрочитанных: ${chat.unread}`} />
        </span>}
      </span>
    </Button>
  );
  return (
    <li className={cls} data-chat={chat.id}>
      {story ? (
        <div className="chat-item__actions">
          <Button className={`chat-item__story story-ring${story.unseen ? '' : ' story-ring--seen'}`}
            aria-label={`Истории: ${chat.name}, непросмотренных ${story.unseen}`}
            onClick={(e) => !swallow(e) && story.onOpen(e.currentTarget)} {...handlers}>
            {avatar}
          </Button>
          {chatButton}
        </div>
      ) : chatButton}
    </li>
  );
}
