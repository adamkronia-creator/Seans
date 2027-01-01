import { Button } from '../Controls/Button';
import type { ComponentType, CSSProperties, SVGProps } from 'react';
import { useLongPress } from '../../utils/useLongPress';
import IconMaterialChevron from '../../assets/icons/solar/alt-arrow-right.svg?react';

export function MaterialLabel({ kind, label }: {
  kind: 'blank' | 'example' | 'variant' | 'create';
  label: string;
}) {
  return (
    <>
      <span className="material-icon" data-kind={kind} aria-hidden="true" />
      <span className="material-label">{label}</span>
      <IconMaterialChevron className="material-chevron" aria-hidden="true" />
    </>
  );
}

export function SettingsLinkRow({ Icon, label, hint, onOpen, rowId, variantIndex, onMenu, moveWithRows }: {
  Icon?: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  hint?: string;
  onOpen?: () => void;
  rowId?: string;
  variantIndex?: number;
  onMenu?: (element: HTMLElement) => void;
  moveWithRows?: boolean;
}) {
  const { handlers, swallow } = useLongPress(onMenu);
  return (
    <li data-row={rowId} data-flip={moveWithRows ? '' : undefined}
      style={variantIndex === undefined ? undefined : { '--variant-index': variantIndex } as CSSProperties}>
      <Button className={Icon ? 'ts-row ts-row--link' : 'blank-answer'} disabled={!onOpen} {...handlers}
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
        ) : <MaterialLabel kind={rowId ? 'variant' : 'create'} label={label} />}
      </Button>
    </li>
  );
}
