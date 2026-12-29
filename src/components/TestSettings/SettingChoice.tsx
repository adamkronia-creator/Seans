import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconTestChevronDown } from '../icons';
import { RowIcon } from '../RowIcon/RowIcon';

const CHOICE_CONFIRM_MS = 420;
type ChoiceIcon = 'limit' | 'period' | 'form';

function Row({ Icon, choice, label, hint, children }: {
  Icon: ChoiceIcon;
  choice: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <li className="ts-row">
      <RowIcon name={Icon} className="ts-row__icon" value={choice} />
      {hint ? (
        <span className="ts-row__text">
          <span className="ts-row__label">{label}</span>
          <span className="ts-row__hint">{hint}</span>
        </span>
      ) : (
        <span className="ts-row__label">{label}</span>
      )}
      {children}
    </li>
  );
}

export function SettingChoice<T extends string>({ Icon, label, hint, value, options, disabled, active, onChange, checkmark }: {
  checkmark?: boolean;
  Icon: ChoiceIcon;
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  disabled: boolean;
  active: boolean;
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number>();
  const selected = options.find((option) => option.value === value)?.label ?? value;

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const button = trigger.current;
    if (!menu || !button) return;
    const scrollHost = button.closest('.test-settings__scroll');

    const position = () => {
      const row = menu.firstElementChild;
      if (!row) return;
      const anchor = button.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const styles = getComputedStyle(menu);
      // Размеры CSS-переменных могут задаваться через calc(). Читаем готовую геометрию строк.
      const space = parseFloat(styles.rowGap);
      const rowHeight = parseFloat(getComputedStyle(row).minHeight) + space;
      const above = anchor.top - viewportTop - parseFloat(styles.getPropertyValue('--safe-top'));
      const below = viewportBottom - anchor.bottom - parseFloat(styles.getPropertyValue('--safe-bottom'));
      const opensAbove = below < options.length * rowHeight + 2 * space && above > below;
      menu.dataset.side = opensAbove ? 'above' : 'below';
      menu.style.top = opensAbove ? 'auto' : `${anchor.bottom + space}px`;
      menu.style.bottom = opensAbove ? `${window.innerHeight - anchor.top + space}px` : 'auto';
      const right = Math.max(0, document.documentElement.clientWidth - anchor.right);
      menu.style.setProperty('--choice-right', `${right}px`);
      menu.style.minWidth = `${anchor.width}px`;
      menu.style.maxHeight = `${Math.max(0, (opensAbove ? above : below) - 2 * space)}px`;
    };

    const beforeToggle = (event: ToggleEvent) => {
      if (event.newState === 'open') position();
    };
    const onToggle = () => {
      window.clearTimeout(closeTimer.current);
      setOpen(menu.matches(':popover-open'));
    };
    const onScroll = (event: Event) => {
      if (!menu.matches(':popover-open') || (event.target instanceof Node && menu.contains(event.target))) return;
      const anchor = button.getBoundingClientRect();
      const bounds = scrollHost?.getBoundingClientRect();
      if (anchor.bottom <= (bounds?.top ?? 0) || anchor.top >= (bounds?.bottom ?? window.innerHeight)) {
        menu.hidePopover();
      } else {
        position();
      }
    };
    menu.addEventListener('beforetoggle', beforeToggle);
    menu.addEventListener('toggle', onToggle);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', position);
    return () => {
      window.clearTimeout(closeTimer.current);
      menu.removeEventListener('beforetoggle', beforeToggle);
      menu.removeEventListener('toggle', onToggle);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', position);
    };
  }, [options.length]);

  useEffect(() => {
    const menu = menuRef.current;
    if (!active && menu?.matches(':popover-open')) menu.hidePopover();
  }, [active]);

  if (options.length < 2) {
    return <Row Icon={Icon} choice={value} label={label} hint={hint}><span className="ts-row__value">{selected}</span></Row>;
  }

  if (typeof HTMLElement.prototype.showPopover !== 'function') {
    return (
      <Row Icon={Icon} choice={value} label={label} hint={hint}>
        <select className="ts-select ts-select--settings" aria-label={label} disabled={disabled} value={value} onChange={(event) => {
          const option = options.find((option) => option.value === event.currentTarget.value);
          if (option) onChange(option.value);
        }}>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </Row>
    );
  }

  return (
    <Row Icon={Icon} choice={value} label={label} hint={hint}>
      <button
        ref={trigger}
        type="button"
        className="ts-select ts-select--settings"
        aria-label={`${label}: ${selected}`}
        aria-controls={menuId}
        aria-expanded={open}
        disabled={disabled}
        {...{ popovertarget: menuId }}
      >
        <span className="ts-select__value">{selected}</span>
        <IconTestChevronDown className="ts-select__chevron" aria-hidden="true" />
      </button>
      <div ref={menuRef} id={menuId} className="blank-answers ts-choice-menu" data-checkmark={checkmark || undefined} role="group" aria-label={label} {...{ popover: 'auto' }}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="blank-answer"
            aria-pressed={option.value === value}
            onClick={() => {
              onChange(option.value);
              window.clearTimeout(closeTimer.current);
              closeTimer.current = window.setTimeout(() => {
                const menu = menuRef.current;
                if (menu?.matches(':popover-open')) menu.hidePopover();
              }, CHOICE_CONFIRM_MS);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </Row>
  );
}
