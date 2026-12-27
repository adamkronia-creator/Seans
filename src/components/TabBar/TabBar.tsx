import { createPortal } from 'react-dom';
import PenNewSquare from '../../assets/icons/solar/tabs/Linear/pen-new-square.svg?react';
import DocumentAdd from '../../assets/icons/solar/tabs/Linear/document-add.svg?react';
import DocumentText from '../../assets/icons/solar/document-text.svg?react';
import GalleryAdd from '../../assets/icons/solar/gallery-add.svg?react';
import UserPlus from '../../assets/icons/solar/tabs/Linear/user-plus.svg?react';
import Close from '../../assets/icons/solar/close.svg?react';
import Check from '../../assets/icons/solar/check.svg?react';
import Filter from '../../assets/icons/solar/filter-bold.svg?react';
import Plane from '../../assets/icons/solar/plane-bold.svg?react';
import { PassSymbol } from './PassSymbol';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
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
import '../TestSettings/SettingsActions.css';

export type TabId = 'messages' | 'tests' | 'tasks' | 'profile';

const ITEMS = [
  { id: 'tasks', label: 'Задания', icon: fire },
  { id: 'tests', label: 'Диагностика', icon: documentText },
  { id: 'create', label: 'Добавить или создать' },
  { id: 'messages', label: 'Чаты', icon: chat },
  { id: 'profile', label: 'Профиль' },
] as const;

// Открытие и закрытие листа не всегда используют View Transitions.
function enterSymbol(node: HTMLSpanElement | null) {
  if (!node || document.documentElement.hasAttribute('data-transition') || reducedMotion()) return;
  node.animate([
    { opacity: 0, transform: 'rotate(-40deg) scale(.5)' },
    { opacity: 1, transform: 'rotate(3deg) scale(1.06)', offset: .7 },
    { transform: 'none' },
  ], { duration: 250, easing: 'ease-out' });
}

function TabGlyph({ src }: { src: string }) {
  return <span className="tabbar__glyph" style={{ '--glyph': `url("${src}")` } as CSSProperties} />;
}

function ProfileIcon() {
  const { avatarId, thumbs } = useProfile();
  const photo = avatarId && thumbs[avatarId];
  return photo ? <Avatar src={photo} /> : <TabGlyph src={user} />;
}

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
}

export function TabBar({ active, onChange }: TabBarProps) {
  const unread = useUnreadTotal();
  const { action } = useLayer();

  const symbol = action?.icon ?? 'plus';
  const previous = useRef(symbol);
  // При завершении перестановки значок «+» возвращается так же плавно, как появилась галочка.
  const animateSymbol = action || previous.current === 'done';
  useLayoutEffect(() => { previous.current = symbol; }, [symbol]);
  const Icon = symbol === 'next' || symbol === 'bowl' || (symbol === 'done' && action?.progress !== undefined)
    ? null
    : {
      plus: IconPlus, send: Plane, play: IconPass, done: Check, filter: Filter, close: Close, 'add-contact': UserPlus,
      'add-info': PenNewSquare, 'write-post': DocumentAdd, 'write-article': DocumentText, 'add-photo': GalleryAdd,
    }[symbol];
  const percent = action?.progress === undefined ? undefined : Math.round(action.progress * 100);

  function select(id: TabId | 'create') {
    if (id !== active && !reducedMotion() && matchMedia('(pointer: coarse)').matches) {
      navigator.vibrate?.(8);
    }
    if (id !== 'create') {
      action?.onLeave?.();
      onChange(id);
    } else if (action) action.onClick?.();
    else navigate('/new', 'forward', active);
  }

  const bar = (
    <nav className="tabbar" aria-label="Разделы">
      {ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={item.id === 'create' ? 'tabbar__create' : 'tabbar__item'}
          onClick={() => select(item.id)}
          aria-label={item.id === 'create' && action ? action.label : item.label}
          data-action={item.id === 'create' ? symbol : undefined}
          aria-haspopup={item.id === 'create' && (symbol === 'send' || symbol === 'filter' || symbol === 'add-contact') ? 'dialog' : undefined}
          aria-busy={item.id === 'create' && action && !action.onClick ? true : undefined}
          disabled={item.id === 'create' && action?.disabled}
          aria-current={item.id === active ? 'page' : undefined}
          aria-description={item.id === 'create' && percent !== undefined ? `Выполнено ${percent}%`
            : item.id === 'messages' && unread > 0 ? `Непрочитанных чатов: ${unread}` : undefined}
        >
          {item.id === 'create' ? (
            <span key={Icon ? symbol : 'pass'} ref={animateSymbol ? enterSymbol : undefined} className="tabbar__symbol">
              {Icon ? <Icon aria-hidden="true" /> : <PassSymbol progress={action?.progress} complete={symbol === 'done'} />}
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
  return action?.host ? createPortal(bar, action.host) : bar;
}
