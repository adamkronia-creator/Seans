import type { ReactNode } from 'react';
import { Switch } from '../Switch/Switch';
import { RowIcon } from './RowIcon';
import './OptionRow.css';

interface OptionProps {
  name: string;
  icon: ReactNode;
  label: string;
  note?: string;
  checked?: boolean;
}

export function OptionTitle({ name, icon, label, note, checked }: OptionProps) {
  return (
    <>
      <RowIcon className="option-icon" name={name} value={checked}>{icon}</RowIcon>
      <span className="option-title">{label}{note && <small>{note}</small>}</span>
    </>
  );
}

export function OptionSwitch(props: OptionProps & { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="option-row" data-option={props.name}>
      <OptionTitle {...props} />
      <Switch label={props.label} checked={props.checked} onChange={props.onChange} />
    </label>
  );
}
