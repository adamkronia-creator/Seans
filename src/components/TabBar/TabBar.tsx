import type { CSSProperties } from 'react';
import chat from '../../assets/icons/solar/tabs/Linear/chat-round-dots.svg?url';
import fire from '../../assets/icons/solar/tabs/Linear/fire-square.svg?url';
import documentText from '../../assets/icons/solar/tabs/Linear/document-text.svg?url';
import user from '../../assets/icons/solar/tabs/Linear/user.svg?url';
import { useLayer } from '../../utils/layer';
import { IconPass } from '../icons/IconPass';
import { IconPlus } from '../icons';
import { Avatar } from '../Avatar/Avatar';
import { useProfile } from '../../data/profile';
import { navigate } from '../../router';
import { reducedMotion } from '../../utils/swipe';
import { Badge } from '../Badge/Badge';
import { useUnreadTotal } from '../../data/chatStore';
import './TabBar.css';

export type TabId = 'messages' | 'tests' | 'tasks' | 'profile';

const ITEMS = [
  { id: 'tasks', label: 'Задания', icon: fire },
  { id: 'tests', label: 'Диагностика', icon: documentText },
  { id: 'create', label: 'Добавить контакт, создать общий чат или канал' },
  { id: 'messages', label: 'Чаты', icon: chat },
  { id: 'profile', label: 'Профиль' },
] as const;

function TabGlyph({ src }: { src: string }) {
  return <span className="tabbar__glyph" style={{ '--glyph': `url("${src}")` } as CSSProperties} />;
}

function ProfileIcon() {
  const { avatarId, thumbs } = useProfile();
  const photo = avatarId && thumbs[avatarId];
  return photo ? <Avatar src={photo} size={28} /> : <TabGlyph src={user} />;
}

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
}

export function TabBar({ active, onChange }: TabBarProps) {
  const unread = useUnreadTotal();
  const { action } = useLayer();

  function select(id: TabId | 'create') {
    if (id !== active && !reducedMotion() && matchMedia('(pointer: coarse)').matches) {
      navigator.vibrate?.(8);
    }
    if (id !== 'create') onChange(id);
    else if (action) action.onClick?.();
    else navigate('/new', 'forward', active);
  }

  return (
    <nav className="tabbar" aria-label="Разделы">
      {ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={item.id === 'create' ? 'tabbar__create' : 'tabbar__item'}
          onClick={() => select(item.id)}
          aria-label={item.id === 'create' && action ? action.label : item.label}
          aria-haspopup={item.id === 'create' && action ? 'dialog' : undefined}
          aria-busy={item.id === 'create' && action && !action.onClick ? true : undefined}
          disabled={item.id === 'create' && action?.disabled}
          aria-current={item.id === active ? 'page' : undefined}
          aria-description={item.id === 'messages' && unread > 0 ? `Непрочитанных чатов: ${unread}` : undefined}
        >
          {item.id === 'create' ? (
            <span className="tabbar__symbol" data-play={action ? '' : undefined}>
              {action ? <IconPass /> : <IconPlus aria-hidden="true" />}
            </span>
          ) : (
            <span className="tabbar__icon" aria-hidden="true">
              {item.id === 'profile' ? <ProfileIcon /> : <TabGlyph src={item.icon} />}
              {item.id === 'messages' && (
                <span className="tabbar__badge">
                  <Badge count={unread} />
                </span>
              )}
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}
