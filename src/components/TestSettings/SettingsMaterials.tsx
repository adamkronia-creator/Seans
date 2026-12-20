import type { ComponentType, SVGProps } from 'react';
import { useLongPress } from '../../utils/useLongPress';
import IconMaterialBlank from '../../assets/icons/solar/clipboard-text.svg?react';
import IconMaterialExample from '../../assets/icons/solar/chart-square.svg?react';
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

export function SettingsMaterials({ blankLabel, exampleLabel, onBlank, onExample, className }: {
  blankLabel: string;
  exampleLabel: string;
  onBlank?: () => void;
  onExample?: () => void;
  className?: string;
}) {
  if (!onBlank && !onExample) return null;
  const materials = [
    { label: blankLabel, open: onBlank, Icon: IconMaterialBlank },
    { label: exampleLabel, open: onExample, Icon: IconMaterialExample },
  ];
  return (
    <ul className={className ? `ts-card ts-materials ${className}` : 'ts-card ts-materials'}>
      {materials.map(({ label, open, Icon }) => open && (
        <SettingsLinkRow key={label} Icon={Icon} label={label} onOpen={open} />
      ))}
    </ul>
  );
}
