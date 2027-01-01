import { Button } from '../Controls/Button';
import { useEffect, useLayoutEffect, useRef, type ComponentType, type SVGProps } from 'react';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { useLayer } from '../../utils/layer';
import { useExitAnimation } from '../../utils/exitAnimation';
import './FolderMenu.css';

export interface ChipMenuItem {
  key: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  run: () => void;
  danger?: boolean;
  active?: boolean;
  /** Перед пунктом небольшой отступ: он отделяет группу пунктов от предыдущей */
  gap?: boolean;
}

const MENU_W = 240;
const GAP = 8;
/** Не ближе к краю колонки, чем поле страницы (--page-gutter): плашка стоит на одной вертикали с кнопками шапки и карточками */
const EDGE = 16;

interface ChipMenuProps {
  /** Чипс, который удерживали: меню встаёт под ним */
  anchor: DOMRect;
  /** Сам чипс: по Escape фокус возвращается к нему (с клавиатуры иначе пришлось бы искать место заново) */
  opener?: HTMLElement;
  items: ChipMenuItem[];
  /** Название меню для чтения с экрана */
  label?: string;
  /** Ширина плашки, px (по умолчанию 240) */
  width?: number;
  className?: string;
  onClose: () => void;
}

/**
 * Меню чипса по долгому нажатию, как у папок в Telegram: затемнение, под чипсом плашка с действиями, последнее (удаление) красное.
 * Плашка не выходит за колонку приложения, на широком экране не растягивается на всё окно. Закрывается нажатием мимо и Escape;
 * с клавиатуры: стрелки и Home/End ходят по пунктам, Tab уводит фокус дальше и закрывает меню.
 */
export function ChipMenu({ anchor, opener, items, label = 'Меню сборника', width = MENU_W, className, onClose }: ChipMenuProps) {
  const { top: onTop } = useLayer();
  const close = useRef(onClose);
  close.current = onClose;
  useBackHandler(true, onClose);
  useEffect(() => onTop ? guardBack(() => close.current()) : undefined, [onTop]);
  const backdrop = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  /**
   * Затемнение закрывает только то нажатие, которое началось на нём. Клик, который браузер шлёт, когда палец или мышь
   * отпускают после долгого нажатия на чипсе, начался не здесь, поэтому только что открывшееся меню он не закрывает.
   */
  const armed = useRef(false);
  useExitAnimation(backdrop, 'parent'); // копия остаётся внутри экрана: в body она теряла оформление data-pm (белая вспышка при закрытии меню)

  // Колонка уже учитывает боковые вырезы. После поворота экрана якорь,
  // высота меню и безопасные границы могут измениться одновременно.
  useLayoutEffect(() => {
    const panel = menu.current;
    if (!panel) return;
    const column = document.querySelector('.app');
    const place = () => {
      const area = column?.getBoundingClientRect();
      const bounds = opener?.isConnected ? opener.getBoundingClientRect() : anchor;
      const available = (area?.width ?? window.innerWidth) - 2 * EDGE;
      const w = Math.min(width, available);
      const left = Math.max((area?.left ?? 0) + EDGE, Math.min(bounds.left, (area?.right ?? window.innerWidth) - w - EDGE));
      panel.style.width = `${w}px`;
      panel.style.left = `${left}px`;

      const root = getComputedStyle(document.documentElement);
      const start = GAP + (parseFloat(root.getPropertyValue('--safe-top')) || 0);
      const end = window.innerHeight - GAP - (parseFloat(root.getPropertyValue('--safe-bottom')) || 0);
      const height = panel.scrollHeight;
      const below = bounds.bottom + GAP + height <= end;
      const top = Math.max(start, below ? bounds.bottom + GAP : bounds.top - GAP - height);
      panel.style.top = `${top}px`;
      panel.style.maxHeight = `${end - top}px`;
      const originX = Math.round(Math.min(w - EDGE, Math.max(EDGE, bounds.left + bounds.width / 2 - left)));
      panel.style.transformOrigin = `${originX}px ${below ? 'top' : 'bottom'}`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor, opener, width, items.length]);

  useEffect(() => {
    const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('button') ?? []);
    items()[0]?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        opener?.focus({ preventScroll: true });
      } else if (e.key === 'Tab') {
        // Фокус уходит дальше от чипса, а не от места, где меню лежит в разметке
        opener?.focus({ preventScroll: true });
        onClose();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        const list = items();
        const at = list.indexOf(document.activeElement as HTMLElement);
        let next = at;
        if (e.key === 'ArrowDown') next = (at + 1) % list.length;
        else if (e.key === 'ArrowUp') next = (at - 1 + list.length) % list.length;
        else next = e.key === 'Home' ? 0 : list.length - 1;
        list[next]?.focus();
        e.preventDefault();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, opener]);

  return (
    <div
      ref={backdrop}
      className="chip-menu__backdrop"
      data-no-swipe
      onPointerDown={() => {
        armed.current = true;
      }}
      onClick={() => armed.current && onClose()}
      // Системное меню поверх своего не нужно (долгое касание в Chrome шлёт его вслед за нашим), но и закрывать им наше не надо
      onContextMenu={(e) => e.preventDefault()}
    >
      <ul
        ref={menu}
        className={className ? `chip-menu ${className}` : 'chip-menu'}
        role="menu"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        {items.map(({ key, label, Icon, run, danger, gap, active }) => (
          <li key={key} className={gap ? 'chip-menu__gap' : undefined}>
            <Button
              role="menuitem"
              aria-current={active ? 'page' : undefined}
              className={`chip-menu__item${danger ? ' chip-menu__item--danger' : ''}`}
              onClick={() => {
                if (key === 'edit' || key === 'manage' || key === 'create') {
                  // Переход на экран папки: меню и затемнение остаются в снимке прежнего экрана и уезжают вместе с ним.
                  // Если закрыть меню сразу, затемнение исчезает рывком до начала перехода — это и был блик
                  // Копию-«уход» после перехода не оставляем: на новом экране она мелькала бы окошком
                  backdrop.current?.setAttribute('data-no-exit', '');
                  run();
                  window.setTimeout(onClose, 500);
                  return;
                }
                // Перестановка чипсов идёт на месте: копия «ухода» меню мелькала бы поверх дрожащих чипсов
                if (key === 'order') backdrop.current?.setAttribute('data-no-exit', '');
                onClose();
                run();
              }}
            >
              <Icon />
              {label}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
