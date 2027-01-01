import { useEffect, useId, useRef, useState } from 'react';
import { RESULT_MODES, type ResultMode } from '../../data/resultMode';
import { MESSAGE_LIMIT } from '../../data/testSettings';
import { reducedMotion } from '../../utils/swipe';
import { Collapse } from '../Collapse/Collapse';
import { DiaryAnswer } from './DiaryAnswer';
import { FormPanel } from './FormPanel';
import './ResultChoice.css';

interface ResultChoiceProps {
  value: ResultMode;
  text: string;
  onChange: (mode: ResultMode) => void;
  onText: (text: string) => void;
  locked?: boolean;
  canScore?: boolean;
  task?: boolean;
}

export function ResultChoice({ value, text, onChange, onText, locked, canScore, task }: ResultChoiceProps) {
  const name = useId();
  const custom = value === 'custom';
  const editor = useRef<HTMLDivElement>(null);

  // Нижние кнопки не должны перекрывать поле после раскрытия панели.
  useEffect(() => {
    const field = editor.current;
    if (!custom || locked || !field) return;
    let cancelled = false;
    const animations = field.closest('.collapse')?.getAnimations() ?? [];
    Promise.allSettled(animations.map(a => a.finished)).then(() => {
      if (!cancelled) field.scrollIntoView({
        block: 'nearest',
        behavior: reducedMotion() ? 'instant' : 'smooth',
      });
    });
    return () => { cancelled = true; };
  }, [custom, locked]);

  return (
    <FormPanel title="Сообщение после окончания" diary className="task-settings__panel completion tf-entry-panel--state">
      {() => (
        <div>
          <div className="blank-answers" role="radiogroup" aria-label="Сообщение после окончания">
            {RESULT_MODES.filter(({ id }) => !task || id === 'thanks' || id === 'custom').map(({ id, title }) => (
              <label className="blank-answer" key={id}>
                <input className="blank-answer__input" type="radio" name={name} value={id} checked={value === id}
                  disabled={locked || (!canScore && (id === 'score' || id === 'full'))}
                  onChange={() => onChange(id)} />
                <span className="blank-answer__radio" aria-hidden="true" />
                {title}
              </label>
            ))}
          </div>
          <Collapse open={custom} className="completion__reveal">
            <div ref={editor} className="completion__editor">
              <DiaryAnswer id={name + '-text'} label="Сообщение после завершения"
                placeholder={task ? "Что видит клиент после выполнения задания?" : "Что видит клиент после прохождения теста?"} rows={2} limit={MESSAGE_LIMIT}
                readOnly={locked || !custom} value={text} onChange={onText} />
            </div>
          </Collapse>
        </div>
      )}
    </FormPanel>
  );
}

export function TaskResultChoice({ text, locked, onChange }: {
  text?: string;
  locked?: boolean;
  onChange: (text: string | undefined) => void;
}) {
  const [draft, setDraft] = useState('');
  return (
    <ResultChoice task locked={locked} value={text === undefined ? 'thanks' : 'custom'}
      text={text ?? draft} onText={onChange} onChange={(mode) => {
        if (mode === 'thanks') setDraft(text ?? '');
        onChange(mode === 'custom' ? draft : undefined);
      }} />
  );
}

const TEST_FORM_LABELS: Record<string, string> = { Мужская: 'Мужской', Женская: 'Женский' };

export function FormChoice({ forms, value, locked, onChange }: {
  forms?: string[];
  value: string;
  locked?: boolean;
  onChange: (form: string) => void;
}) {
  const name = useId();
  if (!forms || forms.length < 2) return null;
  return (
    <FormPanel title="Форма бланка" diary className="task-settings__panel tf-entry-panel--state">
      {() => (
        <div className="blank-answers" role="radiogroup" aria-label="Форма бланка">
          {forms.map(form => (
            <label key={form} className="blank-answer">
              <input className="blank-answer__input" type="radio" name={name} value={form} checked={value === form}
                disabled={locked} onChange={() => onChange(form)} />
              <span className="blank-answer__radio" aria-hidden="true" />
              {TEST_FORM_LABELS[form] ?? form}
            </label>
          ))}
        </div>
      )}
    </FormPanel>
  );
}
