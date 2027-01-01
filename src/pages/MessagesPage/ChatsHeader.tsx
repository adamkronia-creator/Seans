import { Button } from '../../components/Controls/Button';
import { NavigationRow } from '../../components/ScreenHeader/ScreenHeader';
import { createPortal } from 'react-dom';
import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { IconBellMk } from '../../components/ChatItem/ChatIcons';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { navigate } from '../../router';
import './FloatingHeader.css';

interface ChatsHeaderProps {
  chips?: ReactNode;
  leading?: ReactNode;
  chipsHost?: HTMLElement | null;
  chipsRef?: Ref<HTMLDivElement>;
  scope?: 'tests' | 'tasks' | 'chats';
  heading?: string;
  status?: string;
  chipsLabel?: string;
  aside?: ReactNode;
  inlineSearch: ReactNode;
  selection?: ReactNode;
  stories?: ReactNode;
}

/** Общая шапка библиотеки и диалогов. При выборе меняется только верхняя строка. */
export function ChatsHeader({
  chips, chipsRef, chipsHost, scope = 'chats', heading = 'Диалоги', status, chipsLabel = 'Фильтр диалогов',
  leading, aside, inlineSearch, selection, stories,
}: ChatsHeaderProps) {
  const wasSelecting = useRef(false);
  const back = wasSelecting.current && !selection;
  useEffect(() => {
    wasSelecting.current = Boolean(selection);
  });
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
        <NavigationRow as="div" key="main" data-section-header={!leading || undefined} className={`chats-header__top task-pass-header__row${back ? ' chats-header__top--back' : ''}`}>
          {leading}
          <div className="chats-header__task-heading">
            <h1 className="task-pass-header__title">{heading}</h1>
            {stories && <Button className="story-toggle" aria-label="Истории" aria-expanded="false" data-no-press />}
            {status && <span className="chats-header__status">{status}</span>}
          </div>
          <div className="task-pass-header__trailing">
            {aside ?? (
              <div className="chats-header__tools">
                {scope === 'chats' && (
                  <Button variant="icon" className="chats-header__action" aria-label="События" onClick={() => navigate('/events')}>
                    <IconBellMk />
                  </Button>
                )}
                <Button variant="icon" className="chats-header__action chats-header__settings"
                  aria-label={scope === 'tests' ? 'Настройки диагностики' : scope === 'tasks' ? 'Настройки практики' : 'Настройки чатов'}
                  onClick={() => navigate(`/settings/${scope}`)}>
                  <Settings aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        </NavigationRow>
      )}
      {stories}
      {inlineSearch}
      {chips && (chipsHost ? createPortal(chipsRow, chipsHost) : chipsRow)}
    </header>
  );
}
