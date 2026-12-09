import { useId, useState, type FormEvent } from 'react';
import { AutoTextarea } from '../EditSheet/AutoTextarea';
import { FormPanel } from './FormPanel';
import IconClose from '../../assets/icons/solar/close.svg?react';
import IconCheck from '../../assets/icons/solar/check.svg?react';
import './TaskVariantEditor.css';

export interface VariantEditorField {
  key: string;
  label: string;
  value: string;
}

export function TaskVariantEditor({ title, fields, onSave, onClose }: {
  title: string;
  fields: VariantEditorField[];
  onSave: (values: Record<string, string>) => boolean;
  onClose: () => void;
}) {
  const name = useId();
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(({ key, value }) => [key, value])));
  const [error, setError] = useState('');
  function update(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setError('');
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]));
    if (!clean.title) {
      setError('Введите название блока');
    } else if (onSave(clean)) {
      onClose();
    } else {
      setError('Не удалось сохранить изменения');
    }
  }

  return (
    <form className="task-variant__block task-variant__editing" aria-label={title} onSubmit={save} onKeyDown={(event) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    }}>
      <FormPanel title={title} diary
        titleContent={<input className="task-variant__title-input" value={values.title} required autoFocus
          aria-label="Название блока" placeholder="Название блока" onChange={(event) => update('title', event.target.value)} />}
        action={
          <div className="task-variant__controls" style={{ '--variant-control-count': 2 } as React.CSSProperties}>
            <div className="task-variant__control-layer task-variant__control-layer--visible">
              <button type="button" className="composer__emoji" aria-label="Отменить правку блока" onClick={onClose}><IconClose aria-hidden="true" /></button>
              <button type="submit" className="composer__emoji task-variant__save" aria-label="Сохранить блок"><IconCheck aria-hidden="true" /></button>
            </div>
          </div>
        }>
        {() => (
          <>
            <AutoTextarea rows={1} aria-label="Описание" placeholder="Описание" className="task-variant__text-input"
              value={values.description} onChange={(value) => update('description', value)} />
            <label htmlFor={`${name}-example`} className="tf-entry-panel__example task-variant__example-edit">
              <strong>Пример:</strong>
              <AutoTextarea id={`${name}-example`} rows={1} aria-label="Пример" placeholder="Добавить пример" className="task-variant__text-input"
                value={values.example} onChange={(value) => update('example', value)} />
            </label>
            {fields.filter(({ key }) => key === 'low' || key === 'high').map(({ key, label }) => (
              <label className="task-variant__scale-field" key={key}>
                <span>{label}</span>
                <input value={values[key]} onChange={(event) => update(key, event.target.value)} />
              </label>
            ))}
            {error && <p className="tf-hint" role="alert">{error}</p>}
          </>
        )}
      </FormPanel>
    </form>
  );
}
