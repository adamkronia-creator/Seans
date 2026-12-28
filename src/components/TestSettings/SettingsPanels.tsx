import { RowIcon } from '../RowIcon/RowIcon';
import type { ReactNode } from 'react';
import { Switch } from '../Switch/Switch';
import { Collapse } from '../Collapse/Collapse';
import { FormPanel } from './FormPanel';
import { DiaryAnswer } from './DiaryAnswer';
import { MaterialLabel } from './SettingsMaterials';
import './TaskForm.css';
import './TaskSettings.css';

export function SettingsPanel({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return <FormPanel title={title} className={className ? `task-settings__panel ${className}` : 'task-settings__panel'} diary>{() => children}</FormPanel>;
}

export function ClientMessagePanel({ message, enabled, locked, limit, onChange, onToggle }: {
  message: string;
  enabled: boolean;
  locked: boolean;
  limit: number;
  onChange: (value: string) => void;
  onToggle: (value: boolean) => void;
}) {
  return (
    <FormPanel title="Сообщение для клиента" className="task-settings__message" diary
      action={<Switch checked={enabled} disabled={locked} onChange={onToggle} label="Сообщение для клиента" />}>
      {() => (
        <Collapse open={enabled}>
          <div className="task-settings__message-field">
            <DiaryAnswer id="ts-message" label="Сообщение для клиента" placeholder="Напишите сообщение"
              value={message} limit={limit} rows={2} readOnly={locked || !enabled} onChange={onChange} />
          </div>
        </Collapse>
      )}
    </FormPanel>
  );
}

type SwitchIcon = 'eye' | 'shuffle' | 'archive-minimalistic' | 'repeat' | 'page' | 'examples' | 'comment' | 'state';

export function SettingsSwitch({ icon, label, checked, onChange, disabled }: {
  icon: SwitchIcon;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <li>
      <label className="ts-row settings-switch">
        <RowIcon className="ts-row__icon" name={icon} value={checked} />
        <span className="ts-row__label">{label}</span>
        <Switch label={label} checked={checked} onChange={onChange} disabled={disabled} />
      </label>
    </li>
  );
}

export function MaterialLinks({ task, onBlank, onExample }: {
  task?: boolean;
  onBlank?: () => void;
  onExample?: () => void;
}) {
  if (!onBlank && !onExample) return null;
  return (
    <section className="tf-entry-panel test-materials" data-diary aria-label="Материалы">
      <div className="blank-answers test-feed__materials">
        {onBlank && (
          <button className="blank-answer" type="button" onClick={onBlank}>
            <MaterialLabel kind="blank" label={task ? 'Бланк задания' : 'Бланк тестирования'} />
          </button>
        )}
        {onExample && (
          <button className="blank-answer" type="button" onClick={onExample}>
            <MaterialLabel kind="example" label={task ? 'Пример выполнения' : 'Пример заключения'} />
          </button>
        )}
      </div>
    </section>
  );
}
