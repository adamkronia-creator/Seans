import type { ComponentType, SVGProps } from 'react';
import { useLongPress } from '../../utils/useLongPress';
import IconMaterialChevron from '../../assets/icons/solar/alt-arrow-right.svg?react';

export function SettingsLinkRow({ Icon, label, hint, onOpen, rowId, onMenu, moveWithRows }: {
  Icon?: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  hint?: string;
  onOpen?: () => void;
  rowId?: string;
  onMenu?: (element: HTMLElement) => void;
  moveWithRows?: boolean;
}) {
  const { handlers, swallow } = useLongPress(onMenu);
  return (
    <li data-row={rowId} data-flip={moveWithRows ? '' : undefined}>
      <button type="button" className={Icon ? 'ts-row ts-row--link' : 'blank-answer'} disabled={!onOpen} {...handlers}
        aria-haspopup={onMenu ? 'menu' : undefined}
        onClick={(event) => { if (!swallow(event)) onOpen?.(); }}
        onKeyDown={(event) => {
          if (!onMenu || !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) return;
          event.preventDefault();
          onMenu(event.currentTarget);
        }}>
        {Icon ? (
          <>
            <Icon className="ts-row__icon" aria-hidden="true" />
            <span className="ts-row__link">
              {label}
              {hint && <span className="ts-row__hint ts-row__link-hint">{hint}</span>}
            </span>
            {onOpen && <IconMaterialChevron className="ts-row__chevron" aria-hidden="true" />}
          </>
        ) : label}
      </button>
    </li>
  );
}
