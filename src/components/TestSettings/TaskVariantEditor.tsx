import { useId, useState, type FormEvent } from 'react';
import { Frame } from '../Frame/Frame';
import './TaskVariantEditor.css';

export interface VariantEditorField {
  key: string;
  label: string;
  value: string;
  required?: boolean;
  multiline?: boolean;
}

export function TaskVariantEditor({ title, fields, onSave, onClose, inline }: {
  title: string;
  fields: VariantEditorField[];
  onSave: (values: Record<string, string>) => boolean;
  onClose: () => void;
  inline?: boolean;
}) {
  const formId = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = Object.fromEntries(fields.map(({ key, value }) => [key, (values[key] ?? value).trim()]));
    if (fields.some(({ key, required }) => required && !clean[key])) {
      setError('Заполните обязательные поля.');
    } else if (onSave(clean)) {
      onClose();
    } else {
      setError('Не удалось сохранить изменения в браузере.');
    }
  }

  const buttons = (
    <>
      <button type="button" className="sheet__button" onClick={onClose}>Отмена</button>
      <button type="submit" className="sheet__button sheet__button--primary" form={formId}>Сохранить</button>
    </>
  );
  const form = (
      <form className="task-variant__fields" id={formId} onSubmit={save} onKeyDown={(event) => {
        if (inline && event.key === 'Escape') { event.preventDefault(); onClose(); }
      }}>
        {fields.map(({ key, label, value, multiline, required }) => {
          const props = {
            value: values[key] ?? value,
            required,
            autoFocus: inline && key === (fields[1]?.key === 'description' ? 'description' : fields[0]?.key),
            onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
              setValues((current) => ({ ...current, [key]: event.target.value }));
              setError('');
            },
          };
          return (
            <label key={key} className="task-variant__field">
              <span>{label}</span>
              {multiline ? <textarea rows={3} {...props} /> : <input type="text" {...props} />}
            </label>
          );
        })}
        {error && <p className="task-variant__error" role="alert">{error}</p>}
      </form>
  );
  return inline ? (
    <section className="task-variant__inline" aria-labelledby={`${formId}-title`}>
      <h2 id={`${formId}-title`}>{title}</h2>
      {form}
      <div className="task-variant__add">{buttons}</div>
    </section>
  ) : <Frame title={title} onClose={onClose} footer={buttons}>{form}</Frame>;
}
