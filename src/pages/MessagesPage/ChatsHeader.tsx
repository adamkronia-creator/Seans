import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { IconArchiveMk, IconBellMk } from '../../components/ChatItem/ChatIcons';
import Panels from '../../assets/icons/solar/widget.svg?react';
import Right from '../../assets/icons/solar/alt-arrow-right.svg?react';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { ThemePicker } from '../../components/BackgroundControls/ThemePicker';
import { Frame } from '../../components/Frame/Frame';
import { navigate } from '../../router';
import './FloatingHeader.css';

interface ChatsHeaderProps {
  chips?: ReactNode;
  leading?: ReactNode;
  chipsHost?: HTMLElement | null;
  chipsRef?: Ref<HTMLDivElement>;
  gallery?: 'tests' | 'tasks' | 'chats';
  heading?: string;
  status?: string;
  chipsLabel?: string;
  aside?: ReactNode;
  inlineSearch: ReactNode;
  selection?: ReactNode;
}

/** Общая шапка библиотеки и диалогов. При выборе меняется только верхняя строка. */
export function ChatsHeader({
  chips, chipsRef, chipsHost, gallery = 'chats', heading = 'Диалоги', status, chipsLabel = 'Фильтр диалогов',
  leading, aside, inlineSearch, selection,
}: ChatsHeaderProps) {
  const [themeOpen, setThemeOpen] = useState(false);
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
        <div key="main" data-section-header={!leading || undefined} className={`nav-row chats-header__top task-pass-header__row${back ? ' chats-header__top--back' : ''}`}>
          {leading ?? (
            <button type="button" className="chats-header__settings" aria-label="Настройки темы"
              aria-haspopup="dialog" aria-expanded={themeOpen} onClick={() => setThemeOpen(true)}>
              <Settings aria-hidden="true" />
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
      {chips && (chipsHost ? createPortal(chipsRow, chipsHost) : chipsRow)}
      {themeOpen && (
        <Frame title="Тема приложения" onClose={() => setThemeOpen(false)} cancel="Готово">
          <ThemePicker />
          <button type="button" className="sheet__card header-gallery-link" onClick={() => {
            setThemeOpen(false);
            navigate(`/headers/${gallery}`);
          }}>
            <Panels aria-hidden="true" />
            Варианты шапки
            <span>10</span>
            <Right aria-hidden="true" />
          </button>
        </Frame>
      )}
    </header>
  );
}
