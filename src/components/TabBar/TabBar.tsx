import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '../Badge/Badge';
import IconTasks from '../../assets/icons/solar/notebook-bold.svg';
import IconTests from '../../assets/icons/solar/document-text-bold.svg';
import IconMessages from '../../assets/icons/solar/chat-round-dots-bold.svg';
import IconProfile from '../../assets/icons/solar/user-bold.svg';
import { useUnreadTotal } from '../../data/chatStore';
import './TabBar.css';

export type TabId = 'messages' | 'tests' | 'tasks' | 'profile';

// label — название для экранных читалок (подписей под значками нет)
const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'tasks', label: 'Задания', icon: IconTasks },
  { id: 'tests', label: 'Диагностика', icon: IconTests },
  { id: 'messages', label: 'Диалоги', icon: IconMessages },
  { id: 'profile', label: 'Профиль', icon: IconProfile },
];

const SearchSlot = createContext<HTMLDivElement | null | undefined>(undefined);

/** Поле остаётся в том же DOM-узле при открытии поиска, сохраняя фокус и клавиатуру. */
export function TabBarSearch({ children }: { children: ReactNode }) {
  const slot = useContext(SearchSlot);
  if (slot === undefined) return <>{children}</>;
  return slot && createPortal(children, slot);
}

interface TabBarProps {
  children?: ReactNode;
  active: TabId;
  onChange: (id: TabId) => void;
}

export function TabBar({ active, onChange, children }: TabBarProps) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const unread = useUnreadTotal();
  return (
    <SearchSlot.Provider value={slot}>
      {children}
      <div className="tabbar-glass">
        <div ref={setSlot} className="tabbar__search sheet-menu-search" />
        <nav className="tabbar" aria-label="Разделы">
          {TABS.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              className={`tabbar__item${id === active ? ' tabbar__item--active' : ''}`}
              onClick={() => onChange(id)}
              aria-label={label}
              aria-current={id === active ? 'page' : undefined}
              aria-description={id === 'messages' && unread > 0 ? `Непрочитанных сообщений: ${unread}` : undefined}
            >
              <span className="tabbar__icon" aria-hidden="true">
                <span className="tabbar__glyph" style={{ maskImage: `url("${icon}")`, WebkitMaskImage: `url("${icon}")` }} />
                {id === 'messages' && unread > 0 && (
                  <span className="tabbar__badge"><Badge count={unread} /></span>
                )}
              </span>
            </button>
          ))}
        </nav>
      </div>
    </SearchSlot.Provider>
  );
}
