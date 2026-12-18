import type { ComponentType, SVGProps } from 'react';
import IconTasks from '../../assets/icons/solar/notebook-bold.svg?react';
import IconTests from '../../assets/icons/solar/document-text-bold.svg?react';
import IconMessages from '../../assets/icons/solar/chat-round-dots-bold.svg?react';
import IconProfile from '../../assets/icons/solar/user-bold.svg?react';
import { useUnreadTotal } from '../../data/chatStore';
import './TabBar.css';

export type TabId = 'messages' | 'tests' | 'tasks' | 'profile';

// label — название для экранных читалок (подписей под значками нет)
const TABS: { id: TabId; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'tasks', label: 'Задания', Icon: IconTasks },
  { id: 'tests', label: 'Диагностика', Icon: IconTests },
  { id: 'messages', label: 'Диалоги', Icon: IconMessages },
  { id: 'profile', label: 'Профиль', Icon: IconProfile },
];

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
}

export function TabBar({ active, onChange }: TabBarProps) {
  const unread = useUnreadTotal();
  return (
    <div className="tabbar-glass">
      <nav className="tabbar" aria-label="Разделы">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`tabbar__item${id === active ? ' tabbar__item--active' : ''}`}
            onClick={() => onChange(id)}
            aria-label={label}
            aria-current={id === active ? 'page' : undefined}
            aria-description={id === 'messages' && unread > 0 ? `Непрочитанных чатов: ${unread}` : undefined}
          >
            <Icon aria-hidden="true" />
          </button>
        ))}
      </nav>
    </div>
  );
}
