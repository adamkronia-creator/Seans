import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import { reducedMotion } from '../../utils/swipe';
import './RowIcon.css';

// В обоих направлениях значок возвращается в исходную точку. Меняются
// только промежуточные кадры, размеры строки и зона касания неизменны.
const gestures: Record<string, string[]> = {
  repeat: ['rotate(-14deg) translateY(-2px)', 'rotate(8deg)', 'rotate(-3deg)'],
  page: ['perspective(70px) rotateY(-62deg)', 'perspective(70px) rotateY(18deg)'],
  eye: ['scaleY(.16)', 'scaleY(1.13)'],
  shuffle: ['translateX(3px) scaleX(.7)', 'translateX(-2px) scaleX(1.1)'],
  'archive-minimalistic': ['translateY(-3px)', 'translateY(2px) scaleY(.88)'],
  examples: ['rotate(-9deg) scale(.9)', 'rotate(5deg) scale(1.13)'],
  comment: ['translateY(-2px) scale(1.16)', 'scale(.94)'],
  state: ['rotate(12deg) scale(1.13)', 'rotate(-6deg)'],
  phone: ['rotate(-16deg)', 'rotate(14deg)', 'rotate(-10deg)', 'rotate(5deg)'],
  at: ['rotate(-26deg) scale(.95)', 'rotate(9deg) scale(1.09)'],
  cake: ['translateY(-4px) rotate(9deg)', 'translateY(-2px) rotate(-8deg)'],
  city: ['translateY(-4px)', 'scaleY(.85)'],
  heart: ['scale(1.17)', 'scale(.97)', 'scale(1.1)'],
  badge: ['translateY(-2px) rotate(-8deg)', 'rotate(5deg)'],
  user: ['translateY(-2px) scale(1.08)', 'translateY(1px)'],
  about: ['translateX(-2px) rotate(-6deg)', 'translateX(2px) rotate(4deg)'],
  tag: ['rotate(-14deg) translateX(2px)', 'rotate(6deg)'],
  messages: ['translateY(-3px) rotate(-6deg)', 'rotate(4deg) scale(1.05)'],
  tests: ['rotate(-8deg) translateY(-2px)', 'rotate(5deg)'],
  tasks: ['translateY(-3px) scale(1.06)', 'scale(.96)'],
  notes: ['perspective(70px) rotateY(44deg)', 'rotateY(-12deg)'],
  info: ['scaleX(.8) translateX(-3px)', 'translateX(2px)'],
  library: ['translateY(-3px) rotate(7deg)', 'rotate(-4deg)'],
  signature: ['translate(-3px, 1px)', 'translate(3px, -2px) rotate(8deg)'],
  shield: ['scale(.88)', 'scale(1.12) translateY(-1px)'],
  history: ['rotate(-35deg)', 'rotate(7deg)'],
  publish: ['translateX(-2px)', 'translateX(4px) scale(1.04)'],
  limit: ['scaleX(.78)', 'scaleX(1.1)'],
  period: ['rotate(20deg)', 'rotate(-7deg)'],
  form: ['translateY(-3px) rotate(6deg)', 'rotate(-3deg)'],
};

interface Props {
  name: string;
  className: string;
  children?: ReactNode;
  value?: boolean | string;
  field?: boolean;
}

export function RowIcon({ name, className, children, value, field }: Props) {
  const gradient = useId();
  const element = useRef<HTMLSpanElement>(null);
  const previous = useRef(value);
  useLayoutEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    const node = element.current;
    if (!node || !isWhiteBackground()) return;
    let animation: Animation | undefined;
    function play(on: boolean) {
      animation?.cancel();
      if (reducedMotion() || !node?.animate) return;
      const poses = gestures[name] ?? ['scale(.88)', 'scale(1.1)'];
      animation = node.animate({ transform: ['none', ...poses, 'none'] }, {
        id: 'row-' + name, duration: on ? 360 : 290, direction: on ? 'normal' : 'reverse', easing: 'ease-in-out',
      });
    }
    if (changed) play(value !== false);
    const parent = field ? node.closest('label,button') : null;
    const start = () => play(true);
    const end = () => play(false);
    const event = parent?.matches('label') ? 'focusin' : 'click';
    parent?.addEventListener(event, start);
    if (event === 'focusin') parent?.addEventListener('focusout', end);
    return () => {
      animation?.cancel();
      parent?.removeEventListener(event, start);
      parent?.removeEventListener('focusout', end);
    };
  }, [name, value, field]);
  return (
    <span ref={element} className={className} aria-hidden="true" data-symbol={name}
      data-icon={children ? undefined : name} data-on={typeof value === 'boolean' ? value : undefined}
      style={children ? { '--field-stroke': `url(#${gradient})` } as CSSProperties : undefined}>
      {children && <svg width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="22" y2="22">
            <stop stopColor="var(--icon-from)" />
            <stop offset="1" stopColor="var(--icon-to)" />
          </linearGradient>
        </defs>
      </svg>}
      {children}
    </span>
  );
}
