import type { ReactNode } from 'react';
import { Switch } from '../Switch/Switch';
import { RowIcon } from './RowIcon';
import './OptionRow.css';

interface OptionProps {
  name: string;
  icon?: ReactNode;
  label: string;
  note?: string;
  checked?: boolean;
  variant?: 'settings';
}

export function OptionTitle({ name, icon, label, note, checked, variant }: OptionProps) {
  return (
    <>
      <RowIcon className={variant === 'settings' ? 'ts-row__icon' : 'option-icon'} name={name} value={checked}>{icon}</RowIcon>
      <span className={variant === 'settings' ? 'ts-row__label' : 'option-title'}>{label}{note && <small>{note}</small>}</span>
    </>
  );
}

export function OptionSwitch(props: OptionProps & { checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className={props.variant === 'settings' ? 'ts-row settings-switch' : 'option-row'} data-option={props.name}>
      <OptionTitle {...props} />
      <Switch disabled={props.disabled} label={props.label} checked={props.checked} onChange={props.onChange} />
    </label>
  );
}
