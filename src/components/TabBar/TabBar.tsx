import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import chatLinear from '../../assets/icons/solar/tabs/Linear/chat-round-dots.svg?url';
import chatBoldDuotone from '../../assets/icons/solar/tabs/BoldDuotone/chat-round-dots.svg?url';
import fireLinear from '../../assets/icons/solar/tabs/Linear/fire-square.svg?url';
import fireBoldDuotone from '../../assets/icons/solar/tabs/BoldDuotone/fire-square.svg?url';
import documentLinear from '../../assets/icons/solar/tabs/Linear/document-text.svg?url';
import documentBoldDuotone from '../../assets/icons/solar/tabs/BoldDuotone/document-text.svg?url';
import userLinear from '../../assets/icons/solar/tabs/Linear/user.svg?url';
import userBoldDuotone from '../../assets/icons/solar/tabs/BoldDuotone/user.svg?url';
import { Avatar } from '../Avatar/Avatar';
import { useProfile } from '../../data/profile';
import { useLayer } from '../../utils/layer';
import { reducedMotion } from '../../utils/swipe';
import { Badge } from '../Badge/Badge';
import { useUnreadTotal } from '../../data/chatStore';
import './TabBar.css';

export type TabId = 'messages' | 'tests' | 'tasks' | 'profile';

const TABS = [
  { id: 'tasks', label: 'Задания', linear: fireLinear, selected: fireBoldDuotone },
  { id: 'tests', label: 'Диагностика', linear: documentLinear, selected: documentBoldDuotone },
  { id: 'messages', label: 'Чаты', linear: chatLinear, selected: chatBoldDuotone },
  { id: 'profile', label: 'Профиль', linear: userLinear, selected: userBoldDuotone },
] as const;

function TabGlyph({ src }: { src: string }) {
  // Маска сохраняет обе степени прозрачности Solar Bold Duotone.
  return <span className="tabbar__glyph" style={{ '--glyph': `url("${src}")` } as CSSProperties} />;
}

function ProfileIcon({ fallback }: { fallback: string }) {
  const { avatarId, thumbs } = useProfile();
  const photo = avatarId && thumbs[avatarId];
  return photo ? <Avatar src={photo} size={28} /> : <TabGlyph src={fallback} />;
}

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
}

/** Раздел, на котором панель стояла в прошлый раз: у каждого экрана своя панель, и плашка новой начинает с места прежней и скользит к своему */
let lastIndex: number | null = null;

export function TabBar({ active, onChange }: TabBarProps) {
  const unread = useUnreadTotal();
  const target = TABS.findIndex((t) => t.id === active);
  const { top } = useLayer();
  const pill = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!top) return;
    const previous = lastIndex;
    lastIndex = target;
    if (previous === null || previous === target || reducedMotion()) return;
    // У каждого экрана своя панель. Переносим только плашку, сразу показывая верный раздел.
    pill.current?.animate([
      { transform: `translateX(${previous * 100}%)` },
      { transform: `translateX(${target * 100}%)` },
    ], { duration: 300, easing: 'cubic-bezier(.22,.8,.26,1)' });
  }, [target, top]);

  return (
    <div className="tabbar-glass">
      <nav className="tabbar" aria-label="Разделы" style={{ '--tab-index': target } as CSSProperties}>
        <span ref={pill} className="tabbar__pill" aria-hidden="true" />
        {TABS.map(({ id, label, linear, selected }) => (
          <button
            key={id}
            type="button"
            className={`tabbar__item${id === active ? ' tabbar__item--active' : ''}`}
            onClick={() => {
              if (id !== active && !reducedMotion() && matchMedia('(pointer: coarse)').matches) {
                navigator.vibrate?.(8);
              }
              onChange(id);
            }}
            aria-label={label}
            aria-current={id === active ? 'page' : undefined}
            aria-description={id === 'messages' && unread > 0 ? `Непрочитанных чатов: ${unread}` : undefined}
          >
            <span className="tabbar__icon" aria-hidden="true">
              {id === 'profile'
                ? <ProfileIcon fallback={id === active ? selected : linear} />
                : <TabGlyph src={id === active ? selected : linear} />}
              {id === 'messages' && (
                <span className="tabbar__badge">
                  <Badge count={unread} />
                </span>
              )}
            </span>
          </button>
        ))}
      </nav>
    </div>
  );
}
