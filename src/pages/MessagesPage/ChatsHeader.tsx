import { useEffect, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { IconArchiveMk, IconBellMk, IconPlusMk, IconSearchMk } from '../../components/ChatItem/ChatIcons';
import IconProfile from '../../assets/icons/solar/user-rounded.svg?react';
import { SearchField } from '../../components/SearchField/SearchField';
import { useAvatarSrc } from '../../data/profile';
import { navigate } from '../../router';
import './FloatingHeader.css';

interface ChatsHeaderProps {
  searching: boolean;
  onSearching: (on: boolean) => void;
  query: string;
  onQuery: (q: string) => void;
  chips: ReactNode;
  chipsRef?: Ref<HTMLDivElement>;
  showArchive?: boolean;
  /** Другой раздел той же шапки (тесты): заголовок, подпись, поле поиска, кнопка справа вместо уведомлений */
  title?: string;
  status?: string;
  heading?: string;
  placeholder?: string;
  chipsLabel?: string;
  aside?: ReactNode;
  /** Постоянное поле поиска под верхней строкой, например в каталоге тестов. */
  inlineSearch?: ReactNode;
  compactTaskHeader?: boolean;
  onAvatarClick?: () => void;
  avatarStory?: { onAdd: () => void; seen?: boolean; onOpen?: (anchor: HTMLElement) => void };
  inputRef?: Ref<HTMLInputElement>;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  /** Идёт выбор чатов: верхняя строка заменена этой (крестик, число, кнопки действий) */
  selection?: ReactNode;
}

/**
 * Шапка «Диалогов» по макету: фото специалиста, заголовок «Чаты» с подписью «Ваши диалоги», справа значки поиска и уведомлений,
 * ниже чипсы папок. Значок поиска заменяет верхнюю строку полем с кнопкой «Отмена». Размеры — токены сетки 4 (messages.css).
 */
export function ChatsHeader({
  searching,
  onSearching,
  query,
  onQuery,
  chips,
  chipsRef,
  showArchive = false,
  title = 'Чаты',
  status = 'Ваши диалоги',
  heading = 'Диалоги',
  placeholder = 'Поиск по чатам',
  chipsLabel = 'Фильтр диалогов',
  aside,
  inlineSearch,
  compactTaskHeader = false,
  onAvatarClick,
  avatarStory,
  inputRef,
  onFocus,
  onBlur,
  onKeyDown,
  selection,
}: ChatsHeaderProps) {
  const avatar = useAvatarSrc();
  const own = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const restoreSearchFocus = useRef(false);
  const input = inputRef ?? own;
  useEffect(() => {
    if (searching) (input as { current: HTMLInputElement | null }).current?.focus({ preventScroll: true });
    else if (restoreSearchFocus.current) {
      restoreSearchFocus.current = false;
      searchButton.current?.focus({ preventScroll: true });
    }
  }, [searching]);
  const close = () => {
    restoreSearchFocus.current = true;
    onQuery('');
    onSearching(false);
  };
  // Выбор закончился: обычная верхняя строка проявляется, а не вставляется рывком на место строки выбора (CSS: --back)
  const wasSelecting = useRef(false);
  const back = wasSelecting.current && !selection;
  useEffect(() => {
    wasSelecting.current = Boolean(selection);
  });
  const picture = avatar
    ? <img className="chats-header__avatar" src={avatar} alt="" />
    : <span className="chats-header__avatar" />;

  const storyPlus = <IconPlusMk />;
  const storyAvatar = avatarStory && (
    <span className="chats-header__story">
      {avatarStory.onOpen ? (
        <>
          <button type="button" className={`chats-header__avatar-button story-ring${avatarStory.seen ? ' story-ring--seen' : ''}`} aria-label="Ваши истории"
            onClick={(event) => avatarStory.onOpen?.(event.currentTarget)}>
            {picture}
          </button>
          <button type="button" className="chats-header__story-plus" aria-label="Добавить историю" onClick={avatarStory.onAdd}>
            {storyPlus}
          </button>
        </>
      ) : (
        <button type="button" className="chats-header__avatar-button" aria-label="Добавить историю" onClick={avatarStory.onAdd}>
          {picture}
          <span className="chats-header__story-plus" aria-hidden="true">{storyPlus}</span>
        </button>
      )}
    </span>
  );

  const chipsRow = (
    <div ref={chipsRef} className="screen-header__chips" role="group" aria-label={chipsLabel}>
      <span className="chips-pill" aria-hidden="true" />
      {chips}
    </div>
  );

  return (
    <header className={compactTaskHeader ? 'chats-header chats-header--compact-task task-pass-header' : 'chats-header'}>
      {(!compactTaskHeader || selection || searching) && <h1 className="visually-hidden">{heading}</h1>}
      {selection ? (
        <div key="select" className="chats-header__top chats-header__top--select">
          {selection}
        </div>
      ) : searching ? (
        <div key="search" className="chats-header__top">
          <SearchField
            value={query}
            onChange={onQuery}
            placeholder={placeholder}
            onClear={() => onQuery('')}
            inputRef={input}
            onFocus={onFocus}
            onBlur={onBlur}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
              else onKeyDown?.(e);
            }}
          />
          <button type="button" className="chats-header__cancel" onClick={close}>
            Отмена
          </button>
        </div>
      ) : compactTaskHeader ? (
        <div key="main" className="chats-header__top task-pass-header__row">
          <button type="button" className="task-pass-header__action task-header-disc task-header-disc--start chats-header__task-profile"
            aria-label="Открыть профиль" onClick={onAvatarClick}>
            {avatar ? picture : <IconProfile aria-hidden="true" />}
          </button>
          <div className="chats-header__task-heading">
            <h1 className="task-pass-header__title">{heading}</h1>
            <span className="chats-header__status">{status}</span>
          </div>
          <div className="task-pass-header__trailing">{aside}</div>
        </div>
      ) : (
        <div key="main" className={`chats-header__top${back ? ' chats-header__top--back' : ''}`}>
          {storyAvatar ?? (onAvatarClick ? (
            <button type="button" className="chats-header__avatar-button" aria-label="Открыть профиль" onClick={onAvatarClick}>
              {picture}
            </button>
          ) : picture)}
          <span className="chats-header__who">
            <span className="chats-header__name">{title}</span>
            <span className="chats-header__status">{status}</span>
          </span>
          {!inlineSearch && (
            <button ref={searchButton} type="button" className="chats-header__action" aria-label="Поиск" onClick={() => onSearching(true)}>
              <IconSearchMk />
            </button>
          )}
          {showArchive && (
            <button type="button" className="chats-header__action chats-header__archive" aria-label="Архивы" onClick={() => navigate('/archive')}>
              <IconArchiveMk />
            </button>
          )}
          {aside ?? (
            <button type="button" className="chats-header__action" aria-label="События" onClick={() => navigate('/events')}>
              <IconBellMk />
            </button>
          )}
        </div>
      )}
      {(!selection || compactTaskHeader) && inlineSearch}
      {chipsRow}
    </header>
  );
}
