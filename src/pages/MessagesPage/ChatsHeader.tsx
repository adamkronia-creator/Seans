import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { IconArchiveMk, IconBellMk, IconPlusMk } from '../../components/ChatItem/ChatIcons';
import IconProfile from '../../assets/icons/solar/user-rounded.svg?react';
import { useAvatarSrc } from '../../data/profile';
import { navigate } from '../../router';
import './FloatingHeader.css';

interface ChatsHeaderProps {
  chips?: ReactNode;
  leading?: ReactNode;
  chipsRef?: Ref<HTMLDivElement>;
  heading?: string;
  status?: string;
  chipsLabel?: string;
  aside?: ReactNode;
  inlineSearch: ReactNode;
  onAvatarClick?: () => void;
  avatarStory?: { onAdd: () => void; seen?: boolean; onOpen?: (anchor: HTMLElement) => void };
  selection?: ReactNode;
}

/** Общая шапка библиотеки и диалогов. При выборе меняется только верхняя строка. */
export function ChatsHeader({
  chips, chipsRef, heading = 'Диалоги', status, chipsLabel = 'Фильтр диалогов',
  leading, aside, inlineSearch, onAvatarClick, avatarStory, selection,
}: ChatsHeaderProps) {
  const avatar = useAvatarSrc();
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
    <header className="chats-header chats-header--catalog task-pass-header">
      {selection ? (
        <>
          <h1 className="visually-hidden">{heading}</h1>
          <div key="select" className="chats-header__top chats-header__top--select">
            {selection}
          </div>
        </>
      ) : (
        <div key="main" data-section-header={!leading || undefined} className={`nav-row chats-header__top task-pass-header__row${back ? ' chats-header__top--back' : ''}`}>
          {leading ?? storyAvatar ?? (
            <button type="button" className="task-pass-header__action task-header-disc task-header-disc--start chats-header__task-profile"
              aria-label="Открыть профиль" onClick={onAvatarClick}>
              {avatar ? picture : <IconProfile aria-hidden="true" />}
            </button>
          )}
          <div className="chats-header__task-heading">
            <h1 className="task-pass-header__title">{heading}</h1>
            {status && <span className="chats-header__status">{status}</span>}
          </div>
          <div className="task-pass-header__trailing">
            {aside ?? (
              <div className="chats-header__tools">
                <button type="button" className="chats-header__action chats-header__archive" aria-label="Архивы" onClick={() => navigate('/archive')}>
                  <IconArchiveMk />
                </button>
                <button type="button" className="chats-header__action" aria-label="События" onClick={() => navigate('/events')}>
                  <IconBellMk />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {inlineSearch}
      {chips && chipsRow}
    </header>
  );
}
