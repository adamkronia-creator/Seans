import type { ComponentType, ReactNode, SVGProps } from 'react';
import IconMaterialBlank from '../../assets/icons/solar/clipboard-text.svg?react';
import IconMaterialExample from '../../assets/icons/solar/chart-square.svg?react';
import IconMaterialChevron from '../../assets/icons/solar/alt-arrow-right.svg?react';

export function SettingsLinkRow({ Icon, label, hint, onOpen }: {
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  hint?: string;
  onOpen?: () => void;
}) {
  return (
    <li>
      <button type="button" className="ts-row ts-row--link" disabled={!onOpen} onClick={onOpen}>
        <Icon className="ts-row__icon" aria-hidden="true" />
        <span className="ts-row__link">
          {label}
          {hint && <span className="ts-row__hint ts-row__link-hint">{hint}</span>}
        </span>
        {onOpen && <IconMaterialChevron className="ts-row__chevron" aria-hidden="true" />}
      </button>
    </li>
  );
}

export function SettingsMaterials({ blankLabel, exampleLabel, onBlank, onExample, className, children }: {
  blankLabel: string;
  exampleLabel: string;
  onBlank?: () => void;
  onExample?: () => void;
  className?: string;
  children?: ReactNode;
}) {
  if (!onBlank && !onExample && !children) return null;
  const materials = [
    { label: blankLabel, open: onBlank, Icon: IconMaterialBlank },
    { label: exampleLabel, open: onExample, Icon: IconMaterialExample },
  ];
  return (
    <ul className={className ? `ts-card ts-materials ${className}` : 'ts-card ts-materials'}>
      {materials.map(({ label, open, Icon }) => open && (
        <SettingsLinkRow key={label} Icon={Icon} label={label} onOpen={open} />
      ))}
      {children}
    </ul>
  );
}
